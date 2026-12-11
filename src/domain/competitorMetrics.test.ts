import { describe, expect, it } from 'vitest';
import { awarenessMix, awarenessMixLabel, durationInDays, durationLabel, longestRunningDays, longestRunningLabel, previewThumbnails } from './competitorMetrics';
import { emptyCompetitor, emptyCompetitorAd, type Competitor } from './research';

function competitorWith(ads: Array<Partial<ReturnType<typeof emptyCompetitorAd>>>): Competitor {
  const base = emptyCompetitor('c1');
  return { ...base, ads: ads.map((ad, index) => ({ ...emptyCompetitorAd(`a${index + 1}`), ...ad })) };
}

describe('durationInDays', () => {
  it('reads days, weeks, months and years', () => {
    expect(durationInDays('172 days')).toBe(172);
    expect(durationInDays('1 day')).toBe(1);
    expect(durationInDays('3 weeks')).toBe(21);
    expect(durationInDays('9 months')).toBe(270);
    expect(durationInDays('2 years')).toBe(730);
  });

  it('ignores case and surrounding spaces', () => {
    expect(durationInDays('  14 Days ')).toBe(14);
    expect(durationInDays('6 MONTHS')).toBe(180);
  });

  it('returns null when there is no readable duration', () => {
    expect(durationInDays('')).toBeNull();
    expect(durationInDays('since launch')).toBeNull();
    expect(durationInDays('days')).toBeNull();
  });
});

describe('longestRunningDays', () => {
  it('takes the longest running-for across the ads', () => {
    const competitor = competitorWith([
      { runningFor: '9 months' },
      { runningFor: '14 days' },
      { runningFor: '1 year' },
    ]);
    expect(longestRunningDays(competitor)).toBe(365);
  });

  it('falls back to the competitor longest-ad field when the ads carry no run length', () => {
    const competitor = { ...competitorWith([{ runningFor: '' }]), longestAd: '56 days' };
    expect(longestRunningDays(competitor)).toBe(56);
  });

  it('falls back to the oldest first-seen date when nothing else is recorded', () => {
    const competitor = { ...competitorWith([{ runningFor: '', firstSeen: '2026-11-11' }, { runningFor: '', firstSeen: '2026-12-01' }]), longestAd: '' };
    expect(longestRunningDays(competitor, new Date('2026-12-11T00:00:00Z'))).toBe(30);
  });

  it('returns null when the competitor has no ads and no field', () => {
    expect(longestRunningDays(emptyCompetitor('c2'))).toBeNull();
  });

  it('ignores an unreadable run length and uses the next source', () => {
    const competitor = { ...competitorWith([{ runningFor: 'a while' }]), longestAd: '93 days' };
    expect(longestRunningDays(competitor)).toBe(93);
  });
});

describe('labels', () => {
  it('pluralises one day', () => {
    expect(durationLabel(1)).toBe('1 day');
    expect(durationLabel(0)).toBe('0 days');
    expect(durationLabel(21)).toBe('21 days');
  });

  it('says so when there is no run length', () => {
    expect(longestRunningLabel(emptyCompetitor('c3'))).toBe('No run length recorded');
  });
});

describe('previewThumbnails', () => {
  it('keeps only stored thumbnails and caps the strip', () => {
    const competitor = competitorWith([
      { thumbnail: 'data:image/png;base64,AAA' },
      { thumbnail: '' },
      { thumbnail: 'data:image/png;base64,BBB' },
      { thumbnail: 'data:image/png;base64,CCC' },
      { thumbnail: 'data:image/png;base64,DDD' },
      { thumbnail: 'data:image/png;base64,EEE' },
    ]);
    expect(previewThumbnails(competitor)).toEqual([
      'data:image/png;base64,AAA',
      'data:image/png;base64,BBB',
      'data:image/png;base64,CCC',
      'data:image/png;base64,DDD',
    ]);
    expect(previewThumbnails(competitor, 2)).toHaveLength(2);
  });

  it('returns nothing when no ad has a thumbnail', () => {
    expect(previewThumbnails(competitorWith([{ thumbnail: '' }]))).toEqual([]);
  });
});

describe('awarenessMix', () => {
  it('counts each stage, biggest group first', () => {
    const competitor = competitorWith([
      { awarenessStage: 'product-aware' },
      { awarenessStage: 'product-aware' },
      { awarenessStage: 'problem-aware' },
    ]);
    expect(awarenessMix(competitor)).toEqual([
      { value: 'product-aware', label: 'Product aware', count: 2 },
      { value: 'problem-aware', label: 'Problem aware', count: 1 },
    ]);
  });

  it('keeps ads with no stage visible as Not set', () => {
    const competitor = competitorWith([
      { awarenessStage: 'most-aware' },
      { awarenessStage: '' },
      { awarenessStage: '  ' },
    ]);
    const mix = awarenessMix(competitor);
    expect(mix).toEqual([
      { value: '', label: 'Not set', count: 2 },
      { value: 'most-aware', label: 'Most aware', count: 1 },
    ]);
  });

  it('normalises spacing and underscore spellings and keeps unknown stages as written', () => {
    const competitor = competitorWith([
      { awarenessStage: 'Problem Aware' },
      { awarenessStage: 'problem_aware' },
      { awarenessStage: 'late-stage sceptic' },
    ]);
    const mix = awarenessMix(competitor);
    expect(mix[0]).toEqual({ value: 'problem-aware', label: 'Problem aware', count: 2 });
    expect(mix[1]).toEqual({ value: 'late-stage-sceptic', label: 'late-stage sceptic', count: 1 });
  });

  it('returns nothing for a competitor with no ads', () => {
    expect(awarenessMix(emptyCompetitor('c9'))).toEqual([]);
    expect(awarenessMixLabel(emptyCompetitor('c9'))).toBe('No awareness stages recorded');
  });

  it('writes a readable one-line summary', () => {
    const competitor = competitorWith([
      { awarenessStage: 'product-aware' },
      { awarenessStage: 'product-aware' },
      { awarenessStage: 'unaware' },
    ]);
    expect(awarenessMixLabel(competitor)).toBe('2 product aware · 1 unaware');
  });
});
