import {
  ORIGINAL_IDEA_KEYS,
  ORIGINAL_OFFER_KEYS,
  ORIGINAL_PROMISE_KEYS,
  ORIGINAL_READER_KEYS,
  ROLE_ONE_IDEA_KEYS,
  ROLE_ONE_PROMISE_KEYS,
  ROLE_ONE_READER_KEYS,
} from './roleOneTemplates';
import { migrateClassification } from './constants';
import { normalizeProductResearch } from './productResearch';
import { emptyResearchState, normalizeResearch } from './research';
import type { AwarenessLevel, AwarenessStage, BeliefMatrix, IdeaCandidate, IdeaSmash, IdeaStory, Message, Reader, RecordLike, RecoveryInfo, SourceRecord, Strategy, WorkspaceState, Brand } from './types';

export const PRIMARY_STORAGE_KEY = 'marketing_workspace_v1';
export const LEGACY_STORAGE_KEY = 'voice-workspace.v1';
export const RECOVERY_STORAGE_KEY = `${PRIMARY_STORAGE_KEY}.recovery`;
export const LEGACY_RECOVERY_STORAGE_KEY = `${LEGACY_STORAGE_KEY}.recovery`;

const DEFAULT_BRAND_ID = 'brand-default';
const DEFAULT_BRAND: Brand = { id: DEFAULT_BRAND_ID, name: 'Default brand', color: '#6d63ff', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };

const STAGES: AwarenessStage[] = ['unaware', 'problem-aware', 'solution-aware', 'product-aware', 'most-aware'];
const BELIEF_KEYS = ['problem', 'self', 'world', 'future'] as const;

export interface LoadedWorkspace {
  state: WorkspaceState;
  recovery: RecoveryInfo;
}

export function makeId(prefix = ''): string {
  const value = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}-${value}` : value;
}

function record(value: unknown): RecordLike {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordLike : {};
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function textFields(source: unknown, keys: readonly string[]): Record<string, string> {
  const input = record(source);
  return Object.fromEntries(keys.map((key) => [key, text(input[key])])) as Record<string, string>;
}

export function emptyBeliefs(): BeliefMatrix {
  return { problem: '', self: '', world: '', future: '' };
}

export function normalizeBeliefs(value: unknown): BeliefMatrix {
  if (typeof value === 'string') return { ...emptyBeliefs(), problem: value };
  const source = record(value);
  return { ...source, ...Object.fromEntries(BELIEF_KEYS.map((key) => [key, text(source[key])])) } as BeliefMatrix;
}

export function emptyStrategy(): Strategy {
  const blank = (keys: readonly string[]) => Object.fromEntries(keys.map((key) => [key, ''])) as Record<string, string>;
  return {
    id: makeId('strategy'),
    audience: '', problem: '', offer: '', promise: '', bigIdea: '', messageToMatch: '', newStage: '',
    oneReader: { ...blank(ROLE_ONE_READER_KEYS), desire: '', goal: '', failedBy: '', values: '', regrets: '', beliefNeeded: '' },
    oneOffer: { name: '', mechanism: '', terms: '' },
    onePromise: { ...blank(ROLE_ONE_PROMISE_KEYS), metric: '', consequence: '', timePeriod: '' },
    oneBigIdea: { ...blank(ROLE_ONE_IDEA_KEYS), hook: '', feature1: '', feature2: '', other: '' },
    originalReader: blank(ORIGINAL_READER_KEYS),
    originalOffer: blank(ORIGINAL_OFFER_KEYS),
    originalPromise: blank(ORIGINAL_PROMISE_KEYS),
    originalBigIdea: {
      ...blank(ORIGINAL_IDEA_KEYS),
      stories: [] as IdeaStory[], smashes: [] as IdeaSmash[], candidates: [] as IdeaCandidate[],
    },
    evidenceIds: [],
  };
}

export function emptyLevel(stage: AwarenessStage): AwarenessLevel {
  const now = new Date().toISOString();
  return { id: makeId('level'), stage, name: '', createdAt: now, strategy: emptyStrategy(), barriers: emptyBeliefs(), drivers: emptyBeliefs() };
}

export function emptyReader(name = ''): Reader {
  const now = new Date().toISOString();
  return {
    id: makeId('reader'), name, description: '', tags: [], role: '', outcome: '', outcomeWhy: '',
    card: { problem: '', context: '', currentWorkaround: '', success: '', mustHave: '', constraints: '', trigger: '', barriers: emptyBeliefs(), drivers: emptyBeliefs(), alternatives: [], evidenceIds: [] },
    levels: [], createdAt: now, updatedAt: now, status: 'draft',
  };
}

export function emptyWorkspace(): WorkspaceState {
  return { version: 2, settings: { theme: 'dark', brands: [{ ...DEFAULT_BRAND }], activeBrandId: DEFAULT_BRAND_ID, messageMetricIds: ['source-count', 'quote-count'], messageMetricOrder: ['source-count', 'quote-count'] }, sources: [], messages: [], readers: [], productResearch: [], research: emptyResearchState() };
}

export function textFingerprint(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function normalizeSource(value: unknown, index: number): SourceRecord {
  const source = record(value);
  const originalText = text(source.originalText, text(source.text, text(source.sourceText)));
  const classification = migrateClassification(text(source.aspect), text(source.type, text(source.kind)));
  return {
    ...source,
    id: text(source.id, makeId(`source-${index + 1}`)),
    vocId: text(source.vocId) || undefined,
    originalText,
    customerName: text(source.customerName),
    source: text(source.source),
    url: text(source.url) || undefined,
    topic: text(source.topic),
    sentiment: text(source.sentiment) || undefined,
    aspect: classification.reviewRequired && !classification.aspect ? text(source.aspect) : classification.aspect,
    type: classification.type,
    ...(classification.legacyAspect ? { legacyAspect: classification.legacyAspect } : {}),
    ...(classification.legacyType ? { legacyType: classification.legacyType } : {}),
    ...(classification.reviewRequired ? { taxonomyReviewRequired: true } : {}),
    reviewDate: text(source.reviewDate, text(source.sourceDate, text(source.dateReviewed))),
    dateAdded: text(source.dateAdded, text(source.dateCreated, text(source.date, new Date().toISOString().slice(0, 10)))),
  } as SourceRecord;
}

function normalizeMessage(value: unknown, index: number, fallbackSourceId = ''): Message {
  const source = record(value);
  const legacyType = text(source.type, text(source.kind));
  const legacyDate = text(source.dateCreated, text(source.date));
  const classification = migrateClassification(text(source.aspect), legacyType);
  return {
    ...source,
    id: text(source.id, makeId(`message-${index + 1}`)),
    vocId: text(source.vocId) || undefined,
    sourceId: text(source.sourceId, fallbackSourceId),
    text: text(source.text),
    customerName: text(source.customerName),
    source: text(source.source),
    aspect: classification.reviewRequired && !classification.aspect ? text(source.aspect) : classification.aspect,
    type: classification.type,
    ...(classification.legacyAspect ? { legacyAspect: classification.legacyAspect } : {}),
    ...(classification.legacyType ? { legacyType: classification.legacyType } : {}),
    ...(classification.reviewRequired ? { taxonomyReviewRequired: true } : {}),
    topic: text(source.topic),
    dateCreated: legacyDate,
    dateAdded: text(source.dateAdded, legacyDate || new Date().toISOString().slice(0, 10)),
    reviewDate: text(source.reviewDate, text(source.sourceDate)),
    startOffset: typeof source.startOffset === 'number' ? source.startOffset : null,
    endOffset: typeof source.endOffset === 'number' ? source.endOffset : null,
    anchorFingerprint: text(source.anchorFingerprint),
    anchorStatus: source.anchorStatus === 'anchored' || source.anchorStatus === 'needs-review' || source.anchorStatus === 'unanchored' ? source.anchorStatus : 'unanchored',
  } as Message;
}

function normalizeIdeaStory(value: unknown, index: number): IdeaStory {
  const source = record(value);
  const validFormat = source.format === 'lie' || source.format === 'turnout';
  return { ...source, id: text(source.id, makeId(`story-${index + 1}`)), ...(validFormat ? {} : { legacyFormat: source.format }), format: validFormat ? source.format as IdeaStory['format'] : 'turnout', thought: text(source.thought), truth: text(source.truth) } as IdeaStory;
}

function normalizeIdeaSmash(value: unknown, index: number): IdeaSmash {
  const source = record(value);
  return { ...source, id: text(source.id, makeId(`smash-${index + 1}`)), desire: text(source.desire), belief: text(source.belief), hear: text(source.hear) } as IdeaSmash;
}

function normalizeIdeaCandidate(value: unknown, index: number): IdeaCandidate {
  const source = record(value);
  return { ...source, id: text(source.id, makeId(`candidate-${index + 1}`)), title: text(source.title), unexpected: source.unexpected === true, different: source.different === true, picksFight: source.picksFight === true, pushesFurther: source.pushesFurther === true, setsUpYes: source.setsUpYes === true } as IdeaCandidate;
}

function normalizeStrategy(value: unknown): Strategy {
  const source = record(value);
  const oneReaderSource = record(source.oneReader);
  const oneOfferSource = record(source.oneOffer);
  const onePromiseSource = record(source.onePromise);
  const oneBigIdeaSource = record(source.oneBigIdea);
  const originalReaderSource = record(source.originalReader);
  const originalOfferSource = record(source.originalOffer);
  const originalPromiseSource = record(source.originalPromise);
  const originalBigIdeaSource = record(source.originalBigIdea);
  const oneReaderCoreKeys = ['desire', 'goal', 'failedBy', 'values', 'regrets', 'beliefNeeded'];
  const oneReader = { ...textFields(oneReaderSource, [...ROLE_ONE_READER_KEYS, ...oneReaderCoreKeys]), ...oneReaderSource, ...textFields(oneReaderSource, oneReaderCoreKeys) } as Record<string, string>;
  const oneOffer = { name: '', mechanism: '', terms: '', ...textFields(oneOfferSource, ['name', 'mechanism', 'terms']), ...oneOfferSource } as Record<string, string>;
  const onePromise = { ...textFields(onePromiseSource, [...ROLE_ONE_PROMISE_KEYS, 'metric']), ...onePromiseSource, metric: text(onePromiseSource.metric) } as Record<string, string>;
  const oneBigIdea = { ...textFields(oneBigIdeaSource, [...ROLE_ONE_IDEA_KEYS, 'hook']), ...oneBigIdeaSource, hook: text(oneBigIdeaSource.hook) } as Record<string, string>;
  const originalReader = { ...textFields(originalReaderSource, ORIGINAL_READER_KEYS), ...originalReaderSource } as Record<string, string>;
  const originalOffer = { ...textFields(originalOfferSource, ORIGINAL_OFFER_KEYS), ...originalOfferSource } as Record<string, string>;
  const originalPromise = { ...textFields(originalPromiseSource, ORIGINAL_PROMISE_KEYS), ...originalPromiseSource } as Record<string, string>;
  const evidenceByFieldSource = record(source.evidenceByField);
  const evidenceByField = Object.fromEntries(Object.entries(evidenceByFieldSource).map(([key, ids]) => [key, Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === 'string'))] : []]));
  const normalizeEvidenceMap = (value: unknown) => Object.fromEntries(Object.entries(record(value)).map(([key, ids]) => [key, Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === 'string'))] : []]));
  const quoteEvidenceByField = normalizeEvidenceMap(source.quoteEvidenceByField);
  // Legacy field Evidence was Source-based. Preserve it and expose it as the new Source-mode selection.
  const legacySourceEvidence = normalizeEvidenceMap(source.evidenceByField);
  const explicitSourceEvidence = normalizeEvidenceMap(source.sourceEvidenceByField);
  // Union legacy and explicit Source selections so an additive export can never
  // overwrite or silently discard links created by an older build.
  const sourceEvidenceByField = Object.fromEntries([...new Set([...Object.keys(legacySourceEvidence), ...Object.keys(explicitSourceEvidence)])].map((key) => [key, [...new Set([...(legacySourceEvidence[key] || []), ...(explicitSourceEvidence[key] || [])])]]));
  const evidenceModeSource = record(source.evidenceModeByField);
  const evidenceKeys = [...new Set([...Object.keys(legacySourceEvidence), ...Object.keys(explicitSourceEvidence), ...Object.keys(quoteEvidenceByField)])];
  const evidenceModeByField = Object.fromEntries(evidenceKeys.map((key) => {
    const mode = evidenceModeSource[key];
    return [key, mode === 'quote' || mode === 'source' ? mode : ((legacySourceEvidence[key]?.length || explicitSourceEvidence[key]?.length) ? 'source' : 'quote')];
  })) as Record<string, 'quote' | 'source'>;
  const hypothesisSource = record(source.hypothesisByField);
  const hypothesisByField = Object.fromEntries(Object.entries(hypothesisSource).filter(([key, value]) => evidenceKeys.includes(key) && typeof value === 'boolean')) as Record<string, boolean>;
  const originalBigIdea = {
    ...textFields(originalBigIdeaSource, ORIGINAL_IDEA_KEYS),
    ...originalBigIdeaSource,
    stories: Array.isArray(originalBigIdeaSource.stories) ? originalBigIdeaSource.stories.map(normalizeIdeaStory) : [],
    smashes: Array.isArray(originalBigIdeaSource.smashes) ? originalBigIdeaSource.smashes.map(normalizeIdeaSmash) : [],
    candidates: Array.isArray(originalBigIdeaSource.candidates) ? originalBigIdeaSource.candidates.map(normalizeIdeaCandidate) : [],
  } as Strategy['originalBigIdea'];

  // Older builds stored brief-ready values in the original detailed Role of One groups.
  const bridge: [string, string][] = [
    ['desire', 'desireUnfulfilled'], ['goal', 'goalUnachieved'], ['failedby', 'beenFailedBy'],
    ['value', 'matchesValues'], ['regrets', 'pastRegrets'], ['certain', 'needToBelieve'],
  ];
  bridge.forEach(([legacy, current]) => {
    if (!oneReader[current] && originalReader[legacy]) oneReader[current] = originalReader[legacy];
    if (!originalReader[legacy] && oneReader[current]) originalReader[legacy] = oneReader[current];
  });
  const readerCoreBridge: [string, string, string][] = [
    ['desire', 'desireUnfulfilled', 'desire'], ['goal', 'goalUnachieved', 'goal'], ['failedBy', 'beenFailedBy', 'failedby'],
    ['values', 'matchesValues', 'value'], ['regrets', 'pastRegrets', 'regrets'], ['beliefNeeded', 'needToBelieve', 'certain'],
  ];
  readerCoreBridge.forEach(([core, brief, legacy]) => {
    const mapped = oneReader[core] || oneReader[brief] || originalReader[legacy];
    if (mapped) { oneReader[core] = mapped; oneReader[brief] = mapped; originalReader[legacy] = mapped; }
  });
  const metric = onePromise.metric || onePromise.successMetric || originalPromise.successMetric;
  if (metric) { onePromise.metric = metric; onePromise.successMetric = metric; originalPromise.successMetric = metric; }
  const hook = oneBigIdea.hook || oneBigIdea.idea || originalBigIdea.idea || text(source.bigIdea);
  if (hook) { oneBigIdea.hook = hook; if (!originalBigIdea.idea) originalBigIdea.idea = hook; }
  ['feature1', 'feature2', 'other'].forEach((key) => {
    const current = oneBigIdea[key];
    const legacy = originalBigIdea[key];
    if (!current && typeof legacy === 'string') oneBigIdea[key] = legacy;
    if (!legacy && typeof current === 'string') originalBigIdea[key] = current;
  });
  ['successMetric', 'consequence', 'timePeriod'].forEach((key) => {
    const current = onePromise[key];
    const legacy = originalPromise[key];
    if (!current && typeof legacy === 'string') onePromise[key] = legacy;
    if (!legacy && typeof current === 'string') originalPromise[key] = current;
  });

  return {
    ...source,
    id: text(source.id, makeId('strategy')),
    audience: text(source.audience), problem: text(source.problem), offer: text(source.offer),
    promise: text(source.promise), bigIdea: text(source.bigIdea),
    messageToMatch: text(source.messageToMatch), newStage: text(source.newStage),
    oneReader, oneOffer, onePromise, oneBigIdea,
    originalReader, originalOffer, originalPromise, originalBigIdea,
    evidenceIds: Array.isArray(source.evidenceIds) ? source.evidenceIds.filter((id): id is string => typeof id === 'string') : [],
    evidenceByField,
    quoteEvidenceByField, sourceEvidenceByField, evidenceModeByField, hypothesisByField,
  } as Strategy;
}

function normalizeLevel(value: unknown, index: number): AwarenessLevel {
  const source = record(value);
  const knownStage = STAGES.includes(source.stage as AwarenessStage);
  const stage = knownStage ? source.stage as AwarenessStage : 'problem-aware';
  const evidenceSource = record(source.evidenceByBelief);
  return {
    ...source,
    id: text(source.id, makeId(`level-${index + 1}`)),
    ...(!knownStage && source.stage !== undefined ? { legacyStage: source.stage } : {}),
    stage,
    name: text(source.name),
    createdAt: text(source.createdAt, new Date().toISOString()),
    strategy: normalizeStrategy(source.strategy),
    barriers: normalizeBeliefs(source.barriers),
    drivers: normalizeBeliefs(source.drivers),
    evidenceByBelief: Object.fromEntries(Object.entries(evidenceSource).map(([key, value]) => [key, Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []])),
  } as AwarenessLevel;
}

function normalizeReader(value: unknown, index: number): Reader {
  const source = record(value);
  const card = record(source.card);
  return {
    ...source,
    id: text(source.id, makeId(`reader-${index + 1}`)),
    name: text(source.name),
    description: text(source.description),
    tags: Array.isArray(source.tags) ? source.tags.filter((item): item is string => typeof item === 'string') : [],
    role: text(source.role), outcome: text(source.outcome), outcomeWhy: text(source.outcomeWhy),
    card: {
      ...card,
      barriers: normalizeBeliefs(card.barriers), drivers: normalizeBeliefs(card.drivers),
      alternatives: Array.isArray(card.alternatives) ? card.alternatives.filter((row) => row && typeof row === 'object') as Record<string, string>[] : [],
      evidenceIds: Array.isArray(card.evidenceIds) ? card.evidenceIds.filter((id): id is string => typeof id === 'string') : [],
    },
    levels: Array.isArray(source.levels) ? source.levels.map(normalizeLevel) : [],
    createdAt: text(source.createdAt, new Date().toISOString()),
    updatedAt: text(source.updatedAt, new Date().toISOString()),
    status: text(source.status, 'draft'),
  } as Reader;
}

export function normalizeWorkspace(value: unknown): WorkspaceState {
  const source = record(value);
  if (typeof source.version === 'number' && source.version > 2) throw new Error('This workspace uses an unsupported schema version.');
  if (source.messages !== undefined && !Array.isArray(source.messages)) throw new Error('The workspace messages field must be an array.');
  if (source.sources !== undefined && !Array.isArray(source.sources)) throw new Error('The workspace sources field must be an array.');
  if (source.readers !== undefined && !Array.isArray(source.readers)) throw new Error('The workspace Readers field must be an array.');
  const settings = record(source.settings);
  const sourceById = new Map<string, SourceRecord>();
  (Array.isArray(source.sources) ? source.sources : []).forEach((item, index) => {
    const normalized = normalizeSource(item, index);
    sourceById.set(normalized.id, normalized);
  });
  const legacyShape = source.version !== 2 || !Array.isArray(source.sources);
  const messages = (Array.isArray(source.messages) ? source.messages : []).map((item, index) => {
    const raw = record(item);
    const id = text(raw.id, `message-${index + 1}`);
    const sourceId = text(raw.sourceId, `source-${id}`);
    const quoteText = text(raw.text);
    if (!sourceById.has(sourceId)) {
      sourceById.set(sourceId, normalizeSource({
        id: sourceId,
        originalText: text(raw.originalText, text(raw.sourceText, quoteText)),
        customerName: raw.customerName,
        source: raw.source ?? raw.url,
        topic: raw.topic,
        sentiment: raw.sentiment,
        reviewDate: raw.reviewDate ?? raw.sourceDate,
        dateAdded: raw.dateAdded ?? raw.dateCreated ?? raw.date,
      }, index));
    }
    const normalized = normalizeMessage({ ...raw, sourceId }, index, sourceId);
    const sourceRecord = sourceById.get(sourceId)!;
    const startOffset = typeof raw.startOffset === 'number' ? raw.startOffset : legacyShape ? 0 : null;
    const endOffset = typeof raw.endOffset === 'number' ? raw.endOffset : legacyShape ? quoteText.length : null;
    const inBounds = startOffset !== null && endOffset !== null && startOffset >= 0 && endOffset >= startOffset && endOffset <= sourceRecord.originalText.length;
    const matches = inBounds && sourceRecord.originalText.slice(startOffset!, endOffset!) === quoteText;
    const fingerprint = text(raw.anchorFingerprint, textFingerprint(sourceRecord.originalText));
    const unchanged = fingerprint === textFingerprint(sourceRecord.originalText);
    const anchorStatus = matches && unchanged ? 'anchored' : (startOffset !== null || endOffset !== null ? 'needs-review' : 'unanchored');
    return { ...normalized, startOffset: inBounds ? startOffset : null, endOffset: inBounds ? endOffset : null, anchorFingerprint: fingerprint, anchorStatus };
  });
  const brands = (Array.isArray(settings.brands) ? settings.brands : []).filter((brand): brand is Brand => Boolean(brand && typeof brand === 'object' && typeof (brand as RecordLike).id === 'string' && typeof (brand as RecordLike).name === 'string')).map((brand) => ({ ...DEFAULT_BRAND, ...brand }));
  if (!brands.length) brands.push({ ...DEFAULT_BRAND });
  const activeBrandId = typeof settings.activeBrandId === 'string' && brands.some((brand) => brand.id === settings.activeBrandId) ? settings.activeBrandId : brands[0].id;
  const brandKey = (value: unknown) => text(value).trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const canonicalBrandId = (value: unknown) => {
    const raw = text(value).trim();
    if (!raw) return undefined;
    const normalized = brandKey(raw);
    return brands.find((brand) => brand.id === raw || brand.name === raw || brandKey(brand.id) === normalized || brandKey(brand.name) === normalized)?.id;
  };
  const ownedSources = [...sourceById.values()].map((item) => ({ ...item, brandId: canonicalBrandId(item.brandId) || activeBrandId }));
  const ownedSourceIds = new Map(ownedSources.map((item) => [item.id, item]));
  const ownedMessages = messages.map((item) => ({ ...item, brandId: canonicalBrandId(item.brandId) || ownedSourceIds.get(item.sourceId)?.brandId || activeBrandId }));
  return {
    ...source,
    version: 2,
    settings: {
      ...settings,
      theme: settings.theme === 'light' ? 'light' : 'dark',
      messageMetricIds: Array.isArray(settings.messageMetricIds) ? settings.messageMetricIds.filter((id): id is string => typeof id === 'string') : ['source-count', 'quote-count'],
      messageMetricOrder: Array.isArray(settings.messageMetricOrder) ? settings.messageMetricOrder.filter((id): id is string => typeof id === 'string') : ['source-count', 'quote-count'],
      savedPivotViews: Array.isArray(settings.savedPivotViews) ? settings.savedPivotViews.filter((view) => view && typeof view === 'object') as WorkspaceState['settings']['savedPivotViews'] : [],
      brands,
      activeBrandId,
    },
    sources: ownedSources,
    messages: ownedMessages,
    readers: (Array.isArray(source.readers) ? source.readers : []).map(normalizeReader).map((reader) => ({ ...reader, brandId: reader.brandId || activeBrandId })),
    productResearch: normalizeProductResearch(source.productResearch, makeId).map((record) => ({ ...record, brandId: canonicalBrandId(record.brandId) || activeBrandId })),
    research: (() => {
      const normalized = normalizeResearch(source.research, makeId);
      const own = <T extends { brandId?: string }>(items: T[]) => items.map((item) => ({ ...item, brandId: canonicalBrandId(item.brandId) || activeBrandId }));
      return {
        brandResearch: own(normalized.brandResearch),
        competitors: own(normalized.competitors),
        hooks: own(normalized.hooks),
        reconcile: own(normalized.reconcile),
        strategyDocs: own(normalized.strategyDocs),
        concepts: own(normalized.concepts),
      };
    })(),
  } as WorkspaceState;
}

export function projectQuoteMessages(workspace: WorkspaceState): Message[] {
  const sources = new Map(workspace.sources.map((source) => [source.id, source]));
  return workspace.messages.map((message) => {
    const source = sources.get(message.sourceId);
    return {
      ...message,
      vocId: message.vocId || source?.vocId || undefined,
      customerName: source?.customerName ?? message.customerName,
      source: source?.source ?? message.source,
      topic: source?.topic ?? message.topic,
      sentiment: source?.sentiment ?? message.sentiment,
      reviewDate: source?.reviewDate ?? message.reviewDate,
      dateAdded: source?.dateAdded ?? message.dateAdded,
    };
  });
}

function parseWorkspace(raw: string): WorkspaceState {
  let payload: unknown;
  try { payload = JSON.parse(raw) as unknown; }
  catch { throw new Error("This file isn't a valid Voiceflow backup."); }
  const envelope = record(payload);
  const candidate = envelope.workspace && typeof envelope.workspace === 'object' ? envelope.workspace : envelope;
  return normalizeWorkspace(candidate);
}

const RECOVERY_SNAPSHOT_PREFIX = `${PRIMARY_STORAGE_KEY}.recovery.`;
const MAX_RECOVERY_SNAPSHOTS = 3;

function recoverySnapshotKeys(): string[] {
  const keys: string[] = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(RECOVERY_SNAPSHOT_PREFIX)) keys.push(key);
  }
  return keys.sort();
}

export function saveRawRecovery(raw: string): boolean {
  const suffix = `${Date.now().toString().padStart(13, '0')}-${Math.random().toString(36).slice(2, 8)}`;
  const key = `${RECOVERY_SNAPSHOT_PREFIX}${suffix}`;
  try {
    localStorage.setItem(key, raw);
  } catch {
    let oldest: string | undefined;
    try { oldest = recoverySnapshotKeys()[0]; } catch { return false; }
    if (!oldest) return false;
    try {
      localStorage.removeItem(oldest);
      localStorage.setItem(key, raw);
    } catch { return false; }
  }
  try {
    const snapshots = recoverySnapshotKeys();
    for (const oldKey of snapshots.slice(0, Math.max(0, snapshots.length - MAX_RECOVERY_SNAPSHOTS))) {
      try { localStorage.removeItem(oldKey); } catch { /* preserving the newest raw snapshot takes priority */ }
    }
    return localStorage.getItem(key) === raw;
  } catch {
    try { return localStorage.getItem(key) === raw; } catch { return false; }
  }
}

function latestRecoverySnapshot(): { raw: string; key: string } | null {
  try {
    const timestampedKeys = recoverySnapshotKeys();
    const timestampedKey = timestampedKeys[timestampedKeys.length - 1];
    if (timestampedKey) {
      const raw = localStorage.getItem(timestampedKey);
      if (raw) return { raw, key: timestampedKey };
    }
    const canonicalRaw = localStorage.getItem(RECOVERY_STORAGE_KEY);
    if (canonicalRaw) return { raw: canonicalRaw, key: RECOVERY_STORAGE_KEY };
    const legacyRaw = localStorage.getItem(LEGACY_RECOVERY_STORAGE_KEY);
    if (legacyRaw) return { raw: legacyRaw, key: LEGACY_RECOVERY_STORAGE_KEY };
  } catch { /* caller reports LocalStorage availability */ }
  return null;
}

export function loadWorkspace(): LoadedWorkspace {
  let recovery: RecoveryInfo = { raw: null, stored: false, sourceKey: null, message: null };
  try {
    const canonicalRaw = localStorage.getItem(PRIMARY_STORAGE_KEY);
    if (canonicalRaw) {
      try { return { state: parseWorkspace(canonicalRaw), recovery }; }
      catch {
        recovery = { raw: canonicalRaw, stored: saveRawRecovery(canonicalRaw), sourceKey: PRIMARY_STORAGE_KEY, message: 'The current workspace could not be read. A raw recovery copy has been preserved where storage allows.' };
      }
    }
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      try { return { state: parseWorkspace(legacyRaw), recovery }; }
      catch {
        recovery = { raw: legacyRaw, stored: saveRawRecovery(legacyRaw), sourceKey: LEGACY_STORAGE_KEY, message: 'The legacy workspace could not be read. A raw recovery copy has been preserved where storage allows.' };
      }
    }
    const priorRecovery = latestRecoverySnapshot();
    if (priorRecovery && !recovery.raw) {
      recovery = { raw: priorRecovery.raw, stored: true, sourceKey: priorRecovery.key, message: 'A recovery snapshot is available in this browser.' };
    }
  } catch {
    recovery = { raw: null, stored: false, sourceKey: null, message: 'LocalStorage is unavailable in this browser context.' };
  }
  return { state: emptyWorkspace(), recovery };
}

export type PersistFailure = 'quota' | 'unavailable' | 'recovery' | null;

export interface PersistResult {
  ok: boolean;
  failure: PersistFailure;
}

/** Browser storage refusing a write because the origin is full. */
export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; message?: unknown };
  if (candidate.name === 'QuotaExceededError' || candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED') return true;
  return typeof candidate.message === 'string' && /quota/i.test(candidate.message);
}

/**
 * Writes the workspace, and says why a write failed instead of dropping data quietly.
 * A quota failure means nothing was written, so the caller can refuse the change.
 */
export function persistWorkspace(state: WorkspaceState, recovery: RecoveryInfo): PersistResult {
  if (recovery.raw && !recovery.stored && !saveRawRecovery(recovery.raw)) return { ok: false, failure: 'recovery' };
  try {
    localStorage.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, failure: null };
  } catch (error) {
    return { ok: false, failure: isQuotaError(error) ? 'quota' : 'unavailable' };
  }
}

export function workspaceExport(state: WorkspaceState): string {
  return JSON.stringify({ format: 'voice-workspace', version: 2, exportedAt: new Date().toISOString(), workspace: state }, null, 2);
}

function assertUniqueIds(items: unknown[], entity: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    const id = text(record(item).id);
    if (!id) continue;
    if (seen.has(id)) throw new Error(`This backup contains duplicate ${entity} IDs. Resolve the collision in a copy of the file before importing.`);
    seen.add(id);
  }
}

export function workspaceImport(raw: string): WorkspaceState {
  let payload: unknown;
  try { payload = JSON.parse(raw) as unknown; }
  catch { throw new Error("This file isn't a valid Voiceflow backup."); }
  const envelope = record(payload);
  if (envelope.format !== undefined && envelope.format !== 'voice-workspace') {
    throw new Error('This file is not a Voiceflow workspace backup.');
  }
  if (envelope.version !== undefined && envelope.version !== 1 && envelope.version !== 2) {
    throw new Error('This backup uses an unsupported schema version.');
  }
  const candidate = record(envelope.workspace ?? envelope);
  if (!Array.isArray(candidate.readers)) {
    throw new Error('The backup must contain message and Reader arrays.');
  }
  const messages = Array.isArray(candidate.messages) ? candidate.messages : [];
  if (candidate.sources !== undefined && !Array.isArray(candidate.sources)) throw new Error('The backup sources field must be an array.');
  assertUniqueIds(messages, 'message');
  if (Array.isArray(candidate.sources)) assertUniqueIds(candidate.sources, 'source');
  assertUniqueIds(candidate.readers, 'Reader');
  for (const reader of candidate.readers) {
    const levels = record(reader).levels;
    if (Array.isArray(levels)) assertUniqueIds(levels, 'awareness-level');
  }
  return normalizeWorkspace(candidate);
}

export function downloadTextFile(filename: string, content: string, type = 'text/plain;charset=utf-8'): boolean {
  let url = '';
  try {
    const blob = new Blob([content], { type });
    url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    if (url) URL.revokeObjectURL(url);
    return false;
  }
}

export function downloadWorkspaceBackup(state: WorkspaceState, suffix = ''): boolean {
  const label = suffix ? `-${suffix}` : '';
  const date = new Date().toISOString().slice(0, 10);
  return downloadTextFile(`voiceflow-workspace${label}-${date}.json`, workspaceExport(state), 'application/json;charset=utf-8');
}

export function downloadRecoverySnapshot(recovery: RecoveryInfo): boolean {
  if (!recovery.raw) return false;
  return downloadTextFile(`voiceflow-recovery-${new Date().toISOString().slice(0, 10)}.json`, recovery.raw, 'application/json;charset=utf-8');
}

export function isAwarenessStage(value: string): value is AwarenessStage {
  return STAGES.includes(value as AwarenessStage);
}

export function stageOptions(): readonly AwarenessStage[] {
  return STAGES;
}

export interface OrphanEvidenceReference {
  readerId: string;
  readerName: string;
  levelId: string | null;
  path: string;
  recordKind: 'message' | 'source';
  recordId: string;
}

export function findOrphanEvidence(workspace: WorkspaceState): OrphanEvidenceReference[] {
  const messageIds = new Set(workspace.messages.map((message) => message.id));
  const sourceIds = new Set(workspace.sources.map((source) => source.id));
  const orphaned: OrphanEvidenceReference[] = [];
  const seen = new Set<string>();
  const add = (reader: Reader, levelId: string | null, path: string, ids: unknown, validIds: ReadonlySet<string>, recordKind: OrphanEvidenceReference['recordKind']) => {
    if (!Array.isArray(ids)) return;
    for (const id of ids) {
      if (typeof id === 'string' && !validIds.has(id)) {
        const key = `${reader.id}|${levelId || ''}|${recordKind}|${id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        orphaned.push({ readerId: reader.id, readerName: reader.name, levelId, path, recordKind, recordId: id });
      }
    }
  };

  for (const reader of workspace.readers) {
    add(reader, null, 'reader.card.evidenceIds', reader.card?.evidenceIds, messageIds, 'message');
    for (const level of reader.levels) {
      add(reader, level.id, 'level.strategy.evidenceIds', level.strategy?.evidenceIds, messageIds, 'message');
      for (const [belief, ids] of Object.entries(level.evidenceByBelief || {})) {
        add(reader, level.id, `level.evidenceByBelief.${belief}`, ids, messageIds, 'message');
      }
      for (const [field, ids] of Object.entries(level.strategy.evidenceByField || {})) add(reader, level.id, `level.strategy.evidenceByField.${field}`, ids, sourceIds, 'source');
      for (const [field, ids] of Object.entries(level.strategy.sourceEvidenceByField || {})) add(reader, level.id, `level.strategy.sourceEvidenceByField.${field}`, ids, sourceIds, 'source');
      for (const [field, ids] of Object.entries(level.strategy.quoteEvidenceByField || {})) add(reader, level.id, `level.strategy.quoteEvidenceByField.${field}`, ids, messageIds, 'message');
    }
  }
  return orphaned;
}

export function removeMessageEvidenceReferences(workspace: WorkspaceState, messageId: string): WorkspaceState {
  return {
    ...workspace,
    readers: workspace.readers.map((reader) => ({
      ...reader,
      card: { ...reader.card, evidenceIds: (reader.card?.evidenceIds || []).filter((id) => id !== messageId) },
      levels: reader.levels.map((level) => {
        const evidenceByBelief = Object.fromEntries(
          Object.entries(level.evidenceByBelief || {}).map(([key, ids]) => [key, Array.isArray(ids) ? ids.filter((id) => id !== messageId) : ids]),
        );
        return {
          ...level,
          strategy: { ...level.strategy, evidenceIds: (level.strategy?.evidenceIds || []).filter((id) => id !== messageId), quoteEvidenceByField: Object.fromEntries(Object.entries(level.strategy.quoteEvidenceByField || {}).map(([key, ids]) => [key, Array.isArray(ids) ? ids.filter((id) => id !== messageId) : ids])), evidenceByField: level.strategy.evidenceByField || {} },
          evidenceByBelief,
        };
      }),
    })),
  };
}

export function removeSourceEvidenceReferences(workspace: WorkspaceState, sourceId: string): WorkspaceState {
  return {
    ...workspace,
    readers: workspace.readers.map((reader) => ({
      ...reader,
      levels: reader.levels.map((level) => {
        const clean = (map: Record<string, string[]> | undefined) => Object.fromEntries(Object.entries(map || {}).map(([key, ids]) => [key, Array.isArray(ids) ? ids.filter((id) => id !== sourceId) : ids]));
        const sourceIds = new Set(workspace.sources.filter((source) => source.id !== sourceId).map((source) => source.id));
        const cleanSources = (map: Record<string, string[]> | undefined) => Object.fromEntries(Object.entries(map || {}).map(([key, ids]) => [key, Array.isArray(ids) ? ids.filter((id) => sourceIds.has(id)) : ids]));
        return { ...level, strategy: { ...level.strategy, evidenceByField: clean(level.strategy.evidenceByField), sourceEvidenceByField: cleanSources(level.strategy.sourceEvidenceByField) } };
      }),
    })),
  };
}
