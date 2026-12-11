import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Download, FileSpreadsheet, Filter, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { MESSAGE_ASPECTS, MESSAGE_TYPES, typesForAspect } from '../domain/constants';
import { csvRow } from '../domain/csv';
import { AccessibleDialog } from '../components/AccessibleDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { downloadTextFile, makeId } from '../domain/storage';
import type { Message, SourceRecord } from '../domain/types';

export interface MessageFilters {
  query: string;
  aspect: string;
  type: string;
  source: string;
  topic: string;
  sentiment: string;
}

interface SourceResearchProps {
  sources: SourceRecord[];
  messages: Message[];
  evidenceLinkCount: number;
  metricIds: string[];
  drilldownIds: string[];
  filters: MessageFilters;
  onFiltersChange: (filters: MessageFilters) => void;
  onSaveSource: (source: SourceRecord, quotes: Message[]) => void;
  onDeleteSource: (id: string) => void;
  onMetricIdsChange: (ids: string[]) => void;
  onClearDrilldown: () => void;
  onPivot: () => void;
  onAddSamples: () => void;
  onImportSources?: (sources: SourceRecord[], quotes: Message[]) => void;
}

interface SourceEditorState {
  source: SourceRecord;
}

type SourceField = 'reviewDate' | 'originalText' | 'topic' | 'aspect' | 'type' | 'url';
type SortKey = SourceField;
type SortState = { key: SortKey; direction: 'asc' | 'desc' };

/**
 * VOC ID is carried through import and export but never appears in the interface:
 * no mapping row, form field, table column, filter, sort or search input.
 */
const VOC_ID_HEADERS = ['voc id', 'vocid', 'voc-id', 'id'];

function isVocIdHeader(header: string): boolean {
  return VOC_ID_HEADERS.includes(header.trim().toLocaleLowerCase());
}

const emptyFilters = (): MessageFilters => ({ query: '', aspect: '', type: '', source: '', topic: '', sentiment: '' });

function safeHttpUrl(value?: string): string | null {
  if (!value?.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function formatDateValue(value: string): string {
  if (!value) return '';
  const normalized = value.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(normalized)) return normalized.replace('T', ' ');
  return normalized;
}

export default function SourceResearchView({
  sources,
  messages: _messages,
  evidenceLinkCount: _evidenceLinkCount,
  metricIds: _metricIds,
  drilldownIds,
  filters,
  onFiltersChange,
  onSaveSource,
  onDeleteSource,
  onMetricIdsChange: _onMetricIdsChange,
  onClearDrilldown,
  onPivot,
  onAddSamples,
  onImportSources,
}: SourceResearchProps) {
  const [editor, setEditor] = useState<SourceEditorState | null>(null);
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<SourceRecord | null>(null);
  const [sort, setSort] = useState<SortState>({ key: 'reviewDate', direction: 'desc' });
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<string[][]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState('');
  const [importStep, setImportStep] = useState<1 | 2 | 3>(1);
  const [importMapping, setImportMapping] = useState<Record<string, string>>({});
  const [importVocIdColumn, setImportVocIdColumn] = useState('');
  const importInputRef = useRef<HTMLInputElement>(null);
  const [dialogDirty, setDialogDirty] = useState(false);

  const sourceLabels = useMemo(() => [...new Set(sources.map((source) => source.source).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [sources]);
  const topics = useMemo(() => [...new Set(sources.map((source) => source.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [sources]);

  const filtered = useMemo(() => sources.filter((source) => {
    if (drilldownIds.length && !drilldownIds.includes(source.id)) return false;
    if (filters.source && source.source !== filters.source) return false;
    if (filters.topic && source.topic !== filters.topic) return false;
    if (filters.aspect && source.aspect !== filters.aspect) return false;
    if (filters.type && source.type !== filters.type) return false;
    const needle = filters.query.trim().toLocaleLowerCase();
    return !needle || [source.reviewDate, source.originalText, source.topic, source.aspect, source.type, source.url]
      .some((value) => String(value || '').toLocaleLowerCase().includes(needle));
  }), [sources, drilldownIds, filters]);

  const visibleSources = useMemo(() => [...filtered].sort((left, right) => {
    const leftValue = String(left[sort.key] ?? '');
    const rightValue = String(right[sort.key] ?? '');
    const result = leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: 'base' });
    return sort.direction === 'asc' ? result : -result;
  }), [filtered, sort]);

  const hasFilters = Boolean(filters.query || filters.aspect || filters.type || filters.source || filters.topic || drilldownIds.length);
  const importFields: { id: SourceField; en: string; required?: boolean }[] = [
    { id: 'reviewDate', en: 'Time stamp' },
    { id: 'originalText', en: 'What exactly did the customer/prospect say?',  required: true },
    { id: 'topic', en: 'What is the main topic of this message?',  required: true },
    { id: 'aspect', en: 'What aspect of the conversion formula is being addressed in this comment?' },
    { id: 'type', en: 'What kind of message is this?' },
    { id: 'url', en: 'Where can this feedback be found? (Hyper link)' },
  ];

  function changeFilter(key: keyof MessageFilters, value: string) {
    onFiltersChange({ ...filters, [key]: value });
  }

  function clearFilters() {
    onFiltersChange(emptyFilters());
    if (drilldownIds.length) onClearDrilldown();
  }

  function toggleSort(key: SortKey) {
    setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  }

  function sortHeader(key: SortKey, label: string) {
    const active = sort.key === key;
    return <button type="button" className="table-sort-button" onClick={() => toggleSort(key)} aria-label={`${label}; ${active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'not sorted'}`}>
      {label}{active ? <span aria-hidden="true"> {sort.direction === 'asc' ? '↑' : '↓'}</span> : null}
    </button>;
  }

  function startNew() {
    setEditor({ source: { id: makeId('source'), originalText: '', customerName: '', source: '', url: '', topic: '', aspect: '', type: '', reviewDate: '', dateAdded: '' } });
    setFormError('');
    setDialogDirty(false);
  }

  function openSource(source: SourceRecord) {
    setEditor({ source: { ...source } });
    setFormError('');
    setDialogDirty(false);
  }

  function closeEditor() {
    if (dialogDirty && !window.confirm('Close without saving?')) return;
    setEditor(null);
    setFormError('');
    setDialogDirty(false);
  }

  function updateSource(patch: Partial<SourceRecord>) {
    setEditor((current) => current ? { source: { ...current.source, ...patch } } : current);
    setDialogDirty(true);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor?.source.originalText.trim()) {
      setFormError('Add what the customer or prospect said.');
      return;
    }
    if (!editor.source.topic.trim()) {
      setFormError('Add the main topic.');
      return;
    }
    onSaveSource({ ...editor.source, reviewDate: formatDateValue(editor.source.reviewDate), dateAdded: editor.source.dateAdded || new Date().toISOString().slice(0, 10) }, []);
    setEditor(null);
    setDialogDirty(false);
  }

  function resetImport() {
    setImportOpen(false);
    setImportRows([]);
    setImportFileName('');
    setImportError('');
    setImportStep(1);
    setImportMapping({});
    setImportVocIdColumn('');
  }

  async function readImportFile(file: File) {
    setImportError('');
    try {
      const XLSX = await import('xlsx-js-style');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true }) as unknown[][];
      const rows = rawRows.map((row, rowIndex) => row.map((cell, columnIndex) => {
        const header = String(rawRows[0]?.[columnIndex] ?? '').toLocaleLowerCase();
        const numericCell = typeof cell === 'number' ? cell : (typeof cell === 'string' && /^\d+(\.\d+)?$/.test(cell) ? Number(cell) : null);
        if (rowIndex > 0 && numericCell !== null && /timestamp|time|date/.test(header)) {
          const date = new Date(Date.UTC(1899, 11, 30) + numericCell * 86400000);
          return Number.isNaN(date.getTime()) ? String(cell) : date.toISOString().replace('T', ' ').slice(0, 19);
        }
        return String(cell ?? '').trim();
      }));
      if (rows.length < 2 || !rows[0]?.some(Boolean)) throw new Error('empty');
      setImportRows(rows as string[][]);
      setImportFileName(file.name);
      setImportStep(2);
      const headers = rows[0].map((header) => header.toLocaleLowerCase());
      const aliases: Record<SourceField, string[]> = {
        reviewDate: ['timestamp', 'time stamp', 'date', 'time'],
        originalText: ['what exactly', 'customer/prospect', 'customer message', 'original', 'source text', 'message'],
        topic: ['main topic', 'topic'],
        aspect: ['aspect', 'conversion formula'],
        type: ['what kind', 'message type', 'type'],
        url: ['where can', 'hyper link', 'hyperlink', 'url', 'link', 'found'],
      };
      const nextMapping: Record<string, string> = {};
      for (const field of importFields) {
        const hit = headers.findIndex((header) => aliases[field.id].some((alias) => header.includes(alias)));
        if (hit >= 0) nextMapping[field.id] = String(hit);
      }
      setImportMapping(nextMapping);
      setImportVocIdColumn(String(headers.findIndex(isVocIdHeader)));
    } catch {
      setImportError('The file could not be read. Use a valid CSV or Excel file with a header row.');
    }
  }

  function buildImportedRecords() {
    const vocIdIndex = Number(importVocIdColumn);
    const vocIdValue = (row: string[]) => {
      const raw = Number.isFinite(vocIdIndex) && vocIdIndex >= 0 ? String(row[vocIdIndex] || '').trim() : '';
      return raw || undefined;
    };
    const value = (row: string[], field: SourceField) => {
      const index = Number(importMapping[field]);
      return Number.isFinite(index) && index >= 0 ? String(row[index] || '').trim() : '';
    };
    const dateAdded = new Date().toISOString().slice(0, 10);
    const nextSources: SourceRecord[] = [];
    importRows.slice(1).filter((row) => row.some(Boolean)).forEach((row) => {
      const originalText = value(row, 'originalText');
      const topic = value(row, 'topic');
      if (!originalText || !topic) return;
      nextSources.push({
        id: makeId('imported-source'),
        originalText,
        customerName: '',
        source: '',
        url: safeHttpUrl(value(row, 'url')) || value(row, 'url') || undefined,
        topic,
        aspect: value(row, 'aspect'),
        type: value(row, 'type'),
        reviewDate: formatDateValue(value(row, 'reviewDate')),
        dateAdded,
        vocId: vocIdValue(row),
      });
    });
    return nextSources;
  }

  function confirmImport() {
    const missing = importFields.filter((field) => field.required && !importMapping[field.id]).map((field) => field.en);
    if (missing.length) {
      setImportError(`Choose a column for ${missing.join(', ')}`);
      return;
    }
    const nextSources = buildImportedRecords();
    if (!nextSources.length) {
      setImportError('No rows with both the customer message and main topic were found.');
      return;
    }
    onImportSources?.(nextSources, []);
    resetImport();
  }

  function saveCsv() {
    const columns = ['VOC ID', ...importFields.map((field) => field.en)];
    const rows: unknown[][] = [columns];
    for (const source of visibleSources) {
      rows.push([source.vocId || '', source.reviewDate, source.originalText, source.topic, source.aspect || '', source.type || '', source.url || '']);
    }
    downloadTextFile('voiceflow-customer-voice.csv', rows.map((row) => csvRow(row)).join('\r\n'), 'text/csv;charset=utf-8');
  }

  const tableWidths = { reviewDate: '15%', originalText: '29%', topic: '15%', aspect: '18%', type: '15%', url: '8%' };

  return <div>
    <div className="page-head">
      <div><p className="page-eyebrow">RESEARCH · CLASSIFY · SOURCE</p><h1 className="page-title">Customer voice</h1><p className="page-description">Keep every customer or prospect comment as one original source record.</p></div>
      <div className="page-actions"><button className="btn" onClick={onPivot}><Filter size={14} />Pivot analysis</button><button className="btn" onClick={saveCsv} disabled={!visibleSources.length}><Download size={14} />CSV</button><button className="btn" onClick={() => { setImportOpen(true); setImportStep(1); setImportError(''); }}><Upload size={14} />Import CSV / Excel</button><button className="btn btn-primary" onClick={startNew}><Plus size={15} />Add source</button></div>
    </div>
    <section className="panel">
      <div className="panel-head"><div><h2>Source records</h2><p className="panel-subtitle">{`${visibleSources.length} of ${sources.length} source records`}{hasFilters ? (' · active filters') : ''}</p></div>{hasFilters && <button className="btn btn-small btn-quiet" onClick={clearFilters}><X size={13} />Clear filters</button>}</div>
      {(sources.length > 0 || hasFilters) && <div className="filter-row">
        <label className="search-control"><span className="sr-only">Search source records</span><div className="search-wrap"><Search size={14} /><input className="control" value={filters.query} onChange={(event) => changeFilter('query', event.target.value)} placeholder="Search source records…" /></div></label>
        <select className="select-control" value={filters.aspect} onChange={(event) => changeFilter('aspect', event.target.value)} aria-label="Filter by aspect"><option value="">All aspects</option>{MESSAGE_ASPECTS.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select>
        <select className="select-control" value={filters.type} onChange={(event) => changeFilter('type', event.target.value)} aria-label="Filter by message type"><option value="">All message types</option>{MESSAGE_TYPES.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select>
        <select className="select-control" value={filters.source} onChange={(event) => changeFilter('source', event.target.value)} aria-label="Filter by source label"><option value="">All source labels</option>{sourceLabels.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        <select className="select-control" value={filters.topic} onChange={(event) => changeFilter('topic', event.target.value)} aria-label="Filter by topic"><option value="">All topics</option>{topics.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      </div>}
      {!sources.length ? <div className="empty-state"><div className="empty-icon"><FileSpreadsheet size={17} /></div><h2>Start with customer voice</h2><p>Add a complete customer/prospect comment or import a CSV/Excel file.</p><div className="page-actions"><button className="btn btn-primary" onClick={startNew}><Plus size={14} />Add first source</button><button className="btn" onClick={onAddSamples}>Load sample set</button></div></div>
        : !visibleSources.length ? <div className="empty-state"><div className="empty-icon"><Search size={16} /></div><h2>No source records match</h2><p>Adjust or clear the filters to see the source records.</p><button className="btn" onClick={clearFilters}>Clear filters</button></div>
          : <div className="data-table-wrap"><table className="data-table research-source-table"><colgroup><col style={{ width: tableWidths.reviewDate }} /><col style={{ width: tableWidths.originalText }} /><col style={{ width: tableWidths.topic }} /><col style={{ width: tableWidths.aspect }} /><col style={{ width: tableWidths.type }} /><col style={{ width: tableWidths.url }} /><col style={{ width: '4%' }} /></colgroup><thead><tr><th>{sortHeader('reviewDate', 'Time stamp')}</th><th>{sortHeader('originalText', 'What exactly did the customer/prospect say?')}</th><th>{sortHeader('topic', 'What is the main topic of this message?')}</th><th>{sortHeader('aspect', 'What aspect of the conversion formula is being addressed in this comment?')}</th><th>{sortHeader('type', 'What kind of message is this?')}</th><th>{sortHeader('url', 'Where can this feedback be found? (Hyper link)')}</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{visibleSources.map((source) => <tr key={source.id}>
            <td className="tabular">{source.reviewDate || '—'}</td>
            <td><button className="source-open-button" type="button" onClick={() => openSource(source)} title={source.originalText}>{source.originalText}</button></td>
            <td>{source.topic || '—'}</td>
            <td>{source.aspect || ('Unclassified')}</td>
            <td>{source.type ? MESSAGE_TYPES.find((item) => item.value === source.type)?.['en'] || source.type : ('Unclassified')}</td>
            <td>{safeHttpUrl(source.url) ? <a href={safeHttpUrl(source.url)!} target="_blank" rel="noopener noreferrer">Open link</a> : '—'}</td>
            <td><div className="row-actions"><button className="icon-button-small" type="button" aria-label="Open record" onClick={() => openSource(source)}><Pencil size={13} /></button><button className="icon-button-small" type="button" aria-label="Delete record" onClick={() => setPendingDelete(source)}><Trash2 size={13} /></button></div></td>
          </tr>)}</tbody></table><div className="research-source-mobile">{visibleSources.map((source) => <article className="research-source-card" key={source.id}><button className="source-open-button" type="button" onClick={() => openSource(source)}><strong>{source.originalText}</strong></button><dl><div><dt>Time stamp</dt><dd>{source.reviewDate || '—'}</dd></div><div><dt>Main topic</dt><dd>{source.topic || '—'}</dd></div><div><dt>Conversion aspect</dt><dd>{source.aspect || '—'}</dd></div><div><dt>Message type</dt><dd>{source.type || '—'}</dd></div></dl>{safeHttpUrl(source.url) && <a href={safeHttpUrl(source.url)!} target="_blank" rel="noopener noreferrer">Open link</a>}<div className="source-card-actions"><button className="btn btn-small" type="button" onClick={() => openSource(source)}><Pencil size={13} />Open record</button><button className="icon-button-small" type="button" aria-label="Delete record" onClick={() => setPendingDelete(source)}><Trash2 size={13} /></button></div></article>)}</div></div>}
    </section>

    {editor && <AccessibleDialog labelledBy="source-dialog-title" onRequestClose={closeEditor}><form onSubmit={save}><div className="modal-head"><div><h2 id="source-dialog-title">Customer voice source record</h2><p className="panel-subtitle">Enter the six source fields only.</p></div><button type="button" className="icon-button-small" onClick={closeEditor} aria-label="Close"><X size={15} /></button></div><div className="modal-body form-stack">
      <label className="field"><span className="field-label">Time stamp</span><input className="control" value={editor.source.reviewDate} onChange={(event) => updateSource({ reviewDate: event.target.value })} placeholder="YYYY-MM-DD HH:MM:SS" /></label>
      <label className="field"><span className="field-label">What exactly did the customer/prospect say? *</span><textarea className="textarea-control transcript-control" required value={editor.source.originalText} onChange={(event) => updateSource({ originalText: event.target.value })} /></label>
      <label className="field"><span className="field-label">What is the main topic of this message? *</span><input className="control" required value={editor.source.topic} onChange={(event) => updateSource({ topic: event.target.value })} /></label>
      <div className="field-grid source-editor-grid"><label className="field"><span className="field-label">What aspect of the conversion formula is being addressed in this comment?</span><select className="select-control" value={editor.source.aspect || ''} onChange={(event) => { const next = event.target.value; const compatible = typesForAspect(next).some((item) => item.value === editor.source.type); updateSource({ aspect: next, type: compatible ? editor.source.type : '' }); }}><option value="">Unclassified</option>{MESSAGE_ASPECTS.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select></label><label className="field"><span className="field-label">What kind of message is this?</span><select className="select-control" value={editor.source.type || ''} onChange={(event) => updateSource({ type: event.target.value })}><option value="">Unclassified</option>{typesForAspect(editor.source.aspect || '').map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select></label></div>
      <label className="field"><span className="field-label">Where can this feedback be found? (Hyper link)</span><input className="control" type="url" value={editor.source.url || ''} onChange={(event) => updateSource({ url: event.target.value })} placeholder="https://…" /></label>
      {formError && <div className="notice error" role="alert">{formError}</div>}</div><div className="modal-foot"><button type="button" className="btn" onClick={closeEditor}>Cancel</button><button type="submit" className="btn btn-primary">Save record</button></div></form></AccessibleDialog>}

    {importOpen && <AccessibleDialog labelledBy="import-dialog-title" onRequestClose={resetImport}><div className="modal-head"><div><h2 id="import-dialog-title">Import customer voice</h2><p className="panel-subtitle">Import only the six source fields.</p></div><button type="button" className="icon-button-small" onClick={resetImport} aria-label="Close"><X size={15} /></button></div><div className="modal-body form-stack"><div className="import-steps"><span className={importStep === 1 ? 'active' : ''}>1. Upload</span><span className={importStep === 2 ? 'active' : ''}>2. Map columns</span><span className={importStep === 3 ? 'active' : ''}>3. {'Preview & confirm'}</span></div>{importStep === 1 && <div className="import-dropzone"><FileSpreadsheet size={23} /><strong>Drop CSV or Excel here</strong><p>Nothing is added until you preview and confirm it.</p><input ref={importInputRef} className="import-file-input" type="file" accept=".csv,.xlsx,.xls" onChange={(event) => { const file = event.target.files?.[0]; if (file) void readImportFile(file); }} /><button type="button" className="btn btn-primary" onClick={() => importInputRef.current?.click()}><Upload size={14} />Choose file</button></div>}{importStep === 2 && <div className="import-mapping"><p><strong>{importFileName}</strong> · {Math.max(0, importRows.length - 1)} rows</p>{importFields.map((field) => <label className="field" key={field.id}><span className="field-label">{field.en}{field.required ? ' *' : ''}</span><select className="select-control" value={importMapping[field.id] ?? ''} onChange={(event) => setImportMapping((current) => ({ ...current, [field.id]: event.target.value }))}><option value="">Do not import</option>{(importRows[0] || []).map((header, index) => <option value={String(index)} key={`${header}-${index}`}>{header || `Column ${index + 1}`}</option>)}</select></label>)}</div>}{importStep === 3 && <div className="import-preview"><p>This is how the six fields will appear in Customer Voice.</p><div className="data-table-wrap"><table className="data-table"><thead><tr>{importFields.map((field) => <th key={field.id}>{field.en}</th>)}</tr></thead><tbody>{importRows.slice(1, 6).map((row, rowIndex) => <tr key={rowIndex}>{importFields.map((field) => <td key={field.id}>{row[Number(importMapping[field.id])] || '—'}</td>)}</tr>)}</tbody></table></div></div>}{importError && <div className="notice error" role="alert">{importError}</div>}</div><div className="modal-foot"><button type="button" className="btn" onClick={resetImport}>Cancel</button>{importStep === 2 && <button type="button" className="btn" onClick={() => setImportStep(1)}>Back</button>}{importStep === 2 && <button type="button" className="btn btn-primary" onClick={() => { setImportError(''); setImportStep(3); }}>Preview data</button>}{importStep === 3 && <><button type="button" className="btn" onClick={() => setImportStep(2)}>Back to mapping</button><button type="button" className="btn btn-primary" onClick={confirmImport}>Confirm import</button></>}</div></AccessibleDialog>}

    {pendingDelete && <ConfirmDialog title="Delete source record?" description="This source record will be removed from Customer Voice." confirmLabel="Delete record" onCancel={() => setPendingDelete(null)} onConfirm={() => { onDeleteSource(pendingDelete.id); setPendingDelete(null); }} />}
  </div>;
}
