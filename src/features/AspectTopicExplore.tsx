import { useMemo } from 'react';
import { ArrowLeft, ArrowRight, MessageSquareQuote } from 'lucide-react';
import { aspectLabel, MESSAGE_ASPECTS } from '../domain/constants';
import { groupAspectTopics, type CanonicalAspect } from '../domain/aspectTopics';
import type { Message, SourceRecord } from '../domain/types';

interface AspectTopicExploreProps {
  messages: Message[];
  sources: SourceRecord[];
  aspect: string;
  selectedTopicKey: string;
  onAspectChange: (aspect: string) => void;
  onTopicChange: (topicKey: string) => void;
  onOpenMessages: (quoteIds: string[]) => void;
}

export default function AspectTopicExplore({ messages, sources, aspect, selectedTopicKey, onAspectChange, onTopicChange, onOpenMessages }: AspectTopicExploreProps) {
  const groups = useMemo(() => groupAspectTopics(messages, aspect as CanonicalAspect).map((group) => ({ key: JSON.stringify([group.aspect, group.topic]), aspect: group.aspect, topicValue: group.topic || null, topicLabel: group.topic || 'Unclassified', quoteIds: group.quoteIds, sourceIds: group.sourceIds })), [messages, aspect]);
  const sourceById = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);
  const quoteById = useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages]);
  const aspectCounts = useMemo(() => new Map(MESSAGE_ASPECTS.map((item) => {
    const matching = messages.filter((message) => message.aspect === item.value);
    return [item.value, { quotes: matching.length, sources: new Set(matching.map((message) => message.sourceId).filter(Boolean)).size }];
  })), [messages]);
  const selected = groups.find((group) => group.key === selectedTopicKey);
  const topicText = (topicValue: string | null, topicLabel: string) => topicValue === null ? ('No Topic') : topicLabel === 'Unclassified' ? (topicLabel) : topicLabel;
  const stepText = 'Explore original messages by Aspect, then Topic';

  if (selectedTopicKey && selected) {
    const sourceRows = selected.sourceIds.map((sourceId) => ({
      source: sourceById.get(sourceId),
      quoteIds: selected.quoteIds.filter((id) => quoteById.get(id)?.sourceId === sourceId),
    }));
    return <div className="aspect-topic-explore">
      <div className="explore-breadcrumb"><button type="button" className="link-button" onClick={() => onTopicChange('')}><ArrowLeft size={13} />Back to Topics</button><span>{aspectLabel(aspect)} <span aria-hidden="true">→</span> {topicText(selected.topicValue, selected.topicLabel)}</span></div>
      <section className="panel">
        <div className="panel-head"><div><p className="page-eyebrow">SUPPORTING ORIGINAL MESSAGES</p><h2>{topicText(selected.topicValue, selected.topicLabel)}</h2><p className="panel-subtitle">{aspectLabel(aspect)} · {selected.quoteIds.length} quotes · {selected.sourceIds.length} original sources</p></div></div>
        {sourceRows.length ? <div className="explore-source-list">{sourceRows.map(({ source, quoteIds }) => {
          const quotes = quoteIds.map((id) => quoteById.get(id)).filter((message): message is Message => Boolean(message));
          const externalUrl = source?.url;
          return <article className="explore-source-card" key={source?.id || quoteIds[0]}>
            <div className="explore-source-meta">{[source?.customerName, source?.source, source?.reviewDate].filter(Boolean).map((item, index) => <span key={`${index}-${item}`}>{String(item)}</span>)}</div>
            {source ? <p className="explore-original-source">{source.originalText}</p> : <p className="explore-source-missing">Original source record is unavailable.</p>}
            {externalUrl && /^https?:\/\//i.test(externalUrl.trim()) && <a href={externalUrl.trim()} target="_blank" rel="noopener noreferrer">Open original reference</a>}
            <div className="explore-matching-quotes"><span className="field-label">Quotes matching this Topic</span>{quotes.map((quote) => <blockquote key={quote.id}>{quote.text}</blockquote>)}</div>
            <button type="button" className="btn btn-small" disabled={!quotes.length} onClick={() => onOpenMessages(quoteIds)}><MessageSquareQuote size={13} />Open matching quotes in Messages</button>
          </article>;
        })}</div> : <div className="empty-state"><p>No original source records are available for this Topic.</p></div>}
      </section>
    </div>;
  }

  return <div className="aspect-topic-explore">
    <div className="explore-step-caption"><span className="page-eyebrow">ASPECT → TOPIC → ORIGINAL MESSAGES</span><p>{stepText}</p></div>
    <section className="panel explore-aspect-panel">
      <div className="panel-head"><div><p className="page-eyebrow">1 · SELECT AN ASPECT</p><h2>Explore quotes by Aspect</h2><p className="panel-subtitle">Canonical Aspects; counts reflect the current filters and search.</p></div></div>
      <div className="aspect-explore-tabs" role="group" aria-label="Select an Aspect">{MESSAGE_ASPECTS.map((item) => {
        const count = aspectCounts.get(item.value) || { quotes: 0, sources: 0 };
        return <button type="button" key={item.value} className={aspect === item.value ? 'aspect-explore-tab is-selected' : 'aspect-explore-tab'} aria-pressed={aspect === item.value} onClick={() => onAspectChange(item.value)}><strong>{aspectLabel(item.value)}</strong><span>{count.quotes} quotes · {count.sources} sources</span></button>;
      })}</div>
    </section>
    <section className="panel explore-topic-panel">
      <div className="panel-head"><div><p className="page-eyebrow">2 · SELECT A TOPIC</p><h2>{aspectLabel(aspect)}</h2><p className="panel-subtitle">Topics below come from quotes matching this Aspect and the current filters.</p></div><span className="metadata">{groups.length} Topics</span></div>
      {groups.length ? <div className="topic-explore-list" role="list">{groups.map((group) => <button type="button" role="listitem" className="topic-explore-row" key={group.key} onClick={() => onTopicChange(group.key)}><span className="topic-explore-name">{topicText(group.topicValue, group.topicLabel)}</span><span className="topic-explore-counts"><span>{group.quoteIds.length} quotes</span><span>{group.sourceIds.length} original sources</span></span><ArrowRight size={14} aria-hidden="true" /></button>)}</div>
        : <div className="empty-state"><div className="empty-icon"><MessageSquareQuote size={16} /></div><h3>No matching Topics</h3><p>Choose another Aspect, or clear some filters and search.</p></div>}
    </section>
  </div>;
}
