import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AwarenessLevel, AppView, BeliefKey, Brand, IdeaCandidate, IdeaSmash, IdeaStory, Message, PivotConfig, Reader, SavedPivotView, SourceRecord, TopicResearch, WorkspaceState } from './domain/types';
import { acceptReconcileItem, emptyBrandResearch, emptyResearchState, emptyStrategyDoc, type ReconcileItem, type ResearchState } from './domain/research';
import { DEFAULT_PIVOT } from './domain/constants';
import { downloadRecoverySnapshot, downloadWorkspaceBackup, emptyLevel, emptyWorkspace, findOrphanEvidence, LEGACY_STORAGE_KEY, loadWorkspace, makeId, persistWorkspace, PRIMARY_STORAGE_KEY, projectQuoteMessages, removeMessageEvidenceReferences, removeSourceEvidenceReferences, textFingerprint, workspaceImport } from './domain/storage';
import type { MessageFilters } from './features/SourceResearch';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
const ReadersView = lazy(() => import('./features/Readers').then((module) => ({ default: module.ReadersView })));
const ReaderDetailView = lazy(() => import('./features/Readers').then((module) => ({ default: module.ReaderDetailView })));
const CompareView = lazy(() => import('./features/Readers').then((module) => ({ default: module.CompareView })));
const MessagesView = lazy(() => import('./features/SourceResearch'));
const PivotView = lazy(() => import('./features/CustomPivot'));
const RoleOneView = lazy(() => import('./features/Strategy').then((module) => ({ default: module.RoleOneView })));
const BeliefsView = lazy(() => import('./features/Strategy').then((module) => ({ default: module.BeliefsView })));
const BriefView = lazy(() => import('./features/Strategy').then((module) => ({ default: module.BriefView })));
const SettingsView = lazy(() => import('./features/Settings'));
const HomeView = lazy(() => import('./features/Home'));
const ProductResearchView = lazy(() => import('./features/ProductResearch'));
const BrandResearchView = lazy(() => import('./features/ResearchPages').then((module) => ({ default: module.BrandResearchView })));
const CompetitorsView = lazy(() => import('./features/ResearchPages').then((module) => ({ default: module.CompetitorsView })));
const HooksView = lazy(() => import('./features/ResearchPages').then((module) => ({ default: module.HooksView })));
const ReconcileView = lazy(() => import('./features/ResearchPages').then((module) => ({ default: module.ReconcileView })));
const StrategyDecisionsView = lazy(() => import('./features/ResearchPages').then((module) => ({ default: module.StrategyDecisionsView })));
const ConceptsView = lazy(() => import('./features/ResearchPages').then((module) => ({ default: module.ConceptsView })));
const Shell = lazy(() => import('./components/Shell'));

const emptyBrandResearchRecord = emptyBrandResearch(makeId('brand-research'));
const emptyStrategyRecordValue = emptyStrategyDoc(makeId('strategy'));

const initialLoaded = (() => {
  const loaded = loadWorkspace();
  return loaded;
})();
const newSampleData = (): { sources: SourceRecord[]; quotes: Message[] } => {
  const samples = [
    { text: 'I keep switching between apps and still lose track of the orders that matter.', type: 'pain-point', aspect: 'motivation', topic: 'Order tracking', sentiment: 'negative', source: 'Sample illustration · interview', reviewDate: '2026-01-14' },
    { text: 'I want to see what needs attention without checking five different places.', type: 'desired-outcome', aspect: 'motivation', topic: 'Visibility', sentiment: 'neutral', source: 'Sample illustration · interview', reviewDate: '2026-01-15' },
    { text: 'I am not sure the team will keep the information updated after the first week.', type: 'uncertainty', aspect: 'anxiety', topic: 'Adoption', sentiment: 'negative', source: 'Sample illustration · review', reviewDate: '2026-01-18' },
    { text: 'When everything is in one place, I can finally end the day without wondering what I missed.', type: 'desired-outcome', aspect: 'motivation', topic: 'Peace of mind', sentiment: 'positive', source: 'Sample illustration · interview', reviewDate: '2026-01-20' },
    { text: 'The setup has to be simple enough that a new person can understand it on day one.', type: 'dealbreaker', aspect: 'value', topic: 'Onboarding', sentiment: 'neutral', source: 'Sample illustration · support', reviewDate: '2026-01-22' },
  ];
  const dateAdded = new Date().toISOString().slice(0, 10);
  const sources: SourceRecord[] = [];
  const quotes: Message[] = [];
  for (const sample of samples) {
    const id = makeId('sample-source');
    const quoteId = makeId('sample-quote');
    sources.push({ id, originalText: sample.text, customerName: 'Sample response', source: sample.source, topic: sample.topic, sentiment: sample.sentiment, reviewDate: sample.reviewDate, dateAdded });
    quotes.push({ id: quoteId, sourceId: id, text: sample.text, customerName: '', source: '', aspect: sample.aspect, type: sample.type, topic: '', sentiment: sample.sentiment, dateCreated: dateAdded, dateAdded, reviewDate: sample.reviewDate, startOffset: 0, endOffset: sample.text.length, anchorFingerprint: textFingerprint(sample.text), anchorStatus: 'anchored' });
  }
  return { sources, quotes };
};

type StrategyGroup = 'oneReader' | 'oneOffer' | 'onePromise' | 'oneBigIdea' | 'originalReader' | 'originalOffer' | 'originalPromise' | 'originalBigIdea';

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(initialLoaded.state);
  const [recovery, setRecovery] = useState(initialLoaded.recovery);
  const [view, setView] = useState<AppView>('pivot');
  const initialBrands = initialLoaded.state.settings.brands || [];
  const [activeBrandId, setActiveBrandId] = useState<string>(initialLoaded.state.settings.activeBrandId || initialBrands[0]?.id || 'brand-default');
  const [activeReaderId, setActiveReaderId] = useState<string | null>(null);
  const [activeLevelId, setActiveLevelId] = useState<string | null>(null);
  const [roleSection, setRoleSection] = useState<'reader' | 'offer' | 'promise' | 'idea'>('reader');
  const [drilldownIds, setDrilldownIds] = useState<string[]>([]);
  const [storageStatus, setStorageStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [saveRevision, setSaveRevision] = useState(0);
  const [storageConflict, setStorageConflict] = useState(false);
  const [storageFailure, setStorageFailure] = useState<'quota' | 'unavailable' | 'recovery' | null>(null);
  const [backupDownloadFailed, setBackupDownloadFailed] = useState(false);
  const [messageFilters, setMessageFilters] = useState<MessageFilters>({ query: '', aspect: '', type: '', source: '', topic: '', sentiment: '' });
  const [pivotConfig, setPivotConfig] = useState<PivotConfig>(() => ({ ...DEFAULT_PIVOT, rows: [...DEFAULT_PIVOT.rows], columns: [...DEFAULT_PIVOT.columns], values: [...DEFAULT_PIVOT.values], groupBy: [...DEFAULT_PIVOT.groupBy], filters: { ...DEFAULT_PIVOT.filters } }));
  const [actionNotice, setActionNotice] = useState('');
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const storageConflictRef = useRef(false);

  const brands = workspace.settings.brands || [];
  const activeBrand = brands.find((brand) => brand.id === activeBrandId) || brands[0];
  const brandMatches = <T extends { brandId?: string }>(items: T[]) => items.filter((item) => item.brandId === activeBrand?.id || (!item.brandId && activeBrand?.id === 'brand-default'));
  const brandSources = useMemo(() => brandMatches(workspace.sources), [workspace.sources, activeBrand?.id]);
  const brandMessages = useMemo(() => brandMatches(workspace.messages), [workspace.messages, activeBrand?.id]);
  const brandReaders = useMemo(() => brandMatches(workspace.readers), [workspace.readers, activeBrand?.id]);
  const brandResearch = useMemo(() => brandMatches(workspace.productResearch || []), [workspace.productResearch, activeBrand?.id]);
  const researchState = useMemo<ResearchState>(() => {
    const source = workspace.research || emptyResearchState();
    const owns = <T extends { brandId?: string }>(items: T[]) => items.filter((item) => item.brandId === activeBrand?.id || (!item.brandId && activeBrand?.id === 'brand-default'));
    return {
      brandResearch: owns(source.brandResearch),
      competitors: owns(source.competitors),
      hooks: owns(source.hooks),
      reconcile: owns(source.reconcile),
      strategyDocs: owns(source.strategyDocs),
      concepts: owns(source.concepts),
    };
  }, [workspace.research, activeBrand?.id]);
  const scopedWorkspace = useMemo(() => ({ ...workspace, sources: brandSources, messages: brandMessages, readers: brandReaders }), [workspace, brandSources, brandMessages, brandReaders]);
  const currentReader = useMemo(() => brandReaders.find((reader) => reader.id === activeReaderId) || null, [brandReaders, activeReaderId]);
  const currentLevel = useMemo(() => currentReader?.levels.find((level) => level.id === activeLevelId) || null, [currentReader, activeLevelId]);
  const quoteMessages = useMemo(() => projectQuoteMessages(scopedWorkspace), [scopedWorkspace]);
  const evidenceLinkCount = useMemo(() => brandReaders.reduce((readerCount, reader) => readerCount + (reader.card.evidenceIds?.length || 0) + reader.levels.reduce((levelCount, level) => levelCount + (level.strategy.evidenceIds?.length || 0) + [...new Set([...Object.keys(level.strategy.quoteEvidenceByField || {}), ...Object.keys(level.strategy.sourceEvidenceByField || {}), ...Object.keys(level.strategy.evidenceByField || {})])].reduce((fieldCount, key) => { const mode = level.strategy.evidenceModeByField?.[key] || ((level.strategy.evidenceByField?.[key]?.length || level.strategy.sourceEvidenceByField?.[key]?.length) ? 'source' : 'quote'); return fieldCount + (mode === 'quote' ? new Set(level.strategy.quoteEvidenceByField?.[key] || []).size : new Set([...(level.strategy.evidenceByField?.[key] || []), ...(level.strategy.sourceEvidenceByField?.[key] || [])]).size); }, 0) + Object.values(level.evidenceByBelief || {}).reduce((beliefCount, ids) => beliefCount + ids.length, 0), 0), 0), [brandReaders]);
  const evidenceLinkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const add = (id: string) => counts.set(id, (counts.get(id) || 0) + 1);
    for (const reader of brandReaders) {
      (reader.card.evidenceIds || []).forEach(add);
      for (const level of reader.levels) { (level.strategy.evidenceIds || []).forEach(add); Object.values(level.evidenceByBelief || {}).flat().forEach(add); }
    }
    return counts;
  }, [brandReaders]);
  useEffect(() => {
    if (!activeBrand || activeBrand.id === activeBrandId) return;
    setActiveBrandId(activeBrand.id);
  }, [activeBrand, activeBrandId]);

  useEffect(() => {
    document.documentElement.lang = 'en';
    document.documentElement.dataset.theme = workspace.settings.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', workspace.settings.theme === 'dark' ? '#0b0c10' : '#f8fafc');
  }, [workspace.settings.theme]);

  useEffect(() => {
    if (saveRevision === 0) return;
    if (storageConflictRef.current) { setStorageStatus('error'); return; }
    setStorageStatus('saving');
    const timer = window.setTimeout(() => {
      const result = persistWorkspace(workspace, recovery);
      setStorageFailure(result.ok ? null : result.failure);
      setStorageStatus(result.ok ? 'saved' : 'error');
    }, 340);
    return () => window.clearTimeout(timer);
  }, [workspace, recovery, saveRevision]);

  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== null && event.key !== PRIMARY_STORAGE_KEY && event.key !== LEGACY_STORAGE_KEY) return;
      if (event.key !== null && event.newValue === event.oldValue) return;
      if (event.key !== null && event.newValue === JSON.stringify(workspaceRef.current)) return;
      storageConflictRef.current = true;
      setStorageConflict(true);
      setStorageStatus('error');
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    if (!actionNotice) return;
    const timer = window.setTimeout(() => setActionNotice(''), 6000);
    return () => window.clearTimeout(timer);
  }, [actionNotice]);

  function commit(update: (current: WorkspaceState) => WorkspaceState) {
    setWorkspace((current) => {
      return update(current);
    });
    setSaveRevision((revision) => revision + 1);
  }

  function setTheme(theme: 'dark' | 'light') {
    commit((current) => ({ ...current, settings: { ...current.settings, theme } }));
  }

  function openReader(id: string) {
    setActiveReaderId(id); setActiveLevelId(null); setView('reader-detail'); setDrilldownIds([]);
  }

  function openLevel(level: AwarenessLevel, nextView: 'role-one' | 'beliefs' | 'brief') {
    setActiveLevelId(level.id);
    if (nextView === 'role-one') setRoleSection('reader');
    setView(nextView);
  }

  function addReader(reader: Reader) {
    commit((current) => ({ ...current, readers: [...current.readers, { ...reader, brandId: activeBrandId }] }));
    setActiveReaderId(reader.id); setActiveLevelId(null); setView('reader-detail');
  }

  function renameReader(value: string) {
    const name = value.trim();
    if (!activeReaderId || !name) return;
    commit((current) => ({ ...current, readers: current.readers.map((reader) => reader.id === activeReaderId ? { ...reader, name, updatedAt: new Date().toISOString() } : reader) }));
  }

  function updateReaderProfile(field: 'description' | 'role' | 'outcome' | 'outcomeWhy', value: string) {
    if (!activeReaderId) return;
    commit((current) => ({ ...current, readers: current.readers.map((reader) => reader.id === activeReaderId ? { ...reader, [field]: value, updatedAt: new Date().toISOString() } : reader) }));
  }

  function updateReaderTags(value: string[]) {
    if (!activeReaderId) return;
    commit((current) => ({ ...current, readers: current.readers.map((reader) => reader.id === activeReaderId ? { ...reader, tags: value, updatedAt: new Date().toISOString() } : reader) }));
  }

  function deleteReader() {
    if (!activeReaderId) return;
    commit((current) => ({ ...current, readers: current.readers.filter((reader) => reader.id !== activeReaderId) }));
    setActiveReaderId(null); setActiveLevelId(null); setView('readers');
    setActionNotice('Reader and all of its levels deleted.');
  }

  function updateLevelName(levelId: string, name: string) {
    if (!activeReaderId || !name.trim()) return;
    commit((current) => ({ ...current, readers: current.readers.map((reader) => reader.id === activeReaderId ? { ...reader, updatedAt: new Date().toISOString(), levels: reader.levels.map((level) => level.id === levelId ? { ...level, name: name.trim() } : level) } : reader) }));
  }

  function deleteLevel(levelId: string) {
    if (!activeReaderId) return;
    commit((current) => ({ ...current, readers: current.readers.map((reader) => reader.id === activeReaderId ? { ...reader, updatedAt: new Date().toISOString(), levels: reader.levels.filter((level) => level.id !== levelId) } : reader) }));
    if (activeLevelId === levelId) setActiveLevelId(null);
    setView('reader-detail');
    setActionNotice('Awareness level and its data deleted.');
  }

  function addLevel(stage: AwarenessLevel['stage'], name: string) {
    if (!activeReaderId) return;
    const level = { ...emptyLevel(stage), name };
    commit((current) => ({ ...current, readers: current.readers.map((reader) => reader.id === activeReaderId ? { ...reader, levels: [...reader.levels, level], updatedAt: new Date().toISOString() } : reader) }));
    setActiveLevelId(level.id); setRoleSection('reader'); setView('role-one');
  }

  function updateLevel(levelId: string, updater: (level: AwarenessLevel) => AwarenessLevel) {
    if (!activeReaderId) return;
    commit((current) => ({ ...current, readers: current.readers.map((reader) => reader.id === activeReaderId ? { ...reader, updatedAt: new Date().toISOString(), levels: reader.levels.map((level) => level.id === levelId ? updater(level) : level) } : reader) }));
  }

  function updateStrategy(field: string, value: string) {
    if (!currentLevel) return;
    updateLevel(currentLevel.id, (level) => ({ ...level, strategy: { ...level.strategy, [field]: value } }));
  }

  function updateStrategyGroup(group: StrategyGroup, field: string, value: string) {
    if (!currentLevel) return;
    const readerAlias: Record<string, readonly [string, string]> = {
      desire: ['desire', 'desireUnfulfilled'], goal: ['goal', 'goalUnachieved'], failedby: ['failedBy', 'beenFailedBy'],
      value: ['values', 'matchesValues'], regrets: ['regrets', 'pastRegrets'], certain: ['beliefNeeded', 'needToBelieve'],
    };
    updateLevel(currentLevel.id, (level) => {
      const strategy = { ...level.strategy, [group]: { ...level.strategy[group], [field]: value } };
      if (group === 'originalReader' && readerAlias[field]) {
        const [core, brief] = readerAlias[field];
        strategy.oneReader = { ...level.strategy.oneReader, [core]: value, [brief]: value };
      }
      if ((group === 'onePromise' || group === 'originalPromise') && field === 'successMetric') {
        strategy.onePromise = { ...level.strategy.onePromise, metric: value, successMetric: value };
      }
      if (group === 'onePromise' && field === 'metric') {
        strategy.onePromise = { ...strategy.onePromise, successMetric: value };
        strategy.originalPromise = { ...level.strategy.originalPromise, successMetric: value };
      }
      if (group === 'originalBigIdea' && field === 'idea') strategy.oneBigIdea = { ...level.strategy.oneBigIdea, hook: value };
      if (group === 'oneBigIdea' && field === 'hook') strategy.originalBigIdea = { ...level.strategy.originalBigIdea, idea: value };
      return { ...level, strategy };
    });
  }

  function updateIdeaRows(collection: 'stories' | 'smashes' | 'candidates', rows: IdeaStory[] | IdeaSmash[] | IdeaCandidate[]) {
    if (!currentLevel) return;
    updateLevel(currentLevel.id, (level) => {
      const prefix = `originalBigIdea.${collection}.`;
      const keepDynamicKeys = (map: Record<string, string[]> | undefined) => Object.fromEntries(Object.entries(map || {}).filter(([key]) => !key.startsWith(prefix) || rows.some((row) => key.startsWith(`${prefix}${row.id}.`))));
      const evidenceByField = keepDynamicKeys(level.strategy.evidenceByField);
      const quoteEvidenceByField = keepDynamicKeys(level.strategy.quoteEvidenceByField);
      const sourceEvidenceByField = keepDynamicKeys(level.strategy.sourceEvidenceByField);
      const evidenceModeByField = Object.fromEntries(Object.entries(level.strategy.evidenceModeByField || {}).filter(([key]) => !key.startsWith(prefix) || rows.some((row) => key.startsWith(`${prefix}${row.id}.`))));
      const hypothesisByField = Object.fromEntries(Object.entries(level.strategy.hypothesisByField || {}).filter(([key]) => !key.startsWith(prefix) || rows.some((row) => key.startsWith(`${prefix}${row.id}.`))));
      return { ...level, strategy: { ...level.strategy, evidenceByField, quoteEvidenceByField, sourceEvidenceByField, evidenceModeByField, hypothesisByField, originalBigIdea: { ...level.strategy.originalBigIdea, [collection]: rows } } };
    });
  }

  function toggleStrategyEvidence(messageId: string) {
    if (!currentLevel) return;
    updateLevel(currentLevel.id, (level) => {
      const current = level.strategy.evidenceIds || [];
      const evidenceIds = current.includes(messageId) ? current.filter((id) => id !== messageId) : [...current, messageId];
      return { ...level, strategy: { ...level.strategy, evidenceIds } };
    });
  }

  function toggleStrategyFieldEvidence(fieldKey: string, mode: 'quote' | 'source', recordId: string) {
    if (!currentLevel) return;
    updateLevel(currentLevel.id, (level) => {
      const valid = mode === 'quote' ? workspace.messages.some((item) => item.id === recordId) : workspace.sources.some((item) => item.id === recordId);
      if (!valid) return level;
      const mapKey = mode === 'quote' ? 'quoteEvidenceByField' : 'sourceEvidenceByField';
      const map = level.strategy[mapKey] || {};
      const current = [...new Set(map[fieldKey] || [])];
      const next = current.includes(recordId) ? current.filter((id) => id !== recordId) : [...current, recordId];
      return { ...level, strategy: { ...level.strategy, evidenceModeByField: { ...(level.strategy.evidenceModeByField || {}), [fieldKey]: level.strategy.evidenceModeByField?.[fieldKey] || mode }, [mapKey]: { ...map, [fieldKey]: next } } };
    });
  }

  function setStrategyEvidenceMode(fieldKey: string, mode: 'quote' | 'source') {
    if (!currentLevel) return;
    updateLevel(currentLevel.id, (level) => ({ ...level, strategy: { ...level.strategy, evidenceModeByField: { ...(level.strategy.evidenceModeByField || {}), [fieldKey]: mode } } }));
  }

  function toggleStrategyHypothesis(fieldKey: string) {
    if (!currentLevel) return;
    updateLevel(currentLevel.id, (level) => ({ ...level, strategy: { ...(level.strategy), hypothesisByField: { ...(level.strategy.hypothesisByField || {}), [fieldKey]: !level.strategy.hypothesisByField?.[fieldKey] } } }));
  }

  function updateBelief(kind: 'drivers' | 'barriers', field: BeliefKey, value: string) {
    if (!currentLevel) return;
    updateLevel(currentLevel.id, (level) => ({ ...level, [kind]: { ...level[kind], [field]: value } }));
  }

  function toggleBeliefEvidence(kind: 'drivers' | 'barriers', field: BeliefKey, messageId: string) {
    if (!currentLevel) return;
    const key = `${kind}.${field}`;
    updateLevel(currentLevel.id, (level) => {
      const map = (level.evidenceByBelief || {}) as Record<string, string[]>;
      const selected = map[key] || [];
      const next = selected.includes(messageId) ? selected.filter((id) => id !== messageId) : [...selected, messageId];
      return { ...level, evidenceByBelief: { ...map, [key]: next } };
    });
  }

  function saveSource(source: SourceRecord, quotes: Message[]) {
    const storedSource: SourceRecord = { ...source, brandId: activeBrandId };
    const storedQuotes: Message[] = quotes.map(({ customerName: _customerName, source: _source, topic: _topic, sentiment: _sentiment, reviewDate: _reviewDate, ...quote }) => ({ ...quote, brandId: activeBrandId, sourceId: source.id, customerName: '', source: '', topic: '', reviewDate: source.reviewDate, dateAdded: source.dateAdded }));
    commit((current) => {
      const removedIds = current.messages.filter((message) => message.sourceId === source.id && !storedQuotes.some((quote) => quote.id === message.id)).map((message) => message.id);
      let next: WorkspaceState = {
        ...current,
        sources: current.sources.some((item) => item.id === source.id) ? current.sources.map((item) => item.id === source.id ? storedSource : item) : [storedSource, ...current.sources],
        messages: [...current.messages.filter((item) => item.sourceId !== source.id), ...storedQuotes],
      };
      for (const quoteId of removedIds) next = removeMessageEvidenceReferences(next, quoteId);
      return next;
    });
  }

  function deleteSource(id: string) {
    commit((current) => {
      const quoteIds = current.messages.filter((message) => message.sourceId === id).map((message) => message.id);
      let next: WorkspaceState = { ...current, sources: current.sources.filter((source) => source.id !== id), messages: current.messages.filter((message) => message.sourceId !== id) };
      for (const quoteId of quoteIds) next = removeMessageEvidenceReferences(next, quoteId);
      next = removeSourceEvidenceReferences(next, id);
      return next;
    });
    setActionNotice('Source record deleted.');
  }

  function updateProductResearch(records: TopicResearch[]) {
    commit((current) => ({
      ...current,
      productResearch: [
        ...(current.productResearch || []).filter((record) => !(record.brandId === activeBrandId || (!record.brandId && activeBrandId === 'brand-default'))),
        ...records.map((record) => ({ ...record, brandId: activeBrandId })),
      ],
    }));
  }

  function updateResearch(patch: Partial<ResearchState>) {
    commit((current) => {
      const base = current.research || emptyResearchState();
      const next = { ...base } as ResearchState;
      for (const [key, value] of Object.entries(patch)) {
        const items = (value as { brandId?: string }[]).map((item) => ({ ...item, brandId: activeBrandId }));
        const others = (base[key as keyof ResearchState] as { brandId?: string }[]).filter((item) => !(item.brandId === activeBrandId || (!item.brandId && activeBrandId === 'brand-default')));
        (next as unknown as Record<string, unknown>)[key] = [...others, ...items];
      }
      return { ...current, research: next };
    });
  }

  function acceptReconcileRow(item: ReconcileItem) {
    const result = acceptReconcileItem(item, makeId);
    const patch: Partial<ResearchState> = { reconcile: researchState.reconcile.map((row) => (row.id === item.id ? result.item : row)) };
    if (result.competitor) patch.competitors = [...researchState.competitors, result.competitor];
    if (result.hook) patch.hooks = [...researchState.hooks, result.hook];
    updateResearch(patch);
  }

  function setMessageMetricIds(ids: string[]) {
    commit((current) => ({ ...current, settings: { ...current.settings, messageMetricIds: ids, messageMetricOrder: ids } }));
  }

  function savePivotView(savedView: SavedPivotView) {
    const ownedView = { ...savedView, brandId: activeBrandId };
    commit((current) => ({ ...current, settings: { ...current.settings, savedPivotViews: [...(current.settings.savedPivotViews || []).filter((view) => view.id !== savedView.id), ownedView] } }));
  }

  function deletePivotView(id: string) {
    commit((current) => ({ ...current, settings: { ...current.settings, savedPivotViews: (current.settings.savedPivotViews || []).filter((view) => view.id !== id) } }));
  }

  function openMessagesFromPivot(ids: string[]) {
    setDrilldownIds(ids); setView('messages');
  }

  function clearDrilldown() { setDrilldownIds([]); }

  function resetWorkspace(recoveryCopyDownloaded = false) {
    if (recovery.raw && !recovery.stored && !recoveryCopyDownloaded) {
      setView('pivot');
      setActionNotice('Download the raw recovery snapshot before resetting; no data was deleted.');
      return;
    }
    try {
      localStorage.removeItem(PRIMARY_STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch { /* surfaced by the next persistence attempt */ }
    commit(() => emptyWorkspace());
    setActiveReaderId(null); setActiveLevelId(null); setDrilldownIds([]); setView('pivot');
    setActionNotice('Local workspace reset.');
  }

  function importBackup(raw: string): string | null {
    if (storageConflictRef.current) {
      return 'Resolve the workspace sync conflict before importing a backup.';
    }
    try {
      const imported = workspaceImport(raw);
      const importedWorkspace = imported;
      const orphanCount = findOrphanEvidence(importedWorkspace).length;
      commit(() => importedWorkspace);
      setActiveReaderId(null); setActiveLevelId(null); setDrilldownIds([]);
      return `Backup validated and imported. ${orphanCount ? `${orphanCount} orphan evidence references were preserved for review.` : 'Evidence links are intact.'}`;
    } catch (error) {
      if (error instanceof Error && error.message === 'This backup uses an unsupported schema version.') {
        return error.message;
      }
      return "This file isn't a valid Voiceflow backup.";
    }
  }

  function reloadLatestWorkspace() {
    const latest = loadWorkspace();
    storageConflictRef.current = false;
    setStorageConflict(false);
    setRecovery(latest.recovery);
    setWorkspace(latest.state);
    setSaveRevision(0);
    setActiveReaderId(null); setActiveLevelId(null); setDrilldownIds([]); setView('pivot');
    setStorageStatus('saved');
  }

  function keepCurrentWorkspace() {
    storageConflictRef.current = false;
    setStorageConflict(false);
    setSaveRevision((revision) => revision + 1);
  }

  function downloadCurrentWorkspace() {
    const downloaded = downloadWorkspaceBackup(workspace, 'unsaved');
    setBackupDownloadFailed(!downloaded);
  }

  function retrySave() {
    setSaveRevision((revision) => revision + 1);
  }

  function selectBrand(id: string) {
    if (!brands.some((brand) => brand.id === id)) return;
    setActiveBrandId(id); setActiveReaderId(null); setActiveLevelId(null); setDrilldownIds([]); setView('pivot');
    setPivotConfig((current) => ({ ...current, filters: {}, search: '', exploreTopic: '' }));
    commit((current) => ({ ...current, settings: { ...current.settings, activeBrandId: id } }));
  }
  function createBrand(name: string, logo?: string) {
    const now = new Date().toISOString();
    const brand: Brand = { id: makeId('brand'), name, logo, color: ['#6d63ff', '#18b6a4', '#f59e0b', '#ef6a8a'][brands.length % 4], createdAt: now, updatedAt: now };
    commit((current) => ({ ...current, settings: { ...current.settings, brands: [...(current.settings.brands || []), brand], activeBrandId: brand.id } }));
    setActiveBrandId(brand.id); setActiveReaderId(null); setActiveLevelId(null); setView('pivot');
  }

  function navigateView(target: AppView) {
    setView(target === 'messages' || target === 'pivot' || target === 'research' || target === 'brand-research' || target === 'competitors' || target === 'hooks' || target === 'reconcile' || target === 'strategy-decisions' || target === 'concepts' ? target : 'pivot');
  }

  function importCustomerVoiceSources(importedSources: SourceRecord[], importedQuotes: Message[]) {
    commit((current) => ({ ...current, sources: [...importedSources.map((source) => ({ ...source, brandId: activeBrandId })), ...current.sources], messages: [...importedQuotes.map((quote) => ({ ...quote, brandId: activeBrandId })), ...current.messages] }));
    setPivotConfig((current) => ({ ...current, filters: {}, search: '', exploreTopic: '' }));
    setActionNotice(`Imported ${importedSources.length} source records.`);
  }

  function addSampleMessages() {
    const samples = newSampleData();
    commit((current) => ({ ...current, sources: [...samples.sources.map((source) => ({ ...source, brandId: activeBrandId })), ...current.sources], messages: [...samples.quotes.map((quote) => ({ ...quote, brandId: activeBrandId })), ...current.messages] }));
  }

  const brandInsights = Object.fromEntries(brands.map((brand) => {
    const owns = (item: { brandId?: string }) => item.brandId === brand.id || (!item.brandId && brand.id === 'brand-default');
    const readers = workspace.readers.filter(owns);
    return [brand.id, { readers: readers.length, awareness: readers.reduce((total, reader) => total + reader.levels.length, 0), sources: workspace.sources.filter(owns).length, views: (workspace.settings.savedPivotViews || []).filter((view) => view.brandId === brand.id || (!view.brandId && brand.id === 'brand-default')).length }];
  }));

  const hasDuplicateReaderName = (name: string, excludeId?: string) => {
    const candidate = name.trim().toLocaleLowerCase();
    return Boolean(candidate) && brandReaders.some((reader) => reader.id !== excludeId && reader.name.trim().toLocaleLowerCase() === candidate);
  };
  const isDuplicateReaderName = (name: string) => hasDuplicateReaderName(name, currentReader?.id);

  let content: ReactNode;
  if (view === 'home') content = <HomeView brands={brands} activeBrandId={activeBrand?.id || ''} insights={brandInsights} onSelectBrand={selectBrand} onCreateBrand={createBrand} />;
  else if (view === 'messages') content = <MessagesView sources={brandSources} messages={quoteMessages} evidenceLinkCount={evidenceLinkCount} metricIds={workspace.settings.messageMetricOrder || workspace.settings.messageMetricIds || ['source-count', 'quote-count']} drilldownIds={drilldownIds} filters={messageFilters} onFiltersChange={setMessageFilters} onSaveSource={saveSource} onDeleteSource={deleteSource} onMetricIdsChange={setMessageMetricIds} onClearDrilldown={clearDrilldown} onPivot={() => setView('pivot')} onAddSamples={addSampleMessages} onImportSources={importCustomerVoiceSources} />;
  else if (view === 'research') content = <ProductResearchView messages={quoteMessages} records={brandResearch} onChange={updateProductResearch} storageStatus={storageStatus} />;
  else if (view === 'brand-research') content = <BrandResearchView record={researchState.brandResearch[0] || emptyBrandResearchRecord} onChange={(record) => updateResearch({ brandResearch: [record] })} />;
  else if (view === 'competitors') content = <CompetitorsView items={researchState.competitors} onChange={(items) => updateResearch({ competitors: items })} />;
  else if (view === 'hooks') content = <HooksView items={researchState.hooks} onChange={(items) => updateResearch({ hooks: items })} />;
  else if (view === 'reconcile') content = <ReconcileView items={researchState.reconcile} onChange={(items) => updateResearch({ reconcile: items })} onAccept={acceptReconcileRow} />;
  else if (view === 'strategy-decisions') content = <StrategyDecisionsView doc={researchState.strategyDocs[0] || emptyStrategyRecordValue} onChange={(doc) => updateResearch({ strategyDocs: [doc] })} />;
  else if (view === 'concepts') content = <ConceptsView items={researchState.concepts} topics={brandResearch} onChange={(items) => updateResearch({ concepts: items })} />;
  else if (view === 'readers') content = <ReadersView readers={brandReaders} onCreate={addReader} onOpen={openReader} onCheckDuplicateName={hasDuplicateReaderName} />;
  else if (view === 'reader-detail' && currentReader) content = <ReaderDetailView reader={currentReader} onRename={renameReader} onCheckDuplicateName={isDuplicateReaderName} onUpdateProfile={updateReaderProfile} onUpdateTags={updateReaderTags} onDeleteReader={deleteReader} onAddLevel={addLevel} onUpdateLevelName={updateLevelName} onDeleteLevel={deleteLevel} onOpenLevel={openLevel} onCompare={() => setView('compare')} />;
  else if (view === 'role-one' && currentReader && currentLevel) content = <RoleOneView reader={currentReader} level={currentLevel} messages={quoteMessages} sources={brandSources} section={roleSection} onSection={setRoleSection} onUpdate={updateStrategy} onUpdateGroup={updateStrategyGroup} onUpdateIdeaRows={updateIdeaRows} onToggleEvidence={toggleStrategyEvidence} onToggleFieldEvidence={toggleStrategyFieldEvidence} onSetEvidenceMode={setStrategyEvidenceMode} onToggleHypothesis={toggleStrategyHypothesis} onBack={() => setView('reader-detail')} onBeliefs={() => setView('beliefs')} />;
  else if (view === 'beliefs' && currentReader && currentLevel) content = <BeliefsView reader={currentReader} level={currentLevel} messages={quoteMessages} evidenceByBelief={(currentLevel.evidenceByBelief || {}) as Record<string, string[]>} onUpdateBelief={updateBelief} onToggleEvidence={toggleBeliefEvidence} onBack={() => setView('role-one')} onBrief={() => setView('brief')} />;
  else if (view === 'brief' && currentReader && currentLevel) content = <BriefView reader={currentReader} level={currentLevel} onBack={() => setView('reader-detail')} onEdit={() => { setRoleSection('reader'); setView('role-one'); }} />;
  else if (view === 'pivot') content = <PivotView messages={quoteMessages} sources={brandSources} evidenceLinkCounts={evidenceLinkCounts} config={pivotConfig} onConfigChange={setPivotConfig} savedViews={(workspace.settings.savedPivotViews || []).filter((savedView) => savedView.brandId === activeBrandId || (!savedView.brandId && activeBrandId === 'brand-default'))} onSaveView={savePivotView} onDeleteView={deletePivotView} onOpenMessages={openMessagesFromPivot} onAddMessage={() => setView('messages')} />;
  else if (view === 'compare') content = <CompareView readers={brandReaders} initialReaderId={activeReaderId} />;
  else if (view === 'settings') content = <SettingsView workspace={workspace} recovery={recovery} storageStatus={storageStatus} storageConflict={storageConflict} onImport={importBackup} onReset={resetWorkspace} />;
  else content = <ReadersView readers={brandReaders} onCreate={addReader} onOpen={openReader} onCheckDuplicateName={hasDuplicateReaderName} />;

  // A stale deep view should gracefully return to the Reader index rather than displaying a blank canvas.
  if (!content) content = <ReadersView readers={brandReaders} onCreate={addReader} onOpen={openReader} onCheckDuplicateName={hasDuplicateReaderName} />;

  return <WorkspaceErrorBoundary onExport={() => downloadWorkspaceBackup(workspace, 'error-recovery')}>
    <Suspense fallback={<div className="workspace-loading" role="status">Loading workspace…</div>}>
    <Shell
      view={view}
      theme={workspace.settings.theme}
      brands={brands}
      activeBrandId={activeBrand?.id || ''}
      onSelectBrand={selectBrand}
      storageStatus={storageStatus}
      storageWarning={Boolean(recovery.message || storageConflict || storageStatus === 'error')}
      onView={navigateView}
      onTheme={setTheme}
    >
      <Suspense fallback={<div className="page-loading" role="status">Loading view…</div>}>
        {actionNotice && <div className="notice info action-notice" role="status" aria-live="polite"><span>✓</span><div>{actionNotice}</div></div>}
        {storageConflict && <div className="notice warning storage-alert" role="alert"><span>!</span><div><strong>This workspace changed in another tab.</strong><p>Your edits will not overwrite newer data until you choose an action.</p><div className="page-actions"><button className="btn btn-small" onClick={reloadLatestWorkspace}>Reload latest</button><button className="btn btn-small btn-danger" onClick={keepCurrentWorkspace}>Keep mine and overwrite</button></div></div></div>}
        {storageStatus === 'error' && !storageConflict && <div className="notice error storage-alert" role="alert"><span>!</span><div><strong>{storageFailure === 'quota' ? 'This change is too large for browser storage, so it was refused.' : 'LocalStorage could not save your changes.'}</strong><p>{storageFailure === 'quota' ? 'Nothing was written. Remove an ad thumbnail, or export a backup and clear space, then edit again.' : 'Editing remains available, but these changes are not confirmed as saved.'}</p>{backupDownloadFailed && <p>The download could not start; check your browser permissions.</p>}<div className="page-actions"><button className="btn btn-small" onClick={downloadCurrentWorkspace}>Download backup now</button><button className="btn btn-small" onClick={retrySave}>Retry</button></div></div></div>}
        {recovery.message && <div className="notice warning recovery-notice"><span>!</span><div>{recovery.message} {recovery.raw && <button className="link-button" onClick={() => { const downloaded = downloadRecoverySnapshot(recovery); setBackupDownloadFailed(!downloaded); }}>Download recovery snapshot</button>}</div></div>}
        {content}
      </Suspense>
    </Shell>
    </Suspense>
  </WorkspaceErrorBoundary>;
}
