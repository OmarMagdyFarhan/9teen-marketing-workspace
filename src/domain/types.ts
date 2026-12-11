export type Theme = 'dark' | 'light';
export type AwarenessStage = 'unaware' | 'problem-aware' | 'solution-aware' | 'product-aware' | 'most-aware';
export type BeliefKey = 'problem' | 'self' | 'world' | 'future';
export type AppView = 'home' | 'messages' | 'research' | 'brand-research' | 'competitors' | 'hooks' | 'reconcile' | 'strategy-decisions' | 'concepts' | 'readers' | 'reader-detail' | 'role-one' | 'beliefs' | 'brief' | 'pivot' | 'compare' | 'settings';
export type ProofStatus = 'none' | 'needs-test' | 'proven';
export type ResearchStatus = 'not-started' | 'in-progress' | 'complete';
export type ResearchSlotKey = 'cause' | 'fix' | 'measurement' | 'benchmark' | 'market' | 'ours' | 'distinction';
export type RecordLike = Record<string, unknown>;
export type AnchorStatus = 'anchored' | 'needs-review' | 'unanchored';

export interface SourceRecord {
  [key: string]: unknown;
  id: string;
  brandId?: string;
  /** External VOC ID carried with the record. Persisted and exported, never rendered. */
  vocId?: string;
  originalText: string;
  customerName: string;
  source: string;
  /** Original research URL belongs to the Source record. */
  url?: string;
  topic: string;
  sentiment?: string;
  aspect?: string;
  type?: string;
  reviewDate: string;
  dateAdded: string;
}

export interface Message {
  [key: string]: unknown;
  id: string;
  brandId?: string;
  /** External VOC ID carried with the record. Persisted and exported, never rendered. */
  vocId?: string;
  sourceId: string;
  text: string;
  customerName: string;
  source: string;
  aspect: string;
  type: string;
  topic: string;
  dateCreated: string;
  dateAdded: string;
  reviewDate: string;
  startOffset: number | null;
  endOffset: number | null;
  anchorFingerprint: string;
  anchorStatus: AnchorStatus;
  legacyAspect?: string;
  legacyType?: string;
  taxonomyReviewRequired?: boolean;
  kind?: string;
  date?: string;
  url?: string;
  sentiment?: string;
}

export interface ResearchSource {
  [key: string]: unknown;
  id: string;
  url: string;
  outlet: string;
  date: string;
}

/** One of the seven fixed research questions, with its answer and sources. */
export interface ResearchSlot {
  [key: string]: unknown;
  key: ResearchSlotKey;
  answer: string;
  sources: ResearchSource[];
}

/** Two or more things customers or marketers confuse, plus the difference in one line. */
export interface TopicDistinction {
  [key: string]: unknown;
  id: string;
  items: string;
  difference: string;
}

/** What our own product can claim for one VOC topic, and the proof behind it. */
export interface ProductProof {
  claim: string;
  measure: string;
  status: ProofStatus;
}

export interface TopicResearch {
  [key: string]: unknown;
  id: string;
  brandId?: string;
  /** VOC topic this research belongs to; matched against the imported messages. */
  topic: string;
  /** Always the seven fixed slots, in order. */
  slots: ResearchSlot[];
  distinctions: TopicDistinction[];
  proof: ProductProof;
  status: ResearchStatus;
  updatedAt: string;
}

export interface BeliefMatrix {
  [key: string]: unknown;
  problem: string;
  self: string;
  world: string;
  future: string;
}

export interface IdeaStory {
  [key: string]: unknown;
  id: string;
  format: 'lie' | 'turnout';
  thought: string;
  truth: string;
}

export interface IdeaSmash {
  [key: string]: unknown;
  id: string;
  desire: string;
  belief: string;
  hear: string;
}

export interface IdeaCandidate {
  [key: string]: unknown;
  id: string;
  title: string;
  unexpected: boolean;
  different: boolean;
  picksFight: boolean;
  pushesFurther: boolean;
  setsUpYes: boolean;
}

export interface OneReaderFields extends Record<string, string> {
  desire: string;
  goal: string;
  failedBy: string;
  values: string;
  regrets: string;
  beliefNeeded: string;
}

export interface OneOfferFields extends Record<string, string> {
  name: string;
  mechanism: string;
  terms: string;
}

export interface OnePromiseFields extends Record<string, string> {
  metric: string;
  consequence: string;
  timePeriod: string;
}

export interface OneBigIdeaFields extends Record<string, string> {
  hook: string;
  feature1: string;
  feature2: string;
  other: string;
}

export interface Strategy {
  [key: string]: unknown;
  id: string;
  audience: string;
  problem: string;
  offer: string;
  promise: string;
  bigIdea: string;
  messageToMatch: string;
  newStage: string;
  oneReader: OneReaderFields & Record<string, string>;
  oneOffer: OneOfferFields & Record<string, string>;
  onePromise: OnePromiseFields & Record<string, string>;
  oneBigIdea: OneBigIdeaFields & Record<string, string>;
  originalReader: Record<string, string>;
  originalOffer: Record<string, string>;
  originalPromise: Record<string, string>;
  originalBigIdea: RecordLike & {
    idea?: string;
    feature1?: string;
    feature2?: string;
    other?: string;
    stories?: IdeaStory[];
    smashes?: IdeaSmash[];
    candidates?: IdeaCandidate[];
  };
  evidenceIds: string[];
  /** Unique original SourceRecord IDs linked to each stable Role of One field key. */
  evidenceByField?: Record<string, string[]>;
  /** Quote/Highlight IDs linked to each eligible Role of One field. */
  quoteEvidenceByField?: Record<string, string[]>;
  /** Source/Main Message IDs linked to each eligible Role of One field. */
  sourceEvidenceByField?: Record<string, string[]>;
  /** Active Evidence mode for each eligible Role of One field. */
  evidenceModeByField?: Record<string, 'quote' | 'source'>;
  /** Explicit user-assigned hypothesis status, independent of Evidence. */
  hypothesisByField?: Record<string, boolean>;
}

export interface AwarenessLevel {
  [key: string]: unknown;
  id: string;
  stage: AwarenessStage;
  name: string;
  createdAt: string;
  strategy: Strategy;
  drivers: BeliefMatrix;
  barriers: BeliefMatrix;
  evidenceByBelief?: Record<string, string[]>;
}

export interface Reader {
  [key: string]: unknown;
  id: string;
  brandId?: string;
  name: string;
  description: string;
  tags: string[];
  role: string;
  outcome: string;
  outcomeWhy: string;
  card: RecordLike & {
    barriers?: BeliefMatrix;
    drivers?: BeliefMatrix;
    evidenceIds?: string[];
    alternatives?: Record<string, string>[];
  };
  levels: AwarenessLevel[];
  createdAt: string;
  updatedAt: string;
  status: string;
}

export interface WorkspaceSettings {
  [key: string]: unknown;
  theme: Theme;
  messageMetricIds?: string[];
  messageMetricOrder?: string[];
  savedPivotViews?: SavedPivotView[];
  brands?: Brand[];
  activeBrandId?: string;
}

export interface Brand {
  id: string;
  name: string;
  description?: string;
  color: string;
  logo?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedPivotView {
  id: string;
  brandId?: string;
  name: string;
  config: PivotConfig;
  metricIds: string[];
  updatedAt: string;
}

import type { ResearchState } from './research';

export interface WorkspaceState {
  [key: string]: unknown;
  version: 2;
  settings: WorkspaceSettings;
  sources: SourceRecord[];
  messages: Message[];
  readers: Reader[];
  /** Product research per VOC topic. */
  productResearch?: TopicResearch[];
  /** The six research pages: brand research, competitors, hooks, reconcile, strategy, concepts. */
  research?: ResearchState;
}

export interface RecoveryInfo {
  raw: string | null;
  stored: boolean;
  sourceKey: string | null;
  message: string | null;
}

export interface PivotConfig {
  rows: string[];
  columns: string[];
  values: PivotMetric[];
  groupBy: string[];
  compareBy: string;
  mode: 'stacked' | 'grouped' | 'percent' | 'heat';
  view: 'both' | 'chart' | 'table';
  sort: 'count-desc' | 'count-asc' | 'alpha';
  filters: Record<string, string>;
  search: string;
  setupOpen: boolean;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  analysisMode?: 'quick' | 'custom' | 'explore';
  exploreAspect?: string;
  /** Stores the helper's aspect+topic tuple key, not only a potentially ambiguous topic label. */
  exploreTopic?: string;
}

export type PivotMetric = 'quote-count' | 'distinct-source-count' | 'evidence-link-count';
