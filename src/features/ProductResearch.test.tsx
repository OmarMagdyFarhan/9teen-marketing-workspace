// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ProductResearchView from './ProductResearch';
import { emptyTopicResearch } from '../domain/productResearch';
import type { Message, TopicResearch } from '../domain/types';

const messages = [
  { id: 'm1', topic: 'Pilling', text: 'It pilled after one wash', type: 'dealbreaker', sourceId: 's1' },
  { id: 'm2', topic: 'Pilling', text: 'Bobbles on the shoulder', type: 'objection', sourceId: 's2' },
  { id: 'm3', topic: 'Sizing & fit', text: 'Runs small', type: 'pain-point', sourceId: 's3' },
] as unknown as Message[];

function complete(topic: string): TopicResearch {
  const record = emptyTopicResearch(topic, `topic-${topic}`);
  return {
    ...record,
    slots: record.slots.map((slot) => ({ ...slot, answer: 'Answered' })),
    proof: { claim: 'True to size', measure: '2% shrink', status: 'proven' },
  };
}

function Harness({ initial = [] as TopicResearch[], status = 'saved' as 'saved' | 'saving' | 'error' }) {
  const [records, setRecords] = useState<TopicResearch[]>(initial);
  return <ProductResearchView messages={messages} records={records} onChange={setRecords} storageStatus={status} />;
}

afterEach(cleanup);

describe('product research board', () => {
  it('lists topics with their VOC counts, rank reason and research progress', () => {
    render(<Harness />);
    const table = screen.getByRole('table');
    expect(within(table).getByText('Pilling')).toBeTruthy();
    expect(within(table).getByText('2 complaints · 2 block a purchase · no proof')).toBeTruthy();
    expect(within(table).getAllByText('0/7').length).toBe(2);
  });

  it('filters the board to topics that still have empty slots', () => {
    render(<Harness initial={[complete('Sizing & fit')]} />);
    expect(screen.getByText('Sizing & fit')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Only topics with empty slots'));
    expect(screen.queryByText('Sizing & fit')).toBeNull();
    expect(screen.getByText('Pilling')).toBeTruthy();
  });

  it('shows a way back to the full board when the filter hides everything', () => {
    render(<Harness initial={[complete('Pilling'), complete('Sizing & fit')]} />);
    fireEvent.click(screen.getByLabelText('Only topics with empty slots'));
    expect(screen.getByText('No empty slots')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all topics' }));
    expect(screen.getByText('Pilling')).toBeTruthy();
  });
});

describe('product research topic view', () => {
  it('opens a focused topic view and returns to the board', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Pilling' })).toBeTruthy();
    expect(screen.getByText(/2 complaints · 2 block a purchase · no proof/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Back to board/ }));
    expect(screen.getByRole('table')).toBeTruthy();
  });

  it('shows every question in the rail with its answered or empty state', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    const rail = screen.getByRole('navigation');
    const items = within(rail).getAllByRole('button');
    expect(items).toHaveLength(7);
    // The next empty question is marked as the obvious next step; the rest read as gaps.
    expect(within(rail).getAllByText('Empty')).toHaveLength(6);
    const next = within(rail).getByText('Next');
    expect(next.closest('button')?.textContent).toContain('Cause');
    expect(within(rail).getByText('Cause')).toBeTruthy();
    expect(within(rail).getByText('Distinction')).toBeTruthy();
  });

  it('marks the next empty question and jumps to the chosen slot', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    fireEvent.change(screen.getByLabelText('Cause'), { target: { value: 'Short fibres work loose' } });
    const rail = screen.getByRole('navigation');
    expect(within(rail).getByText('Answered')).toBeTruthy();
    expect(within(rail).getByText('Next')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Cause' })).toBeTruthy();
    fireEvent.click(within(rail).getByText('Benchmark'));
    expect(screen.getByRole('heading', { level: 2, name: 'Benchmark' })).toBeTruthy();
    expect((screen.getByLabelText('Benchmark') as HTMLTextAreaElement).value).toBe('');
  });

  it('jumps to the next empty question from the panel header', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Next empty: Fix/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Fix' })).toBeTruthy();
  });
});

describe('product research autosave', () => {
  it('has no save button and keeps a slot answer while switching slots', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Cause'), { target: { value: 'Short fibres work loose' } });
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Fix'));
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Cause'));
    expect((screen.getByLabelText('Cause') as HTMLTextAreaElement).value).toBe('Short fibres work loose');
  });

  it('keeps an answer after leaving the topic view and coming back', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    fireEvent.change(screen.getByLabelText('Cause'), { target: { value: 'Short fibres work loose' } });
    fireEvent.click(screen.getByRole('button', { name: /Back to board/ }));
    expect(screen.getAllByText('1/7').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    // Reopening lands on the next empty question, so jump back to the answered one.
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Cause'));
    expect((screen.getByLabelText('Cause') as HTMLTextAreaElement).value).toBe('Short fibres work loose');
  });

  it('shows the save state from storage', () => {
    const { rerender } = render(<Harness status="saving" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    expect(screen.getByRole('status').textContent).toBe('Saving…');
    rerender(<Harness status="saved" />);
    expect(screen.getByRole('status').textContent).toBe('Saved');
  });

  it('leaves the question rail and the answer field in the normal tab order', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open topic' })[0]);
    const railItems = within(screen.getByRole('navigation')).getAllByRole('button');
    railItems.forEach((item) => expect(item.getAttribute('tabindex')).not.toBe('-1'));
    const answer = screen.getByLabelText('Cause');
    expect(answer.closest('[aria-modal="true"]')).toBeNull();
    expect(answer.getAttribute('tabindex')).not.toBe('-1');
  });
});
