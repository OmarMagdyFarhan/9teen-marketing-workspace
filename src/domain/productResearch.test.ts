import { describe, expect, it } from 'vitest';
import {
  COMPLAINT_WEIGHTS,
  coverageRows,
  coverageScore,
  coverageSummary,
  emptyTopicResearch,
  filledSlotCount,
  isSlotFilled,
  normalizeProductResearch,
  rankCoverage,
  rankReasonFor,
  researchStatusFor,
  SLOT_TOTAL,
  topicVoice,
  upsertTopicResearch,
} from './productResearch';
import type { Message, TopicResearch } from './types';

function message(id: string, topic: string, text: string, type = 'pain-point', sourceId = 'source-1'): Message {
  return { id, topic, text, type, sourceId } as unknown as Message;
}

const messages = [
  message('m1', 'Pilling', 'It pilled after one wash', 'dealbreaker', 'source-1'),
  message('m2', 'Pilling', 'Bobbles everywhere on the shoulder', 'objection', 'source-2'),
  message('m3', 'Pilling', 'Looks worn after a week', 'pain-point', 'source-2'),
  message('m4', 'Sizing & fit', 'Runs small', 'pain-point', 'source-3'),
  message('m5', 'Warmth', 'I wish it felt warmer', 'desired-outcome', 'source-4'),
  message('m6', '', 'No topic on this one'),
];

function answered(topic: string, keys: number): TopicResearch {
  const record = emptyTopicResearch(topic, `topic-${topic}`);
  return {
    ...record,
    slots: record.slots.map((slot, index) => (index < keys ? { ...slot, answer: 'Answered' } : slot)),
  };
}

describe('research slots', () => {
  it('ships seven fixed slots in order', () => {
    const record = emptyTopicResearch('Pilling', 'topic-1');
    expect(record.slots).toHaveLength(SLOT_TOTAL);
    expect(record.slots.map((slot) => slot.key)).toEqual(['cause', 'fix', 'measurement', 'benchmark', 'market', 'ours', 'distinction']);
    expect(record.slots.every((slot) => slot.answer === '' && slot.sources.length === 0)).toBe(true);
  });

  it('counts an answered slot only when it holds an answer or a source', () => {
    const record = emptyTopicResearch('Pilling', 'topic-1');
    expect(filledSlotCount(record)).toBe(0);
    const withAnswer = { ...record, slots: record.slots.map((slot) => (slot.key === 'cause' ? { ...slot, answer: 'Short fibres' } : slot)) };
    expect(isSlotFilled(withAnswer, 'cause')).toBe(true);
    expect(filledSlotCount(withAnswer)).toBe(1);
    const withSource = { ...record, slots: record.slots.map((slot) => (slot.key === 'benchmark' ? { ...slot, sources: [{ id: 's1', url: 'https://example.org', outlet: 'Lab', date: '2025-01-01' }] } : slot)) };
    expect(isSlotFilled(withSource, 'benchmark')).toBe(true);
  });

  it('counts the distinction slot as answered when the distinction list has an entry', () => {
    const record = emptyTopicResearch('Pilling', 'topic-1');
    const withDistinction = { ...record, distinctions: [{ id: 'd1', items: 'Pilling vs fading', difference: 'Bobbles versus colour loss.' }] };
    expect(isSlotFilled(withDistinction, 'distinction')).toBe(true);
    expect(filledSlotCount(withDistinction)).toBe(1);
  });

  it('derives the research status from how many slots are answered', () => {
    expect(researchStatusFor(0)).toBe('not-started');
    expect(researchStatusFor(1)).toBe('in-progress');
    expect(researchStatusFor(6)).toBe('in-progress');
    expect(researchStatusFor(7)).toBe('complete');
  });
});

describe('product research coverage', () => {
  it('counts VOC quotes and distinct sources per topic', () => {
    const voice = topicVoice(messages);
    const pilling = voice.find((row) => row.topic === 'Pilling');
    expect(pilling).toMatchObject({ quoteCount: 3, sourceCount: 2, blockingCount: 2 });
  });

  it('weights purchase-blocking complaints above annoyances and opportunities', () => {
    expect(COMPLAINT_WEIGHTS.dealbreaker).toBeGreaterThan(COMPLAINT_WEIGHTS['pain-point']);
    expect(COMPLAINT_WEIGHTS['pain-point']).toBeGreaterThan(COMPLAINT_WEIGHTS['desired-outcome']);
    const voice = topicVoice(messages);
    const pilling = voice.find((row) => row.topic === 'Pilling')!;
    const warmth = voice.find((row) => row.topic === 'Warmth')!;
    expect(pilling.weightedVolume).toBeGreaterThan(warmth.weightedVolume);
  });

  it('raises the score when there is no proof and lowers it when there is', () => {
    const none = coverageScore({ weightedVolume: 10, proofStatus: 'none' });
    const needsTest = coverageScore({ weightedVolume: 10, proofStatus: 'needs-test' });
    const proven = coverageScore({ weightedVolume: 10, proofStatus: 'proven' });
    expect(none).toBeGreaterThan(needsTest);
    expect(needsTest).toBeGreaterThan(proven);
  });

  it('ranks many purchase-blocking complaints with no proof above few annoying ones we can prove', () => {
    const records: TopicResearch[] = [
      { ...answered('Sizing & fit', 7), proof: { claim: 'True to size', measure: '2% shrink', status: 'proven' } },
    ];
    const rows = rankCoverage(coverageRows(messages, records));
    expect(rows[0].topic).toBe('Pilling');
    expect(rows[0].rankReason).toBe('3 complaints · 2 block a purchase · no proof');
    const order = rows.map((row) => row.topic);
    // A single proven annoyance still outranks a desired outcome, which is an opportunity rather than a failure.
    expect(order.indexOf('Sizing & fit')).toBeLessThan(order.indexOf('Warmth'));
    expect(order[order.length - 1]).toBe('Warmth');
  });

  it('explains the rank in a short phrase on every row', () => {
    const rows = coverageRows(messages, []);
    rows.forEach((row) => expect(row.rankReason).toMatch(/complaints? · .* · (no proof|needs test|proven)/));
    expect(rankReasonFor({ quoteCount: 1, blockingCount: 0, proofStatus: 'proven' })).toBe('1 complaint · none block a purchase · proven');
  });

  it('shows how many of the seven slots are answered and which are missing', () => {
    const rows = coverageRows(messages, [answered('Pilling', 2)]);
    const pilling = rows.find((row) => row.topic === 'Pilling')!;
    expect(pilling.filledSlots).toBe(2);
    expect(pilling.researchStatus).toBe('in-progress');
    expect(pilling.missingSlots).toHaveLength(5);
    expect(pilling.missingSlots[0]).toBe('measurement');
  });

  it('merges tracked topics with topics that only exist in customer voice', () => {
    const rows = coverageRows(messages, [emptyTopicResearch('Hood & cap', 'topic-1')]);
    expect(rows.map((row) => row.topic).sort()).toEqual(['Hood & cap', 'Pilling', 'Sizing & fit', 'Warmth']);
    const hood = rows.find((row) => row.topic === 'Hood & cap')!;
    expect(hood).toMatchObject({ quoteCount: 0, proofStatus: 'none', filledSlots: 0, researchStatus: 'not-started' });
  });

  it('flags a topic as needing proof only when it has complaints and no proof', () => {
    const rows = coverageRows(messages, []);
    expect(rows.find((row) => row.topic === 'Pilling')?.needsProof).toBe(true);
    const proven = coverageRows(messages, [{ ...emptyTopicResearch('Pilling', 't'), proof: { claim: 'x', measure: 'y', status: 'proven' } }]);
    expect(proven.find((row) => row.topic === 'Pilling')?.needsProof).toBe(false);
  });

  it('summarizes the coverage board', () => {
    const summary = coverageSummary(coverageRows(messages, [answered('Pilling', 7)]));
    expect(summary).toMatchObject({ topics: 3, quotes: 5, complete: 1 });
  });
});

describe('product research records', () => {
  it('normalizes stored records and fills defaults', () => {
    const records = normalizeProductResearch([
      {
        topic: 'Pilling',
        slots: [{ key: 'cause', answer: 'Short fibres', sources: [{ url: 'https://example.org', outlet: 'Lab' }] }],
        distinctions: [{ items: 'Combed vs carded', difference: 'Combing removes short fibres.' }],
        proof: { claim: 'Low pill', status: 'proven' },
      },
      { topic: '   ' },
      { slots: [] },
    ], (prefix) => `${prefix}-id`);
    expect(records).toHaveLength(1);
    const record = records[0];
    expect(record.topic).toBe('Pilling');
    expect(record.slots).toHaveLength(SLOT_TOTAL);
    expect(record.slots[0]).toMatchObject({ key: 'cause', answer: 'Short fibres' });
    expect(record.slots[0].sources[0]).toMatchObject({ url: 'https://example.org', outlet: 'Lab', date: '' });
    expect(record.slots[0].sources[0].id).toBeTruthy();
    expect(record.distinctions[0]).toMatchObject({ items: 'Combed vs carded', difference: 'Combing removes short fibres.' });
    expect(record.proof).toMatchObject({ claim: 'Low pill', measure: '', status: 'proven' });
    expect(record.status).toBe('in-progress');
  });

  it('gives a topic without distinctions an empty list instead of failing', () => {
    const records = normalizeProductResearch([{ topic: 'Warmth' }], (prefix) => prefix);
    expect(records[0].distinctions).toEqual([]);
    expect(records[0].slots).toHaveLength(SLOT_TOTAL);
  });

  it('rejects an unknown proof status and falls back to no proof', () => {
    const records = normalizeProductResearch([{ topic: 'Pilling', proof: { status: 'maybe' } }], (prefix) => prefix);
    expect(records[0].proof.status).toBe('none');
  });

  it('recomputes a stored status from the slots instead of trusting it', () => {
    const records = normalizeProductResearch([{ topic: 'Pilling', status: 'complete' }], (prefix) => prefix);
    expect(records[0].status).toBe('not-started');
  });

  it('replaces the record for the same topic instead of duplicating it', () => {
    const first = { ...emptyTopicResearch('Pilling', 'topic-1') };
    const next = { ...first, slots: first.slots.map((slot) => (slot.key === 'cause' ? { ...slot, answer: 'Short fibres' } : slot)) };
    const records = upsertTopicResearch([first], next);
    expect(records).toHaveLength(1);
    expect(records[0].slots[0].answer).toBe('Short fibres');
  });

  it('adds a new record for an untracked topic and matches topics case-insensitively', () => {
    const records = upsertTopicResearch([emptyTopicResearch('Pilling', 'topic-1')], emptyTopicResearch('Warmth', 'topic-2'));
    expect(records.map((record) => record.topic)).toEqual(['Pilling', 'Warmth']);
    const merged = upsertTopicResearch([emptyTopicResearch('Pilling', 'topic-1')], { ...emptyTopicResearch('pilling', 'topic-2'), proof: { claim: 'q', measure: '', status: 'none' } });
    expect(merged).toHaveLength(1);
    expect(merged[0].proof.claim).toBe('q');
  });
});
