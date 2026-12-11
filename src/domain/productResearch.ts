import type { Message, ProductProof, ProofStatus, ResearchSlot, ResearchSlotKey, ResearchSource, ResearchStatus, TopicDistinction, TopicResearch } from './types';

/** The seven research questions every VOC topic answers. */
export const RESEARCH_SLOTS: { key: ResearchSlotKey; label: string; hint: string }[] = [
  { key: 'cause', label: 'Cause', hint: 'Why does this happen?' },
  { key: 'fix', label: 'Fix', hint: 'What prevents or reduces it?' },
  { key: 'measurement', label: 'Measurement', hint: 'What measures it, and how?' },
  { key: 'benchmark', label: 'Benchmark', hint: 'What is normal versus bad?' },
  { key: 'market', label: 'Market', hint: 'What do competitors claim about it?' },
  { key: 'ours', label: 'Ours', hint: 'What does our product actually do?' },
  { key: 'distinction', label: 'Distinction', hint: 'What gets confused, and what is the difference?' },
];

export const SLOT_TOTAL = RESEARCH_SLOTS.length;

export const PROOF_STATUSES: { value: ProofStatus; label: string }[] = [
  { value: 'none', label: 'No proof' },
  { value: 'needs-test', label: 'Needs test' },
  { value: 'proven', label: 'Proven' },
];

export const RESEARCH_STATUSES: { value: ResearchStatus; label: string }[] = [
  { value: 'not-started', label: 'Not started' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'complete', label: 'Complete' },
];

export const SLOT_LABELS: Record<ResearchSlotKey, string> = {
  cause: 'Cause',
  fix: 'Fix',
  measurement: 'Measurement',
  benchmark: 'Benchmark',
  market: 'Market',
  ours: 'Ours',
  distinction: 'Distinction',
};

/**
 * How much a complaint of each kind matters to the ranking. Complaints that block a
 * purchase weigh far more than ones that are merely annoying, and a desired outcome
 * weighs least because it is an opportunity rather than a failure.
 */
export const COMPLAINT_WEIGHTS: Record<string, number> = {
  dealbreaker: 3,
  objection: 3,
  'perceived-risk': 3,
  uncertainty: 2,
  'pain-point': 1,
  'purchase-prompt': 1,
  'delightful-feature': 0.5,
  'unique-benefit': 0.5,
  'desired-outcome': 0.25,
};

const DEFAULT_COMPLAINT_WEIGHT = 1;
const BLOCKING_WEIGHT = 3;

/** Missing proof raises priority; proof in hand lowers it. */
const PROOF_FACTOR: Record<ProofStatus, number> = { none: 1.5, 'needs-test': 1.15, proven: 0.7 };

export function proofLabel(status: ProofStatus): string {
  return PROOF_STATUSES.find((item) => item.value === status)?.label || 'No proof';
}

export function researchStatusLabel(status: ResearchStatus): string {
  return RESEARCH_STATUSES.find((item) => item.value === status)?.label || 'Not started';
}

export function complaintWeight(type?: string): number {
  if (!type) return DEFAULT_COMPLAINT_WEIGHT;
  return COMPLAINT_WEIGHTS[type] ?? DEFAULT_COMPLAINT_WEIGHT;
}

export function emptyProof(): ProductProof {
  return { claim: '', measure: '', status: 'none' };
}

export function emptySources(): ResearchSource[] {
  return [];
}

export function emptySlot(key: ResearchSlotKey): ResearchSlot {
  return { key, answer: '', sources: [] };
}

export function emptySlots(): ResearchSlot[] {
  return RESEARCH_SLOTS.map((slot) => emptySlot(slot.key));
}

export function emptySource(id: string): ResearchSource {
  return { id, url: '', outlet: '', date: '' };
}

export function emptyDistinction(id: string): TopicDistinction {
  return { id, items: '', difference: '' };
}

export function emptyTopicResearch(topic: string, id: string, now = new Date().toISOString()): TopicResearch {
  return {
    id,
    topic,
    slots: emptySlots(),
    distinctions: [],
    proof: emptyProof(),
    status: 'not-started',
    updatedAt: now,
  };
}

export function topicKey(topic: string): string {
  return topic.trim().toLocaleLowerCase();
}

export function slotFor(record: TopicResearch, key: ResearchSlotKey): ResearchSlot {
  return record.slots?.find((slot) => slot.key === key) || emptySlot(key);
}

/** A slot counts as answered when it holds an answer or a source. */
export function isSlotFilled(record: TopicResearch, key: ResearchSlotKey): boolean {
  const slot = slotFor(record, key);
  if (slot.answer.trim() || slot.sources.length > 0) return true;
  return key === 'distinction' && (record.distinctions || []).some((item) => item.items.trim() || item.difference.trim());
}

export function filledSlotKeys(record: TopicResearch): ResearchSlotKey[] {
  return RESEARCH_SLOTS.filter((slot) => isSlotFilled(record, slot.key)).map((slot) => slot.key);
}

export function filledSlotCount(record: TopicResearch | null): number {
  return record ? filledSlotKeys(record).length : 0;
}

export function missingSlotKeys(record: TopicResearch | null): ResearchSlotKey[] {
  if (!record) return RESEARCH_SLOTS.map((slot) => slot.key);
  return RESEARCH_SLOTS.filter((slot) => !isSlotFilled(record, slot.key)).map((slot) => slot.key);
}

/** Research status follows how many of the seven slots are answered. */
export function researchStatusFor(filled: number): ResearchStatus {
  if (filled <= 0) return 'not-started';
  return filled >= SLOT_TOTAL ? 'complete' : 'in-progress';
}

export interface TopicVoice {
  topic: string;
  quoteCount: number;
  sourceCount: number;
  blockingCount: number;
  weightedVolume: number;
  topQuotes: string[];
}

/** VOC volume per topic, weighted by how much each complaint kind matters. */
export function topicVoice(messages: Message[], topLimit = 3): TopicVoice[] {
  const groups = new Map<string, { topic: string; quotes: string[]; sources: Set<string>; blocking: number; weight: number }>();
  for (const message of messages) {
    const topic = (message.topic || '').trim();
    if (!topic) continue;
    const key = topicKey(topic);
    const group = groups.get(key) || { topic, quotes: [], sources: new Set<string>(), blocking: 0, weight: 0 };
    const weight = complaintWeight(message.type || message.kind);
    if (weight >= BLOCKING_WEIGHT) group.blocking += 1;
    group.weight += weight;
    if (message.text && message.text.trim()) group.quotes.push(message.text.trim());
    if (message.sourceId) group.sources.add(message.sourceId);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({
      topic: group.topic,
      quoteCount: group.quotes.length,
      sourceCount: group.sources.size,
      blockingCount: group.blocking,
      weightedVolume: group.weight,
      topQuotes: group.quotes.slice(0, Math.max(0, topLimit)),
    }))
    .sort((left, right) => right.weightedVolume - left.weightedVolume || left.topic.localeCompare(right.topic));
}

export interface CoverageRow extends TopicVoice {
  record: TopicResearch | null;
  proofStatus: ProofStatus;
  filledSlots: number;
  missingSlots: ResearchSlotKey[];
  researchStatus: ResearchStatus;
  score: number;
  rankReason: string;
  needsProof: boolean;
}

/** Complaint volume and kind, scaled by whether we can prove anything yet. */
export function coverageScore(row: Pick<CoverageRow, 'weightedVolume' | 'proofStatus'>): number {
  return Math.round(row.weightedVolume * PROOF_FACTOR[row.proofStatus] * 100) / 100;
}

export function rankReasonFor(row: Pick<CoverageRow, 'quoteCount' | 'blockingCount' | 'proofStatus'>): string {
  const complaints = `${row.quoteCount} ${row.quoteCount === 1 ? 'complaint' : 'complaints'}`;
  const kind = row.blockingCount > 0 ? `${row.blockingCount} block a purchase` : 'none block a purchase';
  return `${complaints} · ${kind} · ${proofLabel(row.proofStatus).toLowerCase()}`;
}

/** Every topic seen in customer voice or already tracked, with its research state. */
export function coverageRows(messages: Message[], records: TopicResearch[], topLimit = 3): CoverageRow[] {
  const voice = new Map(topicVoice(messages, topLimit).map((row) => [topicKey(row.topic), row]));
  const byTopic = new Map(records.map((record) => [topicKey(record.topic), record]));
  const topics = new Map<string, string>();
  voice.forEach((row, key) => topics.set(key, row.topic));
  byTopic.forEach((record, key) => { if (!topics.has(key)) topics.set(key, record.topic); });

  const rows: CoverageRow[] = [...topics.entries()].map(([key, topic]) => {
    const voiceRow = voice.get(key);
    const record = byTopic.get(key) || null;
    const proofStatus = record?.proof.status || 'none';
    const filledSlots = filledSlotCount(record);
    const row = {
      topic,
      quoteCount: voiceRow?.quoteCount || 0,
      sourceCount: voiceRow?.sourceCount || 0,
      blockingCount: voiceRow?.blockingCount || 0,
      weightedVolume: voiceRow?.weightedVolume || 0,
      topQuotes: voiceRow?.topQuotes || [],
      record,
      proofStatus,
      filledSlots,
      missingSlots: missingSlotKeys(record),
      researchStatus: researchStatusFor(filledSlots),
      needsProof: (voiceRow?.quoteCount || 0) > 0 && proofStatus === 'none',
    };
    return { ...row, score: coverageScore(row), rankReason: rankReasonFor(row) };
  });
  return rankCoverage(rows);
}

/**
 * Highest score first: many complaints, of a purchase-blocking kind, with no proof.
 * The lowest score is a topic with few complaints that we can already prove.
 */
export function rankCoverage(rows: CoverageRow[]): CoverageRow[] {
  return [...rows].sort((left, right) => right.score - left.score
    || right.quoteCount - left.quoteCount
    || left.topic.localeCompare(right.topic));
}

export interface CoverageSummary {
  topics: number;
  withoutProof: number;
  proven: number;
  quotes: number;
  complete: number;
}

export function coverageSummary(rows: CoverageRow[]): CoverageSummary {
  return {
    topics: rows.length,
    withoutProof: rows.filter((row) => row.proofStatus === 'none').length,
    proven: rows.filter((row) => row.proofStatus === 'proven').length,
    quotes: rows.reduce((total, row) => total + row.quoteCount, 0),
    complete: rows.filter((row) => row.filledSlots >= SLOT_TOTAL).length,
  };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function proofStatusOf(value: unknown): ProofStatus {
  return value === 'needs-test' || value === 'proven' ? value : 'none';
}

/** Accepts stored or imported values and returns a complete, safe record. */
export function normalizeTopicResearch(value: unknown, index: number, makeId: (prefix: string) => string): TopicResearch {
  const source = record(value);
  const storedSlots = Array.isArray(source.slots) ? source.slots.map(record) : [];
  const slots: ResearchSlot[] = RESEARCH_SLOTS.map(({ key }) => {
    const stored = storedSlots.find((item) => item.key === key) || {};
    const sources: ResearchSource[] = Array.isArray(stored.sources) ? stored.sources.map((entry, sourceIndex) => {
      const item = record(entry);
      return {
        ...item,
        id: text(item.id) || makeId(`source-${index + 1}-${key}-${sourceIndex + 1}`),
        url: text(item.url),
        outlet: text(item.outlet),
        date: text(item.date),
      } as ResearchSource;
    }) : [];
    return { key, answer: text(stored.answer), sources };
  });
  const distinctions = Array.isArray(source.distinctions) ? source.distinctions.map((distinction, distinctionIndex) => {
    const item = record(distinction);
    return {
      ...item,
      id: text(item.id) || makeId(`distinction-${index + 1}-${distinctionIndex + 1}`),
      items: text(item.items),
      difference: text(item.difference),
    } as TopicDistinction;
  }) : [];
  const proof = record(source.proof);
  const normalized: TopicResearch = {
    ...source,
    id: text(source.id) || makeId(`topic-${index + 1}`),
    topic: text(source.topic),
    slots,
    distinctions,
    proof: { claim: text(proof.claim), measure: text(proof.measure), status: proofStatusOf(proof.status) },
    status: 'not-started',
    updatedAt: text(source.updatedAt) || new Date().toISOString(),
  };
  return { ...normalized, status: researchStatusFor(filledSlotCount(normalized)) };
}

export function normalizeProductResearch(value: unknown, makeId: (prefix: string) => string): TopicResearch[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => normalizeTopicResearch(item, index, makeId))
    .filter((item) => Boolean(item.topic.trim()));
}

/** Creates or replaces the record for one topic, keeping the rest untouched. */
export function upsertTopicResearch(records: TopicResearch[], next: TopicResearch): TopicResearch[] {
  const key = topicKey(next.topic);
  const exists = records.some((record) => topicKey(record.topic) === key || record.id === next.id);
  return exists
    ? records.map((record) => (topicKey(record.topic) === key || record.id === next.id ? next : record))
    : [...records, next];
}
