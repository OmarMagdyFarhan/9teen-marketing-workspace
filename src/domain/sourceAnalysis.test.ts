import { describe, expect, it } from 'vitest';
import { buildSourceAnalysis } from './sourceAnalysis';
import type { Message, SourceRecord } from './types';
const source = (id: string, topic: string, aspect = '', type = ''): SourceRecord => ({ id, originalText: id, customerName: '', source: 'Interview', topic, aspect, type, reviewDate: '', dateAdded: '' });
const quote = (id: string, sourceId: string): Message => ({ id, sourceId, text: id, customerName: '', source: 'Interview', aspect: '', type: '', topic: '', dateCreated: '', dateAdded: '', reviewDate: '', startOffset: null, endOffset: null, anchorFingerprint: '', anchorStatus: 'unanchored' });
describe('buildSourceAnalysis', () => {
  it('counts Sources once regardless of their number of Quotes and includes Sources without Quotes', () => {
    const result = buildSourceAnalysis([source('s1', ' Pricing '), source('s2', 'pricing'), source('s3', '')], [quote('q1', 's1'), quote('q2', 's1'), quote('q3', 's2')]);
    expect(result.sourceCount).toBe(3);
    expect(result.quoteCount).toBe(3);
    expect(result.groups.find((group) => group.key === 'pricing')).toMatchObject({ sourceCount: 2, quoteCount: 3, sourceIds: ['s1', 's2'] });
    expect(result.unassignedTopicSourceCount).toBe(1);
    expect(result.uniqueTopicCount).toBe(1);
  });
  it('keeps classification counts and unique values separate', () => {
    const result = buildSourceAnalysis([source('s1', 'A', 'Motivation', 'pain-point'), source('s2', 'B', ' motivation ', 'pain-point'), source('s3', 'C')], []);
    expect(result.classifiedAspectSourceCount).toBe(2);
    expect(result.uniqueAspectCount).toBe(1);
    expect(result.classifiedTypeSourceCount).toBe(2);
    expect(result.uniqueTypeCount).toBe(1);
  });
});
