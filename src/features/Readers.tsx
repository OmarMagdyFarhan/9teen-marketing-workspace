import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { BookOpenText, ChevronRight, Columns3, FileText, Plus, Sparkles, Trash2, UsersRound } from 'lucide-react';
import { AWARENESS_STAGES, stageLabel } from '../domain/constants';
import { emptyReader } from '../domain/storage';
import { AccessibleDialog } from '../components/AccessibleDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { AwarenessLevel, Reader } from '../domain/types';

interface ReaderListProps { readers: Reader[]; onCreate: (reader: Reader) => void; onOpen: (id: string) => void; onCheckDuplicateName: (value: string) => boolean; }
interface ReaderDetailProps { reader: Reader; onRename: (value: string) => void; onCheckDuplicateName: (value: string) => boolean; onUpdateProfile: (field: 'description' | 'role' | 'outcome' | 'outcomeWhy', value: string) => void; onUpdateTags: (value: string[]) => void; onDeleteReader: () => void; onAddLevel: (stage: AwarenessLevel['stage'], name: string) => void; onUpdateLevelName: (levelId: string, name: string) => void; onDeleteLevel: (levelId: string) => void; onOpenLevel: (level: AwarenessLevel, view: 'role-one' | 'beliefs' | 'brief') => void; onCompare: () => void; }
interface CompareProps { readers: Reader[]; initialReaderId: string | null; }

export function ReadersView({ readers, onCreate, onOpen, onCheckDuplicateName }: ReaderListProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const discardCancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmDiscard) discardCancelRef.current?.focus();
    else if (isOpen) nameInputRef.current?.focus();
  }, [confirmDiscard, isOpen]);

  function openCreate() { setName(''); setError(''); setConfirmDiscard(false); setIsOpen(true); }
  function requestClose() {
    if (confirmDiscard) { setConfirmDiscard(false); return; }
    if (name.trim()) { setConfirmDiscard(true); return; }
    setIsOpen(false);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) { setError('Enter a Reader name.'); return; }
    onCreate(emptyReader(name.trim())); setName(''); setIsOpen(false); setError(''); setConfirmDiscard(false);
  }
  return <div>
    <div className="page-head"><div><p className="page-eyebrow">READER → AWARENESS → STRATEGY</p><h1 className="page-title">Readers</h1><p className="page-description">Start each Reader with a name, then build an independent strategy for every awareness level.</p></div><div className="page-actions"><button className="btn btn-primary" onClick={openCreate}><Plus size={14} />New Reader</button></div></div>
    {!readers.length ? <section className="panel"><div className="empty-state"><div className="empty-icon"><UsersRound size={17} /></div><h2>Begin with a Reader</h2><p>No awareness stage is required up front. Add independent stages from the Reader page.</p><button className="btn btn-primary" onClick={openCreate}><Plus size={14} />Create Reader by name</button></div></section> : <div className="reader-card-grid">{readers.map((reader) => <button key={reader.id} className="reader-card" onClick={() => onOpen(reader.id)}>
      <div className="reader-card-top"><span className="switcher-monogram">{reader.name.slice(0, 1).toLocaleUpperCase() || 'R'}</span><span className="reader-open-icon"><ChevronRight size={15} /></span></div>
      <h3>{reader.name || ('Unnamed Reader')}</h3><p>{reader.description || ('Reader context starts here, without preset assumptions.')}</p>
      <div className="reader-card-actions"><span className="reader-list-meta">{reader.levels.length} awareness levels</span><span className="reader-list-meta">{reader.levels.map((level) => stageLabel(level.stage)).slice(0, 2).join(' · ')}{reader.levels.length > 2 ? ' · …' : ''}</span></div>
    </button>)}</div>}
    {isOpen && <AccessibleDialog labelledBy="new-reader-title" onRequestClose={requestClose} initialFocusRef={nameInputRef}><form onSubmit={submit}><div className="modal-head"><div><h2 id="new-reader-title">New Reader</h2><p className="panel-subtitle">Name only for now; awareness levels are added later from the Reader page.</p></div></div><div className="modal-body form-stack"><label className="field"><span className="field-label">Reader name *</span><input ref={nameInputRef} className="control" maxLength={120} required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Home coffee drinker" /></label>{onCheckDuplicateName(name) && <span className="field-help warning-text" role="status">Another Reader has this name. Continue if this duplicate is intentional.</span>}{error && <div className="notice error" role="alert">{error}</div>}</div>{confirmDiscard ? <div className="modal-foot modal-foot-confirm" role="alert"><span>The unsaved Reader name will be discarded.</span><button ref={discardCancelRef} type="button" className="btn" onClick={() => setConfirmDiscard(false)}>Continue editing</button><button type="button" className="btn btn-danger" onClick={() => { setName(''); setIsOpen(false); setConfirmDiscard(false); }}>Discard name</button></div> : <div className="modal-foot"><button type="button" className="btn" onClick={requestClose}>Cancel</button><button className="btn btn-primary" type="submit"><Plus size={13} />Create Reader</button></div>}</form></AccessibleDialog>}
  </div>;
}

export function ReaderDetailView({ reader, onRename, onCheckDuplicateName, onUpdateProfile, onUpdateTags, onDeleteReader, onAddLevel, onUpdateLevelName, onDeleteLevel, onOpenLevel, onCompare }: ReaderDetailProps) {
  const [stage, setStage] = useState<AwarenessLevel['stage']>('problem-aware');
  const [levelName, setLevelName] = useState('');
  const [error, setError] = useState('');
  const [readerNameDraft, setReaderNameDraft] = useState(reader.name);
  const [readerNameError, setReaderNameError] = useState('');
  const [showReaderDelete, setShowReaderDelete] = useState(false);
  const [pendingLevelDelete, setPendingLevelDelete] = useState<AwarenessLevel | null>(null);
  const [editingLevelId, setEditingLevelId] = useState<string | null>(null);
  const [editingLevelName, setEditingLevelName] = useState('');
  const [levelRenameError, setLevelRenameError] = useState('');
  const unusedStage = AWARENESS_STAGES.find((item) => !reader.levels.some((level) => level.stage === item.value));
  const stageExists = reader.levels.some((level) => level.stage === stage);
  const stageName = AWARENESS_STAGES.find((item) => item.value === stage)?.en;

  useEffect(() => { setReaderNameDraft(reader.name); setReaderNameError(''); }, [reader.id, reader.name]);
  useEffect(() => { if (stageExists && unusedStage) setStage(unusedStage.value); }, [reader.id, reader.levels, stageExists, unusedStage]);

  function commitReaderName() {
    const name = readerNameDraft.trim();
    if (!name) {
      setReaderNameError('Reader name cannot be empty.');
      setReaderNameDraft(reader.name);
      return;
    }
    onRename(name);
    setReaderNameDraft(name);
    setReaderNameError('');
  }

  function createLevel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!unusedStage || stageExists) { setError('Choose an unused awareness level.'); return; }
    onAddLevel(stage, levelName.trim()); setLevelName(''); setError('');
  }

  function completion(level: AwarenessLevel): number {
    const strategy = level.strategy;
    const groups = [
      [strategy.oneReader, strategy.originalReader],
      [strategy.oneOffer, strategy.originalOffer],
      [strategy.onePromise, strategy.originalPromise],
      [strategy.oneBigIdea, strategy.originalBigIdea],
    ];
    return groups.filter((parts) => parts.some((group) => Object.values(group || {}).some((value) => typeof value === 'string' && value.trim()))).length;
  }

  function saveLevelName() {
    if (!editingLevelId) return;
    if (!editingLevelName.trim()) { setLevelRenameError('Enter a level name.'); return; }
    onUpdateLevelName(editingLevelId, editingLevelName.trim());
    setEditingLevelId(null); setEditingLevelName(''); setLevelRenameError('');
  }

  const pendingLevelLabel = pendingLevelDelete?.name || (pendingLevelDelete ? stageLabel(pendingLevelDelete.stage) : '');

  return <div>
    <div className="page-head"><div><p className="page-eyebrow">READER WORKSPACE</p><h1 className="page-title">{reader.name || ('Unnamed Reader')}</h1><p className="page-description">{'Reader → Awareness Levels → Role of One → Drivers & Barriers → Copywriter Brief'}</p></div><div className="page-actions"><button className="btn" type="button" onClick={() => reader.levels[0] && onOpenLevel(reader.levels[0], 'brief')} disabled={!reader.levels.length}><FileText size={14} />Open first brief</button>{reader.levels.length > 1 && <button className="btn" type="button" onClick={onCompare}><Columns3 size={14} />Compare levels</button>}</div></div>
    <section className="panel" style={{ marginBottom: 14 }}><div className="panel-body"><label className="field" style={{ maxWidth: 560 }}><span className="field-label">Reader name</span><input className="control" maxLength={120} value={readerNameDraft} onChange={(event) => { setReaderNameDraft(event.target.value); setReaderNameError(''); }} onBlur={commitReaderName} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} aria-invalid={Boolean(readerNameError)} /><span className="field-help">Shared context only. Every awareness level keeps its own data.</span>{readerNameError && <span className="field-help error-text" role="alert">{readerNameError}</span>}{onCheckDuplicateName(readerNameDraft) && <span className="field-help warning-text" role="status">Another Reader has this name. You can keep it if intentional.</span>}</label></div></section>
    <details className="panel reader-profile" style={{ marginBottom: 14 }}><summary className="reader-profile-summary"><span><strong>Reader context (optional)</strong><small>Kept separate from every Awareness Level</small></span><span className="metadata">Reader profile</span></summary><div className="panel-body form-stack"><label className="field"><span className="field-label">Description</span><textarea className="textarea-control short-textarea" value={reader.description} onChange={(event) => onUpdateProfile('description', event.target.value)} /></label><div className="field-grid"><label className="field"><span className="field-label">Role or context</span><input className="control" value={reader.role} onChange={(event) => onUpdateProfile('role', event.target.value)} /></label><label className="field"><span className="field-label">Desired outcome</span><input className="control" value={reader.outcome} onChange={(event) => onUpdateProfile('outcome', event.target.value)} /></label></div><label className="field"><span className="field-label">Why the outcome matters</span><input className="control" value={reader.outcomeWhy} onChange={(event) => onUpdateProfile('outcomeWhy', event.target.value)} /></label><label className="field"><span className="field-label">Tags · comma-separated</span><input className="control" value={reader.tags.join(', ')} onChange={(event) => onUpdateTags(event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean))} /></label><div className="reader-profile-danger"><span className="field-help">Deleting this Reader also removes its levels, strategies, and linked evidence references.</span><button className="btn btn-danger" type="button" onClick={() => setShowReaderDelete(true)}><Trash2 size={13} />Delete Reader</button></div></div></details>
    <section className="panel" style={{ marginBottom: 14 }}><div className="panel-head"><div><h2>Awareness levels</h2><p className="panel-subtitle">Add one or more levels; each owns its strategy, beliefs, and brief.</p></div><span className="tabular">{reader.levels.length} levels</span></div>
      {reader.levels.length > 0 && <div className="panel-body awareness-list">{reader.levels.map((level, index) => <article className="stage-card" key={level.id}>
        <div className="stage-card-head"><span className="stage-index">{String(index + 1).padStart(2, '0')}</span><div className="stage-card-title">{editingLevelId === level.id ? <div className="level-name-editor"><input className="control" aria-label="Awareness level name" maxLength={120} value={editingLevelName} onChange={(event) => { setEditingLevelName(event.target.value); setLevelRenameError(''); }} /><button className="btn btn-small" type="button" onClick={saveLevelName}>Save</button><button className="btn btn-small" type="button" onClick={() => { setEditingLevelId(null); setLevelRenameError(''); }}>Cancel</button></div> : <h3>{level.name || stageLabel(level.stage)}</h3>}<p>{stageLabel(level.stage)} · {completion(level)}/4 sections started</p>{editingLevelId === level.id && levelRenameError && <span className="field-help error-text" role="alert">{levelRenameError}</span>}</div><div className="level-card-progress" aria-label={`${completion(level)} of 4 sections started`}><i style={{ width: `${completion(level) * 25}%` }} /></div></div>
        <div className="stage-actions"><button className="btn btn-small btn-primary" type="button" onClick={() => onOpenLevel(level, 'role-one')}><Sparkles size={12} />Role of One</button><button className="btn btn-small" type="button" onClick={() => onOpenLevel(level, 'beliefs')}>{'Drivers & Barriers'}</button><button className="btn btn-small" type="button" onClick={() => onOpenLevel(level, 'brief')}><FileText size={12} />Copywriter Brief</button><button className="btn btn-small" type="button" onClick={() => { setEditingLevelId(level.id); setEditingLevelName(level.name); setLevelRenameError(''); }}>Rename</button><button className="btn btn-small btn-danger" type="button" onClick={() => setPendingLevelDelete(level)}>Delete level</button></div>
      </article>)}</div>}
      {reader.levels.length === 0 && <div className="empty-state compact-empty"><div className="empty-icon"><BookOpenText size={16} /></div><h2>Add an awareness level</h2><p>Every level has an independent strategy; data is never copied between levels.</p></div>}
      <form className="panel-body level-stage-select" onSubmit={createLevel}>
        <label className="field"><span className="field-label">Awareness level</span><select className="select-control" value={stage} onChange={(event) => { setStage(event.target.value as AwarenessLevel['stage']); setError(''); }}>{AWARENESS_STAGES.map((item) => <option key={item.value} value={item.value} disabled={reader.levels.some((level) => level.stage === item.value)}>{item.en}</option>)}</select>{!unusedStage && <span className="field-help">All five awareness levels are already present for this Reader.</span>}</label>
        <label className="field"><span className="field-label">Optional level name</span><input className="control" maxLength={120} value={levelName} onChange={(event) => setLevelName(event.target.value)} placeholder={stageName} /></label>
        <button className="btn btn-primary" type="submit" disabled={stageExists || !unusedStage}><Plus size={13} />Add level</button>
        {error && <span className="field-help error-text" role="alert">{error}</span>}
      </form>
    </section>
    {reader.levels.length > 1 && <div className="panel-body panel" style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><div><strong>Compare awareness levels</strong><p className="panel-subtitle">See strategies and beliefs side by side.</p></div><button className="btn" type="button" onClick={onCompare}><Columns3 size={14} />Open comparison</button></div>}
    {showReaderDelete && <ConfirmDialog title="Delete Reader?" description={`Delete “${reader.name}” and all of its levels, strategies, and evidence links? This cannot be undone.`} confirmLabel="Delete Reader" onCancel={() => setShowReaderDelete(false)} onConfirm={() => { setShowReaderDelete(false); onDeleteReader(); }} />}
    {pendingLevelDelete && <ConfirmDialog title="Delete awareness level?" description={`Delete “${pendingLevelLabel}” and its strategy, beliefs, and evidence links? This cannot be undone.`} confirmLabel="Delete level" onCancel={() => setPendingLevelDelete(null)} onConfirm={() => { onDeleteLevel(pendingLevelDelete.id); setPendingLevelDelete(null); }} />}
  </div>;
}

const compareRows: { group: string; labelEn: string; get: (level: AwarenessLevel) => string }[] = [
  { group: 'One Reader', labelEn: 'Desire unfulfilled', get: (l) => l.strategy.oneReader.desireUnfulfilled || l.strategy.originalReader.desire || '' },
  { group: 'One Reader', labelEn: 'Goal unachieved', get: (l) => l.strategy.oneReader.goalUnachieved || l.strategy.originalReader.goal || '' },
  { group: 'One Reader', labelEn: 'Been failed by', get: (l) => l.strategy.oneReader.beenFailedBy || l.strategy.originalReader.failedby || '' },
  { group: 'One Reader', labelEn: 'Matches values', get: (l) => l.strategy.oneReader.matchesValues || l.strategy.originalReader.value || '' },
  { group: 'One Reader', labelEn: 'Past regrets', get: (l) => l.strategy.oneReader.pastRegrets || l.strategy.originalReader.regrets || '' },
  { group: 'One Reader', labelEn: 'Need to believe', get: (l) => l.strategy.oneReader.needToBelieve || l.strategy.originalReader.certain || '' },
  { group: 'One Offer', labelEn: 'Offer / value proposition', get: (l) => l.strategy.oneOffer.name || l.strategy.originalOffer.give || l.strategy.originalOffer.product || '' },
  { group: 'One Offer', labelEn: 'Vehicle / mechanism', get: (l) => l.strategy.oneOffer.mechanism || l.strategy.originalOffer.product || '' },
  { group: 'One Offer', labelEn: 'Terms / risk reversal', get: (l) => l.strategy.oneOffer.terms || l.strategy.originalOffer.need || '' },
  { group: 'One Promise', labelEn: 'Success metric', get: (l) => l.strategy.onePromise.metric || l.strategy.onePromise.successMetric || l.strategy.originalPromise.successMetric || '' },
  { group: 'One Promise', labelEn: 'Consequence', get: (l) => l.strategy.onePromise.consequence || l.strategy.originalPromise.consequence || '' },
  { group: 'One Promise', labelEn: 'Time period', get: (l) => l.strategy.onePromise.timePeriod || l.strategy.originalPromise.timePeriod || '' },
  { group: 'One Big Idea', labelEn: 'Hook', get: (l) => l.strategy.oneBigIdea.hook || l.strategy.originalBigIdea.idea || l.strategy.bigIdea || '' },
  { group: 'One Big Idea', labelEn: 'Feature 1', get: (l) => l.strategy.oneBigIdea.feature1 || l.strategy.originalBigIdea.feature1 || '' },
  { group: 'One Big Idea', labelEn: 'Feature 2', get: (l) => l.strategy.oneBigIdea.feature2 || l.strategy.originalBigIdea.feature2 || '' },
  { group: 'One Big Idea', labelEn: 'Other differentiator', get: (l) => l.strategy.oneBigIdea.other || l.strategy.originalBigIdea.other || '' },
  { group: 'Message', labelEn: 'Message to Match', get: (l) => l.strategy.messageToMatch || '' },
  { group: 'Message', labelEn: 'New Stage', get: (l) => l.strategy.newStage || '' },
  ...(['barriers', 'drivers'] as const).flatMap((kind) => (['problem', 'self', 'world', 'future'] as const).map((field) => ({ group: kind === 'barriers' ? 'Barriers' : 'Drivers', labelEn: `${kind === 'barriers' ? 'Barrier' : 'Driver'} · ${field}`, get: (level: AwarenessLevel) => level[kind][field] || '' }))),
];

export function CompareView({ readers, initialReaderId }: CompareProps) {
  const [readerId, setReaderId] = useState(initialReaderId || readers[0]?.id || '');
  const reader = readers.find((item) => item.id === readerId) || readers[0];
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const levels = reader?.levels || [];
  const selected = useMemo(() => {
    const selectedLevels = levels.filter((level) => selectedIds.includes(level.id));
    return selectedLevels.length ? selectedLevels : levels.slice(0, Math.min(3, levels.length));
  }, [levels, selectedIds]);
  const groupNames = [...new Set(compareRows.map((row) => row.group))];
  function toggle(id: string) { setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]); }

  return <div>
    <div className="page-head"><div><p className="page-eyebrow">MESSAGE FIT ACROSS AWARENESS</p><h1 className="page-title">Compare awareness levels</h1><p className="page-description">Compare strategies and beliefs within one Reader. The Reader name is shared context only.</p></div></div>
    <section className="panel"><div className="panel-head"><div><h2>Choose a Reader and levels</h2><p className="panel-subtitle">Select two or more levels for a side-by-side comparison.</p></div></div>
      {readers.length > 1 && <div className="panel-body" style={{ paddingBottom: 0 }}><label className="field" style={{ maxWidth: 360 }}><span className="field-label">Reader</span><select className="select-control" value={reader?.id || ''} onChange={(event) => { setReaderId(event.target.value); setSelectedIds([]); }}>{readers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>}
      {!reader?.levels.length ? <div className="empty-state"><p>Add at least two awareness levels to this Reader to compare them.</p></div> : <>
        <div className="compare-select">{levels.map((level) => <label key={level.id}><input type="checkbox" checked={selectedIds.length ? selectedIds.includes(level.id) : selected.includes(level)} onChange={() => toggle(level.id)} />{level.name || stageLabel(level.stage)}</label>)}</div>
        {selected.length < 2 ? <div className="notice warning" style={{ margin: 14 }}>Select at least two levels.</div> : <div className="data-table-wrap"><table className="data-table comparison-table"><thead><tr><th>Dimension</th>{selected.map((level) => <th key={level.id}>{level.name || stageLabel(level.stage)}<div className="metadata">{stageLabel(level.stage)}</div></th>)}</tr></thead><tbody>{groupNames.map((group) => <FragmentGroup key={group} group={group} rows={compareRows.filter((row) => row.group === group)} selected={selected} />)}</tbody></table></div>}
      </>}
    </section>
  </div>;
}

function FragmentGroup({ group, rows, selected }: { group: string; rows: typeof compareRows; selected: AwarenessLevel[] }) {
  return <>
    <tr className="comparison-group"><th colSpan={selected.length + 1}>{group}</th></tr>
    {rows.map((row) => <tr key={`${group}-${row.labelEn}`}><th>{row.labelEn}</th>{selected.map((level) => { const value = row.get(level); return <td key={level.id}>{value ? (row.labelEn === 'New Stage' ? stageLabel(value) : value) : <span className="metadata">—</span>}</td>; })}</tr>)}
  </>;
}
