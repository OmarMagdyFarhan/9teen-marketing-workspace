import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, Filter, Plus, Save, Trash2, X } from 'lucide-react';
import { aspectLabel, dimensionLabel, LEGACY_ASPECT_FILTER_VALUE, MESSAGE_TYPES, PIVOT_DIMENSIONS, typesForAspect } from '../domain/constants';
import { csvRow } from '../domain/csv';
import { buildPivot, type PivotDimension, type PivotGroup } from '../domain/pivot';
import { downloadTextFile, makeId } from '../domain/storage';
import type { Message, PivotConfig, PivotMetric, SavedPivotView, SourceRecord } from '../domain/types';

interface CustomPivotProps {
  messages: Message[];
  sources: SourceRecord[];
  evidenceLinkCounts: ReadonlyMap<string, number>;
  config: PivotConfig;
  onConfigChange: (config: PivotConfig) => void;
  savedViews: SavedPivotView[];
  onSaveView: (view: SavedPivotView) => void;
  onDeleteView: (id: string) => void;
  onOpenMessages: (ids: string[]) => void;
  onAddMessage: () => void;
}

const metricOptions: { value: PivotMetric; label: string; description: string }[] = [
  { value: 'quote-count', label: 'Records', description: 'Number of original source records.' },
  { value: 'distinct-source-count', label: 'Unique sources', description: 'Unique source records represented in each cell.' },
  { value: 'evidence-link-count', label: 'Evidence links', description: 'Evidence relationships attached to each cell.' },
];

const presets = [
  { id: 'aspect', label: 'Records by Aspect', rows: ['aspect'], columns: [] },
  { id: 'aspect-type', label: 'Message Type by Aspect', rows: ['aspect'], columns: ['type'] },
  { id: 'topic-aspect', label: 'Topic by Aspect', rows: ['topic'], columns: ['aspect'] },
  { id: 'source-topic', label: 'Source by Topic', rows: ['source'], columns: ['topic'] },
] as const;

function displayValue(value: string, field: string) {
  if (value === 'Unclassified') return value;
  if (field === 'aspect') return aspectLabel(value);
  if (field === 'type') return MESSAGE_TYPES.find((item) => item.value === value)?.en || value;
  return value;
}

function compareLabelValues(left: string, right: string, field: string): number {
  if (left === 'Unclassified' || right === 'Unclassified') return left === right ? 0 : left === 'Unclassified' ? 1 : -1;
  const kind = PIVOT_DIMENSIONS.find((dimension) => dimension.value === field)?.kind;
  if (kind === 'date') {
    const leftDate = Date.parse(left);
    const rightDate = Date.parse(right);
    if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) return leftDate - rightDate;
  }
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

function groupLabel(group: PivotGroup, dimensions: readonly string[], emptyLabel = 'Total') {
  return group.labels.length ? group.labels.map((label, index) => displayValue(label, dimensions[index])).join(' · ') : emptyLabel;
}

function keyForCell(rowKey: string, columnKey: string) {
  return JSON.stringify([rowKey, columnKey]);
}

export default function CustomPivot({ messages, sources, evidenceLinkCounts, config, onConfigChange, savedViews, onSaveView, onDeleteView, onOpenMessages, onAddMessage }: CustomPivotProps) {
  const [viewName, setViewName] = useState('');
  const [selectedSavedId, setSelectedSavedId] = useState('');
  const [chartType, setChartType] = useState<'bar' | 'column'>('bar');
  const [chartLayout, setChartLayout] = useState<'clustered' | 'stacked'>('clustered');
  const [showChartValues, setShowChartValues] = useState(true);

  const dimensions = PIVOT_DIMENSIONS as readonly { value: PivotDimension; en: string; kind: string }[];
  const rows = (config.rows || []).filter((field): field is PivotDimension => dimensions.some((dimension) => dimension.value === field));
  const columns = (config.columns || []).filter((field): field is PivotDimension => dimensions.some((dimension) => dimension.value === field));
  const metric = config.values?.[0] || 'quote-count';
  const filters = config.filters || {};
  const update = (patch: Partial<PivotConfig>) => onConfigChange({ ...config, ...patch, rows: patch.rows || config.rows, groupBy: patch.rows || config.rows, analysisMode: 'custom' });

  const sourceRows = useMemo<Message[]>(() => {
    const messagesBySource = new Map<string, Message[]>();
    for (const message of messages) {
      const sourceId = message.sourceId || message.id;
      messagesBySource.set(sourceId, [...(messagesBySource.get(sourceId) || []), message]);
    }
    const sourceRecords = [...sources];
    const knownSourceIds = new Set(sourceRecords.map((source) => source.id));
    for (const [sourceId, linkedMessages] of messagesBySource) {
      if (knownSourceIds.has(sourceId)) continue;
      const first = linkedMessages[0];
      sourceRecords.push({
        id: sourceId,
        originalText: first.text,
        customerName: '',
        source: first.source || '',
        topic: first.topic || '',
        aspect: first.aspect || '',
        type: first.type || '',
        sentiment: first.sentiment,
        reviewDate: first.reviewDate || '',
        dateAdded: first.dateAdded || '',
        url: first.url,
      });
    }
    return sourceRecords.map((source) => {
      const linkedMessages = messagesBySource.get(source.id) || [];
      const firstClassified = linkedMessages.find((message) => message.aspect || message.type || message.topic || message.sentiment);
      return {
        id: source.id,
        sourceId: source.id,
        text: source.originalText || linkedMessages[0]?.text || '',
        customerName: '',
        source: source.source || firstClassified?.source || '',
        aspect: source.aspect || firstClassified?.aspect || '',
        type: source.type || firstClassified?.type || '',
        topic: source.topic || firstClassified?.topic || '',
        dateCreated: '',
        dateAdded: source.dateAdded || firstClassified?.dateAdded || '',
        reviewDate: source.reviewDate || firstClassified?.reviewDate || '',
        startOffset: null,
        endOffset: null,
        anchorFingerprint: '',
        anchorStatus: 'unanchored',
        sentiment: source.sentiment || firstClassified?.sentiment,
        url: source.url || firstClassified?.url,
      };
    });
  }, [sources, messages]);

  const sourceEvidenceLinkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const message of messages) {
      const links = evidenceLinkCounts.get(message.id) || 0;
      if (links) counts.set(message.sourceId, (counts.get(message.sourceId) || 0) + links);
    }
    return counts;
  }, [messages, evidenceLinkCounts]);

  const result = useMemo(() => buildPivot(sourceRows, {
    rows,
    columns,
    values: [metric],
    filters: filters as Partial<Record<PivotDimension, string>>,
    search: config.search,
    evidenceLinkCounts: sourceEvidenceLinkCounts,
  }), [sourceRows, rows, columns, metric, filters, config.search, sourceEvidenceLinkCounts]);
  const cellMap = useMemo(() => new Map(result.cells.map((cell) => [keyForCell(cell.rowKey, cell.columnKey), cell])), [result.cells]);
  const hasFilters = Boolean(config.search || Object.values(filters).some(Boolean));
  const filterOptions = useMemo(() => Object.fromEntries(dimensions.map(({ value }) => [value, [...new Set(sourceRows.map((row) => String(row[value] ?? '').trim()))].filter(Boolean).sort((a, b) => compareLabelValues(a, b, value))])), [sourceRows, dimensions]);
  const chartRows = result.rows;
  const columnGroups = result.columns.length ? result.columns : [{ key: '[]', labels: [], values: result.totals, quoteIds: result.quoteIds }];
  const activeMetric = metricOptions.find((item) => item.value === metric) || metricOptions[0];
  const valueForCell = (row: PivotGroup, column: PivotGroup) => cellMap.get(keyForCell(row.key, column.key))?.values[metric] || 0;
  const idsForCell = (row: PivotGroup, column: PivotGroup) => cellMap.get(keyForCell(row.key, column.key))?.quoteIds || [];
  const chartMax = Math.max(1, ...chartRows.flatMap((row) => columnGroups.map((column) => valueForCell(row, column))));
  const chartTicks = Array.from({ length: 5 }, (_, index) => Math.round((chartMax * index) / 4));
  const totalRecords = result.totals['quote-count'] || 0;

  function changeFilter(field: PivotDimension, value: string) {
    const next = { ...filters };
    if (value) next[field] = value;
    else delete next[field];
    if (field === 'aspect' && next.type && !typesForAspect(value).some((item) => item.value === next.type)) delete next.type;
    update({ filters: next });
  }

  function dimensionWell(well: 'rows' | 'columns', label: string) {
    const selected = well === 'rows' ? rows : columns;
    const other = well === 'rows' ? 'columns' : 'rows';
    const otherSelected = well === 'rows' ? columns : rows;
    const available = dimensions.filter((dimension) => !rows.includes(dimension.value) && !columns.includes(dimension.value));
    const addField = (value: string) => value && update({ [well]: [...selected, value] });
    const removeField = (value: PivotDimension) => update({ [well]: selected.filter((item) => item !== value) });
    const transferField = (value: PivotDimension) => update({ [well]: selected.filter((item) => item !== value), [other]: [...otherSelected, value], compareBy: '' });
    const moveField = (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= selected.length) return;
      const next = [...selected];
      [next[index], next[target]] = [next[target], next[index]];
      update({ [well]: next });
    };
    return <section className="pivot-field-well"><div className="control-heading"><strong>{label}</strong><span className="metadata">{selected.length ? `${selected.length} field${selected.length === 1 ? '' : 's'}` : 'Add a field to start'}</span></div><div className="pivot-well-items">{selected.map((field, index) => <div className="pivot-well-item" key={`${well}-${field}`}><span className="pivot-well-index">{index + 1}</span><span>{dimensionLabel(field)}</span><div className="pivot-well-actions"><button type="button" className="icon-button-small" onClick={() => moveField(index, -1)} disabled={index === 0} aria-label={`${dimensionLabel(field)} up`}>↑</button><button type="button" className="icon-button-small" onClick={() => moveField(index, 1)} disabled={index === selected.length - 1} aria-label={`${dimensionLabel(field)} down`}>↓</button><button type="button" className="icon-button-small" onClick={() => transferField(field)} aria-label={`Move ${dimensionLabel(field)} to ${other === 'rows' ? 'Rows' : 'Columns'}`}>{other === 'rows' ? <ArrowUp size={13} /> : <ArrowDown size={13} />}</button><button type="button" className="icon-button-small" onClick={() => removeField(field)} aria-label={`Remove ${dimensionLabel(field)}`}><X size={13} /></button></div></div>)}<select className="select-control pivot-add-field" value="" onChange={(event) => addField(event.target.value)} aria-label={`Add field to ${label}`}><option value="">Add field…</option>{available.map((field) => <option value={field.value} key={field.value}>{dimensionLabel(field.value)}</option>)}</select></div></section>;
  }

  function setPreset(preset: typeof presets[number]) {
    update({ rows: [...preset.rows], columns: [...preset.columns], values: [metric], filters: {}, search: '', setupOpen: true, view: 'table', sortBy: undefined, sortDirection: undefined });
  }

  function saveView() {
    const name = viewName.trim() || `Custom view ${savedViews.length + 1}`;
    const existing = savedViews.find((view) => view.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    const saved: SavedPivotView = { id: existing?.id || makeId('pivot-view'), name, config: { ...config, analysisMode: 'custom', rows: [...rows], columns: [...columns], values: [metric], filters: { ...filters } }, metricIds: [metric], updatedAt: new Date().toISOString() };
    onSaveView(saved);
    setSelectedSavedId(saved.id);
    setViewName('');
  }

  function loadSavedView(id: string) {
    const saved = savedViews.find((view) => view.id === id);
    if (!saved) return;
    update({ ...saved.config, analysisMode: 'custom', setupOpen: true });
    setSelectedSavedId(saved.id);
  }

  function removeSavedView() {
    if (!selectedSavedId) return;
    onDeleteView(selectedSavedId);
    setSelectedSavedId('');
  }

  function exportCsv() {
    const headers = [...rows.map((field) => dimensionLabel(field)), ...columnGroups.map((column) => groupLabel(column, columns, 'Records'))];
    const lines: unknown[][] = [headers];
    for (const row of chartRows) {
      const line: unknown[] = rows.length ? row.labels.map((label, index) => displayValue(label, rows[index])) : ['Total'];
      for (const column of columnGroups) line.push(valueForCell(row, column));
      lines.push(line);
    }
    downloadTextFile('voiceflow-pivot-analysis.csv', lines.map((line) => csvRow(line)).join('\r\n'), 'text/csv;charset=utf-8');
  }

  async function exportExcel() {
    const XLSX = await import('xlsx-js-style');
    const headers = [...rows.map((field) => dimensionLabel(field)), ...columnGroups.map((column) => groupLabel(column, columns, 'Records'))];
    const data = chartRows.map((row) => {
      const line: unknown[] = rows.length ? row.labels.map((label, index) => displayValue(label, rows[index])) : ['Total'];
      for (const column of columnGroups) line.push(valueForCell(row, column));
      return line;
    });
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...data]);
    worksheet['!freeze'] = { xSplit: 0, ySplit: 1 };
    worksheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: data.length, c: Math.max(0, headers.length - 1) } }) };
    worksheet['!cols'] = headers.map((header, index) => ({ wch: Math.min(42, Math.max(12, Math.max(header.length, ...data.slice(0, 80).map((row) => String(row[index] ?? '').length)) + 2)) }));
    for (let column = 0; column < headers.length; column++) {
      const address = XLSX.utils.encode_cell({ r: 0, c: column });
      if (worksheet[address]) worksheet[address].s = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { patternType: 'solid', fgColor: { rgb: '26334A' } }, alignment: { vertical: 'center', wrapText: true } };
    }
    for (let row = 1; row <= data.length; row++) for (let column = 0; column < headers.length; column++) {
      const address = XLSX.utils.encode_cell({ r: row, c: column });
      if (worksheet[address]) worksheet[address].s = { fill: { patternType: 'solid', fgColor: { rgb: row % 2 ? 'F5F7FA' : 'FFFFFF' } }, alignment: { vertical: 'top', wrapText: true, horizontal: column >= rows.length ? 'right' : 'left' }, border: { bottom: { style: 'thin', color: { rgb: 'D9E1F2' } } } };
    }
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pivot table');
    XLSX.writeFile(workbook, 'voiceflow-pivot-analysis.xlsx', { bookType: 'xlsx', compression: true });
  }

  function sortBy(key: string) {
    const direction = config.sortBy === key && config.sortDirection === 'asc' ? 'desc' : 'asc';
    update({ sortBy: key, sortDirection: direction });
  }

  function sortButton(key: string, label: string) {
    const active = config.sortBy === key;
    const Icon = active ? (config.sortDirection === 'asc' ? ArrowUp : ArrowDown) : null;
    return <button type="button" className="table-sort-button" onClick={() => sortBy(key)} aria-label={`${label}; ${active ? config.sortDirection : 'not sorted'}`} aria-sort={active ? (config.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>{label}{Icon && <Icon size={12} />}</button>;
  }

  const sortedRows = useMemo(() => {
    const next = [...chartRows];
    if (!config.sortBy) return next;
    const direction = config.sortDirection === 'desc' ? -1 : 1;
    if (config.sortBy.startsWith('row|')) {
      const field = config.sortBy.split('|')[1] as PivotDimension;
      const index = rows.indexOf(field);
      if (index >= 0) next.sort((left, right) => compareLabelValues(left.labels[index] || 'Unclassified', right.labels[index] || 'Unclassified', field) * direction);
    } else if (config.sortBy === 'value') {
      next.sort((left, right) => (valueForCell(left, columnGroups[0]) - valueForCell(right, columnGroups[0])) * direction);
    }
    return next;
  }, [chartRows, config.sortBy, config.sortDirection, rows, columnGroups, metric, cellMap]);

  const chartSummary = sortedRows.map((row) => `${groupLabel(row, rows)}: ${columnGroups.map((column) => `${groupLabel(column, columns)} ${valueForCell(row, column)}`).join(', ')}`).join('. ');
  const chartSeries = (row: PivotGroup) => columnGroups.map((column, index) => ({ key: column.key, label: groupLabel(column, columns), value: valueForCell(row, column), color: `hsl(${(index * 67 + 238) % 360} 72% 62%)`, ids: idsForCell(row, column) })).filter((item) => item.value > 0);

  return <div className="pivot-workspace">
    <div className="page-head"><div><p className="page-eyebrow">SOURCE PATTERNS · DESCRIPTIVE ANALYSIS</p><h1 className="page-title">Pivot Analysis</h1><p className="page-description">Build a clear cross-tab from original source records, compare groups, and open the records behind every result.</p></div><div className="page-actions"><button className="btn" onClick={exportCsv} disabled={!result.quoteIds.length}><Download size={14} />CSV</button><button className="btn" onClick={exportExcel} disabled={!result.quoteIds.length}><Download size={14} />Excel</button><button className="btn btn-primary" onClick={onAddMessage}><Plus size={14} />Add source</button></div></div>
    <div className="notice warning pivot-note" role="note"><span>!</span><div>Counts describe the records in this workspace. They do not establish causality, broad preference, or statistical significance.</div></div>

    <section className="panel pivot-layout pivot-setup-panel">
      <div className="panel-head"><div><h2>Build your analysis</h2><p className="panel-subtitle">Choose what defines each row and column, then select the measure you want to compare.</p></div><div className="page-actions pivot-mode-actions"><select className="select-control pivot-preset-select" value="" onChange={(event) => { const preset = presets.find((item) => item.id === event.target.value); if (preset) setPreset(preset); }} aria-label="Start with a saved analysis pattern"><option value="">Start with a pattern…</option>{presets.map((preset) => <option value={preset.id} key={preset.id}>{preset.label}</option>)}</select><button className="btn btn-small" aria-expanded={config.setupOpen} onClick={() => update({ setupOpen: !config.setupOpen })}>{config.setupOpen ? <EyeOff size={13} /> : <Eye size={13} />}{config.setupOpen ? 'Hide controls' : 'Show controls'}</button></div></div>
      {config.setupOpen && <div className="panel-body pivot-controls">
        <div className="pivot-field-wells">{dimensionWell('rows', 'Rows')}{dimensionWell('columns', 'Columns')}</div>
        <div className="pivot-analysis-options"><label className="field"><span className="field-label">Measure</span><select className="select-control" value={metric} onChange={(event) => update({ values: [event.target.value as PivotMetric] })}>{metricOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select><span className="field-help">{activeMetric.description}</span></label><div className="field"><span className="field-label">Show</span><div className="segmented" role="group" aria-label="Show results as"><button type="button" aria-pressed={config.view === 'table'} onClick={() => update({ view: 'table' })}>Table</button><button type="button" aria-pressed={config.view === 'both'} onClick={() => update({ view: 'both' })}>Table + chart</button><button type="button" aria-pressed={config.view === 'chart'} onClick={() => update({ view: 'chart' })}>Chart</button></div></div></div>
        <div className="pivot-save-view-row"><label className="field"><span className="field-label">Save this analysis</span><div className="pivot-save-view-controls"><select className="select-control" value={selectedSavedId} onChange={(event) => loadSavedView(event.target.value)}><option value="">Choose a saved analysis…</option>{savedViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select><input className="control" value={viewName} onChange={(event) => setViewName(event.target.value)} placeholder="Analysis name" aria-label="Saved analysis name" /><button className="btn btn-small" type="button" onClick={saveView}><Save size={13} />Save view</button>{selectedSavedId && <button className="btn btn-small btn-quiet" type="button" onClick={removeSavedView} aria-label="Delete saved analysis"><Trash2 size={13} /></button>}</div></label></div>
      </div>}
    </section>

    {sourceRows.length > 0 && <section className="panel pivot-filter-panel" style={{ marginBottom: 14 }}><div className="panel-head"><div><h2>Filter records</h2><p className="panel-subtitle">Filters apply to the table and chart together.</p></div>{hasFilters && <button className="btn btn-small btn-quiet" onClick={() => update({ filters: {}, search: '' })}><X size={13} />Clear all</button>}</div><div className="filter-row">{dimensions.map((dimension) => <select key={dimension.value} className="select-control" value={filters[dimension.value] || ''} onChange={(event) => changeFilter(dimension.value, event.target.value)} aria-label={`Filter ${dimensionLabel(dimension.value)}`}><option value="">All {dimension.en.toLowerCase()}</option><option value="Unclassified">Unclassified</option>{(dimension.value === 'type' ? filterOptions[dimension.value].filter((item) => typesForAspect(filters.aspect || '').some((type) => type.value === item)) : filterOptions[dimension.value]).map((item) => <option value={item} key={item}>{displayValue(item, dimension.value)}</option>)}{dimension.value === 'aspect' && sourceRows.some((row) => row.aspect && !['motivation', 'value', 'anxiety'].includes(row.aspect)) && <option value={LEGACY_ASPECT_FILTER_VALUE}>{aspectLabel(LEGACY_ASPECT_FILTER_VALUE)}</option>}</select>)}<input className="control search-control" value={config.search} onChange={(event) => update({ search: event.target.value })} placeholder="Search original source text…" aria-label="Search original source text" /></div>{hasFilters && <div className="active-filter-list">{Object.entries(filters).filter(([, value]) => value).map(([key, value]) => <button key={key} className="active-filter" onClick={() => changeFilter(key as PivotDimension, '')}>{dimensionLabel(key)}: {displayValue(value, key)} ×</button>)}{config.search && <button className="active-filter" onClick={() => update({ search: '' })}>Search: {config.search} ×</button>}</div>}</section>}

    {sourceRows.length === 0 ? <section className="panel"><div className="empty-state"><div className="empty-icon"><Filter size={16} /></div><h2>Add sources to start analyzing</h2><p>Import or create source records in Customer Voice, then return here to analyze them.</p><button className="btn btn-primary" onClick={onAddMessage}><Plus size={14} />Add source</button></div></section>
      : !result.quoteIds.length ? <section className="panel"><div className="empty-state"><h2>No matching records</h2><p>Adjust or clear the filters to see the sample.</p><button className="btn" onClick={() => update({ filters: {}, search: '' })}>Clear filters</button></div></section>
      : <>
        <div className="pivot-result-summary" style={{ ['--summary-count' as string]: 4 }}><span className="pivot-summary-item"><small>Filtered records</small><strong>{totalRecords}</strong><em>{hasFilters ? 'after filters' : 'all source records'}</em></span><span className="pivot-summary-item"><small>Row groups</small><strong>{chartRows.length}</strong><em>{rows.length ? rows.map((field) => dimensionLabel(field)).join(' · ') : 'No row field'}</em></span><span className="pivot-summary-item"><small>Column groups</small><strong>{columns.length ? columnGroups.length : 1}</strong><em>{columns.length ? columns.map((field) => dimensionLabel(field)).join(' · ') : 'No column field'}</em></span><span className="pivot-summary-item"><small>Measure</small><strong className="pivot-summary-measure">{activeMetric.label}</strong><em>Click a value to open source records</em></span></div>
        <div className={config.view === 'both' ? 'pivot-content-grid pivot-table-first' : 'pivot-single-view'}>
          {config.view !== 'chart' && <section className="panel pivot-table-panel"><div className="panel-head"><div><h2>Pivot table</h2><p className="panel-subtitle">Click any row label or value to open its original source records.</p></div><div className="page-actions"><span className="pivot-measure-badge">{activeMetric.label}</span><button className="btn btn-small" onClick={exportCsv}><Download size={13} />CSV</button></div></div><div className="data-table-wrap"><table className="data-table pivot-table custom-pivot-table"><thead><tr>{rows.length ? rows.map((field) => <th key={field}>{sortButton(`row|${field}`, dimensionLabel(field))}</th>) : <th>Summary</th>}{columnGroups.map((column, index) => <th className="numeric-cell pivot-column-heading" key={column.key}>{columns.length ? sortButton(`column|${index}`, groupLabel(column, columns)) : activeMetric.label}</th>)}</tr></thead><tbody>{sortedRows.map((row) => <tr key={row.key}>{rows.length ? row.labels.map((label, index) => <th key={`${row.key}-${index}`}><button className="drill-count pivot-row-label" onClick={() => onOpenMessages(row.quoteIds)}>{displayValue(label, rows[index])}</button></th>) : <th><button className="drill-count pivot-row-label" onClick={() => onOpenMessages(row.quoteIds)}>Total</button></th>}{columnGroups.map((column) => { const ids = idsForCell(row, column); const value = valueForCell(row, column); return <td className="numeric-cell" key={`${row.key}-${column.key}`}><button className="drill-count" disabled={!ids.length} onClick={() => onOpenMessages(ids)}>{value || '—'}</button></td>; })}</tr>)}</tbody><tfoot><tr><th colSpan={Math.max(1, rows.length)}>Total</th>{columnGroups.map((column) => <td className="numeric-cell" key={`total-${column.key}`}>{column.values[metric] || 0}</td>)}</tr></tfoot></table></div></section>}
          {config.view !== 'table' && <section className="panel pivot-power-chart-panel" aria-describedby="pivot-chart-summary"><div className="panel-head"><div><h2>Chart</h2><p className="panel-subtitle">A visual companion to the table. Empty series are hidden.</p></div><div className="pivot-chart-toolbar"><div className="pivot-chart-type-switch" role="group" aria-label="Chart type"><button className={chartType === 'bar' ? 'is-active' : ''} aria-pressed={chartType === 'bar'} type="button" onClick={() => setChartType('bar')}>Bars</button><button className={chartType === 'column' ? 'is-active' : ''} aria-pressed={chartType === 'column'} type="button" onClick={() => setChartType('column')}>Columns</button></div>{columns.length > 0 && <div className="pivot-chart-type-switch" role="group" aria-label="Series layout"><button className={chartLayout === 'clustered' ? 'is-active' : ''} aria-pressed={chartLayout === 'clustered'} type="button" onClick={() => setChartLayout('clustered')}>Clustered</button><button className={chartLayout === 'stacked' ? 'is-active' : ''} aria-pressed={chartLayout === 'stacked'} type="button" onClick={() => setChartLayout('stacked')}>Stacked</button></div>}<label className="pivot-data-label-toggle"><input type="checkbox" checked={showChartValues} onChange={(event) => setShowChartValues(event.target.checked)} />Data labels</label></div></div><p id="pivot-chart-summary" className="sr-only">Chart data summary: {chartSummary}</p>{columns.length > 0 && <div className="pivot-chart-legend">{columnGroups.map((column, index) => <span key={column.key}><i style={{ background: `hsl(${(index * 67 + 238) % 360} 72% 62%)` }} />{groupLabel(column, columns)}</span>)}</div>}{chartType === 'bar' ? <div className="pivot-power-chart"><div className="pivot-power-axis">{chartTicks.map((tick, index) => <span style={{ gridColumn: index + 2 }} key={`${tick}-${index}`}>{tick}</span>)}</div>{sortedRows.map((row) => { const series = chartSeries(row); const total = Math.max(1, series.reduce((sum, item) => sum + item.value, 0)); return <div className="pivot-power-row" key={row.key}><button className="pivot-power-label" type="button" onClick={() => onOpenMessages(row.quoteIds)} title={groupLabel(row, rows)}>{groupLabel(row, rows)}</button><div className={`pivot-power-bars ${chartLayout === 'stacked' ? 'is-stacked' : ''}`}>{series.map((item) => <button className="pivot-power-bar" style={chartLayout === 'stacked' ? { width: `${(item.value / total) * 100}%` } : undefined} type="button" key={item.key} onClick={() => onOpenMessages(item.ids)} title={`${item.label} · ${item.value}`}><i style={{ width: chartLayout === 'stacked' ? '100%' : `${Math.min(100, (item.value / chartMax) * 100)}%`, background: item.color }} /><span>{showChartValues ? `${item.label} · ${item.value}` : ''}</span></button>)}</div></div>; })}</div> : <div className="pivot-column-chart">{sortedRows.map((row) => { const series = chartSeries(row); const total = Math.max(1, series.reduce((sum, item) => sum + item.value, 0)); return <div className="pivot-column-group" key={row.key}><div className={`pivot-column-bars ${chartLayout === 'stacked' ? 'is-stacked' : ''}`}>{series.map((item) => <button className="pivot-column-bar" style={chartLayout === 'stacked' ? { height: `${(item.value / total) * 100}%`, width: '100%' } : undefined} type="button" key={item.key} onClick={() => onOpenMessages(item.ids)} title={`${item.label} · ${item.value}`}><i style={{ height: chartLayout === 'stacked' ? '100%' : `${Math.min(100, (item.value / chartMax) * 100)}%`, background: item.color }} /><span>{showChartValues ? item.value : ''}</span></button>)}</div><button className="pivot-column-label" type="button" onClick={() => onOpenMessages(row.quoteIds)} title={groupLabel(row, rows)}>{groupLabel(row, rows)}</button></div>; })}</div>}</section>}
        </div>
      </>}
  </div>;
}
