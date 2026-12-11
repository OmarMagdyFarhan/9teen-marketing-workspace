import { MESSAGE_ASPECTS } from './constants';
import type { Message } from './types';

export type CanonicalAspect = (typeof MESSAGE_ASPECTS)[number]['value'];

export interface AspectTopicGroup {
  /** Canonical aspect selected for this grouping operation. */
  aspect: CanonicalAspect;
  /** Exact topic value from the quote; missing or empty values normalize to ''. */
  topic: string;
  /** Exact, unique Message.id values represented by this group. */
  quoteIds: string[];
  /** Exact, unique source IDs represented by these quotes. */
  sourceIds: string[];
  quoteCount: number;
  distinctSourceCount: number;
}

const canonicalAspects = new Set<string>(MESSAGE_ASPECTS.map(({ value }) => value));

/**
 * Groups actual extracted quote messages for one canonical aspect by exact topic value.
 * Missing/null/empty topics share an empty topic bucket, which remains distinct from any
 * non-empty topic label. Quote and source IDs are deduplicated within each group.
 */
export function groupAspectTopics(
  messages: readonly Message[],
  selectedAspect: CanonicalAspect,
): AspectTopicGroup[] {
  if (!canonicalAspects.has(selectedAspect)) return [];

  const groups = new Map<string, { aspect: CanonicalAspect; topic: string; quoteIds: Set<string>; sourceIds: Set<string> }>();

  for (const message of messages) {
    if (message.aspect !== selectedAspect) continue;
    const topic = typeof message.topic === 'string' ? message.topic : '';
    // Tuple encoding prevents collisions even if a topic contains delimiter characters.
    const key = JSON.stringify([selectedAspect, topic]);
    let group = groups.get(key);
    if (!group) {
      group = { aspect: selectedAspect, topic, quoteIds: new Set<string>(), sourceIds: new Set<string>() };
      groups.set(key, group);
    }
    if (typeof message.id === 'string') group.quoteIds.add(message.id);
    if (typeof message.sourceId === 'string') group.sourceIds.add(message.sourceId);
  }

  return [...groups.values()].map(({ aspect, topic, quoteIds, sourceIds }) => {
    const quoteIdList = [...quoteIds];
    const sourceIdList = [...sourceIds];
    return {
      aspect,
      topic,
      quoteIds: quoteIdList,
      sourceIds: sourceIdList,
      quoteCount: quoteIdList.length,
      distinctSourceCount: sourceIdList.length,
    };
  });
}
