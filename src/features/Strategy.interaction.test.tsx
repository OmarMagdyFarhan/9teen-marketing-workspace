import type { Message } from '../domain/types';
// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AWARENESS_STAGES } from '../domain/constants';
import type { AwarenessLevel, Reader, SourceRecord, Strategy } from '../domain/types';
import { RoleOneView } from './Strategy';

const sources = [
  { id: 'source-1', originalText: 'A customer message about the first field', source: 'Support' },
  { id: 'source-2', originalText: 'A second customer message', source: 'Interview' },
] as unknown as SourceRecord[];

const messages = [
  { id: 'quote-1', sourceId: 'source-1', text: 'First highlight', source: 'Support' },
  { id: 'quote-2', sourceId: 'source-1', text: 'Second highlight', source: 'Support' },
  { id: 'quote-3', sourceId: 'source-2', text: 'A separate highlight', source: 'Interview' },
] as unknown as Message[];

function makeLevel(): AwarenessLevel {
  return {
    stage: AWARENESS_STAGES[0].value,
    strategy: {
      messageToMatch: '', newStage: '', originalReader: {}, originalOffer: {}, originalPromise: {},
      originalBigIdea: {}, oneOffer: {}, onePromise: {}, oneBigIdea: {}, evidenceByField: {},
      quoteEvidenceByField: {}, sourceEvidenceByField: {}, evidenceModeByField: {}, hypothesisByField: {},
    } as unknown as Strategy,
  } as AwarenessLevel;
}

function RoleOneHarness({ section = 'reader', initialLevel = makeLevel() }: { section?: 'reader' | 'offer' | 'promise' | 'idea'; initialLevel?: AwarenessLevel }) {
  const [level, setLevel] = useState(initialLevel);
  const onToggleFieldEvidence = (fieldKey: string, mode: 'quote' | 'source', recordId: string) => {
    setLevel((current) => {
      const currentStrategy = current.strategy as Strategy;
      const mapKey = mode === 'quote' ? 'quoteEvidenceByField' : 'sourceEvidenceByField';
      const map = currentStrategy[mapKey] || {};
      const linked = map[fieldKey] || [];
      const next = linked.includes(recordId) ? linked.filter((id) => id !== recordId) : [...linked, recordId];
      return { ...current, strategy: { ...currentStrategy, [mapKey]: { ...map, [fieldKey]: next }, evidenceModeByField: { ...(currentStrategy.evidenceModeByField || {}), [fieldKey]: currentStrategy.evidenceModeByField?.[fieldKey] || mode } } as Strategy };
    });
  };
  const onSetEvidenceMode = (fieldKey: string, mode: 'quote' | 'source') => setLevel((current) => ({ ...current, strategy: { ...current.strategy, evidenceModeByField: { ...(current.strategy.evidenceModeByField || {}), [fieldKey]: mode } } as Strategy }));
  const onToggleHypothesis = (fieldKey: string) => setLevel((current) => ({ ...current, strategy: { ...current.strategy, hypothesisByField: { ...(current.strategy.hypothesisByField || {}), [fieldKey]: !current.strategy.hypothesisByField?.[fieldKey] } } as Strategy }));
  const onUpdateGroup = (group: string, field: string, value: string) => setLevel((current) => group === 'originalReader' ? ({ ...current, strategy: { ...current.strategy, originalReader: { ...current.strategy.originalReader, [field]: value } } as Strategy }) : current);

  return <RoleOneView
    reader={{ name: 'Test reader' } as Reader} level={level} messages={messages} sources={sources} section={section}
    onSection={vi.fn()} onUpdate={vi.fn()} onUpdateGroup={onUpdateGroup} onUpdateIdeaRows={vi.fn()}
    onToggleEvidence={vi.fn()} onToggleFieldEvidence={onToggleFieldEvidence} onSetEvidenceMode={onSetEvidenceMode}
    onToggleHypothesis={onToggleHypothesis} onBack={vi.fn()} onBeliefs={vi.fn()}
  />;
}

describe('Role One field interactions', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      font: '', measureText: (text: string) => ({ width: text.length * 10 }),
    } as CanvasRenderingContext2D);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('renders the first-person formula as an accessible expanding textarea', () => {
    const { container } = render(<RoleOneHarness />);
    const input = screen.getByRole('textbox', { name: /my pain in my own words/i }) as HTMLTextAreaElement;
    expect(input.tagName).toBe('TEXTAREA');
    expect(input.rows).toBe(1);
    fireEvent.change(input, { target: { value: 'A'.repeat(60) } });
    expect(input.value).toBe('A'.repeat(60));
    expect(input.style.height).not.toBe('');
    expect(container.querySelectorAll('.role-one-evidence-toggle').length).toBeGreaterThan(0);
  });

  it('switches Quote and Source modes without deleting inactive selections', () => {
    render(<RoleOneHarness />);
    const evidence = screen.getAllByRole('button', { name: /Evidence ·/ })[1];
    fireEvent.click(evidence);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: /First highlight/ }));
    fireEvent.click(screen.getByRole('button', { name: /Main Message \/ Source/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: /A customer message about the first field/ }));
    fireEvent.click(screen.getByRole('button', { name: /Quote \/ Highlight/ }));
    expect((within(screen.getByRole('dialog')).getByRole('checkbox', { name: /First highlight/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Main Message \/ Source/ }));
    expect((within(screen.getByRole('dialog')).getByRole('checkbox', { name: /A customer message about the first field/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('counts multiple highlights from one parent as multiple Highlights and one Independent Source', () => {
    render(<RoleOneHarness />);
    fireEvent.click(screen.getAllByRole('button', { name: /Evidence ·/ })[1]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: /First highlight/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: /Second highlight/ }));
    expect(screen.getByRole('button', { name: /2 Highlights · 1 Independent Sources/ })).toBeTruthy();
  });

  it('keeps explicit Hypothesis independent from evidence selection', () => {
    render(<RoleOneHarness />);
    const hypothesis = screen.getAllByRole('checkbox', { name: 'Hypothesis' })[0];
    fireEvent.click(hypothesis);
    expect((hypothesis as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: /Evidence ·/ })[1]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: /First highlight/ }));
    expect((screen.getAllByRole('checkbox', { name: 'Hypothesis' })[0] as HTMLInputElement).checked).toBe(true);
  });

  it.each([
    ['reader', 6], ['offer', 5], ['promise', 7], ['idea', 4],
  ] as const)('renders the approved %s Evidence units as always-visible actions', (section, expectedUnits) => {
    render(<RoleOneHarness section={section} />);
    // One additional Source-only action is retained for Message to Match.
    const controls = screen.getAllByRole('button', { name: /Evidence ·/ });
    expect(controls).toHaveLength(expectedUnits + 1);
    controls.slice(1).forEach((control) => expect(control.getAttribute('aria-expanded')).toBe('false'));
  });

});
