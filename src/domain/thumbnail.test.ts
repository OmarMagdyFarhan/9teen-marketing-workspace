import { describe, expect, it } from 'vitest';
import {
  THUMBNAIL_MAX_CHARS,
  THUMBNAIL_TARGET_EDGE,
  isStorableThumbnail,
  refuseThumbnail,
  thumbnailSize,
} from './thumbnail';
import {
  competitorAdFormatOf,
  competitorAdSummary,
  emptyCompetitor,
  emptyCompetitorAd,
  normalizeCompetitor,
  normalizeCompetitorAd,
} from './research';

const id = (prefix: string) => `${prefix}-id`;

/** A data URL of roughly `chars` length, shaped like a real JPEG payload. */
function fakeThumbnail(chars: number): string {
  const head = 'data:image/jpeg;base64,';
  return head + 'A'.repeat(Math.max(0, chars - head.length));
}

describe('thumbnail sizing', () => {
  it('leaves a small image alone', () => {
    expect(thumbnailSize(240, 300)).toEqual({ width: 240, height: 300 });
  });

  it('scales a portrait image so its short edge is 320', () => {
    const size = thumbnailSize(1080, 1920);
    expect(size.width).toBe(THUMBNAIL_TARGET_EDGE);
    expect(size.height).toBe(569);
  });

  it('scales a landscape image so its short edge is 320', () => {
    const size = thumbnailSize(1920, 1080);
    expect(size.height).toBe(THUMBNAIL_TARGET_EDGE);
    expect(size.width).toBe(569);
  });

  it('keeps a square image square', () => {
    expect(thumbnailSize(1000, 1000)).toEqual({ width: 320, height: 320 });
  });

  it('never returns a zero dimension for broken input', () => {
    expect(thumbnailSize(0, 0)).toEqual({ width: 1, height: 1 });
  });
});

describe('thumbnail cap', () => {
  it('accepts a data URL inside the cap and rejects one over it', () => {
    expect(isStorableThumbnail(fakeThumbnail(20000))).toBe(true);
    expect(isStorableThumbnail(fakeThumbnail(THUMBNAIL_MAX_CHARS + 1))).toBe(false);
  });

  it('rejects anything that is not an image data URL', () => {
    expect(isStorableThumbnail('https://example.org/ad.jpg')).toBe(false);
    expect(isStorableThumbnail('data:text/plain;base64,AAAA')).toBe(false);
    expect(isStorableThumbnail('')).toBe(false);
  });

  it('keeps a dozen thumbnails well inside a browser quota', () => {
    const dozen = Array.from({ length: 12 }, () => fakeThumbnail(THUMBNAIL_MAX_CHARS).length);
    expect(dozen.reduce((total, size) => total + size, 0)).toBeLessThan(1_000_000);
  });

  it('reports a reason instead of a thumbnail when an image is refused', () => {
    const result = refuseThumbnail('The image is still too large after downscaling');
    expect(result.thumbnail).toBe('');
    expect(result.error).toBe('The image is still too large after downscaling');
  });
});

describe('competitor ads', () => {
  it('starts an ad running with no thumbnail and every field empty', () => {
    const ad = emptyCompetitorAd('a1');
    expect(ad).toMatchObject({ thumbnail: '', adUrl: '', format: 'video', running: true, origin: 'manual', verifyStatus: 'unverified' });
  });

  it('keeps every ad field through normalization', () => {
    const ad = normalizeCompetitorAd({
      thumbnail: fakeThumbnail(4000),
      adUrl: 'https://tiktok.example/ad/1',
      format: 'carousel',
      hook: 'Your hoodie lied on the label',
      angle: 'Accuse the label',
      structure: 'Hook, test, proof card, offer',
      proof: 'Grade 4 at 2000 cycles',
      firstSeen: '2026-09-01',
      running: false,
      runningFor: '4 months',
      whyItWorks: 'A test beats a claim',
      whatToSteal: 'Show the paper',
      origin: 'claude',
      verifyStatus: 'verified',
    }, '0-0', id);
    expect(ad).toMatchObject({
      adUrl: 'https://tiktok.example/ad/1',
      format: 'carousel',
      hook: 'Your hoodie lied on the label',
      angle: 'Accuse the label',
      structure: 'Hook, test, proof card, offer',
      proof: 'Grade 4 at 2000 cycles',
      firstSeen: '2026-09-01',
      running: false,
      runningFor: '4 months',
      whyItWorks: 'A test beats a claim',
      whatToSteal: 'Show the paper',
      origin: 'claude',
      verifyStatus: 'verified',
    });
    expect(ad.thumbnail.startsWith('data:image/jpeg')).toBe(true);
  });

  it('drops a stored thumbnail that is over the cap and keeps a reason', () => {
    const ad = normalizeCompetitorAd({ thumbnail: fakeThumbnail(THUMBNAIL_MAX_CHARS + 10) }, '0-0', id);
    expect(ad.thumbnail).toBe('');
    expect(ad.thumbnailError).toBe('Stored thumbnail was rejected');
  });

  it('drops a stored thumbnail that is not an image at all', () => {
    const ad = normalizeCompetitorAd({ thumbnail: 'https://example.org/a.jpg' }, '0-0', id);
    expect(ad.thumbnail).toBe('');
  });

  it('repairs an unknown format to video', () => {
    expect(competitorAdFormatOf('reel')).toBe('video');
    expect(competitorAdFormatOf('ugc')).toBe('ugc');
    expect(normalizeCompetitorAd({ format: 'reel' }, '0-0', id).format).toBe('video');
  });

  it('loads a competitor with its ads and summarizes them', () => {
    const competitor = normalizeCompetitor({
      name: 'Local Basics',
      ads: [
        { hook: 'One', running: true, thumbnail: fakeThumbnail(3000) },
        { hook: 'Two', running: false },
        { hook: 'Three', running: true },
      ],
    }, 0, id);
    expect(competitor.ads).toHaveLength(3);
    expect(competitorAdSummary(competitor)).toEqual({ ads: 3, running: 2, withThumbnail: 1 });
  });

  it('gives a competitor with no ads an empty list', () => {
    expect(emptyCompetitor('c1').ads).toEqual([]);
    expect(normalizeCompetitor({ name: 'Acme' }, 0, id).ads).toEqual([]);
  });
});
