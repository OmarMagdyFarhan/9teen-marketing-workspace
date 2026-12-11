import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Plus, Trash2 } from 'lucide-react';
import { makeId } from '../domain/storage';
import {
  coverageRows,
  coverageSummary,
  emptyDistinction,
  emptyProof,
  emptySource,
  emptyTopicResearch,
  filledSlotCount,
  isSlotFilled,
  proofLabel,
  PROOF_STATUSES,
  RESEARCH_SLOTS,
  researchStatusFor,
  researchStatusLabel,
  SLOT_TOTAL,
  slotFor,
  topicKey,
  upsertTopicResearch,
  type CoverageRow,
} from '../domain/productResearch';
import type { Message, ProofStatus, ResearchSlot, ResearchSlotKey, TopicResearch } from '../domain/types';

interface ProductResearchProps {
  messages: Message[];
  records: TopicResearch[];
  onChange: (records: TopicResearch[]) => void;
  storageStatus: 'saved' | 'saving' | 'error';
}

export default function ProductResearchView({ messages, records, onChange, storageStatus }: ProductResearchProps) {
  const rows = useMemo(() => coverageRows(messages, records), [messages, records]);
  const summary = useMemo(() => coverageSummary(rows), [rows]);
  const [openTopic, setOpenTopic] = useState('');
  const [onlyGaps, setOnlyGaps] = useState(false);

  function saveRecord(next: TopicResearch) {
    const withStatus = { ...next, status: researchStatusFor(filledSlotCount(next)), updatedAt: new Date().toISOString() };
    onChange(upsertTopicResearch(records, withStatus));
  }

  const openRow = rows.find((row) => topicKey(row.topic) === openTopic) || null;
  if (openRow) {
    return <TopicView
      row={openRow}
      record={openRow.record || emptyTopicResearch(openRow.topic, makeId('topic'))}
      storageStatus={storageStatus}
      onSave={saveRecord}
      onBack={() => setOpenTopic('')}
    />;
  }

  const visibleRows = onlyGaps ? rows.filter((row) => row.missingSlots.length > 0) : rows;

  return <div>
    <div className="page-head">
      <div>
        <p className="page-eyebrow">VOICE → PRODUCT RESEARCH</p>
        <h1 className="page-title">Product research</h1>
        <p className="page-description">Every VOC topic, the seven questions that answer it, and the proof our product can stand on.</p>
      </div>
    </div>

    <div className="kpi-row" style={{ marginBottom: 14 }}>
      <div className="kpi-card"><span>Topics tracked</span><strong>{summary.topics}</strong><small>From customer voice and this research</small></div>
      <div className="kpi-card"><span>Quotes mapped</span><strong>{summary.quotes}</strong><small>Customer messages with a topic</small></div>
      <div className="kpi-card"><span>Without proof</span><strong className={summary.withoutProof ? 'warn-text' : ''}>{summary.withoutProof}</strong><small>No claim we can prove yet</small></div>
      <div className="kpi-card"><span>All 7 answered</span><strong>{summary.complete}</strong><small>Topics with a complete research set</small></div>
    </div>

    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Coverage</h2>
          <p className="panel-subtitle">Ranked by how many complained, how badly the complaint blocks a purchase, and whether we can prove anything yet.</p>
        </div>
        <label className="research-board-filter"><input type="checkbox" checked={onlyGaps} onChange={(event) => setOnlyGaps(event.target.checked)} />Only topics with empty slots</label>
      </div>
      {!rows.length ? <div className="empty-state">
        <div className="empty-icon"><Check size={17} /></div>
        <h2>No topics yet</h2>
        <p>Import customer voice with a topic column, then come back to research the topics that carry the most complaints.</p>
      </div> : !visibleRows.length ? <div className="empty-state">
        <div className="empty-icon"><Check size={17} /></div>
        <h2>No empty slots</h2>
        <p>Every topic has all seven questions answered. Clear the filter to see the full board.</p>
        <button type="button" className="btn" onClick={() => setOnlyGaps(false)}>Show all topics</button>
      </div> : <div className="data-table-wrap">
        <table className="data-table">
          <thead><tr><th>Topic</th><th>VOC quotes</th><th>Why it ranks here</th><th>Proof</th><th>Research</th><th><span className="sr-only">Open</span></th></tr></thead>
          <tbody>{visibleRows.map((row) => <tr key={row.topic}>
            <td><strong>{row.topic}</strong>{row.needsProof && <div className="metadata"><span>Complaints with no proof</span></div>}{row.topQuotes.length > 0 && <div className="metadata"><span>{`“${row.topQuotes[0]}”`}</span></div>}</td>
            <td className="tabular">{row.quoteCount}</td>
            <td>{row.rankReason}</td>
            <td><span className={row.proofStatus === 'proven' ? '' : 'warn-text'}>{proofLabel(row.proofStatus)}</span></td>
            <td><span className="tabular">{row.filledSlots}/{SLOT_TOTAL}</span> <span className="metadata">{researchStatusLabel(row.researchStatus)}</span></td>
            <td><button type="button" className="btn btn-small" onClick={() => setOpenTopic(topicKey(row.topic))}>Open topic</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </div>;
}

function TopicView({ row, record, storageStatus, onSave, onBack }: {
  row: CoverageRow;
  record: TopicResearch;
  storageStatus: 'saved' | 'saving' | 'error';
  onSave: (record: TopicResearch) => void;
  onBack: () => void;
}) {
  const firstEmpty = row.missingSlots[0];
  const [activeKey, setActiveKey] = useState<ResearchSlotKey>(firstEmpty || 'cause');
  const activeIndex = RESEARCH_SLOTS.findIndex((slot) => slot.key === activeKey);
  const active = RESEARCH_SLOTS[activeIndex];
  const value = slotFor(record, activeKey);
  const remaining = row.missingSlots.filter((key) => key !== activeKey);
  const nextEmpty = remaining[0];
  const saveLabel = storageStatus === 'saving' ? 'Saving…' : storageStatus === 'error' ? 'Not saved' : 'Saved';

  function patchSlot(key: ResearchSlotKey, update: Partial<ResearchSlot>) {
    const exists = (record.slots || []).some((slot) => slot.key === key);
    const slots = exists
      ? record.slots.map((slot) => (slot.key === key ? { ...slot, ...update } : slot))
      : [...(record.slots || []), { ...slotFor(record, key), ...update }];
    onSave({ ...record, slots });
  }
  function addSource() {
    patchSlot(activeKey, { sources: [...value.sources, emptySource(makeId('source'))] });
  }
  function updateSource(id: string, update: { url?: string; outlet?: string; date?: string }) {
    patchSlot(activeKey, { sources: value.sources.map((source) => (source.id === id ? { ...source, ...update } : source)) });
  }
  function removeSource(id: string) {
    patchSlot(activeKey, { sources: value.sources.filter((source) => source.id !== id) });
  }
  function patchProof(update: Partial<TopicResearch['proof']>) {
    onSave({ ...record, proof: { ...(record.proof || emptyProof()), ...update } });
  }

  return <div>
    <div className="page-head">
      <div>
        <button type="button" className="link-button research-back" onClick={onBack}><ArrowLeft size={13} />Back to board</button>
        <p className="page-eyebrow">PRODUCT RESEARCH · TOPIC</p>
        <h1 className="page-title">{row.topic}</h1>
        <p className="page-description">{`${row.quoteCount} VOC ${row.quoteCount === 1 ? 'quote' : 'quotes'} · ${row.sourceCount} ${row.sourceCount === 1 ? 'source' : 'sources'} · ${row.rankReason}`}</p>
      </div>
      <div className="page-actions">
        <span className={`research-save-state ${storageStatus === 'error' ? 'warn-text' : ''}`} role="status" aria-live="polite">{saveLabel}</span>
        <span className="metadata">{`${row.filledSlots}/${SLOT_TOTAL} answered · ${researchStatusLabel(row.researchStatus)}`}</span>
      </div>
    </div>

    <div className="research-layout">
      <aside className="panel research-rail" aria-label="Research questions">
        <div className="panel-body">
          <p className="field-label">Seven questions</p>
          <nav className="research-rail-list">
            {RESEARCH_SLOTS.map((slot) => {
              const filled = isSlotFilled(record, slot.key);
              const isNext = !filled && slot.key === row.missingSlots[0];
              return <button
                key={slot.key}
                type="button"
                className={`research-rail-item ${slot.key === activeKey ? 'is-active' : ''}`}
                aria-current={slot.key === activeKey ? 'true' : undefined}
                onClick={() => setActiveKey(slot.key)}
              >
                <span className="research-rail-label">{slot.label}</span>
                <span className={`research-rail-state ${filled ? 'is-filled' : 'is-empty'}`}>{filled ? 'Answered' : isNext ? 'Next' : 'Empty'}</span>
              </button>;
            })}
          </nav>
          {row.missingSlots.length > 0 && <p className="field-help">{`Still open: ${row.missingSlots.map((key) => RESEARCH_SLOTS.find((slot) => slot.key === key)?.label).join(', ')}`}</p>}
        </div>
      </aside>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{active.label}</h2>
            <p className="panel-subtitle">{isSlotFilled(record, activeKey) ? active.hint : `Empty · ${active.hint}`}</p>
          </div>
          {nextEmpty && <button type="button" className="btn btn-small" onClick={() => setActiveKey(nextEmpty)}>{`Next empty: ${RESEARCH_SLOTS.find((slot) => slot.key === nextEmpty)?.label}`}</button>}
        </div>
        <div className="panel-body form-stack">
          <label className="field"><span className="field-label">Answer</span>
            <textarea className="textarea-control" rows={4} value={value.answer} onChange={(event) => patchSlot(activeKey, { answer: event.target.value })} placeholder={active.hint} aria-label={active.label} />
          </label>

          <div>
            <div className="control-heading"><strong>Sources</strong><span className="metadata">Where this answer comes from</span></div>
            {!value.sources.length && <p className="field-help">No sources yet. An answer without a source is a claim.</p>}
            {value.sources.map((source) => <div className="research-source-row" key={source.id}>
              <input className="control" type="url" value={source.url} onChange={(event) => updateSource(source.id, { url: event.target.value })} placeholder="https://…" aria-label={`${active.label} source URL`} />
              <input className="control" value={source.outlet} onChange={(event) => updateSource(source.id, { outlet: event.target.value })} placeholder="Outlet" aria-label={`${active.label} outlet`} />
              <input className="control" value={source.date} onChange={(event) => updateSource(source.id, { date: event.target.value })} placeholder="YYYY-MM-DD" aria-label={`${active.label} source date`} />
              <button type="button" className="icon-button-small" aria-label={`Remove ${active.label} source`} onClick={() => removeSource(source.id)}><Trash2 size={13} /></button>
            </div>)}
            <button type="button" className="btn btn-small" onClick={addSource}><Plus size={13} />Add source</button>
          </div>

          {activeKey === 'distinction' && <DistinctionRows record={record} onSave={onSave} />}

          <div>
            <div className="control-heading"><strong>Our proof</strong><span className="metadata">What we can claim</span></div>
            <label className="field"><span className="field-label">Claim</span>
              <input className="control" value={record.proof?.claim || ''} onChange={(event) => patchProof({ claim: event.target.value })} placeholder="What our product can claim on this topic" />
            </label>
            <label className="field"><span className="field-label">Number or test behind it</span>
              <input className="control" value={record.proof?.measure || ''} onChange={(event) => patchProof({ measure: event.target.value })} placeholder="Measured value, test method, or date" />
            </label>
            <label className="field"><span className="field-label">Proof status</span>
              <select className="select-control" value={record.proof?.status || 'none'} onChange={(event) => patchProof({ status: event.target.value as ProofStatus })}>
                {PROOF_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
              </select>
            </label>
          </div>
        </div>
      </section>
    </div>
  </div>;
}

function DistinctionRows({ record, onSave }: { record: TopicResearch; onSave: (record: TopicResearch) => void }) {
  const distinctions = record.distinctions || [];
  return <div className="research-distinctions">
    <div className="control-heading"><strong>Distinctions</strong><span className="metadata">Things that get confused, and the difference in one line</span></div>
    {distinctions.map((distinction) => <div className="research-source-row" key={distinction.id}>
      <input className="control" value={distinction.items} onChange={(event) => onSave({ ...record, distinctions: distinctions.map((item) => (item.id === distinction.id ? { ...item, items: event.target.value } : item)) })} placeholder="Pilling vs fading" aria-label="Things that get confused" />
      <input className="control" value={distinction.difference} onChange={(event) => onSave({ ...record, distinctions: distinctions.map((item) => (item.id === distinction.id ? { ...item, difference: event.target.value } : item)) })} placeholder="The difference in one line" aria-label="The difference" />
      <button type="button" className="icon-button-small" aria-label="Remove distinction" onClick={() => onSave({ ...record, distinctions: distinctions.filter((item) => item.id !== distinction.id) })}><Trash2 size={13} /></button>
    </div>)}
    <button type="button" className="btn btn-small" onClick={() => onSave({ ...record, distinctions: [...distinctions, emptyDistinction(makeId('distinction'))] })}><Plus size={13} />Add distinction</button>
  </div>;
}
