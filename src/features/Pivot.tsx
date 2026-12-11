import { useMemo } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Download, Eye, EyeOff, Filter, RotateCcw } from 'lucide-react';
import { aspectLabel, isLegacyAspect, LEGACY_ASPECT_FILTER_VALUE, MESSAGE_TYPES, PIVOT_DIMENSIONS, dimensionLabel, fieldLabel } from '../domain/constants';
import { csvRow } from '../domain/csv';
import { downloadTextFile } from '../domain/storage';
import type { Message, PivotConfig } from '../domain/types';

type PivotRow = { key: string; values: string[]; labels: string[]; cells: Map<string, number>; total: number };
interface PivotProps { messages: Message[]; config: PivotConfig; onConfigChange: Dispatch<SetStateAction<PivotConfig>>; onOpenMessages: (ids: string[]) => void; onAddMessage: () => void; }
const seriesPalette = ['#818cf8', '#34d399', '#fbbf24', '#fb7185', '#38bdf8', '#c084fc', '#a3e635', '#f97316'];
const quickViews = [
  { groupBy: ['topic'], compareBy: 'aspect' },
  { groupBy: ['aspect'], compareBy: 'type' },
  { groupBy: ['source'], compareBy: 'aspect' },
  { groupBy: ['type'], compareBy: 'topic' },
];

function getValue(message: Message, key: string): string {
  const raw = key === 'type' ? message.type || message.kind : message[key];
  return typeof raw === 'string' && raw.trim() ? raw.trim() : 'Unclassified';
}
function labelValue(value: string, key: string): string {
  if (value === 'Unclassified') return value;
  if (key === 'aspect') return aspectLabel(value);
  if (key === 'type') return fieldLabel(value, MESSAGE_TYPES);
  if (key === 'sentiment') return fieldLabel(value, [{ value: 'positive', en: 'Positive' }, { value: 'neutral', en: 'Neutral' }, { value: 'negative', en: 'Negative' }]);
  return value;
}
function matchesSearch(message: Message, query: string): boolean {
  if (!query.trim()) return true;
  const needle = query.trim().toLocaleLowerCase();
  return [message.text, message.customerName, message.source, message.aspect, message.type, message.kind, message.topic, message.sentiment].some((item) => String(item || '').toLocaleLowerCase().includes(needle));
}
function matchesFilter(message: Message, dimension: string, filterValue: string): boolean {
  if (!filterValue) return true;
  if (dimension === 'aspect' && filterValue === LEGACY_ASPECT_FILTER_VALUE) return isLegacyAspect(message.aspect);
  return getValue(message, dimension) === filterValue;
}

export default function PivotView({ messages, config, onConfigChange, onOpenMessages, onAddMessage }: PivotProps) {
  const dimensions = useMemo(() => PIVOT_DIMENSIONS.filter(({ value }) => value !== 'sentiment' || messages.some((message) => Boolean(message.sentiment))), [messages]);
  const filtered = useMemo(() => messages.filter((message) => dimensions.every(({ value }) => matchesFilter(message, value, config.filters[value] || '')) && matchesSearch(message, config.search)), [messages, dimensions, config.filters, config.search]);
  const { rows, series, total } = useMemo(() => {
    const seriesValues = [...new Set(filtered.map((message) => getValue(message, config.compareBy)))];
    const map = new Map<string, PivotRow>();
    for (const message of filtered) {
      const values = config.groupBy.map((dimension) => getValue(message, dimension));
      const key = values.join('\u241f');
      const row = map.get(key) ?? { key, values, labels: values.map((value, index) => labelValue(value, config.groupBy[index])), cells: new Map<string, number>(), total: 0 };
      const seriesKey = getValue(message, config.compareBy);
      row.cells.set(seriesKey, (row.cells.get(seriesKey) || 0) + 1);
      row.total += 1;
      map.set(key, row);
    }
    const allRows = [...map.values()];
    if (config.sort === 'alpha') allRows.sort((a, b) => a.labels.join(' · ').localeCompare(b.labels.join(' · ')));
    else allRows.sort((a, b) => config.sort === 'count-desc' ? b.total - a.total : a.total - b.total);
    return { rows: allRows, series: seriesValues.sort((a, b) => a.localeCompare(b)), total: filtered.length };
  }, [filtered, config.groupBy, config.compareBy, config.sort]);
  const sourceTotal = messages.length;
  const seriesTotals = useMemo(() => new Map(series.map((item) => [item, rows.reduce((sum, row) => sum + (row.cells.get(item) || 0), 0)])), [series, rows]);
  const maxTotal = Math.max(1, ...rows.map((row) => row.total));
  const activeFilters = Object.entries(config.filters).filter(([, value]) => value);
  const hasActiveFilters = activeFilters.length > 0 || Boolean(config.search);

  function patch(patch: Partial<PivotConfig>) { onConfigChange((current) => ({ ...current, ...patch })); }
  function toggleGroup(dimension: string) {
    const groupBy = config.groupBy.includes(dimension) ? config.groupBy.filter((item) => item !== dimension) : config.groupBy.length < 2 ? [...config.groupBy, dimension] : config.groupBy;
    const compareBy = groupBy.includes(config.compareBy) ? dimensions.find((item) => !groupBy.includes(item.value))?.value ?? 'type' : config.compareBy;
    patch({ groupBy: groupBy.length ? groupBy : [dimensions[0]?.value ?? 'aspect'], compareBy });
  }
  function matchingIds(row?: PivotRow, seriesKey?: string): string[] {
    return filtered.filter((message) => (!row || config.groupBy.every((dimension, index) => getValue(message, dimension) === row.values[index])) && (!seriesKey || getValue(message, config.compareBy) === seriesKey)).map((message) => message.id);
  }
  function drill(row?: PivotRow, seriesKey?: string) {
    const ids = matchingIds(row, seriesKey);
    if (ids.length) onOpenMessages(ids);
  }
  function setFilter(key: string, value: string) { patch({ filters: { ...config.filters, [key]: value } }); }
  function clearFilters() { patch({ filters: {}, search: '' }); }
  function exportCsv() {
    const fields = [...config.groupBy, config.compareBy, 'count'];
    const csvRows = [csvRow(fields), ...rows.flatMap((row) => series.map((item) => csvRow([...row.values, item, row.cells.get(item) || 0])))];
    downloadTextFile('voiceflow-pivot.csv', csvRows.join('\r\n'), 'text/csv;charset=utf-8');
  }

  const viewOptions: { id: PivotConfig['view']; label: string }[] = [
    { id: 'both', label: 'Chart + table' }, { id: 'chart', label: 'Chart only' }, { id: 'table', label: 'Table only' },
  ];
  const modeOptions: { id: PivotConfig['mode']; label: string }[] = [
    { id: 'stacked', label: 'Stacked' }, { id: 'grouped', label: 'Grouped' }, { id: 'percent', label: '100%' }, { id: 'heat', label: 'Heatmap' },
  ];

  return <div>
    <div className="page-head"><div><p className="page-eyebrow">PATTERNS · NOT CAUSAL CLAIMS</p><h1 className="page-title">Pivot analysis</h1><p className="page-description">Explore message frequency in this sample only, and open the quotes behind each result.</p></div><div className="page-actions"><button className="btn" onClick={exportCsv} disabled={!rows.length}><Download size={14} />CSV</button></div></div>
    <div className="notice warning" style={{ marginBottom: 14 }}><span>!</span><div>These are descriptive patterns in this workspace sample. Counts do not establish causality, broad preference, or conversion impact.</div></div>

    <section className="panel pivot-layout" style={{ marginBottom: 14 }}>
      <div className="panel-head"><div><h2>Analysis setup</h2><p className="panel-subtitle">Choose grouping dimensions, then compare values within each group.</p></div><button className="btn btn-small" aria-expanded={config.setupOpen} onClick={() => patch({ setupOpen: !config.setupOpen })}>{config.setupOpen ? <EyeOff size={13} /> : <Eye size={13} />}{config.setupOpen ? ('Hide setup') : ('Show setup')}</button></div>
      {config.setupOpen && <div className="panel-body pivot-controls">
        <div><div className="control-heading"><strong>Group by (up to two)</strong><span className="metadata">Dimensions from available message fields</span></div><div className="pivot-controls-row">{dimensions.map(({ value, en }) => <button key={value} className={`btn btn-small ${config.groupBy.includes(value) ? 'btn-primary' : ''}`} onClick={() => toggleGroup(value)} aria-pressed={config.groupBy.includes(value)} disabled={!config.groupBy.includes(value) && config.groupBy.length >= 2}>{config.groupBy.includes(value) && <span className="tabular">{config.groupBy.indexOf(value) + 1} · </span>}{en}</button>)}</div></div>
        <div className="pivot-controls-row"><label className="field pivot-select"><span className="field-label">Compare within each group by</span><select className="select-control" value={config.compareBy} onChange={(event) => patch({ compareBy: event.target.value })}>{dimensions.filter(({ value }) => !config.groupBy.includes(value)).map(({ value, en }) => <option key={value} value={value}>{en}</option>)}</select></label>
          <div className="field"><span className="field-label">Chart style</span><div className="segmented" role="group" aria-label="Chart style">{modeOptions.map((option) => <button key={option.id} aria-pressed={config.mode === option.id} onClick={() => patch({ mode: option.id })}>{option.label}</button>)}</div></div>
          <div className="field"><span className="field-label">Visible views</span><div className="segmented" role="group" aria-label="Visible views">{viewOptions.map((option) => <button key={option.id} aria-pressed={config.view === option.id} onClick={() => patch({ view: option.id })}>{option.label}</button>)}</div></div>
          <label className="field pivot-select"><span className="field-label">Sort groups</span><select className="select-control" value={config.sort} onChange={(event) => patch({ sort: event.target.value as PivotConfig['sort'] })}><option value="count-desc">Most first</option><option value="count-asc">Least first</option><option value="alpha">A–Z</option></select></label>
        </div>
        <div><div className="control-heading"><strong>Quick views</strong><span className="metadata">Common dimension pairs</span></div><div className="pivot-controls-row">{quickViews.filter((view) => dimensions.some((item) => item.value === view.groupBy[0]) && dimensions.some((item) => item.value === view.compareBy)).map((view) => <button key={`${view.groupBy[0]}-${view.compareBy}`} className="btn btn-small" onClick={() => patch({ groupBy: view.groupBy, compareBy: view.compareBy })}>{dimensionLabel(view.groupBy[0])} × {dimensionLabel(view.compareBy)}</button>)}</div></div>
      </div>}
    </section>

    {sourceTotal > 0 && <>
      <div className="kpi-row" style={{ marginBottom: 14 }}><div className="kpi-card"><span>Responses shown</span><strong>{total}<small> / {sourceTotal}</small></strong></div><div className="kpi-card"><span>Groups</span><strong>{rows.length}</strong></div><div className="kpi-card"><span>Compared by</span><strong className="kpi-label">{dimensionLabel(config.compareBy)}</strong></div><div className="kpi-card"><span>Sample size</span><strong className={sourceTotal < 10 ? 'warn-text' : ''}>{sourceTotal < 10 ? ('Small') : ('Descriptive')}</strong></div></div>
      <section className="panel" style={{ marginBottom: 14 }}><div className="panel-head"><div><h2>Filter the sample</h2><p className="panel-subtitle">Filters apply to the chart and table together.</p></div>{hasActiveFilters && <button className="btn btn-small btn-quiet" onClick={clearFilters}><RotateCcw size={13} />Clear all</button>}</div><div className="filter-row">{dimensions.map(({ value, en }) => {
        const rawValues = [...new Set(messages.map((message) => getValue(message, value)))].sort((a, b) => a.localeCompare(b));
        const values = value === 'aspect'
          ? [...rawValues.filter((item) => !isLegacyAspect(item)), ...(rawValues.some(isLegacyAspect) ? [LEGACY_ASPECT_FILTER_VALUE] : [])]
          : rawValues;
        return <select key={value} className="select-control" aria-label={`Filter ${en}`} value={config.filters[value] || ''} onChange={(event) => setFilter(value, event.target.value)}><option value="">{`All ${en.toLowerCase()}`}</option>{values.map((item) => <option key={item} value={item}>{labelValue(item, value)}</option>)}</select>;
      })}<input className="control search-control" value={config.search} onChange={(event) => patch({ search: event.target.value })} placeholder="Search within messages…" aria-label="Search within messages" /></div>{hasActiveFilters && <div className="active-filter-list">{activeFilters.map(([key, value]) => <button key={key} className="active-filter" onClick={() => setFilter(key, '')}>{dimensionLabel(key)}: {labelValue(value, key)} ×</button>)}{config.search && <button className="active-filter" onClick={() => patch({ search: '' })}>Search: {config.search} ×</button>}</div>}</section>
    </>}

    {sourceTotal === 0 ? <section className="panel"><div className="empty-state"><div className="empty-icon"><Filter size={16} /></div><h2>Add messages to start analyzing</h2><p>No zeros or default results appear before a sample exists.</p><button className="btn btn-primary" onClick={onAddMessage}>Add first message</button></div></section> : !rows.length ? <section className="panel"><div className="empty-state"><h2>No matching results</h2><p>Adjust or clear the filters to see the sample.</p><button className="btn" onClick={clearFilters}><RotateCcw size={13} />Clear filters</button></div></section> : <div className="pivot-content-grid">
      {config.view !== 'table' && <section className="panel"><div className="panel-head"><div><h2>Response distribution</h2><p className="panel-subtitle">{`By ${config.groupBy.map((key) => dimensionLabel(key)).join(' + ')} · compared by ${dimensionLabel(config.compareBy)}`}</p></div></div>
        {config.mode !== 'heat' && <div className="pivot-legend">{series.map((item, index) => <span key={item}><i className="pivot-swatch" style={{ background: seriesPalette[index % seriesPalette.length] }} />{labelValue(item, config.compareBy)}</span>)}</div>}
        {config.mode === 'heat' ? <div className="data-table-wrap"><table className="data-table pivot-table"><thead><tr><th>{config.groupBy.map((key) => dimensionLabel(key)).join(' · ')}</th>{series.map((item) => <th key={item}>{labelValue(item, config.compareBy)}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.key}><th>{row.labels.join(' · ')}</th>{series.map((item) => { const count = row.cells.get(item) || 0; const intensity = count / Math.max(1, ...rows.flatMap((entry) => series.map((key) => entry.cells.get(key) || 0))); return <td key={item} className="pivot-heat-cell" style={{ backgroundColor: `rgba(99,102,241,${intensity * .42})` }}><button onClick={() => drill(row, item)} disabled={!count}>{count || '—'}</button></td>; })}</tr>)}</tbody></table></div> : <div className="pivot-bar-chart">{rows.map((row) => <div className="pivot-chart-row" key={row.key}><span className="pivot-chart-label" title={row.labels.join(' · ')}>{row.labels.join(' · ')}</span>{config.mode === 'grouped' ? <div className="pivot-grouped-bars">{series.map((item, index) => { const count = row.cells.get(item) || 0; return <button className="pivot-grouped-item" key={item} onClick={() => drill(row, item)} title={`${labelValue(item, config.compareBy)} · ${count}`}><i style={{ width: `${(count / maxTotal) * 100}%`, background: seriesPalette[index % seriesPalette.length] }} /><small>{count ? `${labelValue(item, config.compareBy)} ${count}` : ''}</small></button>; })}</div> : <div className="pivot-track" role="group" aria-label={row.labels.join(' · ')}>{series.map((item, index) => { const count = row.cells.get(item) || 0; const denominator = config.mode === 'percent' ? Math.max(1, row.total) : maxTotal; const width = (count / denominator) * 100; return count ? <button key={item} className="pivot-segment" style={{ width: `${width}%`, background: seriesPalette[index % seriesPalette.length] }} onClick={() => drill(row, item)} title={`${labelValue(item, config.compareBy)} · ${count}`} aria-label={`${row.labels.join(' · ')} · ${item}: ${count}`} /> : null; })}</div>}<button className="pivot-count-button" onClick={() => drill(row)}>{row.total}</button></div>)}</div>}
      </section>}
      {config.view !== 'chart' && <section className="panel"><div className="panel-head"><div><h2>Cross-tab table</h2><p className="panel-subtitle">Click any count to open the matching original messages.</p></div><button className="btn btn-small" onClick={exportCsv}><Download size={13} />CSV</button></div><div className="data-table-wrap"><table className="data-table pivot-table"><thead><tr>{config.groupBy.map((key) => <th key={key}>{dimensionLabel(key)}</th>)}{series.map((item) => <th key={item} className="numeric-cell">{labelValue(item, config.compareBy)}</th>)}<th className="numeric-cell">Total</th><th className="numeric-cell">% of sample</th></tr></thead><tbody>{rows.map((row) => <tr key={row.key}>{row.labels.map((label, index) => <th key={`${row.key}-${index}`}>{label}</th>)}{series.map((item) => { const count = row.cells.get(item) || 0; return <td key={item} className="numeric-cell"><button className="drill-count" disabled={!count} onClick={() => drill(row, item)}>{count || '—'}</button></td>; })}<td className="numeric-cell"><button className="drill-count" onClick={() => drill(row)}>{row.total}</button></td><td className="numeric-cell">{Math.round(row.total / Math.max(1, total) * 100)}%</td></tr>)}</tbody><tfoot><tr><th colSpan={config.groupBy.length}>Total</th>{series.map((item) => <td key={item} className="numeric-cell">{seriesTotals.get(item) || 0}</td>)}<td className="numeric-cell">{total}</td><td className="numeric-cell">100%</td></tr></tfoot></table></div></section>}
    </div>}
  </div>;
}
