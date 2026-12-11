import { describe, expect, it } from 'vitest';
import type { Message } from './types';
import { groupAspectTopics } from './aspectTopics';

const quote = (id: string, sourceId: string, aspect: string, topic: string): Message => ({
  id,
  sourceId,
  aspect,
  topic,
  type: 'kind',
  source: 'review',
  reviewDate: '2024-01-01',
  dateAdded: '2024-01-01',
  text: `Quote ${id}`,
  customerName: '',
  dateCreated: '2024-01-01',
  startOffset: null,
  endOffset: null,
  anchorFingerprint: '',
  anchorStatus: 'unanchored',
});

describe('groupAspectTopics', () => {
  it('returns only topics and exact quotes within the selected canonical aspect', () => {
    const messages = [
      quote('q1', 's1', 'motivation', 'Trust'),
      quote('q2', 's1', 'motivation', 'Trust'),
      quote('q3', 's2', 'motivation', 'Ease'),
      quote('q4', 's3', 'value', 'Trust'),
      quote('q5', 's4', 'anxiety', 'Trust'),
    ];

    expect(groupAspectTopics(messages, 'motivation')).toEqual([
      { aspect: 'motivation', topic: 'Trust', quoteIds: ['q1', 'q2'], sourceIds: ['s1'], quoteCount: 2, distinctSourceCount: 1 },
      { aspect: 'motivation', topic: 'Ease', quoteIds: ['q3'], sourceIds: ['s2'], quoteCount: 1, distinctSourceCount: 1 },
    ]);
    expect(groupAspectTopics(messages, 'value')).toEqual([
      { aspect: 'value', topic: 'Trust', quoteIds: ['q4'], sourceIds: ['s3'], quoteCount: 1, distinctSourceCount: 1 },
    ]);
  });

  it('deduplicates repeated quote IDs and counts distinct source IDs', () => {
    const messages = [
      quote('q1', 's1', 'value', 'Savings'),
      quote('q1', 's1', 'value', 'Savings'),
      quote('q2', 's1', 'value', 'Savings'),
      quote('q3', 's2', 'value', 'Savings'),
    ];

    expect(groupAspectTopics(messages, 'value')).toEqual([
      { aspect: 'value', topic: 'Savings', quoteIds: ['q1', 'q2', 'q3'], sourceIds: ['s1', 's2'], quoteCount: 3, distinctSourceCount: 2 },
    ]);
  });

  it('handles absent, null, and empty topics as a safe empty-topic group', () => {
    const noTopic = { ...quote('q1', 's1', 'anxiety', ''), topic: undefined as unknown as string };
    const nullTopic = { ...quote('q2', 's2', 'anxiety', ''), topic: null as unknown as string };
    const messages = [noTopic, nullTopic, quote('q3', 's3', 'anxiety', ''), quote('q4', 's4', 'anxiety', 'Unclassified')];

    expect(groupAspectTopics(messages, 'anxiety')).toEqual([
      { aspect: 'anxiety', topic: '', quoteIds: ['q1', 'q2', 'q3'], sourceIds: ['s1', 's2', 's3'], quoteCount: 3, distinctSourceCount: 3 },
      { aspect: 'anxiety', topic: 'Unclassified', quoteIds: ['q4'], sourceIds: ['s4'], quoteCount: 1, distinctSourceCount: 1 },
    ]);
  });

  it('safely returns no groups for empty input or a non-canonical runtime aspect', () => {
    expect(groupAspectTopics([], 'motivation')).toEqual([]);
    expect(groupAspectTopics([quote('q1', 's1', 'legacy', 'Topic')], 'motivation')).toEqual([]);
    expect(groupAspectTopics([quote('q1', 's1', 'value', 'Topic')], 'legacy' as 'motivation')).toEqual([]);
  });

  it('keeps exact topic values distinct without delimiter-based key collisions', () => {
    const messages = [
      quote('q1', 's1', 'motivation', 'A|B'),
      quote('q2', 's2', 'motivation', 'A'),
      quote('q3', 's3', 'motivation', 'B'),
    ];

    expect(groupAspectTopics(messages, 'motivation').map(({ topic, quoteIds }) => [topic, quoteIds])).toEqual([
      ['A|B', ['q1']],
      ['A', ['q2']],
      ['B', ['q3']],
    ]);
  });
});
