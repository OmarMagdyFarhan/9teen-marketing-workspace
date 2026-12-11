import { AWARENESS_STAGES } from './constants';
import type { AwarenessLevel, Strategy } from './types';

type BriefRow = { label: string; value: string };
type BriefSection = { title: string; rows: BriefRow[] };

const value = (group: Record<string, unknown> | undefined, key: string): string => {
  const item = group?.[key];
  return typeof item === 'string' ? item : '';
};

function readValue(current: Record<string, unknown>, legacy: Record<string, unknown>, currentKey: string, legacyKey: string): string {
  const currentValue = value(current, currentKey);
  return currentValue.trim() ? currentValue : value(legacy, legacyKey);
}

export function buildBriefSections(level: AwarenessLevel): BriefSection[] {
  const strategy = level.strategy as Strategy;
  const oneReader = strategy.oneReader as Record<string, unknown>;
  const originalReader = strategy.originalReader as Record<string, unknown>;
  const idea = strategy.oneBigIdea as Record<string, unknown>;
  const originalIdea = strategy.originalBigIdea as Record<string, unknown>;
  const promise = strategy.onePromise as Record<string, unknown>;
  const originalPromise = strategy.originalPromise as Record<string, unknown>;
  const stage = AWARENESS_STAGES.find((item) => item.value === level.stage);
  const newStage = AWARENESS_STAGES.find((item) => item.value === strategy.newStage);
  const section = (title: string, rows: BriefRow[]): BriefSection => ({ title, rows: rows.filter((row) => row.value.trim().length > 0) });

  const sections = [
    section('Message to Match', [{ label: 'Entry message', value: value(strategy, 'messageToMatch') }]),
    section('Starting Stage of Awareness', [{ label: 'Starting stage', value: stage ? stage.en : level.stage }]),
    section('One Reader', [
      { label: 'Desire unfulfilled', value: readValue(oneReader, originalReader, 'desireUnfulfilled', 'desire') },
      { label: 'Goal unachieved', value: readValue(oneReader, originalReader, 'goalUnachieved', 'goal') },
      { label: 'Been failed by', value: readValue(oneReader, originalReader, 'beenFailedBy', 'failedby') },
      { label: 'How this matches values', value: readValue(oneReader, originalReader, 'matchesValues', 'value') },
      { label: 'Past regrets', value: readValue(oneReader, originalReader, 'pastRegrets', 'regrets') },
      { label: 'Need to believe to buy', value: readValue(oneReader, originalReader, 'needToBelieve', 'certain') },
    ]),
    section('One Big Idea', [
      { label: 'Core hook', value: readValue(idea, originalIdea, 'hook', 'idea') || value(strategy, 'bigIdea') },
      { label: 'Feature 1', value: readValue(idea, originalIdea, 'feature1', 'feature1') },
      { label: 'Feature 2', value: readValue(idea, originalIdea, 'feature2', 'feature2') },
      { label: 'Other', value: readValue(idea, originalIdea, 'other', 'other') },
    ]),
    section('One Promise', [
      { label: 'Success metric', value: readValue(promise, originalPromise, 'metric', 'successMetric') || readValue(promise, originalPromise, 'successMetric', 'successMetric') },
      { label: 'Consequence', value: readValue(promise, originalPromise, 'consequence', 'consequence') },
      { label: 'Time period', value: readValue(promise, originalPromise, 'timePeriod', 'timePeriod') },
    ]),
  ];
  if (newStage) sections.push(section('New Stage of Awareness', [{ label: 'New stage', value: newStage.en }]));
  return sections.filter((item) => item.rows.length > 0);
}

export function briefAsMarkdown(sections: BriefSection[]): string {
  return sections.map((section) => `## ${section.title}\n\n${section.rows.map((row) => `- **${row.label}:** ${row.value}`).join('\n')}`).join('\n\n');
}

export function hasNonLatinCharacters(text: string): boolean {
  return Array.from(text).some((character) => /\p{L}/u.test(character) && !/\p{Script=Latin}/u.test(character));
}

export function nonLatinCount(text: string): number {
  return Array.from(text).filter((character) => /\p{L}/u.test(character) && !/\p{Script=Latin}/u.test(character)).length;
}
