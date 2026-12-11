import type { AwarenessStage, PivotConfig } from './types';

export const AWARENESS_STAGES: { value: AwarenessStage; en: string; descriptionEn: string }[] = [
  { value: 'unaware', en: 'Unaware',  descriptionEn: 'Not yet connecting a need to a problem.' },
  { value: 'problem-aware', en: 'Problem Aware',  descriptionEn: 'Recognizes the problem and its costs.' },
  { value: 'solution-aware', en: 'Solution Aware',  descriptionEn: 'Knows possible solution approaches.' },
  { value: 'product-aware', en: 'Product Aware',  descriptionEn: 'Knows the offer and is weighing fit.' },
  { value: 'most-aware', en: 'Most Aware',  descriptionEn: 'Understands the offer and needs a reason to act.' },
];

export type TaxonomyFamily = 'motivation' | 'value' | 'anxiety';
export const MESSAGE_ASPECTS: { value: TaxonomyFamily; en: string }[] = [
  { value: 'motivation', en: 'Motivation' },
  { value: 'value', en: 'Value' },
  { value: 'anxiety', en: 'Anxiety' },
];
export const LEGACY_MESSAGE_ASPECTS = [
  { value: 'pain', en: 'Pain (legacy)' },
  { value: 'desire', en: 'Desire (legacy)' },
  { value: 'objection-legacy', en: 'Objection (legacy)' },
  { value: 'outcome', en: 'Outcome (legacy)' },
];
export const LEGACY_ASPECT_FILTER_VALUE = '__voiceflow_unmapped_legacy_aspect__';
export const MESSAGE_TYPES = [
  { value: 'desired-outcome', family: 'motivation', en: 'Desired Outcomes' },
  { value: 'pain-point', family: 'motivation', en: 'Pain Points / Problems' },
  { value: 'purchase-prompt', family: 'motivation', en: 'Purchase Prompts' },
  { value: 'dealbreaker', family: 'value', en: 'Dealbreaker Needs / Requirements' },
  { value: 'delightful-feature', family: 'value', en: 'Delightful Product Features' },
  { value: 'unique-benefit', family: 'value', en: 'Unique Benefits & Advantages' },
  { value: 'uncertainty', family: 'anxiety', en: 'Uncertainties' },
  { value: 'objection', family: 'anxiety', en: 'Objections' },
  { value: 'perceived-risk', family: 'anxiety', en: 'Perceived Risks' },
];
const FAMILY_VALUES = new Set<string>(MESSAGE_ASPECTS.map((item) => item.value));
const TYPE_MAP = new Map(MESSAGE_TYPES.map((item) => [item.value, item]));
const LEGACY_ASPECT_FAMILY: Record<string, TaxonomyFamily> = { pain: 'motivation', desire: 'motivation', outcome: 'motivation', objection: 'anxiety', 'objection-legacy': 'anxiety' };

export function migrateClassification(aspectValue: string, typeValue: string) {
  const originalAspect = aspectValue || '';
  const originalType = typeValue || '';
  const knownType = TYPE_MAP.get(originalType);
  const currentFamily = FAMILY_VALUES.has(originalAspect) ? originalAspect as TaxonomyFamily : null;
  const legacyFamily = LEGACY_ASPECT_FAMILY[originalAspect] || null;
  let aspect: string = currentFamily || legacyFamily || '';
  const type = knownType?.value || originalType;
  let reviewRequired = false;
  if (knownType && aspect && knownType.family !== aspect) { aspect = ''; reviewRequired = true; }
  else if (knownType && !aspect) aspect = knownType.family;
  if ((originalAspect && !currentFamily && !legacyFamily) || (originalType && !knownType) || (knownType && legacyFamily && knownType.family !== legacyFamily)) reviewRequired = true;
  return { aspect, type, ...(originalAspect && !currentFamily ? { legacyAspect: originalAspect } : {}), ...(originalType && !knownType ? { legacyType: originalType } : {}), reviewRequired };
}

export function isLegacyAspect(value: string): boolean { return Boolean(value) && !FAMILY_VALUES.has(value); }
export function typesForAspect(aspect: string) { return aspect && FAMILY_VALUES.has(aspect) ? MESSAGE_TYPES.filter((item) => item.family === aspect) : MESSAGE_TYPES; }

export const PIVOT_DIMENSIONS = [
  { value: 'topic', en: 'Topic',  kind: 'text' },
  { value: 'aspect', en: 'Aspect',  kind: 'category' },
  { value: 'type', en: 'Type',  kind: 'category' },
  { value: 'source', en: 'Source',  kind: 'text' },
  { value: 'sentiment', en: 'Sentiment',  kind: 'category' },
  { value: 'reviewDate', en: 'Review date',  kind: 'date' },
  { value: 'dateAdded', en: 'Date added',  kind: 'date' },
] as const;

export const DEFAULT_PIVOT: PivotConfig = {
  rows: ['aspect'], columns: [], values: ['quote-count'],
  groupBy: ['aspect'],
  compareBy: '', mode: 'stacked', view: 'table', sort: 'count-desc', filters: {},
  search: '',
  setupOpen: true,
  analysisMode: 'custom',
};

export function stageLabel(stage: string): string {
  const found = AWARENESS_STAGES.find((item) => item.value === stage);
  return found ? found.en : stage;
}

export function dimensionLabel(key: string): string {
  const found = PIVOT_DIMENSIONS.find((item) => item.value === key);
  return found ? found.en : key;
}

export function fieldLabel(value: string, options: readonly { value: string; en: string }[]): string {
  const found = options.find((option) => option.value === value);
  return found ? found.en : (value || 'Unclassified');
}

export function aspectLabel(value: string): string {
  if (value === LEGACY_ASPECT_FILTER_VALUE) return 'Legacy / unmapped';
  return fieldLabel(value, [...MESSAGE_ASPECTS, ...LEGACY_MESSAGE_ASPECTS]);
}
