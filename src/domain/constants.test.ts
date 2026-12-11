import { describe, expect, it } from 'vitest';
import {
  aspectLabel,
  isLegacyAspect,
  LEGACY_ASPECT_FILTER_VALUE,
  LEGACY_MESSAGE_ASPECTS,
  MESSAGE_ASPECTS,
  MESSAGE_TYPES,
  migrateClassification,
  typesForAspect,
} from './constants';

describe('message aspect taxonomy boundary', () => {
  it('exposes the three canonical aspect families', () => {
    expect(MESSAGE_ASPECTS.map((item) => item.value)).toEqual(['motivation', 'value', 'anxiety']);
    expect(MESSAGE_ASPECTS.map((item) => item.en)).toEqual(['Motivation', 'Value', 'Anxiety']);
  });

  it('exposes exactly the valid types for each family', () => {
    expect(typesForAspect('motivation').map((item) => item.value)).toEqual([
      'desired-outcome', 'pain-point', 'purchase-prompt',
    ]);
    expect(typesForAspect('value').map((item) => item.value)).toEqual([
      'dealbreaker', 'delightful-feature', 'unique-benefit',
    ]);
    expect(typesForAspect('anxiety').map((item) => item.en)).toEqual([
      'Uncertainties', 'Objections', 'Perceived Risks',
    ]);
    expect(typesForAspect('anxiety').map((item) => item.value)).toEqual([
      'uncertainty', 'objection', 'perceived-risk',
    ]);
  });

  it('exposes all types when no aspect is selected', () => {
    expect(typesForAspect('')).toEqual(MESSAGE_TYPES);
    expect(typesForAspect('').map((item) => item.value)).toHaveLength(9);
  });

  it('migrates recognized legacy aspect and type pairs into their canonical family', () => {
    expect(migrateClassification('pain', 'pain-point')).toMatchObject({
      aspect: 'motivation', type: 'pain-point', legacyAspect: 'pain', reviewRequired: false,
    });
    expect(migrateClassification('desire', 'desired-outcome')).toMatchObject({
      aspect: 'motivation', type: 'desired-outcome', legacyAspect: 'desire', reviewRequired: false,
    });
    expect(migrateClassification('outcome', 'purchase-prompt')).toMatchObject({
      aspect: 'motivation', type: 'purchase-prompt', legacyAspect: 'outcome', reviewRequired: false,
    });
    expect(migrateClassification('objection-legacy', 'objection')).toMatchObject({
      aspect: 'anxiety', type: 'objection', legacyAspect: 'objection-legacy', reviewRequired: false,
    });
  });

  it('infers a canonical family from a recognized type when aspect is empty', () => {
    expect(migrateClassification('', 'perceived-risk')).toEqual({
      aspect: 'anxiety', type: 'perceived-risk', reviewRequired: false,
    });
  });

  it('flags contradictory known pairs for review without discarding original values', () => {
    expect(migrateClassification('pain', 'dealbreaker')).toEqual({
      aspect: '', type: 'dealbreaker', legacyAspect: 'pain', reviewRequired: true,
    });
    expect(migrateClassification('value', 'uncertainty')).toEqual({
      aspect: '', type: 'uncertainty', reviewRequired: true,
    });
  });

  it('flags unknown aspects or types for review and retains their original values', () => {
    expect(migrateClassification('unrecognized-aspect', 'uncertainty')).toEqual({
      aspect: 'anxiety', type: 'uncertainty', legacyAspect: 'unrecognized-aspect', reviewRequired: true,
    });
    expect(migrateClassification('pain', 'unrecognized-type')).toEqual({
      aspect: 'motivation', type: 'unrecognized-type', legacyAspect: 'pain',
      legacyType: 'unrecognized-type', reviewRequired: true,
    });
  });

  it('continues to identify and label legacy aspects, including the unmapped filter bucket', () => {
    expect(isLegacyAspect('motivation')).toBe(false);
    expect(isLegacyAspect('value')).toBe(false);
    expect(isLegacyAspect('anxiety')).toBe(false);
    expect(isLegacyAspect('pain')).toBe(true);
    expect(isLegacyAspect('')).toBe(false);

    expect(LEGACY_MESSAGE_ASPECTS.map((item) => item.value)).toEqual([
      'pain', 'desire', 'objection-legacy', 'outcome',
    ]);
    expect(aspectLabel('pain')).toBe('Pain (legacy)');
    expect(aspectLabel(LEGACY_ASPECT_FILTER_VALUE)).toBe('Legacy / unmapped');
  });
});
