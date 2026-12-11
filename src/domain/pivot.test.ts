import { describe, expect, it } from 'vitest';
import type { Message, PivotMetric } from './types';
import { buildPivot } from './pivot';

const quote = (id: string, sourceId: string, topic: string, aspect: string, dateAdded: string, text = id): Message => ({
  id, sourceId, topic, aspect, type: 'kind', source: 'review', sentiment: 'positive',
  reviewDate: dateAdded, dateAdded, text, customerName: '', dateCreated: dateAdded,
  startOffset: null, endOffset: null, anchorFingerprint: '', anchorStatus: 'unanchored',
});
const allMetrics: PivotMetric[] = ['quote-count', 'distinct-source-count', 'evidence-link-count'];
const data = [
  quote('q1', 's1', 'A', 'motivation', '2024-03-01'),
  quote('q2', 's1', 'A', 'value', '2024-01-01'),
  quote('q3', 's2', 'B', 'motivation', '2024-02-01'),
];

describe('buildPivot', () => {
  it('keeps an empty comparison dimension valid and returns normal grouped results', () => {
    const result = buildPivot(data, { rows: ['topic'], columns: [], compareBy: '', values: allMetrics, evidenceLinkCounts: new Map([['q2', 2], ['q3', 1]]) });
    expect(result.columnDimensions).toEqual([]);
    expect(result.rows.map((r) => [r.labels, r.values['quote-count']])).toEqual([[['A'], 2], [['B'], 1]]);
    expect(result.cells.find((c) => c.rowLabels[0] === 'A')?.quoteIds).toEqual(['q1', 'q2']);
    expect(result.totals).toEqual({ 'quote-count': 3, 'distinct-source-count': 2, 'evidence-link-count': 3 });
    expect(result.metrics).toEqual(allMetrics);
  });

  it('supports multiple row and column dimensions and appends compareBy only when absent', () => {
    const result = buildPivot(data, { rows: ['topic', 'aspect'], columns: ['source'], compareBy: 'sentiment', values: allMetrics, evidenceLinkCounts: new Map([['q1', 2], ['q3', 1]]) });
    expect(result.rowDimensions).toEqual(['topic', 'aspect']);
    expect(result.columnDimensions).toEqual(['source', 'sentiment']);
    expect(result.cells).toHaveLength(3);
    const cell = result.cells.find((c) => c.rowLabels.join('|') === 'A|motivation');
    expect(cell?.quoteIds).toEqual(['q1']);
    expect(cell?.values).toEqual({ 'quote-count': 1, 'distinct-source-count': 1, 'evidence-link-count': 2 });
    const same = buildPivot(data, { columns: ['sentiment'], compareBy: 'sentiment' });
    expect(same.columnDimensions).toEqual(['sentiment']);
  });

  it('does not duplicate a row dimension when a stale view also selects it as compareBy', () => {
    const result = buildPivot(data, { rows: ['aspect'], columns: [], compareBy: 'aspect' });
    expect(result.rowDimensions).toEqual(['aspect']);
    expect(result.columnDimensions).toEqual([]);
  });

  it('applies filters and search independently of displayed dimensions', () => {
    const result = buildPivot(data, { rows: ['topic'], filters: { aspect: 'motivation' }, search: 'q', values: ['quote-count'] });
    expect(result.quoteIds).toEqual(['q1', 'q3']);
    expect(result.totals['quote-count']).toBe(2);
    expect(result.rows.map((r) => r.labels[0])).toEqual(['A', 'B']);
    expect(buildPivot(data, { filters: { aspect: 'value' }, search: 'q3' }).quoteIds).toEqual([]);
  });

  it('sorts numeric and date values by their types and returns exact drill-down IDs', () => {
    const dated = buildPivot(data, { rows: ['dateAdded'], sortBy: 'dateAdded', sortDirection: 'asc' });
    expect(dated.rows.map((r) => r.labels[0])).toEqual(['2024-01-01', '2024-02-01', '2024-03-01']);
    const numeric = buildPivot([quote('n10', 's', '10', 'x', 'd'), quote('n2', 's', '2', 'x', 'd')], { rows: ['topic'] });
    expect(numeric.rows.map((r) => r.labels[0])).toEqual(['2', '10']);
    expect(numeric.cells.map((c) => c.quoteIds)).toEqual([['n2'], ['n10']]);
  });

  it('stays stable across rapid Row × Column dimension changes', () => {
    const dimensions = ['topic', 'aspect', 'type', 'source', 'sentiment'] as const;
    for (let index = 0; index < 120; index += 1) {
      const row = dimensions[index % dimensions.length];
      const column = dimensions[(index + 1) % dimensions.length];
      const result = buildPivot(data, { rows: [row], columns: [column], values: ['quote-count'] });
      expect(result.rows.every((group) => Array.isArray(group.quoteIds))).toBe(true);
      expect(result.cells.every((cell) => Array.isArray(cell.quoteIds))).toBe(true);
    }
  });
  it('does not treat unclassified quotes as legacy taxonomy and counts each evidence link', () => {
    const result = buildPivot([
      quote('legacy', 's1', 'A', 'pain', '2024-01-01'),
      quote('unclassified', 's2', 'A', '', '2024-01-02'),
    ], { rows: ['aspect'], filters: { aspect: '__voiceflow_unmapped_legacy_aspect__' }, values: ['evidence-link-count'], evidenceLinkCounts: new Map([['legacy', 3]]) });
    expect(result.quoteIds).toEqual(['legacy']);
    expect(result.totals['evidence-link-count']).toBe(3);
  });
});
