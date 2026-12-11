import { createContext, useContext, useMemo, useRef, useState, useId, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AccessibleDialog } from '../components/AccessibleDialog';
import { ArrowLeft, ArrowRight, Check, CircleHelp, Copy, FileDown, Plus, Sparkles } from 'lucide-react';
import { AWARENESS_STAGES, stageLabel } from '../domain/constants';
import { buildBriefSections, briefAsMarkdown, hasNonLatinCharacters, nonLatinCount } from '../domain/brief';
import { downloadTextFile, makeId } from '../domain/storage';
import { ORIGINAL_PROMISE_FIELDS, READER_FILL_IN_TEMPLATES, type ReaderFormula } from '../domain/roleOneTemplates';
import type { AwarenessLevel, BeliefKey, BeliefMatrix, IdeaCandidate, IdeaSmash, IdeaStory, Message, Reader, SourceRecord, Strategy } from '../domain/types';

type RoleSection = 'reader' | 'offer' | 'promise' | 'idea';
type StrategyGroup = 'oneReader' | 'oneOffer' | 'onePromise' | 'oneBigIdea' | 'originalReader' | 'originalOffer' | 'originalPromise' | 'originalBigIdea';
interface RoleOneProps {
  reader: Reader;
  level: AwarenessLevel;
  messages: Message[];
  sources: SourceRecord[];
  section: RoleSection;
  onSection: (section: RoleSection) => void;
  onUpdate: (field: string, value: string) => void;
  onUpdateGroup: (group: StrategyGroup, field: string, value: string) => void;
  onUpdateIdeaRows: (collection: 'stories' | 'smashes' | 'candidates', rows: IdeaStory[] | IdeaSmash[] | IdeaCandidate[]) => void;
  onToggleEvidence: (messageId: string) => void;
  onToggleFieldEvidence: (fieldKey: string, mode: 'quote' | 'source', recordId: string) => void;
  onSetEvidenceMode: (fieldKey: string, mode: 'quote' | 'source') => void;
  onToggleHypothesis: (fieldKey: string) => void;
  onBack: () => void;
  onBeliefs: () => void;
}
interface BeliefsProps {
  reader: Reader;
  level: AwarenessLevel;
  messages: Message[];
  evidenceByBelief: Record<string, string[]>;
  onUpdateBelief: (kind: 'drivers' | 'barriers', field: BeliefKey, value: string) => void;
  onToggleEvidence: (kind: 'drivers' | 'barriers', field: BeliefKey, messageId: string) => void;
  onBack: () => void;
  onBrief: () => void;
}

const sections: { id: RoleSection; en: string }[] = [
  { id: 'reader', en: 'One Reader' },
  { id: 'offer', en: 'One Offer' },
  { id: 'promise', en: 'One Promise' },
  { id: 'idea', en: 'One Big Idea' },
];
const ONE_READER_EVIDENCE_KEYS = ['oneReader.group.pain', 'oneReader.group.solution', 'oneReader.group.alternatives-tipping-point', 'oneReader.group.tipping-point', 'oneReader.group.emotional-side', 'oneReader.group.context-of-use'] as const;
const sectionGuidance: Record<RoleSection, { en: string }> = {
  reader: { en: 'Keep each statement in the first person and grounded in observed customer language. Distinguish what the Reader wants, has tried, values, regrets, and needs to believe.' },
  offer: { en: 'Name what the Reader gives and gets, the vehicle that delivers the outcome, credible proof, clear terms, and how risk is reversed.' },
  promise: { en: 'State an observable success metric, a tangible consequence, a realistic time window, and what happens if the promise is missed.' },
  idea: { en: 'Use a memorable hook and a specific mechanism. Connect features to a meaningful differentiator instead of listing features without a reason.' },
};
const beliefFields: { key: BeliefKey; en: string }[] = [
  { key: 'problem', en: 'Problem' }, { key: 'self', en: 'Self' }, { key: 'world', en: 'World' }, { key: 'future', en: 'Future' },
];
const beliefExamples: Record<BeliefKey, Record<'drivers' | 'barriers', { en: string }>> = {
  problem: { barriers: { en: 'There are too many variables at play with a great cup of coffee.' }, drivers: { en: 'Tech is advancing, so home brewers must be improving.' } },
  self: { barriers: { en: 'I don’t have the time or energy to learn to make great coffee.' }, drivers: { en: 'I’m smarter than a barista! Surely I can master coffee-making.' } },
  world: { barriers: { en: 'My mornings are hectic enough without grinding beans.' }, drivers: { en: 'My wife will reward me if I bring her a great cup of coffee in the AM.' } },
  future: { barriers: { en: 'One day, we’ll make enough money to give Starbucks $20/day.' }, drivers: { en: 'As we make more money, we’ll have less time to go to Starbucks.' } },
};
const evaluationCriteria: { key: keyof Omit<IdeaCandidate, 'id' | 'title'>; en: string }[] = [
  { key: 'unexpected', en: 'Unexpected' }, { key: 'different', en: 'Different' }, { key: 'picksFight', en: 'Picks Fight' }, { key: 'pushesFurther', en: 'Pushes Further' }, { key: 'setsUpYes', en: 'Sets Up Yes' },
];

function pageHeading(title: string, description: string, actions?: ReactNode) {
  return <div className="page-head"><div><p className="page-eyebrow">VOICE → STRATEGY</p><h1 className="page-title">{title}</h1><p className="page-description">{description}</p></div>{actions && <div className="page-actions">{actions}</div>}</div>;
}

interface FieldEvidenceContextValue { sources: SourceRecord[]; messages: Message[]; quoteEvidence: Record<string, string[]>; sourceEvidence: Record<string, string[]>; modes: Record<string, 'quote' | 'source'>; hypotheses: Record<string, boolean>; onToggle: (fieldKey: string, mode: 'quote' | 'source', id: string) => void; onMode: (fieldKey: string, mode: 'quote' | 'source') => void; onHypothesis: (fieldKey: string) => void; }
const FieldEvidenceContext = createContext<FieldEvidenceContextValue | null>(null);

function FieldEvidenceSection({ fieldKey, fieldLabel, hasContent = true, sourceOnly = false }: { fieldKey: string; fieldLabel: string; hasContent?: boolean; sourceOnly?: boolean }) {
  const context = useContext(FieldEvidenceContext);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  if (!context) return null;
  const mode = sourceOnly ? 'source' : (context.modes[fieldKey] || (context.sourceEvidence[fieldKey]?.length && !context.quoteEvidence[fieldKey]?.length ? 'source' : 'quote'));
  const selectedIds = [...new Set((mode === 'quote' ? context.quoteEvidence[fieldKey] : context.sourceEvidence[fieldKey]) || [])];
  const needle = query.trim().toLocaleLowerCase();
  const quoteCandidates = context.messages.filter((message) => !needle || [message.text, message.source, message.topic, message.customerName, message.sourceId].some((value) => String(value || '').toLocaleLowerCase().includes(needle)));
  const sourceCandidates = context.sources.filter((source) => !needle || [source.originalText, source.customerName, source.source, source.topic, source.id].some((value) => String(value || '').toLocaleLowerCase().includes(needle)));
  const activeItems = mode === 'quote' ? context.messages.filter((item) => selectedIds.includes(item.id)) : context.sources.filter((item) => selectedIds.includes(item.id));
  const sourceCount = mode === 'quote' ? new Set(activeItems.map((item) => item.sourceId)).size : selectedIds.length;
  const summary = mode === 'quote' ? `${selectedIds.length} Highlights · ${sourceCount} Independent Sources` : `${selectedIds.length} Sources`;
  return <span className="role-one-evidence-control">
    <button ref={triggerRef} type="button" className="role-one-evidence-toggle" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>Evidence · {summary}</button>
    {!sourceOnly && <label className="role-one-hypothesis-toggle"><input type="checkbox" checked={Boolean(context.hypotheses[fieldKey])} onChange={() => context.onHypothesis(fieldKey)} />Hypothesis</label>}
    {open && <AccessibleDialog labelledBy={titleId} onRequestClose={() => setOpen(false)} initialFocusRef={searchRef} restoreFocusRef={triggerRef}>
      <div className="modal-head"><div><h2 id={titleId}>Link customer research evidence</h2><p className="panel-subtitle">{fieldLabel}</p></div><button type="button" className="icon-button-small" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <div className="modal-body form-stack">
        {!sourceOnly && <div className="role-one-evidence-modes"><button type="button" className={`btn btn-small ${mode === 'quote' ? 'btn-primary' : ''}`} onClick={() => context.onMode(fieldKey, 'quote')}>Quote / Highlight</button><button type="button" className={`btn btn-small ${mode === 'source' ? 'btn-primary' : ''}`} onClick={() => context.onMode(fieldKey, 'source')}>Main Message / Source</button></div>}
        <p className="field-help">{mode === 'quote' ? ('Select specific highlights. Multiple highlights from one parent remain separate Highlights but count as one Independent Source.') : ('Select original customer messages that support this insight.')}</p>
        <input ref={searchRef} className="control" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customer research…" aria-label="Search customer research" />
        {mode === 'quote' ? <div className="role-one-source-evidence-list">{quoteCandidates.map((quote) => { const parent = context.sources.find((source) => source.id === quote.sourceId); return <label className="role-one-source-evidence-item" key={quote.id}><input type="checkbox" checked={selectedIds.includes(quote.id)} onChange={() => context.onToggle(fieldKey, 'quote', quote.id)} /><span className="role-one-source-evidence-copy"><span>“{quote.text}”</span><small>{[quote.customerName, quote.source, `Source ID: ${quote.sourceId}`].filter(Boolean).join(' · ')}</small>{parent && <small className="role-one-parent-source">Parent Source: {parent.originalText}</small>}</span></label>; })}</div> : <div className="role-one-source-evidence-list">{sourceCandidates.map((source) => <label className="role-one-source-evidence-item" key={source.id}><input type="checkbox" checked={selectedIds.includes(source.id)} onChange={() => context.onToggle(fieldKey, 'source', source.id)} /><span className="role-one-source-evidence-copy"><span>{source.originalText}</span><small>{[source.customerName, source.source, source.topic, source.reviewDate, `Source ID: ${source.id}`].filter(Boolean).join(' · ')}</small></span></label>)}</div>}
        {selectedIds.filter((id) => !activeItems.some((item) => item.id === id)).map((id) => <div className="role-one-evidence-missing" key={id}><span>{`Unavailable evidence reference: ${id}`}</span><button type="button" className="link-button" onClick={() => context.onToggle(fieldKey, mode, id)}>Remove</button></div>)}
      </div><div className="modal-foot"><button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>Done</button></div>
    </AccessibleDialog>}
    {!hasContent && <span className="field-help">Evidence can be linked before writing the field.</span>}
  </span>;
}

function FormulaInput({ fieldKey, value, placeholder, label, onChange }: { fieldKey: string; value?: string; placeholder: string; label: string; onChange: (value: string) => void }) {
  const evidenceContext = useContext(FieldEvidenceContext);
  const hasExistingEvidence = Boolean(evidenceContext?.quoteEvidence[fieldKey]?.length || evidenceContext?.sourceEvidence[fieldKey]?.length);
  const text = value || '';
  const resize = (element: HTMLTextAreaElement | null) => {
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.max(32, element.scrollHeight)}px`;
  };
  // The block owns the width. Longer values wrap inside the field and grow the block downward.
  const inlineWidth = Math.min(28, Math.max(12, [...placeholder].length + 2));
  return <span className="role-one-formula-field"><textarea ref={resize} className="inline-formula-input" rows={1} aria-label={label} placeholder={placeholder} value={text} style={{ width: `${inlineWidth}ch` }} onChange={(event) => { resize(event.currentTarget); onChange(event.currentTarget.value); }} onInput={(event) => resize(event.currentTarget)} />{hasExistingEvidence && <FieldEvidenceSection fieldKey={fieldKey} fieldLabel={label} hasContent={Boolean(text.trim())} />}</span>;
}

function EvidencePicker({ messages, selectedIds, onToggle }: { messages: Message[]; selectedIds: string[]; onToggle: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const candidates = messages.filter((message) => !query.trim() || [message.text, message.source, message.topic, message.customerName].some((item) => String(item || '').toLowerCase().includes(query.trim().toLowerCase())));
  return <details className="evidence-picker"><summary>{`Section-level customer evidence · ${selectedIds.length} linked`}</summary><div className="evidence-picker-body">
    {!messages.length ? <p className="field-help">Add customer messages to link real evidence.</p> : <>
      <input className="control" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search quotes…" aria-label="Search evidence quotes" />
      <div className="evidence-options">{candidates.map((message) => <label className="evidence-row" key={message.id}><input type="checkbox" checked={selectedIds.includes(message.id)} onChange={() => onToggle(message.id)} /><span className="evidence-quote">“{message.text}”<span className="metadata">{message.source ? ` · ${message.source}` : ''}</span></span></label>)}</div>
    </>}
  </div></details>;
}

export function RoleOneView({ reader, level, messages, sources, section, onSection, onUpdate, onUpdateGroup, onUpdateIdeaRows, onToggleEvidence, onToggleFieldEvidence, onSetEvidenceMode, onToggleHypothesis, onBack, onBeliefs }: RoleOneProps) {
  const strategy = level.strategy as Strategy;
  const quoteEvidence = strategy.quoteEvidenceByField || {};
  const sourceEvidence = strategy.sourceEvidenceByField || {};
  const evidenceModes = strategy.evidenceModeByField || {};
  const hypotheses = strategy.hypothesisByField || {};
  const originalReader = strategy.originalReader;
  const originalOffer = strategy.originalOffer;
  const originalPromise = strategy.originalPromise;
  const originalIdea = strategy.originalBigIdea;
  const oneOffer = strategy.oneOffer;
  const oneBigIdea = strategy.oneBigIdea;
  const onePromise = strategy.onePromise;
  const activeIndex = sections.findIndex((item) => item.id === section);
  const active = sections[activeIndex];
  const templateGroups = READER_FILL_IN_TEMPLATES as unknown as ReaderFormula[];

  return <FieldEvidenceContext.Provider value={{ sources, messages, quoteEvidence, sourceEvidence, modes: evidenceModes, hypotheses, onToggle: onToggleFieldEvidence, onMode: onSetEvidenceMode, onHypothesis: onToggleHypothesis }}><div>
    {pageHeading('Role of One', `${reader.name} · ${stageLabel(level.stage)}`, <button className="btn" onClick={onBack}><ArrowLeft size={14} />Back to Reader</button>)}
    <section className="panel strategy-content">
      <div className="panel-head"><div><h2>Independent strategy for this stage</h2><p className="panel-subtitle">Complete the original first-person formulas. Values stay with this level only.</p></div><span className="stage-badge">{stageLabel(level.stage)}</span></div>
      <div className="panel-body strategy-meta-grid">
        <div className="role-one-meta-field"><label className="field"><span className="field-label">Message to Match</span><textarea className="textarea-control short-textarea" rows={2} value={strategy.messageToMatch} onChange={(event) => onUpdate('messageToMatch', event.target.value)} placeholder="The message this journey needs to match" /></label><FieldEvidenceSection fieldKey="strategy.messageToMatch" fieldLabel="Message to Match" hasContent={Boolean(strategy.messageToMatch?.trim())} sourceOnly /></div>
        <div className="starting-stage"><span className="field-label">Starting Stage of Awareness</span><strong>{stageLabel(level.stage)}</strong><small>From the current awareness level</small></div>
        <div className="role-one-meta-field"><label className="field"><span className="field-label">New Stage of Awareness</span><select className="select-control" value={strategy.newStage} onChange={(event) => onUpdate('newStage', event.target.value)}><option value="">Unchanged / not specified</option>{AWARENESS_STAGES.map((item) => <option key={item.value} value={item.value}>{item.en}</option>)}</select><span className="field-help">Optional; this never moves the Reader automatically.</span></label></div>
      </div>
      <nav className="section-tabs" aria-label="Role of One sections">{sections.map((item, index) => <button type="button" key={item.id} className="section-tab" aria-current={item.id === section ? 'step' : undefined} onClick={() => onSection(item.id)}><span className="section-step">{String(index + 1).padStart(2, '0')}</span>{item.en}</button>)}</nav>
      <div className="panel-body role-section-body">
        <AnimatePresence mode="wait"><motion.div key={section} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .16 }}>
          <div className="section-title-row"><div><p className="page-eyebrow">{String(activeIndex + 1).padStart(2, '0')} / 04</p><h2>{active.en}</h2><p className="panel-subtitle">Original formula; fill the gaps in the reader’s voice.</p></div><span className="section-corner-label">FIRST PERSON</span></div>
          <details className="strategy-guidance"><summary>Optional writing guidance for this section</summary><p>{sectionGuidance[section].en}</p></details>
          {section === 'reader' && <div className="role-one-input-scroll" tabIndex={0} role="region" aria-label="reader fields"><div className="role-template-stack">{templateGroups.map((template, index) => <section className="formula-card" key={`${template.title}-${index}`}><h3>{template.title}</h3><p className="inline-formula">{template.parts.map((part, partIndex) => {
              if (part[0] === 'field') {
                const [, key, enLabel] = part as readonly ['field', string, string];
                return <FormulaInput key={`${key}-${partIndex}`} value={originalReader[key]} label={enLabel} placeholder={enLabel} fieldKey={`originalReader.${key}`} onChange={(value) => onUpdateGroup('originalReader', key, value)} />;
              }
              const [englishText] = part as readonly [string];
              return <span key={partIndex}>{englishText}</span>;
            })}</p><FieldEvidenceSection fieldKey={ONE_READER_EVIDENCE_KEYS[index]} fieldLabel={template.title} hasContent={template.parts.some((part) => part[0] === 'field' && Boolean(originalReader[(part as readonly ['field', string, string])[1]]?.trim()))} /></section>)}</div></div>}

          {section === 'offer' && <div className="role-one-input-scroll" tabIndex={0} role="region" aria-label="offer fields"><div className="role-template-stack">
            <section className="formula-card"><h3>0. One Offer</h3><p className="inline-formula">By the time my One Offer is presented, my One Reader will be <FormulaInput value={originalOffer.aware} label="Reader awareness stage" placeholder="awareness stage" fieldKey="originalOffer.aware" onChange={(value) => onUpdateGroup('originalOffer', 'aware', value)} /> stage. S/he will happily trade <FormulaInput value={originalOffer.trade} label="What the Reader trades" placeholder="what they give" fieldKey="originalOffer.trade" onChange={(value) => onUpdateGroup('originalOffer', 'trade', value)} /> to get <FormulaInput value={originalOffer.get} label="What the Reader gets" placeholder="what they get" fieldKey="originalOffer.get" onChange={(value) => onUpdateGroup('originalOffer', 'get', value)} />.</p></section>
            <section className="formula-card"><h3>1. The Offer</h3><p className="inline-formula">{"I'm going to acquire "}<FormulaInput value={originalOffer.product} label="Product or service" placeholder="product or service" fieldKey="originalOffer.product" onChange={(value) => onUpdateGroup('originalOffer', 'product', value)} />, available <FormulaInput value={originalOffer.available} label="How available" placeholder="how available" fieldKey="originalOffer.available" onChange={(value) => onUpdateGroup('originalOffer', 'available', value)} /> <FormulaInput value={originalOffer.place} label="Place or time" placeholder="place or time" fieldKey="originalOffer.place" onChange={(value) => onUpdateGroup('originalOffer', 'place', value)} /> for <FormulaInput value={originalOffer.price} label="Price or exchange" placeholder="price" fieldKey="originalOffer.price" onChange={(value) => onUpdateGroup('originalOffer', 'price', value)} />, trusted by <FormulaInput value={originalOffer.trusted} label="Who trusts it" placeholder="who trusts it" fieldKey="originalOffer.trusted" onChange={(value) => onUpdateGroup('originalOffer', 'trusted', value)} />{". I believe this is the offer for me because I've seen "}<FormulaInput value={originalOffer.evidence} label="Evidence seen" placeholder="evidence seen" fieldKey="originalOffer.evidence" onChange={(value) => onUpdateGroup('originalOffer', 'evidence', value)} />.</p><FieldEvidenceSection fieldKey="oneOffer.price-exchange" fieldLabel="Price / exchange" hasContent={Boolean(originalOffer.price?.trim())} /><FieldEvidenceSection fieldKey="oneOffer.trust" fieldLabel="Trust" hasContent={Boolean(originalOffer.trusted?.trim())} /><FieldEvidenceSection fieldKey="oneOffer.customer-proof-seen" fieldLabel="Evidence the customer has seen" hasContent={Boolean(originalOffer.evidence?.trim())} /></section>
            <section className="formula-card"><h3>{'2. Doubts & Clarifications'}</h3><p className="inline-formula">What worries me about <FormulaInput value={originalOffer.worries} label="Concern area" placeholder="concern area" fieldKey="originalOffer.worries" onChange={(value) => onUpdateGroup('originalOffer', 'worries', value)} /> is <FormulaInput value={originalOffer.worry} label="Specific worry" placeholder="the specific worry" fieldKey="originalOffer.worry" onChange={(value) => onUpdateGroup('originalOffer', 'worry', value)} />{". I'd like to know exactly "}<FormulaInput value={originalOffer.exactly1} label="Clarification one" placeholder="clarification one" fieldKey="originalOffer.exactly1" onChange={(value) => onUpdateGroup('originalOffer', 'exactly1', value)} /> and <FormulaInput value={originalOffer.exactly2} label="Clarification two" placeholder="clarification two" fieldKey="originalOffer.exactly2" onChange={(value) => onUpdateGroup('originalOffer', 'exactly2', value)} />. I need to know <FormulaInput value={originalOffer.need} label="Reassurance needed" placeholder="reassurance needed" fieldKey="originalOffer.need" onChange={(value) => onUpdateGroup('originalOffer', 'need', value)} /> to feel confident in this transaction.</p><FieldEvidenceSection fieldKey="oneOffer.doubts-clarifications" fieldLabel="Doubts / clarifications" hasContent={Boolean([originalOffer.worries,originalOffer.worry,originalOffer.exactly1,originalOffer.exactly2,originalOffer.need].some((value) => value?.trim()))} /></section>
            <section className="formula-card"><h3>3. The Bigger Picture</h3><p className="inline-formula">Once I get <FormulaInput value={originalOffer.leads} label="First result" placeholder="first result" fieldKey="originalOffer.leads" onChange={(value) => onUpdateGroup('originalOffer', 'leads', value)} /> that leads to <FormulaInput value={originalOffer.leadsTo} label="What it enables" placeholder="what it enables" fieldKey="originalOffer.leadsTo" onChange={(value) => onUpdateGroup('originalOffer', 'leadsTo', value)} />{", I'll be in position to get "}<FormulaInput value={originalOffer.next} label="Next result" placeholder="next result" fieldKey="originalOffer.next" onChange={(value) => onUpdateGroup('originalOffer', 'next', value)} />, leading to <FormulaInput value={originalOffer.final} label="Final goal" placeholder="final goal" fieldKey="originalOffer.final" onChange={(value) => onUpdateGroup('originalOffer', 'final', value)} />. This is the most direct path to <FormulaInput value={originalOffer.give} label="What it achieves" placeholder="what it achieves" fieldKey="originalOffer.give" onChange={(value) => onUpdateGroup('originalOffer', 'give', value)} />. My life improves because I will <FormulaInput value={originalOffer.finalImprove} label="Concrete transformation" placeholder="concrete transformation" fieldKey="originalOffer.finalImprove" onChange={(value) => onUpdateGroup('originalOffer', 'finalImprove', value)} />, which is why I commit <FormulaInput value={originalOffer.giveMoney} label="Money and commitment" placeholder="money and commitment" fieldKey="originalOffer.giveMoney" onChange={(value) => onUpdateGroup('originalOffer', 'giveMoney', value)} />.</p></section>
            <section className="formula-card"><h3>{'Value, vehicle & risk reversal'}</h3><p className="inline-formula">My offer is <FormulaInput value={oneOffer.name} label="Offer name" placeholder="offer name" fieldKey="oneOffer.name" onChange={(value) => onUpdateGroup('oneOffer', 'name', value)} /> delivered through <FormulaInput value={oneOffer.mechanism} label="Vehicle or mechanism" placeholder="vehicle or mechanism" fieldKey="oneOffer.mechanism" onChange={(value) => onUpdateGroup('oneOffer', 'mechanism', value)} />, with risk reversed through <FormulaInput value={oneOffer.terms} label="Terms or risk reversal" placeholder="terms or guarantee" fieldKey="oneOffer.terms" onChange={(value) => onUpdateGroup('oneOffer', 'terms', value)} />.</p><FieldEvidenceSection fieldKey="oneOffer.risk-reversal" fieldLabel="Risk reversal" hasContent={Boolean(oneOffer.terms?.trim())} /></section>
          </div></div>}

          {section === 'promise' && <div className="role-one-input-scroll" tabIndex={0} role="region" aria-label="promise fields"><div className="role-template-stack">
            <section className="formula-card"><h3>The primary promise</h3><p className="inline-formula">The primary outcome my One Reader will receive is <FormulaInput value={originalPromise.outcome} label="Primary outcome" placeholder="primary outcome" fieldKey="originalPromise.outcome" onChange={(value) => onUpdateGroup('originalPromise', 'outcome', value)} />. If my One Offer fails to deliver that outcome, I promise to make up for it by <FormulaInput value={originalPromise.makeup} label="How you make up for it" placeholder="how you make up for it" fieldKey="originalPromise.makeup" onChange={(value) => onUpdateGroup('originalPromise', 'makeup', value)} />.</p><FieldEvidenceSection fieldKey="onePromise.primary-promise" fieldLabel="Primary promise" hasContent={Boolean(originalPromise.outcome?.trim())} /><FieldEvidenceSection fieldKey="onePromise.original-outcome" fieldLabel="Original promise outcome" hasContent={Boolean(originalPromise.outcome?.trim())} /><FieldEvidenceSection fieldKey="onePromise.original-makeup" fieldLabel="Original promise makeup" hasContent={Boolean(originalPromise.makeup?.trim())} /></section>
            <section className="formula-card"><h3>{'The Reassurance & Reputation Shield'}</h3><p className="inline-formula">I care about this promise because I want <FormulaInput value={originalPromise.desire} label="Heart’s desire" placeholder="heart’s desire" fieldKey="originalPromise.desire" onChange={(value) => onUpdateGroup('originalPromise', 'desire', value)} /> in the eyes of <FormulaInput value={originalPromise.eyes} label="Whose eyes matter" placeholder="whose eyes matter" fieldKey="originalPromise.eyes" onChange={(value) => onUpdateGroup('originalPromise', 'eyes', value)} />. My safety net is <FormulaInput value={originalPromise.recourse} label="Safety net or guarantee" placeholder="safety net or guarantee" fieldKey="originalPromise.recourse" onChange={(value) => onUpdateGroup('originalPromise', 'recourse', value)} />.</p><FieldEvidenceSection fieldKey="onePromise.original-recourse" fieldLabel="Original promise recourse" hasContent={Boolean(originalPromise.recourse?.trim())} /></section>
            <section className="formula-card"><h3>{'Success measure & timeframe'}</h3><p className="inline-formula">I will measure success by <FormulaInput value={onePromise.metric || onePromise.successMetric || originalPromise.successMetric} label="Success metric" placeholder="success metric" fieldKey="onePromise.metric" onChange={(value) => onUpdateGroup('onePromise', 'metric', value)} />. The tangible consequence is <FormulaInput value={onePromise.consequence || originalPromise.consequence} label="Tangible consequence" placeholder="consequence" fieldKey="onePromise.consequence" onChange={(value) => { onUpdateGroup('onePromise', 'consequence', value); onUpdateGroup('originalPromise', 'consequence', value); }} /> within <FormulaInput value={onePromise.timePeriod || originalPromise.timePeriod} label="Time period" placeholder="time period" fieldKey="onePromise.timePeriod" onChange={(value) => { onUpdateGroup('onePromise', 'timePeriod', value); onUpdateGroup('originalPromise', 'timePeriod', value); }} />.</p><FieldEvidenceSection fieldKey="onePromise.success-metric" fieldLabel="Success metric" hasContent={Boolean(onePromise.metric?.trim())} /><FieldEvidenceSection fieldKey="onePromise.tangible-consequence" fieldLabel="Tangible consequence" hasContent={Boolean(onePromise.consequence?.trim())} /><FieldEvidenceSection fieldKey="onePromise.timeframe" fieldLabel="Timeframe" hasContent={Boolean(onePromise.timePeriod?.trim())} /></section>
            <div className="legacy-inline-meta">{ORIGINAL_PROMISE_FIELDS.filter((field) => !['outcome', 'makeup', 'desire', 'eyes', 'recourse', 'successMetric', 'consequence', 'timePeriod'].includes(field.key)).map((field) => <p key={field.key} className="field-help">{field.en}</p>)}</div>
          </div></div>}

          {section === 'idea' && <div className="role-one-input-scroll" tabIndex={0} role="region" aria-label="idea fields"><div className="role-template-stack">
            <section className="formula-card"><h3>The captivating Big Idea</h3><p className="inline-formula">My One Reader will be intrigued and captivated by the idea that: <FormulaInput value={oneBigIdea.hook || originalIdea.idea || strategy.bigIdea} label="Captivating Big Idea" placeholder="the captivating idea" fieldKey="oneBigIdea.hook" onChange={(value) => onUpdateGroup('oneBigIdea', 'hook', value)} />.</p><FieldEvidenceSection fieldKey="oneBigIdea.hook-unit" fieldLabel="Hook" hasContent={Boolean((oneBigIdea.hook || originalIdea.idea)?.trim())} /></section>
            <section className="formula-card"><h3>{'Mechanism features & differentiator'}</h3><p className="inline-formula">The unique mechanism works through <FormulaInput value={oneBigIdea.feature1 || originalIdea.feature1} label="Feature 1" placeholder="feature 1" fieldKey="oneBigIdea.feature1" onChange={(value) => { onUpdateGroup('oneBigIdea', 'feature1', value); onUpdateGroup('originalBigIdea', 'feature1', value); }} /> and <FormulaInput value={oneBigIdea.feature2 || originalIdea.feature2} label="Feature 2" placeholder="feature 2" fieldKey="oneBigIdea.feature2" onChange={(value) => { onUpdateGroup('oneBigIdea', 'feature2', value); onUpdateGroup('originalBigIdea', 'feature2', value); }} />. The primary differentiator is <FormulaInput value={oneBigIdea.other || originalIdea.other} label="Other differentiator" placeholder="other" fieldKey="oneBigIdea.other" onChange={(value) => { onUpdateGroup('oneBigIdea', 'other', value); onUpdateGroup('originalBigIdea', 'other', value); }} />.</p><FieldEvidenceSection fieldKey="oneBigIdea.mechanism-differentiators" fieldLabel="Mechanism / differentiators" hasContent={Boolean([oneBigIdea.feature1,oneBigIdea.feature2,oneBigIdea.other].some((value) => value?.trim()))} /></section>
            <IdeaRows ideas={originalIdea} onChange={onUpdateIdeaRows} /><FieldEvidenceSection fieldKey="oneBigIdea.story-opposite" fieldLabel="Story / opposite" hasContent={Boolean(originalIdea.stories?.some((row) => row.thought.trim() || row.truth.trim()))} /><FieldEvidenceSection fieldKey="oneBigIdea.other" fieldLabel="Other" hasContent={Boolean(oneBigIdea.other?.trim())} />
          </div></div>}
        </motion.div></AnimatePresence>
        <div className="section-nav-footer"><button className="btn" onClick={() => activeIndex > 0 ? onSection(sections[activeIndex - 1].id) : onBack()}><ArrowLeft size={13} />{activeIndex > 0 ? (`Previous: ${sections[activeIndex - 1].en}`) : ('Back to Reader')}</button>{activeIndex < sections.length - 1 ? <button className="btn btn-primary" onClick={() => onSection(sections[activeIndex + 1].id)}>{`Next: ${sections[activeIndex + 1].en}`}<ArrowRight size={13} /></button> : <button className="btn btn-primary" onClick={onBeliefs}><Check size={13} />{'Next: Drivers & Barriers'}</button>}</div>
        {(messages.length > 0 || (strategy.evidenceIds || []).length > 0) && <EvidencePicker messages={messages} selectedIds={strategy.evidenceIds || []} onToggle={onToggleEvidence} />}
      </div>
    </section>
  </div></FieldEvidenceContext.Provider>;
}

function IdeaRows({ ideas, onChange }: { ideas: Strategy['originalBigIdea']; onChange: RoleOneProps['onUpdateIdeaRows'] }) {
  const stories = ideas.stories || [];
  const smashes = ideas.smashes || [];
  const candidates = ideas.candidates || [];
  const setStories = (rows: IdeaStory[]) => onChange('stories', rows);
  const setSmashes = (rows: IdeaSmash[]) => onChange('smashes', rows);
  const setCandidates = (rows: IdeaCandidate[]) => onChange('candidates', rows);
  return <>
    <section className="formula-card"><div className="idea-repeat-head"><h3>{'1. The Story & The Opposite'}</h3><button className="btn btn-small" onClick={() => setStories([...stories, { id: makeId('story'), format: 'turnout', thought: '', truth: '' }])}><Plus size={12} />Add story</button></div><p className="field-help">Turn the familiar story the Reader believes into a surprising opposite truth.</p>{stories.map((story) => <div className="idea-repeat-card" key={story.id}><div className="idea-repeat-head"><select className="select-control" value={story.format} onChange={(event) => setStories(stories.map((item) => item.id === story.id ? { ...item, format: event.target.value as IdeaStory['format'] } : item))}><option value="turnout">I thought… but it turns out</option><option value="lie">That was a lie… the truth</option></select><button className="btn btn-small btn-quiet" onClick={() => setStories(stories.filter((item) => item.id !== story.id))}>Remove</button></div><p className="inline-formula">I thought <FormulaInput fieldKey={`originalBigIdea.stories.${story.id}.thought`} value={story.thought} label="Believed story" placeholder="the familiar story" onChange={(value) => setStories(stories.map((item) => item.id === story.id ? { ...item, thought: value } : item))} />{story.format === 'lie' ? ('. That was a lie. The truth is ') : (', but it turns out ')}<FormulaInput fieldKey={`originalBigIdea.stories.${story.id}.truth`} value={story.truth} label="Opposite truth" placeholder="the truth" onChange={(value) => setStories(stories.map((item) => item.id === story.id ? { ...item, truth: value } : item))} />.</p></div>)}</section>
    <section className="formula-card"><div className="idea-repeat-head"><h3>2. Smash Two Ideas Together</h3><button className="btn btn-small" onClick={() => setSmashes([...smashes, { id: makeId('smash'), desire: '', belief: '', hear: '' }])}><Plus size={12} />Add equation</button></div><p className="field-help">Combine deep desire with a persuasion shortcut to create an intriguing truth.</p>{smashes.map((smash) => <div className="idea-repeat-card" key={smash.id}><div className="idea-repeat-head"><span>Desire + belief = intriguing truth</span><button className="btn btn-small btn-quiet" onClick={() => setSmashes(smashes.filter((item) => item.id !== smash.id))}>Remove</button></div><p className="inline-formula"><FormulaInput fieldKey={`originalBigIdea.smashes.${smash.id}.desire`} value={smash.desire} label="Deep desire" placeholder="desire" onChange={(value) => setSmashes(smashes.map((item) => item.id === smash.id ? { ...item, desire: value } : item))} /> + <FormulaInput fieldKey={`originalBigIdea.smashes.${smash.id}.belief`} value={smash.belief} label="Persuasion shortcut" placeholder="belief" onChange={(value) => setSmashes(smashes.map((item) => item.id === smash.id ? { ...item, belief: value } : item))} /> = <FormulaInput fieldKey={`originalBigIdea.smashes.${smash.id}.hear`} value={smash.hear} label="Intriguing truth" placeholder="intriguing truth" onChange={(value) => setSmashes(smashes.map((item) => item.id === smash.id ? { ...item, hear: value } : item))} /></p></div>)}</section>
    <section className="formula-card"><div className="idea-repeat-head"><h3>3. Big Idea Evaluation Matrix</h3><button className="btn btn-small" onClick={() => setCandidates([...candidates, { id: makeId('candidate'), title: '', unexpected: false, different: false, picksFight: false, pushesFurther: false, setsUpYes: false }])}><Plus size={12} />Add idea</button></div><p className="field-help">Assess candidate ideas against the five criteria before selecting one.</p>{candidates.map((candidate) => <div className="idea-repeat-card" key={candidate.id}><div className="field"><span className="field-label">Candidate Big Idea</span><FormulaInput fieldKey={`originalBigIdea.candidates.${candidate.id}.title`} value={candidate.title} label="Candidate Big Idea" placeholder="Write a candidate idea" onChange={(value) => setCandidates(candidates.map((item) => item.id === candidate.id ? { ...item, title: value } : item))} /></div><div className="idea-eval">{evaluationCriteria.map((criterion) => <label key={criterion.key}><input type="checkbox" checked={Boolean(candidate[criterion.key])} onChange={(event) => setCandidates(candidates.map((item) => item.id === candidate.id ? { ...item, [criterion.key]: event.target.checked } : item))} />{criterion.en}</label>)}<button className="btn btn-small btn-quiet" onClick={() => setCandidates(candidates.filter((item) => item.id !== candidate.id))}>Remove idea</button></div></div>)}</section>
  </>;
}

export function BeliefsView({ reader, level, messages, evidenceByBelief, onUpdateBelief, onToggleEvidence, onBack, onBrief }: BeliefsProps) {
  const [kind, setKind] = useState<'barriers' | 'drivers'>('barriers');
  const values = level[kind] as BeliefMatrix;
  return <div>
    {pageHeading('Drivers & Barriers', `${reader.name} · ${stageLabel(level.stage)}`, <div className="page-actions"><button className="btn" onClick={onBack}><ArrowLeft size={13} />Back to strategy</button><button className="btn btn-primary" onClick={onBrief}><FileDown size={13} />Copywriter Brief</button></div>)}
    <div className="notice info" style={{ marginBottom: 14 }}><CircleHelp size={14} /><div>Link each belief to real customer messages when available. Repetition is descriptive, not proof of causation.</div></div>
    <section className="panel"><div className="panel-head"><div><h2>Belief matrix</h2><p className="panel-subtitle">Every value belongs only to the current awareness level.</p></div><div className="segmented"><button aria-pressed={kind === 'barriers'} onClick={() => setKind('barriers')}>Barriers</button><button aria-pressed={kind === 'drivers'} onClick={() => setKind('drivers')}>Drivers</button></div></div>
      <div className="panel-body"><div className="matrix-grid">{beliefFields.map((field) => {
        const key = `${kind}.${field.key}`;
        const selectedIds = evidenceByBelief[key] || [];
        const example = beliefExamples[field.key][kind];
        return <article className="matrix-cell" key={field.key}>
          <h3>{field.en}</h3>
          <textarea className="textarea-control" value={values[field.key] || ''} onChange={(event) => onUpdateBelief(kind, field.key, event.target.value)} placeholder={`Write a ${kind === 'barriers' ? 'barrier' : 'driver'} belief about ${field.en.toLowerCase()}`} />
          {values[field.key]?.trim() && selectedIds.length === 0 && <p className="hypothesis-note">Hypothesis · not linked to customer-message evidence</p>}
          <div className="belief-example-guidance"><span>Illustration only · not customer evidence</span><p>{example.en}</p></div>
          {(values[field.key]?.trim() || selectedIds.length > 0) && <EvidencePicker messages={messages} selectedIds={selectedIds} onToggle={(messageId) => onToggleEvidence(kind, field.key, messageId)} />}
        </article>;
      })}</div></div>
    </section>
  </div>;
}

export function BriefView({ reader, level, onBack, onEdit }: { reader: Reader; level: AwarenessLevel; onBack: () => void; onEdit: () => void }) {
  const sections = useMemo(() => buildBriefSections(level), [level]);
  const markdown = useMemo(() => briefAsMarkdown(sections), [sections]);
  const invalid = hasNonLatinCharacters(markdown);
  const count = nonLatinCount(markdown);
  const [notice, setNotice] = useState('');
  async function copy() {
    if (invalid) return;
    try { await navigator.clipboard.writeText(markdown); setNotice('Brief copied to clipboard.'); }
    catch { setNotice('Clipboard access was unavailable. Download the text file instead.'); }
  }
  function download() {
    if (invalid) return;
    downloadTextFile('copywriter-landing-page-brief.md', markdown, 'text/markdown;charset=utf-8');
    setNotice('Brief downloaded.');
  }
  return <div>
    {pageHeading('Copywriter’s Landing Page Brief', `${reader.name} · ${stageLabel(level.stage)}`, <button className="btn" onClick={onBack}><ArrowLeft size={13} />Back to level</button>)}
    <div className="brief-preview-actions"><div className={`brief-validation ${invalid ? 'invalid' : ''}`} role="status"><span>{invalid ? <CircleHelp size={14} /> : <Check size={14} />}</span><span>{invalid ? (`Brief contains ${count} non-Latin character${count === 1 ? '' : 's'}. Edit those values before copying or downloading.`) : ('Validated: no non-Latin letters in the brief.')}</span></div><div className="page-actions"><button className="btn" onClick={copy} disabled={invalid}><Copy size={13} />Copy text</button><button className="btn btn-primary" onClick={download} disabled={invalid}><FileDown size={13} />Download Markdown</button><button className="btn btn-quiet" onClick={onEdit}><Sparkles size={13} />Edit strategy</button></div></div>
    {notice && <div className="notice info" role="status" style={{ marginBottom: 12 }}>{notice}</div>}
    <article className="brief-document" lang="en"><p className="page-eyebrow">LANDING PAGE STRATEGY · ENGLISH OUTPUT</p><h2>Copywriter’s Landing Page Brief</h2>{sections.length ? sections.map((section) => <section className="brief-section" key={section.title}><h3>{section.title}</h3><dl>{section.rows.map((row) => <div className="brief-row" key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></section>) : <div className="empty-state"><p>No strategy values have been entered for this level yet.</p><button className="btn" onClick={onEdit}>Return to editing</button></div>}</article>
  </div>;
}
