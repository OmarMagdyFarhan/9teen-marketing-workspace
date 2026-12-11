import type { Message, SourceRecord } from './types';

export type SourceAnalysisDimension = 'topic' | 'aspect' | 'type' | 'source' | 'sentiment' | 'reviewDate' | 'dateAdded';
export interface SourceAnalysisGroup {
  key: string;
  label: string;
  sourceIds: string[];
  sourceCount: number;
  quoteCount: number;
}
export interface SourceAnalysisResult {
  groups: SourceAnalysisGroup[];
  sourceCount: number;
  quoteCount: number;
  unassignedTopicSourceCount: number;
  classifiedAspectSourceCount: number;
  classifiedTypeSourceCount: number;
  uniqueTopicCount: number;
  uniqueAspectCount: number;
  uniqueTypeCount: number;
  /** Group totals are additive for the single-valued Source fields currently supported. */
  totalsAreAdditive: true;
}
const EMPTY = 'Unclassified';
const normalize = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase();
const valueFor = (source: SourceRecord, dimension: SourceAnalysisDimension) => String(source[dimension] ?? '').trim();

/** Source-first aggregation: every Source contributes at most once to a group, even if it has many Quotes. */
export function buildSourceAnalysis(sources: readonly SourceRecord[], quotes: readonly Message[], dimension: SourceAnalysisDimension = 'topic'): SourceAnalysisResult {
  const quoteCounts = new Map<string, number>();
  for (const quote of quotes) quoteCounts.set(quote.sourceId, (quoteCounts.get(quote.sourceId) || 0) + 1);
  const groups = new Map<string, { label: string; ids: string[]; quoteCount: number }>();
  for (const source of sources) {
    const raw = valueFor(source, dimension);
    const key = normalize(raw) || '__unclassified__';
    const label = raw || EMPTY;
    const group = groups.get(key) || { label, ids: [], quoteCount: 0 };
    group.ids.push(source.id);
    group.quoteCount += quoteCounts.get(source.id) || 0;
    groups.set(key, group);
  }
  const distinctCount = (field: 'topic' | 'aspect' | 'type') => new Set(sources.map((source) => normalize(source[field])).filter(Boolean)).size;
  const resultGroups = [...groups.entries()].map(([key, group]) => ({ key, label: group.label, sourceIds: group.ids, sourceCount: group.ids.length, quoteCount: group.quoteCount }));
  resultGroups.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
  return {
    groups: resultGroups,
    sourceCount: sources.length,
    quoteCount: quotes.filter((quote) => sources.some((source) => source.id === quote.sourceId)).length,
    unassignedTopicSourceCount: sources.filter((source) => !normalize(source.topic)).length,
    classifiedAspectSourceCount: sources.filter((source) => Boolean(normalize(source.aspect))).length,
    classifiedTypeSourceCount: sources.filter((source) => Boolean(normalize(source.type))).length,
    uniqueTopicCount: distinctCount('topic'), uniqueAspectCount: distinctCount('aspect'), uniqueTypeCount: distinctCount('type'),
    totalsAreAdditive: true,
  };
}
