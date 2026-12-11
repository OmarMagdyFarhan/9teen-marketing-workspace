import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Download, Filter, MessageSquareQuote, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { aspectLabel, isLegacyAspect, LEGACY_ASPECT_FILTER_VALUE, MESSAGE_ASPECTS, MESSAGE_TYPES } from '../domain/constants';
import { csvRow } from '../domain/csv';
import { AccessibleDialog } from '../components/AccessibleDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { downloadTextFile, makeId } from '../domain/storage';
import type { Message } from '../domain/types';

interface MessagesProps {
  messages: Message[];
  evidenceLinkCount: number;
  drilldownIds: string[];
  filters: MessageFilters;
  onFiltersChange: (filters: MessageFilters) => void;
  onSave: (message: Message) => void;
  onDelete: (id: string) => void;
  onClearDrilldown: () => void;
  onPivot: () => void;
  onAddSamples: () => void;
}

type FormMessage = { id?: string; text: string; customerName: string; source: string; aspect: string; type: string; topic: string; sentiment?: string; dateCreated: string; kind?: string; date?: string; url?: string; [key: string]: unknown };
export interface MessageFilters { query: string; aspect: string; type: string; source: string; topic: string; sentiment: string; }
const emptyMessage = (): FormMessage => ({ text: '', customerName: '', source: '', aspect: '', type: '', topic: '', sentiment: '', dateCreated: new Date().toISOString().slice(0, 10) });
const sentimentOptions = [
  { value: 'positive', en: 'Positive' }, { value: 'neutral', en: 'Neutral' }, { value: 'negative', en: 'Negative' },
];

export default function MessagesView({ messages, evidenceLinkCount, drilldownIds, filters, onFiltersChange, onSave, onDelete, onClearDrilldown, onPivot, onAddSamples }: MessagesProps) {
  const { query, aspect, type, source, topic, sentiment } = filters;
  const [dialog, setDialog] = useState<FormMessage | null>(null);
  const [formError, setFormError] = useState('');
  const transcriptRef = useRef<HTMLTextAreaElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const discardCancelRef = useRef<HTMLButtonElement>(null);
  const [transcript, setTranscript] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; text: string } | null>(null);
  const sources = useMemo(() => [...new Set(messages.map((message) => message.source).filter(Boolean))].sort(), [messages]);
  const topics = useMemo(() => [...new Set(messages.map((message) => message.topic).filter(Boolean))].sort(), [messages]);
  const hasLegacyAspectMessages = useMemo(() => messages.some((message) => isLegacyAspect(message.aspect)), [messages]);
  useEffect(() => {
    const nextSource = source && !sources.includes(source) ? '' : source;
    const nextTopic = topic && !topics.includes(topic) ? '' : topic;
    if (nextSource !== source || nextTopic !== topic) onFiltersChange({ ...filters, source: nextSource, topic: nextTopic });
  }, [filters, onFiltersChange, source, sources, topic, topics]);
  const visible = useMemo(() => messages.filter((message) => {
    if (drilldownIds.length && !drilldownIds.includes(message.id)) return false;
    if (aspect && (aspect === LEGACY_ASPECT_FILTER_VALUE ? !isLegacyAspect(message.aspect) : message.aspect !== aspect)) return false;
    if (type && (message.type || message.kind || '') !== type) return false;
    if (source && message.source !== source) return false;
    if (topic && message.topic !== topic) return false;
    if (sentiment && message.sentiment !== sentiment) return false;
    const needle = query.trim().toLocaleLowerCase();
    return !needle || [message.text, message.customerName, message.source, message.aspect, message.type, message.kind, message.topic, message.sentiment].some((value) => String(value || '').toLocaleLowerCase().includes(needle));
  }), [messages, drilldownIds, aspect, type, source, topic, sentiment, query]);

  useEffect(() => { if (confirmDiscard) discardCancelRef.current?.focus(); }, [confirmDiscard]);

  function startNew() { setFormError(''); setTranscript(''); setIsDirty(false); setConfirmDiscard(false); setDialog(emptyMessage()); }
  function requestDialogClose() {
    if (confirmDiscard) { setConfirmDiscard(false); return; }
    if (isDirty) { setConfirmDiscard(true); return; }
    setDialog(null); setTranscript('');
  }
  function updateMessage(patch: Partial<FormMessage>) {
    setDialog((current) => current ? { ...current, ...patch } : current);
    setIsDirty(true);
  }
  function extractSelectedQuote() {
    const textarea = transcriptRef.current;
    if (!textarea || !dialog) return;
    const excerpt = transcript.slice(textarea.selectionStart, textarea.selectionEnd).trim();
    if (!excerpt) { setFormError('Select a passage from the source transcript first.'); return; }
    setFormError('');
    setDialog({ ...dialog, text: excerpt });
    setIsDirty(true);
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog?.text.trim()) { setFormError('Add the message text first.'); return; }
    onSave({ ...dialog, id: dialog.id || makeId('message'), text: dialog.text.trim(), dateCreated: dialog.dateCreated || new Date().toISOString().slice(0, 10) } as Message);
    setDialog(null);
    setIsDirty(false);
    setConfirmDiscard(false);
  }
  function exportCsv() {
    const columns: { header: string; key: keyof Message }[] = [
      { header: 'VOC ID', key: 'vocId' },
      { header: 'text', key: 'text' },
      { header: 'customerName', key: 'customerName' },
      { header: 'source', key: 'source' },
      { header: 'aspect', key: 'aspect' },
      { header: 'type', key: 'type' },
      { header: 'topic', key: 'topic' },
      { header: 'sentiment', key: 'sentiment' },
      { header: 'dateCreated', key: 'dateCreated' },
    ];
    const rows = [csvRow(columns.map((column) => column.header)), ...visible.map((row) => csvRow(columns.map((column) => row[column.key] ?? '')))];
    downloadTextFile('voiceflow-messages.csv', rows.join('\r\n'), 'text/csv;charset=utf-8');
  }
  function setFilter<K extends keyof MessageFilters>(key: K, value: string) { onFiltersChange({ ...filters, [key]: value }); }
  const clearFilters = () => { onFiltersChange({ query: '', aspect: '', type: '', source: '', topic: '', sentiment: '' }); if (drilldownIds.length) onClearDrilldown(); };
  const hasFilters = Boolean(query || aspect || type || source || topic || sentiment || drilldownIds.length);
  const filterChipOptions: { key: keyof MessageFilters; label: string; value: string }[] = [
    { key: 'query', label: 'Search', value: query },
    { key: 'aspect', label: 'Aspect', value: aspect ? aspectLabel(aspect) : '' },
    { key: 'type', label: 'Type', value: type ? (MESSAGE_TYPES.find((item) => item.value === type)?.en || type) : '' },
    { key: 'source', label: 'Source', value: source },
    { key: 'topic', label: 'Topic', value: topic },
    { key: 'sentiment', label: 'Sentiment', value: sentiment ? (sentimentOptions.find((item) => item.value === sentiment)?.en || sentiment) : '' },
  ];
  const filterChips = filterChipOptions.filter((item) => item.value);
  const duplicateText = Boolean(dialog?.text.trim() && messages.some((message) => message.id !== dialog.id && message.text.trim().toLocaleLowerCase() === dialog.text.trim().toLocaleLowerCase()));

  return (
    <div>
      <div className="page-head">
        <div><p className="page-eyebrow">RESEARCH · CLASSIFY · EVIDENCE</p><h1 className="page-title">Customer voice</h1><p className="page-description">Keep customer language intact, then connect each hypothesis to the words that support it.</p></div>
        <div className="page-actions"><button className="btn" onClick={onPivot}><Filter size={14} />Pivot analysis</button><button className="btn" onClick={exportCsv} disabled={!visible.length}><Download size={14} />CSV</button><button className="btn btn-primary" onClick={startNew}><Plus size={15} />Add message</button></div>
      </div>

      <div className="kpi-row" style={{ marginBottom: 14 }}>
        <div className="kpi-card"><span>All messages</span><strong>{messages.length}</strong><small>Local workspace records</small></div>
        <div className="kpi-card"><span>Visible results</span><strong>{visible.length}</strong><small>After search and filters</small></div>
        <div className="kpi-card"><span>Sources</span><strong>{sources.length}</strong><small>Distinct source labels</small></div>
        <div className="kpi-card"><span>Evidence links</span><strong>{evidenceLinkCount}</strong><small>Links from strategies and beliefs to messages</small></div>
      </div>

      <section className="panel">
        <div className="panel-head"><div><h2>Raw customer messages</h2><p className="panel-subtitle">{`${visible.length} of ${messages.length} messages`}{hasFilters ? (' · active filters') : ''}</p></div>{hasFilters && <button className="btn btn-small btn-quiet" onClick={clearFilters}><X size={13} />Clear filters</button>}</div>
        {(messages.length > 0 || hasFilters) && <div className="filter-row">
          <label className="search-control"><span className="sr-only">Search all messages</span><div className="search-wrap"><Search size={14} /><input className="control" value={query} onChange={(event) => setFilter('query', event.target.value)} placeholder="Search messages, source, topic…" /></div></label>
          <select className="select-control" value={aspect} onChange={(event) => onFiltersChange({ ...filters, aspect: event.target.value, type: '' })} aria-label="Filter by aspect"><option value="">All aspects</option>{MESSAGE_ASPECTS.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}{hasLegacyAspectMessages && <option value={LEGACY_ASPECT_FILTER_VALUE}>{aspectLabel(LEGACY_ASPECT_FILTER_VALUE)}</option>}</select>
          <select className="select-control" value={type} onChange={(event) => setFilter('type', event.target.value)} aria-label="Filter by type"><option value="">All types</option>{MESSAGE_TYPES.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select>
          <select className="select-control" value={source} onChange={(event) => setFilter('source', event.target.value)} aria-label="Filter by source"><option value="">All sources</option>{sources.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <select className="select-control" value={topic} onChange={(event) => setFilter('topic', event.target.value)} aria-label="Filter by topic"><option value="">All topics</option>{topics.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <select className="select-control" value={sentiment} onChange={(event) => setFilter('sentiment', event.target.value)} aria-label="Filter by sentiment"><option value="">All sentiment</option>{sentimentOptions.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select>
        </div>}
        {filterChips.length > 0 && <div className="active-filter-list" aria-label="Active filters">{filterChips.map((item) => <button key={item.key} type="button" className="active-filter" onClick={() => setFilter(item.key, '')}>{item.label}: {item.value} ×</button>)}</div>}
        {drilldownIds.length > 0 && <div className="drilldown-banner"><span>{`Messages behind this pivot result (${visible.length})`}</span><button className="btn btn-small btn-quiet" onClick={onClearDrilldown}><X size={13} />Show all</button></div>}
        {!messages.length ? (
          <div className="empty-state"><div className="empty-icon"><MessageSquareQuote size={17} /></div><h2>Start with the customer’s words</h2><p>Add a real customer quote, or load an optional set that is clearly labeled as sample data.</p><div className="page-actions"><button className="btn btn-primary" onClick={startNew}><Plus size={14} />Add first message</button><button className="btn" onClick={onAddSamples}>Load sample set</button></div></div>
        ) : !visible.length ? (
          <div className="empty-state"><div className="empty-icon"><Search size={16} /></div><h2>No messages match</h2><p>Messages exist in this workspace, but the current search and filters return no matches.</p><button className="btn" onClick={clearFilters}>Clear filters</button></div>
        ) : (
          <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Customer message</th><th>Aspect · type</th><th>Source</th><th>Sentiment</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{visible.map((message) => <tr key={message.id}>
            <td><div className="quote-text">“{message.text}”</div><div className="metadata"><span>{message.customerName || ('Anonymous customer')}</span>{message.topic && <span>{message.topic}</span>}</div></td>
            <td><span>{message.aspect ? aspectLabel(message.aspect) : '—'}</span>{(message.type || message.kind) && <div className="metadata"><span>{MESSAGE_TYPES.find((item) => item.value === (message.type || message.kind))?.en || message.type || message.kind}</span></div>}</td>
            <td>{message.source ? <span className="source-tag">{message.source}</span> : '—'}</td>
            <td>{message.sentiment ? (sentimentOptions.find((item) => item.value === message.sentiment)?.en || message.sentiment) : '—'}</td>
            <td className="tabular">{message.dateCreated || message.date || '—'}</td>
            <td><div className="row-actions"><button className="icon-button-small" aria-label="Edit message" title="Edit" onClick={() => { setFormError(''); setTranscript(''); setIsDirty(false); setConfirmDiscard(false); setDialog(message); }}><Pencil size={13} /></button><button className="icon-button-small" aria-label="Delete message" title="Delete" onClick={() => setPendingDelete({ id: message.id, text: message.text })}><Trash2 size={13} /></button></div></td>
          </tr>)}</tbody></table></div>
        )}
      </section>

      {dialog && <AccessibleDialog labelledBy="message-dialog-title" onRequestClose={requestDialogClose} initialFocusRef={messageInputRef}><form onSubmit={save}>
        <div className="modal-head"><div><h2 id="message-dialog-title">{dialog.id ? ('Edit message') : ('New customer message')}</h2><p className="panel-subtitle">Keep the quote as said; leave unknown fields blank.</p></div><button type="button" className="icon-button-small" onClick={requestDialogClose} aria-label="Close"><X size={15} /></button></div>
        <div className="modal-body form-stack">
          <label className="field"><span className="field-label">Customer message *</span><textarea ref={messageInputRef} className="textarea-control" required value={dialog.text} onChange={(event) => updateMessage({ text: event.target.value })} placeholder="Capture the customer’s words verbatim…" />{duplicateText && <span className="field-help warning-text" role="status">Another message has the same text. Continue if this duplicate is intentional.</span>}</label>
          <section className="quote-extractor"><label className="field"><span className="field-label">Extract a quote from source text</span><textarea ref={transcriptRef} className="textarea-control transcript-control" value={transcript} onChange={(event) => { setTranscript(event.target.value); setIsDirty(true); }} placeholder="Paste an interview or review, then select the exact customer words…" /></label><div className="quote-extractor-actions"><span className="field-help">Select the passage you want to keep, then extract it. The full source transcript is not saved.</span><button className="btn btn-small" type="button" onClick={extractSelectedQuote} disabled={!transcript.trim()}>Use selected quote</button></div></section>
          <div className="field-grid"><label className="field"><span className="field-label">Customer name</span><input className="control" value={dialog.customerName} onChange={(event) => updateMessage({ customerName: event.target.value })} /><span className="field-help">Shown with the quote and searchable in Messages and Pivot; use initials or a pseudonym when appropriate.</span></label><label className="field"><span className="field-label">Source</span><input className="control" value={dialog.source} onChange={(event) => updateMessage({ source: event.target.value })} placeholder="Interview, review…" /></label></div>
          <div className="field-grid"><label className="field"><span className="field-label">Aspect</span><select className="select-control" value={dialog.aspect} onChange={(event) => updateMessage({ aspect: event.target.value })}><option value="">Choose an aspect</option>{isLegacyAspect(dialog.aspect) && <option value={dialog.aspect} disabled>{`Preserved legacy value · ${aspectLabel(dialog.aspect)}`}</option>}{MESSAGE_ASPECTS.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select></label><label className="field"><span className="field-label">Type</span><select className="select-control" value={dialog.type || dialog.kind || ''} onChange={(event) => updateMessage({ type: event.target.value })}><option value="">Choose a type</option>{MESSAGE_TYPES.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select></label></div>
          <div className="field-grid"><label className="field"><span className="field-label">Topic</span><input className="control" value={dialog.topic} onChange={(event) => updateMessage({ topic: event.target.value })} /><span className="field-help">Use a short, consistent label; Topic is available as a filter and Pivot grouping dimension.</span></label><label className="field"><span className="field-label">Sentiment</span><select className="select-control" value={dialog.sentiment || ''} onChange={(event) => updateMessage({ sentiment: event.target.value })}><option value="">Unspecified</option>{sentimentOptions.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select></label></div>
          <label className="field"><span className="field-label">Date added</span><input className="control" type="date" value={dialog.dateCreated || ''} onChange={(event) => updateMessage({ dateCreated: event.target.value })} /></label>
          {formError && <div className="notice error" role="alert">{formError}</div>}
        </div>
        {confirmDiscard ? <div className="modal-foot modal-foot-confirm" role="alert"><span>You have unsaved changes. Discard them?</span><button ref={discardCancelRef} className="btn" type="button" onClick={() => setConfirmDiscard(false)}>Continue editing</button><button className="btn btn-danger" type="button" onClick={() => { setDialog(null); setTranscript(''); setIsDirty(false); setConfirmDiscard(false); }}>Discard changes</button></div> : <div className="modal-foot"><button className="btn" type="button" onClick={requestDialogClose}>Cancel</button><button className="btn btn-primary" type="submit">Save message</button></div>}
      </form></AccessibleDialog>}
      {pendingDelete && <ConfirmDialog
        title="Delete customer message?"
        description={`Delete “${pendingDelete.text.slice(0, 70)}” and remove its evidence links? This cannot be undone.`}
        confirmLabel="Delete message"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => { onDelete(pendingDelete.id); setPendingDelete(null); }}
      />}
    </div>
  );
}
