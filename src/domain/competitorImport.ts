import { emptyCompetitor, emptyCompetitorAd, competitorAdFormatOf, type Competitor, type CompetitorAd, type CompetitorAdFormat, type Origin, type VerifyStatus } from './research';
import { isStorableThumbnail } from './thumbnail';

/** One ad as it arrives in the import file. */
export interface ImportAdInput {
  thumbnail?: string;
  adUrl?: string;
  format?: string;
  hook?: string;
  angle?: string;
  awarenessStage?: string;
  angleEvidence?: string;
  awarenessEvidence?: string;
  structure?: string;
  proof?: string;
  firstSeen?: string;
  running?: boolean;
  runningFor?: string;
  whyItWorks?: string;
  whatToSteal?: string;
  origin?: string;
  verifyStatus?: string;
}

/** One competitor as it arrives in the import file. */
export interface ImportCompetitorInput {
  name: string;
  type?: string;
  url?: string;
  hook?: string;
  offer?: string;
  price?: string;
  proof?: string;
  longestAd?: string;
  origin?: string;
  verifyStatus?: string;
  ads?: ImportAdInput[];
}

export type ImportParseResult =
  | { ok: true; competitors: ImportCompetitorInput[] }
  | { ok: false; reason: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function originOf(value: unknown): Origin {
  return value === 'claude' ? 'claude' : 'manual';
}

function verifyOf(value: unknown): VerifyStatus {
  return value === 'verified' || value === 'rejected' ? value : 'unverified';
}

function competitorKeyUrl(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\/+$/, '');
}

function competitorKeyName(value: string): string {
  return value.trim().toLocaleLowerCase();
}

/**
 * Reads the whole file before anything is written. The top level is either an array
 * of competitors or an object with a `competitors` array.
 */
export function parseCompetitorImport(raw: string): ImportParseResult {
  let payload: unknown;
  try {
    payload = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, reason: 'This file is not valid JSON.' };
  }
  const list = Array.isArray(payload)
    ? payload
    : isObject(payload) && Array.isArray(payload.competitors)
      ? payload.competitors
      : null;
  if (!list) return { ok: false, reason: 'Expected an array of competitors, or an object with a "competitors" array.' };
  if (!list.length) return { ok: false, reason: 'This file contains no competitors.' };

  const competitors: ImportCompetitorInput[] = [];
  for (let index = 0; index < list.length; index += 1) {
    const entry = list[index];
    if (!isObject(entry)) return { ok: false, reason: `Competitor ${index + 1} is not an object.` };
    const name = text(entry.name);
    if (!name) return { ok: false, reason: `Competitor ${index + 1} has no name.` };
    const ads = entry.ads;
    if (ads !== undefined && !Array.isArray(ads)) return { ok: false, reason: `Competitor "${name}" has an "ads" value that is not an array.` };
    const parsedAds: ImportAdInput[] = [];
    for (const ad of Array.isArray(ads) ? ads : []) {
      if (!isObject(ad)) return { ok: false, reason: `An ad under "${name}" is not an object.` };
      parsedAds.push({
        thumbnail: text(ad.thumbnail),
        adUrl: text(ad.adUrl),
        format: text(ad.format),
        hook: text(ad.hook),
        angle: text(ad.angle),
        awarenessStage: text(ad.awarenessStage) || text(ad.awareness_stage) || text(ad.awareness),
        angleEvidence: text(ad.angleEvidence) || text(ad.angle_evidence) || text(ad.angleProof) || text(ad.angle_proof),
        awarenessEvidence: text(ad.awarenessEvidence) || text(ad.awareness_evidence) || text(ad.awarenessProof) || text(ad.awareness_proof),
        structure: text(ad.structure),
        proof: text(ad.proof),
        firstSeen: text(ad.firstSeen),
        running: ad.running !== false,
        runningFor: text(ad.runningFor),
        whyItWorks: text(ad.whyItWorks),
        whatToSteal: text(ad.whatToSteal),
        origin: text(ad.origin),
        verifyStatus: text(ad.verifyStatus),
      });
    }
    competitors.push({
      name,
      type: text(entry.type),
      url: text(entry.url),
      hook: text(entry.hook),
      offer: text(entry.offer),
      price: text(entry.price),
      proof: text(entry.proof),
      longestAd: text(entry.longestAd),
      origin: text(entry.origin),
      verifyStatus: text(entry.verifyStatus),
      ads: parsedAds,
    });
  }
  return { ok: true, competitors };
}

export interface ImportMatch {
  incoming: ImportCompetitorInput;
  existing: Competitor | null;
  matchedBy: 'url' | 'name' | 'new';
  adsAdded: number;
  adsUpdated: number;
}

export interface ImportPlan {
  matches: ImportMatch[];
  created: number;
  updated: number;
  unchanged: number;
  adsAdded: number;
  adsUpdated: number;
  totalAds: number;
}

/** Works out what the file would do, without touching the workspace. */
export function planCompetitorImport(existing: Competitor[], incoming: ImportCompetitorInput[]): ImportPlan {
  const matches: ImportMatch[] = [];
  const claimed = new Set<string>();

  for (const entry of incoming) {
    const urlKey = competitorKeyUrl(entry.url || '');
    const nameKey = competitorKeyName(entry.name);
    let found: Competitor | null = null;
    let matchedBy: ImportMatch['matchedBy'] = 'new';
    if (urlKey) {
      const byUrl = existing.find((item) => competitorKeyUrl(item.url || '') === urlKey && !claimed.has(item.id));
      if (byUrl) { found = byUrl; matchedBy = 'url'; }
    }
    if (!found) {
      const byName = existing.find((item) => competitorKeyName(item.name) === nameKey && !claimed.has(item.id));
      if (byName) { found = byName; matchedBy = 'name'; }
    }
    if (found) claimed.add(found.id);

    let adsAdded = 0;
    let adsUpdated = 0;
    for (const ad of entry.ads || []) {
      const adUrl = competitorKeyUrl(ad.adUrl || '');
      const exists = adUrl && (found?.ads || []).some((item) => competitorKeyUrl(item.adUrl || '') === adUrl);
      if (exists) adsUpdated += 1;
      else adsAdded += 1;
    }
    matches.push({ incoming: entry, existing: found, matchedBy, adsAdded, adsUpdated });
  }

  return {
    matches,
    created: matches.filter((match) => !match.existing).length,
    updated: matches.filter((match) => Boolean(match.existing)).length,
    unchanged: matches.filter((match) => Boolean(match.existing) && match.adsAdded === 0 && match.adsUpdated === 0).length,
    adsAdded: matches.reduce((total, match) => total + match.adsAdded, 0),
    adsUpdated: matches.reduce((total, match) => total + match.adsUpdated, 0),
    totalAds: matches.reduce((total, match) => total + (match.incoming.ads || []).length, 0),
  };
}

/** Incoming values win only when they carry something; an empty field never erases a stored one. */
function mergeFields(target: Competitor, incoming: ImportCompetitorInput): Competitor {
  return {
    ...target,
    name: incoming.name || target.name,
    type: incoming.type === 'indirect' ? 'indirect' : incoming.type === 'direct' ? 'direct' : target.type,
    url: incoming.url || target.url,
    hook: incoming.hook || target.hook,
    offer: incoming.offer || target.offer,
    price: incoming.price || target.price,
    proof: incoming.proof || target.proof,
    longestAd: incoming.longestAd || target.longestAd,
    origin: incoming.origin ? originOf(incoming.origin) : target.origin,
    verifyStatus: incoming.verifyStatus ? verifyOf(incoming.verifyStatus) : target.verifyStatus,
  };
}

export interface ImportedThumbnail {
  thumbnail: string;
  error: string;
}

/**
 * Decides what to store for an incoming thumbnail. Data URLs over the cap, or not
 * images at all, are refused so the ad still imports with its link.
 */
export function normalizeImportedThumbnail(value: string | undefined): ImportedThumbnail {
  const raw = (value || '').trim();
  if (!raw) return { thumbnail: '', error: '' };
  if (!isStorableThumbnail(raw)) return { thumbnail: '', error: 'Thumbnail was too large or not an image' };
  return { thumbnail: raw, error: '' };
}

function adFromInput(input: ImportAdInput, id: string, thumbnail: ImportedThumbnail, format?: CompetitorAdFormat): CompetitorAd {
  return {
    ...emptyCompetitorAd(id),
    thumbnail: thumbnail.thumbnail,
    thumbnailError: thumbnail.error,
    adUrl: input.adUrl || '',
    format: format || competitorAdFormatOf(input.format),
    hook: input.hook || '',
    angle: input.angle || '',
    awarenessStage: input.awarenessStage || '',
    angleEvidence: input.angleEvidence || '',
    awarenessEvidence: input.awarenessEvidence || '',
    structure: input.structure || '',
    proof: input.proof || '',
    firstSeen: input.firstSeen || '',
    running: input.running !== false,
    runningFor: input.runningFor || '',
    whyItWorks: input.whyItWorks || '',
    whatToSteal: input.whatToSteal || '',
    origin: originOf(input.origin),
    verifyStatus: verifyOf(input.verifyStatus),
  };
}

/** Applies a plan. Matching competitors update in place; ads append or update by ad url. */
export function applyCompetitorImport(existing: Competitor[], plan: ImportPlan, makeId: (prefix: string) => string): Competitor[] {
  const next = [...existing];
  for (const match of plan.matches) {
    const incoming = match.incoming;
    if (!match.existing) {
      const created = mergeFields({ ...emptyCompetitor(makeId('competitor')), name: incoming.name, ads: [] }, incoming);
      const ads = (incoming.ads || []).map((ad) => adFromInput(ad, makeId('ad'), normalizeImportedThumbnail(ad.thumbnail)));
      next.push({ ...created, ads });
      continue;
    }
    const index = next.findIndex((item) => item.id === match.existing!.id);
    if (index < 0) continue;
    const merged = mergeFields(next[index], incoming);
    const ads = [...next[index].ads];
    for (const ad of incoming.ads || []) {
      const adUrl = competitorKeyUrl(ad.adUrl || '');
      const existingIndex = adUrl ? ads.findIndex((item) => competitorKeyUrl(item.adUrl || '') === adUrl) : -1;
      if (existingIndex >= 0) {
        const kept = ads[existingIndex];
        const thumbnail = ad.thumbnail ? normalizeImportedThumbnail(ad.thumbnail) : { thumbnail: kept.thumbnail, error: kept.thumbnailError };
        ads[existingIndex] = {
          ...adFromInput(ad, kept.id, thumbnail, kept.format),
          // An incoming ad without its own format keeps the stored one.
          format: ad.format ? competitorAdFormatOf(ad.format) : kept.format,
        };
      } else {
        ads.push(adFromInput(ad, makeId('ad'), normalizeImportedThumbnail(ad.thumbnail)));
      }
    }
    next[index] = { ...merged, ads };
  }
  return next;
}
