// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MESSAGE_ASPECTS } from '../domain/constants';
import type { Message, SourceRecord } from '../domain/types';
import SourceResearchView, { type MessageFilters } from './SourceResearch';
import AspectTopicExplore from './AspectTopicExplore';

const motivation = MESSAGE_ASPECTS.find((item) => item.en === 'Motivation')!.value;
const anxiety = MESSAGE_ASPECTS.find((item) => item.en === 'Anxiety')!.value;

const sourceRecords = [
  { id: 'source-empty', originalText: 'An original message with no extracted quotes', customerName: 'Customer Zero', source: 'Support', topic: 'General', aspect: motivation, type: 'Desired Outcomes', reviewDate: '2026-10-01', dateAdded: '2026-10-02' },
  { id: 'source-motivation', originalText: 'I want a simpler way to compare my choices.', customerName: 'Customer One', source: 'Interview', topic: 'Shared Topic', reviewDate: '2026-10-03', dateAdded: '2026-10-04' },
  { id: 'source-anxiety', originalText: 'I worry that changing tools will be difficult.', customerName: 'Customer Two', source: 'Review', topic: 'Shared Topic', reviewDate: '2026-10-05', dateAdded: '2026-10-06' },
] as unknown as SourceRecord[];

const messages = [
  { id: 'quote-1', text: 'A simpler way to compare choices', sourceId: 'source-motivation', aspect: motivation, type: 'Desired Outcomes', topic: 'Shared Topic' },
  { id: 'quote-2', text: 'Compare choices without extra effort', sourceId: 'source-motivation', aspect: motivation, type: 'Desired Outcomes', topic: 'Shared Topic' },
  { id: 'quote-3', text: 'Changing tools feels difficult', sourceId: 'source-anxiety', aspect: anxiety, type: 'Perceived Risks', topic: 'Shared Topic' },
] as unknown as Message[];

function MessagesHarness() {
  const [filters, setFilters] = useState<MessageFilters>({ query: '', aspect: '', type: '', source: '', topic: '', sentiment: '' });
  return <SourceResearchView
    sources={sourceRecords}
    messages={messages}
    evidenceLinkCount={0}
    metricIds={['source-count', 'quote-count']}
    drilldownIds={[]}
    filters={filters}
    onFiltersChange={setFilters}
    onSaveSource={vi.fn()}
    onDeleteSource={vi.fn()}
    onMetricIdsChange={vi.fn()}
    onClearDrilldown={vi.fn()}
    onPivot={vi.fn()}
    onAddSamples={vi.fn()}
  />;
}

const openMessages = vi.fn();
function ExploreHarness() {
  const [aspect, setAspect] = useState<string>(motivation);
  const [selectedTopicKey, setSelectedTopicKey] = useState('');
  return <AspectTopicExplore
    messages={messages}
    sources={sourceRecords}
    aspect={aspect}
    selectedTopicKey={selectedTopicKey}
    onAspectChange={setAspect}
    onTopicChange={setSelectedTopicKey}
    onOpenMessages={openMessages}
  />;
}

describe('Messages and Pivot exploration interactions', () => {
  beforeEach(() => openMessages.mockClear());
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('keeps sources with no highlights visible without an empty expansion control', () => {
    render(<MessagesHarness />);
    expect(screen.getAllByText('An original message with no extracted quotes').length).toBeGreaterThan(0);
  });
  it('shows the parent source classification even when no child quote has been extracted', () => {
    render(<MessagesHarness />);
    expect(screen.getAllByText('Motivation').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Desired Outcomes').length).toBeGreaterThan(0);
  });

  it('keeps same-named Topics scoped to the selected canonical Aspect and opens their original source quotes', () => {
    render(<ExploreHarness />);
    fireEvent.click(screen.getByRole('listitem'));
    expect(screen.getByText('I want a simpler way to compare my choices.')).toBeTruthy();
    expect(screen.queryByText('I worry that changing tools will be difficult.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Open matching quotes in Messages/ }));
    expect(openMessages).toHaveBeenCalledWith(['quote-1', 'quote-2']);

    fireEvent.click(screen.getByRole('button', { name: /Back to Topics/ }));
    fireEvent.click(screen.getByRole('button', { name: /Anxiety/ }));
    fireEvent.click(screen.getByRole('listitem'));
    expect(screen.getByText('I worry that changing tools will be difficult.')).toBeTruthy();
    expect(screen.queryByText('I want a simpler way to compare my choices.')).toBeNull();
  });
});
