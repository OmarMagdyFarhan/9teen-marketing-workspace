import { describe, expect, it } from 'vitest';
import {
  applyCompetitorImport,
  normalizeImportedThumbnail,
  parseCompetitorImport,
  planCompetitorImport,
} from './competitorImport';
import { emptyCompetitor, emptyCompetitorAd, type Competitor } from './research';
import { THUMBNAIL_MAX_CHARS } from './thumbnail';

const id = (prefix: string) => `${prefix}-id`;

function fakeThumbnail(chars: number): string {
  const head = 'data:image/jpeg;base64,';
  return head + 'A'.repeat(Math.max(0, chars - head.length));
}

function existingCompetitor(overrides: Partial<Competitor> = {}): Competitor {
  return { ...emptyCompetitor('c1'), name: 'Local Basics', url: 'https://localbasics.example', ads: [], ...overrides };
}

function file(competitors: unknown): string {
  return JSON.stringify({ competitors });
}

describe('import file validation', () => {
  it('rejects invalid JSON', () => {
    const result = parseCompetitorImport('{ not json');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('This file is not valid JSON.');
  });

  it('rejects the wrong top-level shape', () => {
    const result = parseCompetitorImport(JSON.stringify({ rows: [] }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('array of competitors');
  });

  it('rejects an empty file', () => {
    const result = parseCompetitorImport(file([]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('no competitors');
  });

  it('rejects the whole file when one competitor has no name, naming it', () => {
    const result = parseCompetitorImport(file([{ name: 'Acme' }, { url: 'https://x.example' }]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('Competitor 2 has no name.');
  });

  it('rejects ads that are not an array', () => {
    const result = parseCompetitorImport(file([{ name: 'Acme', ads: 'nope' }]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('not an array');
  });

  it('accepts a bare array and an object with competitors', () => {
    expect(parseCompetitorImport(JSON.stringify([{ name: 'Acme' }])).ok).toBe(true);
    expect(parseCompetitorImport(file([{ name: 'Acme' }])).ok).toBe(true);
  });

  it('reads an ad with every field', () => {
    const result = parseCompetitorImport(file([{
      name: 'Acme',
      ads: [{ adUrl: 'https://ad.example/1', format: 'carousel', hook: 'Hook', angle: 'Angle', structure: 'Hook, proof', proof: 'Grade 4', firstSeen: '2026-09-01', running: false, runningFor: '3 months', whyItWorks: 'Because', whatToSteal: 'The layout', origin: 'claude', verifyStatus: 'verified' }],
    }]));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.competitors[0].ads?.[0]).toMatchObject({ adUrl: 'https://ad.example/1', format: 'carousel', running: false, origin: 'claude' });
  });
});

describe('import planning', () => {
  const existing = [existingCompetitor({ ads: [{ ...emptyCompetitorAd('a1'), adUrl: 'https://ad.example/1' }] })];

  it('matches by url before name, ignoring case and trailing slashes', () => {
    const plan = planCompetitorImport(existing, [{ name: 'A different name', url: 'https://LocalBasics.example/' }]);
    expect(plan.matches[0].matchedBy).toBe('url');
    expect(plan.updated).toBe(1);
    expect(plan.created).toBe(0);
  });

  it('matches by trimmed, case-insensitive name when the url differs', () => {
    const plan = planCompetitorImport(existing, [{ name: '  local BASICS ', url: 'https://other.example' }]);
    expect(plan.matches[0].matchedBy).toBe('name');
  });

  it('creates a competitor that matches nothing', () => {
    const plan = planCompetitorImport(existing, [{ name: 'Brand New', url: 'https://new.example' }]);
    expect(plan.created).toBe(1);
    expect(plan.updated).toBe(0);
    expect(plan.matches[0].matchedBy).toBe('new');
  });

  it('counts ads as updated when the ad url already exists, otherwise added', () => {
    const plan = planCompetitorImport(existing, [{
      name: 'Local Basics',
      ads: [{ adUrl: 'https://ad.example/1' }, { adUrl: 'https://ad.example/2' }, { adUrl: 'https://ad.example/2' }],
    }]);
    expect(plan.adsUpdated).toBe(1);
    expect(plan.adsAdded).toBe(2);
    expect(plan.totalAds).toBe(3);
  });

  it('reports how many competitors already exist and how many change nothing', () => {
    const plan = planCompetitorImport(existing, [{ name: 'Local Basics' }, { name: 'Fresh', url: 'https://fresh.example' }]);
    expect(plan.updated).toBe(1);
    expect(plan.created).toBe(1);
    expect(plan.unchanged).toBe(1);
  });
});

describe('applying an import', () => {
  it('updates fields in place and never duplicates the competitor', () => {
    const existing = [existingCompetitor()];
    const plan = planCompetitorImport(existing, [{ name: 'local basics', price: 'EGP 1,400', hook: 'New hook' }]);
    const next = applyCompetitorImport(existing, plan, id);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ name: 'local basics', price: 'EGP 1,400', hook: 'New hook', url: 'https://localbasics.example' });
  });

  it('does not let an empty incoming field erase a stored one', () => {
    const existing = [existingCompetitor({ price: 'EGP 1,200', proof: 'Lab logo' })];
    const plan = planCompetitorImport(existing, [{ name: 'Local Basics', price: '', proof: '' }]);
    const next = applyCompetitorImport(existing, plan, id);
    expect(next[0]).toMatchObject({ price: 'EGP 1,200', proof: 'Lab logo' });
  });

  it('appends new ads and updates an ad that shares its url', () => {
    const existing = [existingCompetitor({ ads: [{ ...emptyCompetitorAd('a1'), adUrl: 'https://ad.example/1', hook: 'Old hook' }] })];
    const plan = planCompetitorImport(existing, [{
      name: 'Local Basics',
      ads: [{ adUrl: 'https://ad.example/1', hook: 'New hook' }, { adUrl: 'https://ad.example/2', hook: 'Second' }],
    }]);
    const next = applyCompetitorImport(existing, plan, id);
    expect(next[0].ads).toHaveLength(2);
    expect(next[0].ads[0]).toMatchObject({ id: 'a1', hook: 'New hook' });
    expect(next[0].ads[1]).toMatchObject({ hook: 'Second' });
  });

  it('keeps the stored thumbnail when the incoming ad has none', () => {
    const existing = [existingCompetitor({ ads: [{ ...emptyCompetitorAd('a1'), adUrl: 'https://ad.example/1', thumbnail: fakeThumbnail(3000) }] })];
    const plan = planCompetitorImport(existing, [{ name: 'Local Basics', ads: [{ adUrl: 'https://ad.example/1', hook: 'New hook' }] }]);
    const next = applyCompetitorImport(existing, plan, id);
    expect(next[0].ads[0].thumbnail.startsWith('data:image/jpeg')).toBe(true);
  });

  it('creates a competitor with its ads', () => {
    const plan = planCompetitorImport([], [{ name: 'Fresh', ads: [{ adUrl: 'https://ad.example/9', hook: 'Hook' }] }]);
    const next = applyCompetitorImport([], plan, id);
    expect(next).toHaveLength(1);
    expect(next[0].ads).toHaveLength(1);
    expect(next[0].ads[0].hook).toBe('Hook');
  });

  it('imports an ad whose thumbnail is over the cap, with its link and a reason', () => {
    const plan = planCompetitorImport([], [{ name: 'Fresh', ads: [{ adUrl: 'https://ad.example/9', thumbnail: fakeThumbnail(THUMBNAIL_MAX_CHARS + 50) }] }]);
    const next = applyCompetitorImport([], plan, id);
    expect(next[0].ads[0].adUrl).toBe('https://ad.example/9');
    expect(next[0].ads[0].thumbnail).toBe('');
    expect(next[0].ads[0].thumbnailError).toBe('Thumbnail was too large or not an image');
  });

  it('leaves other competitors untouched', () => {
    const existing = [existingCompetitor(), { ...emptyCompetitor('c2'), name: 'Import Co', url: 'https://importco.example', ads: [] }];
    const plan = planCompetitorImport(existing, [{ name: 'Local Basics', price: 'EGP 1,400' }]);
    const next = applyCompetitorImport(existing, plan, id);
    expect(next[1]).toMatchObject({ id: 'c2', name: 'Import Co' });
  });
});

describe('imported thumbnails', () => {
  it('keeps a data URL inside the cap', () => {
    expect(normalizeImportedThumbnail(fakeThumbnail(20000))).toEqual({ thumbnail: fakeThumbnail(20000), error: '' });
  });

  it('refuses an oversized or non-image thumbnail with a reason', () => {
    expect(normalizeImportedThumbnail(fakeThumbnail(THUMBNAIL_MAX_CHARS + 1)).thumbnail).toBe('');
    expect(normalizeImportedThumbnail('https://example.org/a.jpg').error).toBe('Thumbnail was too large or not an image');
  });

  it('treats a missing thumbnail as empty, not as an error', () => {
    expect(normalizeImportedThumbnail(undefined)).toEqual({ thumbnail: '', error: '' });
  });
});

describe('awareness and evidence fields', () => {
  it('carries awarenessStage and the two evidence lines through parse and apply', () => {
    const parsed = parseCompetitorImport(JSON.stringify({
      competitors: [{
        name: 'Nile Basics',
        ads: [{
          adUrl: 'https://example.com/ad/1',
          angle: 'Ask for the grade',
          awarenessStage: 'product-aware',
          angleEvidence: 'The grade table fills the frame for four seconds',
          awarenessEvidence: 'Names the fabric grade, so the viewer already knows the category',
        }],
      }],
    }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    let n = 0;
    const [created] = applyCompetitorImport([], planCompetitorImport([], parsed.competitors), (prefix) => `${prefix}-${(n += 1)}`);
    expect(created.ads[0]).toMatchObject({
      angle: 'Ask for the grade',
      awarenessStage: 'product-aware',
      angleEvidence: 'The grade table fills the frame for four seconds',
      awarenessEvidence: 'Names the fabric grade, so the viewer already knows the category',
    });
  });

  it('accepts snake_case and proof-style aliases', () => {
    const parsed = parseCompetitorImport(JSON.stringify([{
      name: 'BoKeita',
      ads: [{ adUrl: 'https://example.com/ad/2', awareness_stage: 'problem-aware', angle_evidence: 'Shot of the shoulder', awareness_proof: 'No product shown, only the complaint' }],
    }]));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const ad = parsed.competitors[0].ads?.[0];
    expect(ad?.awarenessStage).toBe('problem-aware');
    expect(ad?.angleEvidence).toBe('Shot of the shoulder');
    expect(ad?.awarenessEvidence).toBe('No product shown, only the complaint');
  });

  it('leaves the fields empty when the file does not carry them', () => {
    const parsed = parseCompetitorImport(JSON.stringify([{ name: 'Clother', ads: [{ adUrl: 'https://example.com/ad/3' }] }]));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.competitors[0].ads?.[0].awarenessStage).toBe('');
    expect(parsed.competitors[0].ads?.[0].angleEvidence).toBe('');
  });
});
