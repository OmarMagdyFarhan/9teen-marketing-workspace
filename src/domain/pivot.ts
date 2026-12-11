import { isLegacyAspect, LEGACY_ASPECT_FILTER_VALUE, PIVOT_DIMENSIONS } from './constants';
import type { Message, PivotMetric } from './types';

export type PivotDimension = (typeof PIVOT_DIMENSIONS)[number]['value'];
export type PivotSortDirection = 'asc' | 'desc';
export interface PivotOptions {
  rows?: readonly PivotDimension[];
  columns?: readonly PivotDimension[];
  /** Added after columns only when it is non-empty and not already selected. */
  compareBy?: PivotDimension | '';
  /** Exact, case-sensitive equality filters; applied before grouping and independently of layout. */
  filters?: Partial<Record<PivotDimension, string>>;
  /** Case-insensitive substring across quote text and selected dimension values. */
  search?: string;
  values?: readonly PivotMetric[];
  sortBy?: PivotDimension;
  sortDirection?: PivotSortDirection;
  /** Number of evidence relationships per quote ID; preferred over the set shortcut. */
  evidenceLinkCounts?: ReadonlyMap<string, number>;
  /** Quote IDs whose links are evidenced. Each qualifying quote contributes one link. */
  evidenceQuoteIds?: ReadonlySet<string>;
}

export interface PivotGroup {
  /** Stable, collision-safe JSON tuple key; empty tuple is "[]". */
  key: string;
  labels: string[];
  values: Record<PivotMetric, number>;
  /** Exact Message.id values represented by this group. */
  quoteIds: string[];
}
export interface PivotCell {
  rowKey: string;
  columnKey: string;
  rowLabels: string[];
  columnLabels: string[];
  values: Record<PivotMetric, number>;
  /** Exact matching Message.id values for drill-down. */
  quoteIds: string[];
}
export interface PivotResult {
  rowDimensions: PivotDimension[];
  columnDimensions: PivotDimension[];
  metrics: PivotMetric[];
  rows: PivotGroup[];
  columns: PivotGroup[];
  cells: PivotCell[];
  totals: Record<PivotMetric, number>;
  quoteIds: string[];
}

const METRICS: readonly PivotMetric[] = ['quote-count', 'distinct-source-count', 'evidence-link-count'];
const EMPTY = 'Unclassified';
const allowedDimensions = new Set<string>(PIVOT_DIMENSIONS.map((d) => d.value));

function dimensionValue(message: Message, dimension: PivotDimension): unknown {
  return message[dimension];
}
function label(value: unknown): string {
  if (value === null || value === undefined || value === '') return EMPTY;
  return String(value);
}
function tuple(values: readonly string[]): string { return JSON.stringify(values); }
function metricValues(messages: readonly Message[], evidence: ReadonlySet<string>, linkCounts: ReadonlyMap<string, number>): Record<PivotMetric, number> {
  return {
    'quote-count': messages.length,
    'distinct-source-count': new Set(messages.map((m) => m.sourceId)).size,
    // Count each actual relationship; the Set shortcut remains for callers that only have membership.
    'evidence-link-count': messages.reduce((n, m) => n + (linkCounts.get(m.id) ?? Number(evidence.has(m.id))), 0),
  };
}
function compareValues(a: string, b: string, dimension: PivotDimension): number {
  if (a === EMPTY || b === EMPTY) return a === b ? 0 : a === EMPTY ? 1 : -1;
  const kind = PIVOT_DIMENSIONS.find((d) => d.value === dimension)?.kind;
  if (kind === 'date') {
    const at = Date.parse(a), bt = Date.parse(b);
    if (Number.isFinite(at) && Number.isFinite(bt)) return at - bt;
  }
  const an = Number(a), bn = Number(b);
  if (a.trim() !== '' && b.trim() !== '' && Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}
function sortGroups(groups: PivotGroup[], dims: readonly PivotDimension[], sortBy?: PivotDimension, direction: PivotSortDirection = 'asc'): void {
  const index = sortBy ? dims.indexOf(sortBy) : 0;
  if (index < 0 || !dims.length) return;
  groups.sort((a, b) => compareValues(a.labels[index], b.labels[index], dims[index]) * (direction === 'desc' ? -1 : 1));
}

/**
 * Filter quotes first, then group by arbitrary row/column dimensions. Missing dimension values
 * display as "Unclassified". Quote count counts rows; distinct-source count deduplicates sourceId
 * within each group; evidence-link count uses exact relationship counts when provided, otherwise
 * one per evidenced quote ID. Totals are computed over the filtered quote set.
 */
export function buildPivot(messages: readonly Message[], options: PivotOptions = {}): PivotResult {
  const valid = (items: readonly PivotDimension[] | undefined) => (items ?? []).filter((d) => allowedDimensions.has(d));
  const rowDimensions = valid(options.rows);
  const columnDimensions = valid(options.columns);
  const compareBy = options.compareBy && allowedDimensions.has(options.compareBy) && !rowDimensions.includes(options.compareBy) ? options.compareBy : '';
  if (compareBy && !columnDimensions.includes(compareBy)) columnDimensions.push(compareBy);
  const metrics = [...new Set((options.values ?? ['quote-count']).filter((m) => METRICS.includes(m)))];
  const evidence = options.evidenceQuoteIds ?? new Set<string>();
  const linkCounts = options.evidenceLinkCounts ?? new Map<string, number>();
  const search = (options.search ?? '').trim().toLocaleLowerCase();
  const filtered = messages.filter((m) => {
    for (const [key, expected] of Object.entries(options.filters ?? {})) {
      if (allowedDimensions.has(key) && expected !== undefined) {
        if (key === 'aspect' && expected === LEGACY_ASPECT_FILTER_VALUE) {
          const rawAspect = dimensionValue(m, 'aspect');
          if (typeof rawAspect !== 'string' || !rawAspect || !isLegacyAspect(rawAspect)) return false;
        } else if (label(dimensionValue(m, key as PivotDimension)) !== expected) return false;
      }
    }
    if (search) {
      const haystack = [m.text, ...PIVOT_DIMENSIONS.map((d) => label(dimensionValue(m, d.value)))].join('\n').toLocaleLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
  const makeGroups = (dims: readonly PivotDimension[]): PivotGroup[] => {
    const buckets = new Map<string, { labels: string[]; messages: Message[] }>();
    for (const m of filtered) {
      const labels = dims.map((d) => label(dimensionValue(m, d)));
      const key = tuple(labels);
      const bucket = buckets.get(key) ?? { labels, messages: [] };
      bucket.messages.push(m);
      buckets.set(key, bucket);
    }
    const groups = [...buckets.entries()].map(([key, bucket]) => ({ key, labels: bucket.labels, values: metricValues(bucket.messages, evidence, linkCounts), quoteIds: bucket.messages.map((m) => m.id) }));
    const sortDimension = options.sortBy && dims.includes(options.sortBy) ? options.sortBy : undefined;
    sortGroups(groups, dims, sortDimension, options.sortDirection);
    return groups;
  };
  const rows = makeGroups(rowDimensions), columns = makeGroups(columnDimensions);
  const buckets = new Map<string, { rowLabels: string[]; columnLabels: string[]; messages: Message[] }>();
  for (const m of filtered) {
    const rowLabels = rowDimensions.map((d) => label(dimensionValue(m, d)));
    const columnLabels = columnDimensions.map((d) => label(dimensionValue(m, d)));
    const rowKey = tuple(rowLabels), columnKey = tuple(columnLabels), key = JSON.stringify([rowKey, columnKey]);
    const bucket = buckets.get(key) ?? { rowLabels, columnLabels, messages: [] };
    bucket.messages.push(m);
    buckets.set(key, bucket);
  }
  const cells = [...buckets.entries()].map(([key, bucket]) => {
    const [rowKey, columnKey] = JSON.parse(key) as [string, string];
    return { rowKey, columnKey, rowLabels: bucket.rowLabels, columnLabels: bucket.columnLabels, values: metricValues(bucket.messages, evidence, linkCounts), quoteIds: bucket.messages.map((m) => m.id) };
  });
  const rowOrder = new Map(rows.map((g, i) => [g.key, i])), columnOrder = new Map(columns.map((g, i) => [g.key, i]));
  cells.sort((a, b) => (rowOrder.get(a.rowKey)! - rowOrder.get(b.rowKey)!) || (columnOrder.get(a.columnKey)! - columnOrder.get(b.columnKey)!));
  return { rowDimensions, columnDimensions, metrics, rows, columns, cells, totals: metricValues(filtered, evidence, linkCounts), quoteIds: filtered.map((m) => m.id) };
}
