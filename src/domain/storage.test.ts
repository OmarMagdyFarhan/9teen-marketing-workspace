import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { csvCell } from './csv';
import {
  findOrphanEvidence,
  LEGACY_STORAGE_KEY,
  loadWorkspace,
  persistWorkspace,
  PRIMARY_STORAGE_KEY,
  projectQuoteMessages,
  removeMessageEvidenceReferences,
  removeSourceEvidenceReferences,
  saveRawRecovery,
  textFingerprint,
  workspaceExport,
  workspaceImport,
} from './storage';
class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  throwOnWrite = false;
  throwOnEnumerate = false;
  get length() { if (this.throwOnEnumerate) throw new DOMException('Storage unavailable', 'SecurityError'); return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) {
    if (this.throwOnWrite) throw new DOMException('Quota exceeded', 'QuotaExceededError');
    this.values.set(key, String(value));
  }
  entries() { return [...this.values.entries()]; }
}

let localStore: MemoryStorage;

beforeEach(() => {
  localStore = new MemoryStorage();
  vi.stubGlobal('localStorage', localStore);
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-26T20:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('workspace import and normalization', () => {
  it('preserves existing Reader answers and legacy Source Evidence while normalizing additive typed Evidence and hypothesis state', () => {
    const imported = workspaceImport(JSON.stringify({
      messages: [{ id: 'quote-1', sourceId: 'source-1', text: 'A precise customer highlight' }],
      sources: [{ id: 'source-1', originalText: 'Full customer message' }],
      readers: [{ id: 'reader-1', levels: [{ id: 'level-1', strategy: {
        originalReader: { pain: 'I lose time reconciling orders', when: 'At the end of each day' },
        evidenceByField: { 'oneReader.group.pain': ['source-1'] },
        quoteEvidenceByField: { 'oneReader.group.pain': ['quote-1', 'quote-1', 7] },
        sourceEvidenceByField: { 'oneReader.group.pain': ['source-1'] },
        evidenceModeByField: { 'oneReader.group.pain': 'quote', invalid: 'other' },
        hypothesisByField: { 'oneReader.group.pain': true, invalid: 'yes' },
      } }] }],
    }));
    const strategy = imported.readers[0].levels[0].strategy;
    expect(strategy.originalReader.pain).toBe('I lose time reconciling orders');
    expect(strategy.originalReader.when).toBe('At the end of each day');
    expect(strategy.evidenceByField?.['oneReader.group.pain']).toEqual(['source-1']);
    expect(strategy.sourceEvidenceByField?.['oneReader.group.pain']).toEqual(['source-1']);
    expect(strategy.quoteEvidenceByField?.['oneReader.group.pain']).toEqual(['quote-1']);
    expect(strategy.evidenceModeByField?.['oneReader.group.pain']).toBe('quote');
    expect(strategy.evidenceModeByField?.invalid).toBeUndefined();
    expect(strategy.hypothesisByField?.['oneReader.group.pain']).toBe(true);
    expect(strategy.hypothesisByField?.invalid).toBeUndefined();
  });
  it('unions legacy and additive Source Evidence and defaults legacy-linked fields to Source mode', () => {
    const imported = workspaceImport(JSON.stringify({ readers: [{ id: 'r', levels: [{ id: 'l', strategy: {
      evidenceByField: { 'field.a': ['legacy-1', 'shared'], 'field.b': ['legacy-2'] },
      sourceEvidenceByField: { 'field.a': ['new-1', 'shared'] },
      quoteEvidenceByField: { 'field.a': ['quote-1'] },
    } }] }] }));
    const strategy = imported.readers[0].levels[0].strategy;
    expect(strategy.sourceEvidenceByField?.['field.a']).toEqual(['legacy-1', 'shared', 'new-1']);
    expect(strategy.evidenceModeByField?.['field.a']).toBe('source');
    expect(strategy.evidenceModeByField?.['field.b']).toBe('source');
    expect(strategy.quoteEvidenceByField?.['field.a']).toEqual(['quote-1']);
  });

  it('preserves legacy aliases and unknown fields while normalizing missing collections', () => {
    const imported = workspaceImport(JSON.stringify({
      version: 1,
      settings: { theme: 'light', customSetting: 'keep-me' },
      messages: [{ id: 'm1', text: 'A verbatim quote', kind: 'legacy-kind', date: '2024-03-04', aspect: 'motivation', customMessageField: 'keep-message' }],
      readers: [{
        id: 'r1', name: 'Reader', customReaderField: 'keep-reader', card: { evidenceIds: ['m1'] },
        levels: [{ id: 'l1', stage: 'problem-aware', strategy: { evidenceIds: ['m1'], originalOffer: { product: 'legacy offer' }, customStrategyField: 'keep-strategy' }, drivers: 'legacy belief' }],
      }],
    }));

    expect(imported.settings.customSetting).toBe('keep-me');
    expect(imported.messages[0].type).toBe('legacy-kind');
    expect(imported.messages[0].dateCreated).toBe('2024-03-04');
    expect(imported.messages[0].aspect).toBe('motivation');
    expect(imported.messages[0].customMessageField).toBe('keep-message');
    expect(imported.readers[0].customReaderField).toBe('keep-reader');
    expect(imported.readers[0].levels[0].strategy.customStrategyField).toBe('keep-strategy');
    expect(imported.readers[0].levels[0].strategy.oneOffer.name).toBe('');
    expect(imported.readers[0].levels[0].drivers.problem).toBe('legacy belief');
  });

  it('rejects malformed JSON with the friendly backup error', () => {
    expect(() => workspaceImport('{not-json')).toThrow("This file isn't a valid Voiceflow backup.");
  });

  it('rejects unsupported schema versions and incomplete backups', () => {
    expect(() => workspaceImport(JSON.stringify({ format: 'voice-workspace', version: 3, workspace: {} }))).toThrow('unsupported schema version');
    expect(() => workspaceImport(JSON.stringify({ messages: [], readers: 'not-an-array' }))).toThrow('message and Reader arrays');
  });

  it('rejects duplicate message IDs without silently changing the imported records', () => {
    const raw = JSON.stringify({ messages: [{ id: 'same', text: 'first' }, { id: 'same', text: 'second' }], readers: [] });
    expect(() => workspaceImport(raw)).toThrow('duplicate message IDs');
    expect(JSON.parse(raw).messages.map((message: { id: string }) => message.id)).toEqual(['same', 'same']);
  });

  it('rejects duplicate Reader IDs', () => {
    expect(() => workspaceImport(JSON.stringify({ messages: [], readers: [{ id: 'same' }, { id: 'same' }] }))).toThrow('duplicate Reader IDs');
  });

  it('rejects duplicate awareness-level IDs within one Reader', () => {
    expect(() => workspaceImport(JSON.stringify({ messages: [], readers: [{ id: 'reader', levels: [{ id: 'same' }, { id: 'same' }] }] }))).toThrow('duplicate awareness-level IDs');
  });

  it('loads the existing legacy LocalStorage key without changing its records', () => {
    localStore.setItem(LEGACY_STORAGE_KEY, JSON.stringify({ messages: [{ id: 'legacy-message', text: 'old', custom: 42 }], readers: [] }));
    const loaded = loadWorkspace();
    expect(loaded.state.messages[0].id).toBe('legacy-message');
    expect(loaded.state.messages[0].custom).toBe(42);
  });

  it('migrates a v1 message into a source and quote without changing evidence IDs or conflating dates', () => {
    const imported = workspaceImport(JSON.stringify({ version: 1, messages: [{ id: 'm1', text: 'Original customer words', aspect: 'pain', type: 'pain-point', dateCreated: '2024-03-04' }], readers: [{ id: 'r1', card: { evidenceIds: ['m1'] } }] }));
    expect(imported.version).toBe(2);
    expect(imported.sources).toHaveLength(1);
    expect(imported.sources[0]).toMatchObject({ id: 'source-m1', originalText: 'Original customer words', reviewDate: '', dateAdded: '2024-03-04' });
    expect(imported.messages[0]).toMatchObject({ id: 'm1', sourceId: 'source-m1', aspect: 'motivation', type: 'pain-point', startOffset: 0, endOffset: 23, anchorStatus: 'anchored' });
    expect(imported.messages[0].anchorFingerprint).toBe(textFingerprint('Original customer words'));
    expect(imported.readers[0].card.evidenceIds).toEqual(['m1']);
  });

  it('preserves Source-owned URLs independently from platform labels and Quote URLs', () => {
    const state = workspaceImport(JSON.stringify({ version: 2,
      sources: [{ id: 'source-url', originalText: 'Original', source: 'Reddit', url: 'https://reddit.com/r/example', topic: 'Research' }],
      messages: [{ id: 'quote-url', sourceId: 'source-url', text: 'Excerpt', source: 'Reddit', url: 'https://legacy.example/quote' }], readers: [],
    }));
    expect(state.sources[0]).toMatchObject({ source: 'Reddit', url: 'https://reddit.com/r/example' });
    expect(state.messages[0].source).toBe('Reddit');
    const restored = workspaceImport(workspaceExport(state));
    expect(restored.sources[0].url).toBe('https://reddit.com/r/example');
  });

  it('normalizes and preserves parent source aspect and type independently from child quotes', () => {
    const state = workspaceImport(JSON.stringify({ version: 2, sources: [{ id: 's-parent', originalText: 'Parent message', aspect: 'motivation', type: 'desired-outcome' }], messages: [], readers: [] }));
    expect(state.sources[0]).toMatchObject({ id: 's-parent', aspect: 'motivation', type: 'desired-outcome' });
    const restored = workspaceImport(workspaceExport(state));
    expect(restored.sources[0]).toMatchObject({ aspect: 'motivation', type: 'desired-outcome' });
  });

  it('round-trips multiple anchored quotes linked to one distinct source', () => {
    const originalText = 'First exact quote. Then a second exact quote.';
    const state = workspaceImport(JSON.stringify({ version: 2, sources: [{ id: 's1', originalText, customerName: '', source: 'Interview', topic: '', reviewDate: '2025-02-01', dateAdded: '2026-10-26' }], messages: [
      { id: 'q1', sourceId: 's1', text: 'First exact quote.', aspect: 'motivation', type: 'desired-outcome', startOffset: 0, endOffset: 18, anchorFingerprint: textFingerprint(originalText) },
      { id: 'q2', sourceId: 's1', text: 'second exact quote.', aspect: 'anxiety', type: 'uncertainty', startOffset: 26, endOffset: 45, anchorFingerprint: textFingerprint(originalText) },
    ], readers: [] }));
    expect(state.sources).toHaveLength(1);
    expect(state.messages).toHaveLength(2);
    expect(state.messages.map((quote) => quote.anchorStatus)).toEqual(['anchored', 'anchored']);
    expect(state.sources[0].reviewDate).not.toBe(state.sources[0].dateAdded);
    const restored = workspaceImport(workspaceExport(state));
    expect(restored.sources).toEqual(state.sources);
    expect(restored.messages).toEqual(state.messages);
  });

  it('marks a quote for review when its source text no longer matches its saved anchor', () => {
    const state = workspaceImport(JSON.stringify({ version: 2, sources: [{ id: 's1', originalText: 'updated source text', dateAdded: '2026-10-26' }], messages: [{ id: 'q1', sourceId: 's1', text: 'old exact quote', startOffset: 0, endOffset: 15, anchorFingerprint: textFingerprint('old exact quote') }], readers: [] }));
    expect(state.messages[0].anchorStatus).toBe('needs-review');
  });

  it('projects source review and automatic-added dates onto every linked quote', () => {
    const state = workspaceImport(JSON.stringify({ version: 2, sources: [{ id: 's1', originalText: 'exact quote', customerName: 'A', reviewDate: '2025-02-01', dateAdded: '2026-10-27' }], messages: [{ id: 'q1', sourceId: 's1', text: 'exact quote', reviewDate: '2024-01-01', dateAdded: '2026-10-26' }], readers: [] }));
    expect(projectQuoteMessages(state)[0]).toMatchObject({ customerName: 'A', reviewDate: '2025-02-01', dateAdded: '2026-10-27' });
  });
});


describe('Role of One Evidence persistence lifecycle', () => {
  it('persists both modes and explicit Hypothesis state through save and reload normalization', () => {
    const workspace = workspaceImport(JSON.stringify({
      version: 2,
      sources: [{ id: 'source-1', originalText: 'Original source' }],
      messages: [{ id: 'quote-1', sourceId: 'source-1', text: 'Selected highlight' }],
      readers: [{ id: 'reader-1', levels: [{ id: 'level-1', strategy: {
        originalReader: { pain: 'Preserve this answer' },
        quoteEvidenceByField: { 'oneReader.group.pain': ['quote-1'] },
        sourceEvidenceByField: { 'oneReader.group.pain': ['source-1'] },
        evidenceModeByField: { 'oneReader.group.pain': 'source' },
        hypothesisByField: { 'oneReader.group.pain': true },
      } }] }],
    }));
    expect(persistWorkspace(workspace, { raw: null, stored: false, sourceKey: null, message: null }).ok).toBe(true);
    const reloaded = loadWorkspace();
    const strategy = reloaded.state.readers[0].levels[0].strategy;
    expect(strategy.originalReader.pain).toBe('Preserve this answer');
    expect(strategy.quoteEvidenceByField?.['oneReader.group.pain']).toEqual(['quote-1']);
    expect(strategy.sourceEvidenceByField?.['oneReader.group.pain']).toEqual(['source-1']);
    expect(strategy.evidenceModeByField?.['oneReader.group.pain']).toBe('source');
    expect(strategy.hypothesisByField?.['oneReader.group.pain']).toBe(true);
  });
});

describe('recovery snapshots', () => {
  it('keeps only the newest three timestamped raw snapshots', () => {
    for (let index = 0; index < 5; index += 1) {
      vi.setSystemTime(new Date(`2026-10-26T20:00:0${index}.000Z`));
      expect(saveRawRecovery(`raw-${index}`)).toBe(true);
    }
    const snapshots = localStore.entries().filter(([key]) => key.startsWith(`${PRIMARY_STORAGE_KEY}.recovery.`));
    expect(snapshots).toHaveLength(3);
    expect(snapshots.at(-1)?.[1]).toBe('raw-4');
  });

  it('retries preserving the unreadable raw payload instead of remaining permanently blocked', () => {
    const recovery = { raw: '{corrupt}', stored: false, sourceKey: PRIMARY_STORAGE_KEY, message: 'Unreadable' };
    localStore.throwOnWrite = true;
    expect(persistWorkspace({ version: 2, settings: { theme: 'dark' }, sources: [], messages: [], readers: [] }, recovery)).toMatchObject({ ok: false, failure: 'recovery' });
    localStore.throwOnWrite = false;
    expect(persistWorkspace({ version: 2, settings: { theme: 'dark' }, sources: [], messages: [], readers: [] }, recovery).ok).toBe(true);
    expect(localStore.entries().some(([key, value]) => key.startsWith(`${PRIMARY_STORAGE_KEY}.recovery.`) && value === '{corrupt}')).toBe(true);
  });

  it('reports a quota failure as quota instead of dropping the change silently', () => {
    localStore.throwOnWrite = true;
    const result = persistWorkspace({ version: 2, settings: { theme: 'dark' }, sources: [], messages: [], readers: [] }, { raw: null, stored: false, sourceKey: null, message: null });
    expect(result).toMatchObject({ ok: false, failure: 'quota' });
    localStore.throwOnWrite = false;
    expect(persistWorkspace({ version: 2, settings: { theme: 'dark' }, sources: [], messages: [], readers: [] }, { raw: null, stored: false, sourceKey: null, message: null }).ok).toBe(true);
  });

  it('saves the unreadable canonical payload to a recoverable snapshot on load', () => {
    localStore.setItem(PRIMARY_STORAGE_KEY, '{broken');
    const loaded = loadWorkspace();
    expect(loaded.recovery.raw).toBe('{broken');
    expect(loaded.recovery.stored).toBe(true);
    expect(localStore.entries().some(([key, value]) => key.startsWith(`${PRIMARY_STORAGE_KEY}.recovery.`) && value === '{broken')).toBe(true);
  });

  it('keeps a newly written raw snapshot when storage enumeration fails during pruning', () => {
    localStore.throwOnEnumerate = true;
    expect(saveRawRecovery('{recoverable}')).toBe(true);
    expect(localStore.entries().some(([key, value]) => key.startsWith(`${PRIMARY_STORAGE_KEY}.recovery.`) && value === '{recoverable}')).toBe(true);
  });
});

describe('evidence integrity and CSV safety', () => {
  it('identifies orphaned references across Reader and Awareness Level scopes', () => {
    const workspace = workspaceImport(JSON.stringify({
      messages: [{ id: 'present', text: 'quote' }],
      readers: [{
        id: 'r1', name: 'Reader', card: { evidenceIds: ['present', 'missing-card'] },
        levels: [{ id: 'l1', stage: 'problem-aware', strategy: { evidenceIds: ['missing-strategy'] }, evidenceByBelief: { 'drivers.problem': ['present', 'missing-belief'] } }],
      }],
    }));
    const orphans = findOrphanEvidence(workspace);
    expect(orphans.map((item) => item.recordId)).toEqual(['missing-card', 'missing-strategy', 'missing-belief']);
  });

  it('preserves unique per-field original-source evidence and reports missing source IDs', () => {
    const workspace = workspaceImport(JSON.stringify({
      version: 2,
      sources: [{ id: 's1', originalText: 'Original customer message', source: 'review', customerName: '', topic: 'Topic', reviewDate: '2024-01-01', dateAdded: '2024-01-02' }],
      messages: [{ id: 'q1', sourceId: 's1', text: 'selected quote', aspect: 'motivation', type: 'desired-outcome' }],
      readers: [{ id: 'r1', name: 'Reader', levels: [{ id: 'l1', stage: 'problem-aware', strategy: { evidenceByField: { 'oneOffer.name': ['s1', 's1', 'missing-source'], 'onePromise.metric': ['s1'] }, sourceEvidenceByField: { 'oneOffer.name': ['s1'] }, quoteEvidenceByField: { 'oneOffer.name': ['q1'] } } }] }],
    }));
    expect(workspace.readers[0].levels[0].strategy.evidenceByField).toEqual({ 'oneOffer.name': ['s1', 'missing-source'], 'onePromise.metric': ['s1'] });
    const restored = workspaceImport(workspaceExport(workspace));
    expect(restored.readers[0].levels[0].strategy.evidenceByField).toEqual({ 'oneOffer.name': ['s1', 'missing-source'], 'onePromise.metric': ['s1'] });
    expect(findOrphanEvidence(workspace).map((item) => [item.recordKind, item.path, item.recordId])).toEqual([
      ['source', 'level.strategy.evidenceByField.oneOffer.name', 'missing-source'],
    ]);
    const cleaned = removeSourceEvidenceReferences({ ...workspace, sources: [] }, 's1');
    expect(findOrphanEvidence(cleaned).map((item) => item.recordId)).toEqual(['missing-source']);
    expect(cleaned.readers[0].levels[0].strategy.evidenceByField).toEqual({ 'oneOffer.name': ['missing-source'], 'onePromise.metric': [] });
    expect(cleaned.readers[0].levels[0].strategy.sourceEvidenceByField?.['oneOffer.name']).toEqual([]);
    expect(cleaned.readers[0].levels[0].strategy.quoteEvidenceByField?.['oneOffer.name']).toEqual(['q1']);
    expect(workspace.readers[0].levels[0].strategy.evidenceByField?.['oneOffer.name']).toEqual(['s1', 'missing-source']);
  });

  it('removes a deleted message from every evidence scope without mutating the source workspace', () => {
    const workspace = workspaceImport(JSON.stringify({
      messages: [{ id: 'remove', text: 'removed quote' }, { id: 'keep', text: 'kept quote' }],
      readers: [{
        id: 'r1', name: 'Reader', customReaderField: 'preserve',
        card: { evidenceIds: ['remove', 'keep'] },
        levels: [{ id: 'l1', stage: 'problem-aware', strategy: { evidenceIds: ['remove', 'keep'], quoteEvidenceByField: { 'unit.a': ['remove', 'keep'] }, customStrategyField: 'preserve' }, evidenceByBelief: { 'drivers.problem': ['remove', 'keep'] } }],
      }],
    }));
    const cleaned = removeMessageEvidenceReferences({ ...workspace, messages: workspace.messages.filter((message) => message.id !== 'remove') }, 'remove');
    expect(findOrphanEvidence(cleaned)).toEqual([]);
    expect(cleaned.readers[0].card.evidenceIds).toEqual(['keep']);
    expect(cleaned.readers[0].levels[0].strategy.evidenceIds).toEqual(['keep']);
    expect(cleaned.readers[0].levels[0].strategy.quoteEvidenceByField?.['unit.a']).toEqual(['keep']);
    expect(cleaned.readers[0].levels[0].evidenceByBelief?.['drivers.problem']).toEqual(['keep']);
    expect(cleaned.readers[0].customReaderField).toBe('preserve');
    expect(cleaned.readers[0].levels[0].strategy.customStrategyField).toBe('preserve');
    expect(workspace.readers[0].card.evidenceIds).toEqual(['remove', 'keep']);
  });

  it.each(['=', '+', '-', '@', '\t', '\r'])('prefixes spreadsheet formula trigger %j', (prefix) => {
    expect(csvCell(`${prefix}1+1`)).toBe(`"'${prefix}1+1"`);
  });

  it('quotes commas, doubles quotes, and leaves ordinary text unchanged', () => {
    expect(csvCell('A, "verbatim" quote')).toBe('"A, ""verbatim"" quote"');
    expect(csvCell('ordinary text')).toBe('"ordinary text"');
  });

  it('neutralizes spreadsheet formulas after leading whitespace or a BOM', () => {
    expect(csvCell(' =1+1')).toBe('"\' =1+1"');
    expect(csvCell('\n@command')).toBe('"\'\n@command"');
    expect(csvCell('\uFEFF+2')).toBe('"\'\uFEFF+2"');
  });
});

describe('VOC ID storage', () => {
  function normalizeForTest(value: unknown) {
    return workspaceImport(JSON.stringify({ format: 'voice-workspace', version: 2, workspace: value }));
  }

  it('keeps the VOC ID on sources and quotes through an export and import round trip', () => {
    const state = workspaceImport(workspaceExport(normalizeForTest({
      version: 2,
      settings: {},
      sources: [{ id: 'source-1', originalText: 'It pilled after one wash', topic: 'Pilling', vocId: 'VOC-104' }],
      messages: [{ id: 'quote-1', sourceId: 'source-1', text: 'It pilled after one wash', vocId: 'VOC-104' }],
      readers: [],
    })));
    expect(state.sources[0].vocId).toBe('VOC-104');
    expect(state.messages[0].vocId).toBe('VOC-104');
    expect(projectQuoteMessages(state)[0].vocId).toBe('VOC-104');
  });

  it('leaves the VOC ID empty instead of failing when a record has none', () => {
    const state = normalizeForTest({
      version: 2,
      settings: {},
      sources: [{ id: 'source-1', originalText: 'A message without an ID', topic: 'Pilling' }],
      messages: [],
      readers: [],
    });
    expect(state.sources[0].vocId).toBeUndefined();
  });
});
