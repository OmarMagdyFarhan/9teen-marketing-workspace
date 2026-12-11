import { AWARENESS_STAGES, awarenessStageLabel, type Competitor } from './research';

const UNIT_DAYS: Record<string, number> = {
  day: 1,
  days: 1,
  week: 7,
  weeks: 7,
  month: 30,
  months: 30,
  year: 365,
  years: 365,
};

const DAY_MS = 86_400_000;

/** Reads a written duration such as "172 days" or "9 months" into a day count. */
export function durationInDays(value: string): number | null {
  const match = /(\d+)\s*(day|days|week|weeks|month|months|year|years)/i.exec((value || '').trim());
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  return amount * UNIT_DAYS[match[2].toLowerCase()];
}

/**
 * How long the competitor's longest ad has been running, in days.
 * The ads' own "running for" text wins, then the competitor's longest-ad field,
 * then the oldest first-seen date when the ad carries one.
 */
export function longestRunningDays(competitor: Competitor, today: Date = new Date()): number | null {
  const ads = competitor.ads || [];
  const fromAds = ads
    .map((ad) => durationInDays(ad.runningFor))
    .filter((days): days is number => days !== null);
  if (fromAds.length) return Math.max(...fromAds);

  const fromField = durationInDays(competitor.longestAd);
  if (fromField !== null) return fromField;

  const seen = ads
    .map((ad) => Date.parse(ad.firstSeen))
    .filter((time) => Number.isFinite(time));
  if (seen.length) return Math.max(0, Math.round((today.getTime() - Math.min(...seen)) / DAY_MS));

  return null;
}

export function durationLabel(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export function longestRunningLabel(competitor: Competitor, today: Date = new Date()): string {
  const days = longestRunningDays(competitor, today);
  return days === null ? 'No run length recorded' : durationLabel(days);
}

/** The thumbnails worth showing on a competitor card, newest ad first. */
export function previewThumbnails(competitor: Competitor, limit = 4): string[] {
  return (competitor.ads || [])
    .map((ad) => ad.thumbnail)
    .filter((thumbnail): thumbnail is string => Boolean(thumbnail))
    .slice(0, limit);
}

export interface AwarenessCount {
  value: string;
  label: string;
  count: number;
}

function awarenessKey(value: string): string {
  return (value || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
}

/** How a competitor's ads spread across awareness stages, biggest group first. Unset ads stay visible. */
export function awarenessMix(competitor: Competitor): AwarenessCount[] {
  const counts = new Map<string, { count: number; written: string }>();
  for (const ad of competitor.ads || []) {
    const written = (ad.awarenessStage || '').trim();
    const key = awarenessKey(written);
    const seen = counts.get(key);
    counts.set(key, { count: (seen?.count || 0) + 1, written: seen?.written || written });
  }
  const order = AWARENESS_STAGES.map((stage) => stage.value as string);
  return Array.from(counts.entries())
    .map(([value, entry]) => ({ value, label: value ? awarenessStageLabel(entry.written) : 'Not set', count: entry.count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      const left = order.indexOf(a.value);
      const right = order.indexOf(b.value);
      return (left === -1 ? order.length : left) - (right === -1 ? order.length : right);
    });
}

export function awarenessMixLabel(competitor: Competitor): string {
  const mix = awarenessMix(competitor);
  if (!mix.length) return 'No awareness stages recorded';
  return mix.map((entry) => `${entry.count} ${entry.label.toLowerCase()}`).join(' · ');
}
