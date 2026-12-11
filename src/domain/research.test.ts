import { describe, expect, it } from 'vitest';
import {
  acceptReconcileItem,
  conceptReadiness,
  emptyCompetitor,
  emptyConcept,
  emptyHook,
  emptyReconcileItem,
  emptyStrategyDoc,
  filterCompetitors,
  filterHooks,
  groupReconcileItems,
  hookPatterns,
  normalizeBrandResearch,
  normalizeCompetitor,
  normalizeConcept,
  normalizeHook,
  normalizeReconcileItem,
  normalizeResearch,
  normalizeStrategyDoc,
  originLabel,
  verifyLabel,
} from './research';

const id = (prefix: string) => `${prefix}-id`;

describe('research records carry origin and verify status', () => {
  it('defaults every new record to manual and unverified', () => {
    for (const record of [emptyCompetitor('c'), emptyHook('h'), emptyConcept('k'), emptyReconcileItem('r'), emptyStrategyDoc('s')]) {
      expect(record.origin).toBe('manual');
      expect(record.verifyStatus).toBe('unverified');
    }
    expect(originLabel('claude')).toBe('Claude');
    expect(verifyLabel('rejected')).toBe('Rejected');
  });

  it('keeps a known origin and verify status and repairs unknown values', () => {
    const kept = normalizeCompetitor({ name: 'Acme', origin: 'claude', verifyStatus: 'verified' }, 0, id);
    expect(kept).toMatchObject({ origin: 'claude', verifyStatus: 'verified' });
    const repaired = normalizeHook({ text: 'Hook', origin: 'robot', verifyStatus: 'maybe' }, 0, id);
    expect(repaired).toMatchObject({ origin: 'manual', verifyStatus: 'unverified' });
  });
});

describe('brand research', () => {
  it('reads the setup block from older shapes', () => {
    const record = normalizeBrandResearch({ setup: { researcher: 'Omar', site: 'https://9teen.example', productUrl: 'https://9teen.example/p', date: '2026-12-01' } }, 0, id);
    expect(record).toMatchObject({ researcher: 'Omar', site: 'https://9teen.example', productUrl: 'https://9teen.example/p', researchDate: '2026-12-01' });
    expect(record.buyerJourney).toEqual([]);
  });

  it('normalizes buyer journey rows and keeps their meta', () => {
    const record = normalizeBrandResearch({ buyerJourney: [{ searched: 'hoodie egypt', where: 'TikTok', told: 'price is the hook', origin: 'claude', verifyStatus: 'verified' }] }, 0, id);
    expect(record.buyerJourney[0]).toMatchObject({ searched: 'hoodie egypt', where: 'TikTok', told: 'price is the hook', origin: 'claude', verifyStatus: 'verified' });
    expect(record.buyerJourney[0].id).toBeTruthy();
  });
});

describe('competitors and hooks', () => {
  const competitors = [
    { ...emptyCompetitor('c1'), name: 'A', type: 'direct' as const },
    { ...emptyCompetitor('c2'), name: 'B', type: 'indirect' as const },
  ];

  it('filters competitors by type', () => {
    expect(filterCompetitors(competitors, 'all')).toHaveLength(2);
    expect(filterCompetitors(competitors, 'direct').map((item) => item.name)).toEqual(['A']);
    expect(filterCompetitors(competitors, 'indirect').map((item) => item.name)).toEqual(['B']);
  });

  it('filters hooks by pattern and format, and lists the patterns in use', () => {
    const hooks = [
      { ...emptyHook('h1'), text: 'One', pattern: 'Price shock', format: 'static' as const },
      { ...emptyHook('h2'), text: 'Two', pattern: 'Price shock', format: 'ugc' as const },
      { ...emptyHook('h3'), text: 'Three', pattern: 'Contrarian', format: 'video' as const },
    ];
    expect(hookPatterns(hooks)).toEqual(['Contrarian', 'Price shock']);
    expect(filterHooks(hooks, 'Price shock', 'all')).toHaveLength(2);
    expect(filterHooks(hooks, 'Price shock', 'ugc').map((item) => item.text)).toEqual(['Two']);
    expect(filterHooks(hooks, '', 'video').map((item) => item.text)).toEqual(['Three']);
  });
});

describe('reconcile', () => {
  it('groups rows into the three merge buckets', () => {
    const items = [
      { ...emptyReconcileItem('r1'), group: 'scrape-only' as const },
      { ...emptyReconcileItem('r2'), group: 'manual-only' as const },
      { ...emptyReconcileItem('r3'), group: 'to-verify' as const },
      { ...emptyReconcileItem('r4'), group: 'to-verify' as const },
    ];
    const groups = groupReconcileItems(items);
    expect(groups['scrape-only']).toHaveLength(1);
    expect(groups['manual-only']).toHaveLength(1);
    expect(groups['to-verify']).toHaveLength(2);
  });

  it('accepting a competitor row creates the competitor with its origin and verify status', () => {
    const item = { ...emptyReconcileItem('r1'), text: 'Acme', target: 'competitors' as const, origin: 'claude' as const, verifyStatus: 'verified' as const };
    const result = acceptReconcileItem(item, id);
    expect(result.item.state).toBe('accepted');
    expect(result.competitor).toMatchObject({ name: 'Acme', origin: 'claude', verifyStatus: 'verified' });
  });

  it('accepting a hook row creates the hook, and other targets only mark the row', () => {
    const hook = acceptReconcileItem({ ...emptyReconcileItem('r2'), text: 'Stop washing it', target: 'hooks' }, id);
    expect(hook.hook).toMatchObject({ text: 'Stop washing it', origin: 'manual', verifyStatus: 'unverified' });
    const brand = acceptReconcileItem({ ...emptyReconcileItem('r3'), text: 'Core desire', target: 'brand' }, id);
    expect(brand.competitor).toBeUndefined();
    expect(brand.hook).toBeUndefined();
    expect(brand.item.state).toBe('accepted');
  });

  it('normalizes unknown groups, targets and states', () => {
    const item = normalizeReconcileItem({ group: 'nonsense', target: 'nowhere', state: 'maybe' }, 0, id);
    expect(item).toMatchObject({ group: 'to-verify', target: 'brand', state: 'open' });
  });
});

describe('strategy', () => {
  it('normalizes the three decision blocks and the roadmap horizons', () => {
    const doc = normalizeStrategyDoc({
      positioning: { text: 'The Egyptian cotton proof brand', rationale: 'Because', evidence: 'VOC 4' },
      roadmap: [{ horizon: '3-6', text: 'Second drop', evidence: 'proof' }, { horizon: 'later', text: 'Unclear', evidence: '' }],
    }, 0, id);
    expect(doc.positioning).toMatchObject({ text: 'The Egyptian cotton proof brand', rationale: 'Because', evidence: 'VOC 4' });
    expect(doc.message).toEqual({ text: '', rationale: '', evidence: '' });
    expect(doc.roadmap.map((step) => step.horizon)).toEqual(['3-6', '1-3']);
  });
});

describe('concepts', () => {
  it('refuses readiness while the proof is empty', () => {
    const concept = { ...emptyConcept('k1'), hooks: ['One'], vocTopics: ['Pilling'], proof: '' };
    const readiness = conceptReadiness(concept);
    expect(readiness.ready).toBe(false);
    expect(readiness.blockers).toContain('No proof attached');
  });

  it('allows readiness only with proof, a VOC topic and a hook', () => {
    const concept = { ...emptyConcept('k1'), hooks: ['One'], vocTopics: ['Pilling'], proof: 'ISO 12945-2 grade 4' };
    expect(conceptReadiness(concept).ready).toBe(true);
    expect(conceptReadiness({ ...concept, hooks: [] }).blockers).toContain('No hook variation yet');
    expect(conceptReadiness({ ...concept, vocTopics: [] }).blockers).toContain('No VOC topic attached');
  });

  it('drops a stored ready flag when the proof has since been removed', () => {
    const normalized = normalizeConcept({ name: 'Proof first', ready: true, proof: '', hooks: ['One'], vocTopics: ['Pilling'] }, 0, id);
    expect(normalized.ready).toBe(false);
    const valid = normalizeConcept({ name: 'Proof first', ready: true, proof: 'grade 4', hooks: ['One'], vocTopics: ['Pilling'] }, 0, id);
    expect(valid.ready).toBe(true);
  });
});

describe('research workspace bundle', () => {
  it('returns empty collections for a workspace without research', () => {
    const bundle = normalizeResearch(undefined, id);
    expect(bundle).toEqual({ brandResearch: [], competitors: [], hooks: [], reconcile: [], strategyDocs: [], concepts: [] });
  });

  it('normalizes every collection in the bundle', () => {
    const bundle = normalizeResearch({
      brandResearch: [{ researcher: 'Omar' }],
      competitors: [{ name: 'Acme', type: 'indirect' }],
      hooks: [{ text: 'Hook', format: 'ugc' }],
      reconcile: [{ text: 'Claim', group: 'manual-only' }],
      strategyDocs: [{ positioning: { text: 'P' } }],
      concepts: [{ name: 'C', proof: 'p' }],
    }, id);
    expect(bundle.brandResearch[0].researcher).toBe('Omar');
    expect(bundle.competitors[0].type).toBe('indirect');
    expect(bundle.hooks[0].format).toBe('ugc');
    expect(bundle.reconcile[0].group).toBe('manual-only');
    expect(bundle.strategyDocs[0].positioning.text).toBe('P');
    expect(bundle.concepts[0].name).toBe('C');
  });
});
