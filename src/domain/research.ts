import { isStorableThumbnail } from './thumbnail';

export type Origin = 'manual' | 'claude';
export type VerifyStatus = 'unverified' | 'verified' | 'rejected';
export type ResearchTarget = 'brand' | 'competitors' | 'hooks' | 'strategy' | 'concepts';
export type ReconcileGroup = 'scrape-only' | 'manual-only' | 'to-verify';
export type ReconcileState = 'open' | 'accepted' | 'rejected' | 'to-verify';
export type AdFormat = 'static' | 'video' | 'ugc';
export type CompetitorAdFormat = 'video' | 'static' | 'carousel' | 'ugc';
export type RoadmapHorizon = '1-3' | '3-6' | '6-12';

/** Every research record carries the same two fields so the two tracks can be merged. */
export interface RecordMeta {
  origin: Origin;
  verifyStatus: VerifyStatus;
}

export const ORIGINS: { value: Origin; label: string }[] = [
  { value: 'manual', label: 'Manual' },
  { value: 'claude', label: 'Claude' },
];

export const VERIFY_STATUSES: { value: VerifyStatus; label: string }[] = [
  { value: 'unverified', label: 'Unverified' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
];

export const AD_FORMATS: { value: AdFormat; label: string }[] = [
  { value: 'static', label: 'Static' },
  { value: 'video', label: 'Video' },
  { value: 'ugc', label: 'UGC' },
];

export const COMPETITOR_AD_FORMATS: { value: CompetitorAdFormat; label: string }[] = [
  { value: 'video', label: 'Video' },
  { value: 'static', label: 'Static' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'ugc', label: 'UGC' },
];

export const ROADMAP_HORIZONS: { value: RoadmapHorizon; label: string }[] = [
  { value: '1-3', label: '1-3 months' },
  { value: '3-6', label: '3-6 months' },
  { value: '6-12', label: '6-12 months' },
];

export const RECONCILE_GROUPS: { value: ReconcileGroup; label: string; hint: string }[] = [
  { value: 'scrape-only', label: 'The scrape found it, manual research missed it', hint: 'Worth a manual look before it becomes a decision.' },
  { value: 'manual-only', label: 'Manual research found it, the scrape missed it', hint: 'Usually the expensive, human findings.' },
  { value: 'to-verify', label: 'Every claim still to verify', hint: 'Nothing moves into strategy until it is checked.' },
];

export const RESEARCH_TARGETS: { value: ResearchTarget; label: string }[] = [
  { value: 'brand', label: 'Brand research' },
  { value: 'competitors', label: 'Competitors' },
  { value: 'hooks', label: 'Hooks' },
  { value: 'strategy', label: 'Strategy' },
  { value: 'concepts', label: 'Concepts' },
];

export const AWARENESS_HYPOTHESES = [
  { value: 'unaware', label: 'Unaware' },
  { value: 'problem-aware', label: 'Problem aware' },
  { value: 'solution-aware', label: 'Solution aware' },
  { value: 'product-aware', label: 'Product aware' },
  { value: 'most-aware', label: 'Most aware' },
];

export const SOPHISTICATION_LEVELS = [
  { value: '1', label: '1 - First to market' },
  { value: '2', label: '2 - A better way exists' },
  { value: '3', label: '3 - Mechanism claims' },
  { value: '4', label: '4 - Mechanism wars' },
  { value: '5', label: '5 - Exhausted, identity only' },
];

export function originLabel(value: Origin): string {
  return ORIGINS.find((item) => item.value === value)?.label || 'Manual';
}

export function verifyLabel(value: VerifyStatus): string {
  return VERIFY_STATUSES.find((item) => item.value === value)?.label || 'Unverified';
}

export interface BuyerJourneyRow extends RecordMeta {
  id: string;
  searched: string;
  where: string;
  told: string;
}

export interface BrandResearch extends RecordMeta {
  id: string;
  brandId?: string;
  researcher: string;
  site: string;
  productUrl: string;
  researchDate: string;
  scrapeUrl: string;
  firstImpression: string;
  coreDesire: string;
  claimMechanism: string;
  positioningVoice: string;
  materialsBuild: string;
  guaranteeTerms: string;
  objectionsLabels: string;
  boughtTried: string;
  buyerJourney: BuyerJourneyRow[];
  awarenessStage: string;
  awarenessEvidence: string;
  sophisticationLevel: string;
  sophisticationEvidence: string;
  updatedAt: string;
}

/** One real ad from a competitor, with the thumbnail that must fit browser storage. */
export interface CompetitorAd extends RecordMeta {
  id: string;
  /** Data URL of the downscaled thumbnail, or empty when it could not be stored. */
  thumbnail: string;
  /** Why the thumbnail was not kept, shown next to the placeholder. */
  thumbnailError: string;
  adUrl: string;
  format: CompetitorAdFormat;
  hook: string;
  angle: string;
  /** The buyer stage the ad speaks to. */
  awarenessStage: string;
  /** The line of evidence behind the angle. */
  angleEvidence: string;
  /** The line of evidence behind the awareness call. */
  awarenessEvidence: string;
  structure: string;
  proof: string;
  firstSeen: string;
  running: boolean;
  runningFor: string;
  whyItWorks: string;
  whatToSteal: string;
}

export interface Competitor extends RecordMeta {
  id: string;
  brandId?: string;
  name: string;
  type: 'direct' | 'indirect';
  url: string;
  hook: string;
  offer: string;
  price: string;
  proof: string;
  longestAd: string;
  ads: CompetitorAd[];
}

export interface Hook extends RecordMeta {
  id: string;
  brandId?: string;
  text: string;
  pattern: string;
  format: AdFormat;
  visual: string;
  sourceUrl: string;
}

export interface ReconcileItem extends RecordMeta {
  id: string;
  brandId?: string;
  group: ReconcileGroup;
  text: string;
  target: ResearchTarget;
  state: ReconcileState;
}

export interface StrategyBlock {
  text: string;
  rationale: string;
  evidence: string;
}

export interface RoadmapStep {
  id: string;
  horizon: RoadmapHorizon;
  text: string;
  evidence: string;
}

export interface StrategyDoc extends RecordMeta {
  id: string;
  brandId?: string;
  positioning: StrategyBlock;
  message: StrategyBlock;
  channel: StrategyBlock;
  roadmap: RoadmapStep[];
  updatedAt: string;
}

export interface Concept extends RecordMeta {
  id: string;
  brandId?: string;
  name: string;
  positioning: string;
  format: AdFormat;
  avatar: string;
  desirePain: string;
  hooks: string[];
  visualConcept: string;
  structure: string;
  scriptDraft: string;
  proofElements: string;
  cta: string;
  urgency: string;
  objectionHandling: string;
  whyItWorks: string;
  vocTopics: string[];
  proof: string;
  ready: boolean;
}

const DEFAULT_META: RecordMeta = { origin: 'manual', verifyStatus: 'unverified' };

export function emptyBrandResearch(id: string, now = new Date().toISOString()): BrandResearch {
  return {
    ...DEFAULT_META,
    id,
    researcher: '',
    site: '',
    productUrl: '',
    researchDate: '',
    scrapeUrl: '',
    firstImpression: '',
    coreDesire: '',
    claimMechanism: '',
    positioningVoice: '',
    materialsBuild: '',
    guaranteeTerms: '',
    objectionsLabels: '',
    boughtTried: '',
    buyerJourney: [],
    awarenessStage: '',
    awarenessEvidence: '',
    sophisticationLevel: '',
    sophisticationEvidence: '',
    updatedAt: now,
  };
}

export const AWARENESS_STAGES = [
  { value: 'unaware', label: 'Unaware' },
  { value: 'problem-aware', label: 'Problem aware' },
  { value: 'solution-aware', label: 'Solution aware' },
  { value: 'product-aware', label: 'Product aware' },
  { value: 'most-aware', label: 'Most aware' },
] as const;

/** The readable label for a stored awareness value, keeping anything unrecognised as written. */
export function awarenessStageLabel(value: string): string {
  const raw = (value || '').trim();
  if (!raw) return 'Not set';
  const key = raw.toLowerCase().replace(/[\s_]+/g, '-');
  const known = AWARENESS_STAGES.find((stage) => stage.value === key);
  return known ? known.label : raw;
}

export function emptyCompetitorAd(id: string): CompetitorAd {
  return {
    ...DEFAULT_META,
    id,
    thumbnail: '',
    thumbnailError: '',
    adUrl: '',
    format: 'video',
    hook: '',
    angle: '',
    awarenessStage: '',
    angleEvidence: '',
    awarenessEvidence: '',
    structure: '',
    proof: '',
    firstSeen: '',
    running: true,
    runningFor: '',
    whyItWorks: '',
    whatToSteal: '',
  };
}

export function emptyCompetitor(id: string): Competitor {
  return { ...DEFAULT_META, id, name: '', type: 'direct', url: '', hook: '', offer: '', price: '', proof: '', longestAd: '', ads: [] };
}

export function competitorAdFormatOf(value: unknown): CompetitorAdFormat {
  return value === 'static' || value === 'carousel' || value === 'ugc' ? value : 'video';
}

/** Ads still running, and the count that carry a usable thumbnail. */
export function competitorAdSummary(competitor: Competitor): { ads: number; running: number; withThumbnail: number } {
  const ads = competitor.ads || [];
  return {
    ads: ads.length,
    running: ads.filter((ad) => ad.running).length,
    withThumbnail: ads.filter((ad) => Boolean(ad.thumbnail)).length,
  };
}

export function emptyHook(id: string): Hook {
  return { ...DEFAULT_META, id, text: '', pattern: '', format: 'static', visual: '', sourceUrl: '' };
}

export function emptyReconcileItem(id: string, group: ReconcileGroup = 'to-verify'): ReconcileItem {
  return { ...DEFAULT_META, id, group, text: '', target: 'brand', state: 'open' };
}

export function emptyStrategyDoc(id: string, now = new Date().toISOString()): StrategyDoc {
  return {
    ...DEFAULT_META,
    id,
    positioning: { text: '', rationale: '', evidence: '' },
    message: { text: '', rationale: '', evidence: '' },
    channel: { text: '', rationale: '', evidence: '' },
    roadmap: [],
    updatedAt: now,
  };
}

export function emptyConcept(id: string): Concept {
  return {
    ...DEFAULT_META,
    id,
    name: '',
    positioning: '',
    format: 'static',
    avatar: '',
    desirePain: '',
    hooks: [],
    visualConcept: '',
    structure: '',
    scriptDraft: '',
    proofElements: '',
    cta: '',
    urgency: '',
    objectionHandling: '',
    whyItWorks: '',
    vocTopics: [],
    proof: '',
    ready: false,
  };
}

/** A concept cannot be marked ready while its proof or its VOC base is empty. */
export function conceptReadiness(concept: Concept): { ready: boolean; blockers: string[] } {
  const blockers: string[] = [];
  if (!concept.proof.trim()) blockers.push('No proof attached');
  if (!concept.vocTopics.filter((topic) => topic.trim()).length) blockers.push('No VOC topic attached');
  if (!concept.hooks.filter((hook) => hook.trim()).length) blockers.push('No hook variation yet');
  return { ready: blockers.length === 0, blockers };
}

export function filterCompetitors(items: Competitor[], type: 'all' | 'direct' | 'indirect'): Competitor[] {
  return type === 'all' ? items : items.filter((item) => item.type === type);
}

export function filterHooks(items: Hook[], pattern: string, format: 'all' | AdFormat): Hook[] {
  return items.filter((item) => (!pattern || item.pattern === pattern) && (format === 'all' || item.format === format));
}

export function hookPatterns(items: Hook[]): string[] {
  return [...new Set(items.map((item) => item.pattern.trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

export function groupReconcileItems(items: ReconcileItem[]): Record<ReconcileGroup, ReconcileItem[]> {
  return {
    'scrape-only': items.filter((item) => item.group === 'scrape-only'),
    'manual-only': items.filter((item) => item.group === 'manual-only'),
    'to-verify': items.filter((item) => item.group === 'to-verify'),
  };
}

/** Accepting a row moves it into the page it belongs to. */
export function acceptReconcileItem(item: ReconcileItem, makeId: (prefix: string) => string):
  { item: ReconcileItem; competitor?: Competitor; hook?: Hook } {
  const accepted: ReconcileItem = { ...item, state: 'accepted' };
  if (item.target === 'competitors') return { item: accepted, competitor: { ...emptyCompetitor(makeId('competitor')), name: item.text, origin: item.origin, verifyStatus: item.verifyStatus } };
  if (item.target === 'hooks') return { item: accepted, hook: { ...emptyHook(makeId('hook')), text: item.text, origin: item.origin, verifyStatus: item.verifyStatus } };
  return { item: accepted };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function meta(source: Record<string, unknown>): RecordMeta {
  return {
    origin: source.origin === 'claude' ? 'claude' : 'manual',
    verifyStatus: source.verifyStatus === 'verified' || source.verifyStatus === 'rejected' ? source.verifyStatus : 'unverified',
  };
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function formatOf(value: unknown): AdFormat {
  return value === 'video' || value === 'ugc' ? value : 'static';
}

export function normalizeBrandResearch(value: unknown, index: number, makeId: (prefix: string) => string): BrandResearch {
  const source = record(value);
  const setup = record(source.setup);
  const journey = Array.isArray(source.buyerJourney) ? source.buyerJourney.map((row, rowIndex) => {
    const item = record(row);
    return {
      ...meta(item),
      id: text(item.id) || makeId(`journey-${index + 1}-${rowIndex + 1}`),
      searched: text(item.searched),
      where: text(item.where),
      told: text(item.told),
    } as BuyerJourneyRow;
  }) : [];
  const base = emptyBrandResearch(text(source.id) || makeId(`brand-research-${index + 1}`));
  return {
    ...base,
    ...meta(source),
    researcher: text(source.researcher) || text(setup.researcher),
    site: text(source.site) || text(setup.site),
    productUrl: text(source.productUrl) || text(setup.productUrl),
    researchDate: text(source.researchDate) || text(setup.date),
    scrapeUrl: text(source.scrapeUrl),
    firstImpression: text(source.firstImpression),
    coreDesire: text(source.coreDesire),
    claimMechanism: text(source.claimMechanism),
    positioningVoice: text(source.positioningVoice),
    materialsBuild: text(source.materialsBuild),
    guaranteeTerms: text(source.guaranteeTerms),
    objectionsLabels: text(source.objectionsLabels),
    boughtTried: text(source.boughtTried),
    buyerJourney: journey,
    awarenessStage: text(source.awarenessStage),
    awarenessEvidence: text(source.awarenessEvidence),
    sophisticationLevel: text(source.sophisticationLevel),
    sophisticationEvidence: text(source.sophisticationEvidence),
    updatedAt: text(source.updatedAt) || new Date().toISOString(),
  };
}

export function normalizeCompetitor(value: unknown, index: number, makeId: (prefix: string) => string): Competitor {
  const source = record(value);
  return {
    ...emptyCompetitor(text(source.id) || makeId(`competitor-${index + 1}`)),
    ...meta(source),
    name: text(source.name),
    type: source.type === 'indirect' ? 'indirect' : 'direct',
    url: text(source.url),
    hook: text(source.hook),
    offer: text(source.offer),
    price: text(source.price),
    proof: text(source.proof),
    longestAd: text(source.longestAd),
    ads: Array.isArray(source.ads) ? source.ads.map((ad, adIndex) => normalizeCompetitorAd(ad, `${index}-${adIndex}`, makeId)) : [],
  };
}

export function normalizeCompetitorAd(value: unknown, index: string, makeId: (prefix: string) => string): CompetitorAd {
  const source = record(value);
  const thumbnail = text(source.thumbnail);
  return {
    ...emptyCompetitorAd(text(source.id) || makeId(`ad-${index}`)),
    ...meta(source),
    // A stored thumbnail that is no longer a valid data URL is dropped, not rendered.
    thumbnail: isStorableThumbnail(thumbnail) ? thumbnail : '',
    thumbnailError: text(source.thumbnailError) || (thumbnail && !isStorableThumbnail(thumbnail) ? 'Stored thumbnail was rejected' : ''),
    adUrl: text(source.adUrl),
    format: competitorAdFormatOf(source.format),
    hook: text(source.hook),
    angle: text(source.angle),
    awarenessStage: text(source.awarenessStage) || text(source.awareness_stage) || text(source.awareness),
    angleEvidence: text(source.angleEvidence) || text(source.angle_evidence) || text(source.angleProof) || text(source.angle_proof),
    awarenessEvidence: text(source.awarenessEvidence) || text(source.awareness_evidence) || text(source.awarenessProof) || text(source.awareness_proof),
    structure: text(source.structure),
    proof: text(source.proof),
    firstSeen: text(source.firstSeen),
    running: source.running !== false,
    runningFor: text(source.runningFor),
    whyItWorks: text(source.whyItWorks),
    whatToSteal: text(source.whatToSteal),
  };
}

export function normalizeHook(value: unknown, index: number, makeId: (prefix: string) => string): Hook {
  const source = record(value);
  return {
    ...emptyHook(text(source.id) || makeId(`hook-${index + 1}`)),
    ...meta(source),
    text: text(source.text),
    pattern: text(source.pattern),
    format: formatOf(source.format),
    visual: text(source.visual),
    sourceUrl: text(source.sourceUrl),
  };
}

export function normalizeReconcileItem(value: unknown, index: number, makeId: (prefix: string) => string): ReconcileItem {
  const source = record(value);
  const group = source.group === 'scrape-only' || source.group === 'manual-only' ? source.group : 'to-verify';
  const target = RESEARCH_TARGETS.some((item) => item.value === source.target) ? source.target as ResearchTarget : 'brand';
  const state = source.state === 'accepted' || source.state === 'rejected' || source.state === 'to-verify' ? source.state : 'open';
  return {
    ...emptyReconcileItem(text(source.id) || makeId(`reconcile-${index + 1}`), group),
    ...meta(source),
    text: text(source.text),
    target,
    state,
  };
}

export function normalizeStrategyDoc(value: unknown, index: number, makeId: (prefix: string) => string): StrategyDoc {
  const source = record(value);
  const block = (input: unknown): StrategyBlock => {
    const item = record(input);
    return { text: text(item.text), rationale: text(item.rationale), evidence: text(item.evidence) };
  };
  const roadmap = Array.isArray(source.roadmap) ? source.roadmap.map((step, stepIndex) => {
    const item = record(step);
    const horizon = item.horizon === '3-6' || item.horizon === '6-12' ? item.horizon : '1-3';
    return { id: text(item.id) || makeId(`step-${index + 1}-${stepIndex + 1}`), horizon, text: text(item.text), evidence: text(item.evidence) } as RoadmapStep;
  }) : [];
  return {
    ...emptyStrategyDoc(text(source.id) || makeId(`strategy-${index + 1}`)),
    ...meta(source),
    positioning: block(source.positioning),
    message: block(source.message),
    channel: block(source.channel),
    roadmap,
    updatedAt: text(source.updatedAt) || new Date().toISOString(),
  };
}

export function normalizeConcept(value: unknown, index: number, makeId: (prefix: string) => string): Concept {
  const source = record(value);
  const base = {
    ...emptyConcept(text(source.id) || makeId(`concept-${index + 1}`)),
    ...meta(source),
    name: text(source.name),
    positioning: text(source.positioning),
    format: formatOf(source.format),
    avatar: text(source.avatar),
    desirePain: text(source.desirePain),
    hooks: list(source.hooks),
    visualConcept: text(source.visualConcept),
    structure: text(source.structure),
    scriptDraft: text(source.scriptDraft),
    proofElements: text(source.proofElements),
    cta: text(source.cta),
    urgency: text(source.urgency),
    objectionHandling: text(source.objectionHandling),
    whyItWorks: text(source.whyItWorks),
    vocTopics: list(source.vocTopics),
    proof: text(source.proof),
    ready: source.ready === true,
  };
  // A stored "ready" never survives an empty proof or an empty VOC base.
  return { ...base, ready: base.ready && conceptReadiness(base).ready };
}

export function normalizeResearch(value: unknown, makeId: (prefix: string) => string) {
  const source = record(value);
  const array = (key: string): unknown[] => (Array.isArray(source[key]) ? source[key] as unknown[] : []);
  return {
    brandResearch: array('brandResearch').map((item, index) => normalizeBrandResearch(item, index, makeId)),
    competitors: array('competitors').map((item, index) => normalizeCompetitor(item, index, makeId)),
    hooks: array('hooks').map((item, index) => normalizeHook(item, index, makeId)),
    reconcile: array('reconcile').map((item, index) => normalizeReconcileItem(item, index, makeId)),
    strategyDocs: array('strategyDocs').map((item, index) => normalizeStrategyDoc(item, index, makeId)),
    concepts: array('concepts').map((item, index) => normalizeConcept(item, index, makeId)),
  };
}

export interface ResearchState {
  brandResearch: BrandResearch[];
  competitors: Competitor[];
  hooks: Hook[];
  reconcile: ReconcileItem[];
  strategyDocs: StrategyDoc[];
  concepts: Concept[];
}

export function emptyResearchState(): ResearchState {
  return { brandResearch: [], competitors: [], hooks: [], reconcile: [], strategyDocs: [], concepts: [] };
}
