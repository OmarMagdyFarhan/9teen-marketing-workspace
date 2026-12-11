import { useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, Plus, Trash2, Upload } from 'lucide-react';
import { AccessibleDialog } from '../components/AccessibleDialog';
import { downscaleToThumbnail } from '../domain/thumbnail';
import { awarenessMix, awarenessMixLabel, longestRunningLabel, previewThumbnails } from '../domain/competitorMetrics';
import { applyCompetitorImport, parseCompetitorImport, planCompetitorImport, type ImportCompetitorInput, type ImportPlan } from '../domain/competitorImport';
import { makeId } from '../domain/storage';
import {
  AD_FORMATS,
  AWARENESS_STAGES,
  COMPETITOR_AD_FORMATS,
  competitorAdSummary,
  emptyCompetitorAd,
  AWARENESS_HYPOTHESES,
  RECONCILE_GROUPS,
  RESEARCH_TARGETS,
  ROADMAP_HORIZONS,
  SOPHISTICATION_LEVELS,
  VERIFY_STATUSES,
  ORIGINS,
  conceptReadiness,
  emptyBrandResearch,
  emptyCompetitor,
  emptyConcept,
  emptyHook,
  emptyReconcileItem,
  emptyStrategyDoc,
  filterCompetitors,
  filterHooks,
  groupReconcileItems,
  hookPatterns,
  awarenessStageLabel,
  originLabel,
  verifyLabel,
  type BrandResearch,
  type BuyerJourneyRow,
  type Competitor,
  type CompetitorAd,
  type Concept,
  type Hook,
  type ReconcileItem,
  type RecordMeta,
  type StrategyDoc,
} from '../domain/research';
import type { TopicResearch } from '../domain/types';

export function PageHead({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return <div className="page-head">
    <div><p className="page-eyebrow">{eyebrow}</p><h1 className="page-title">{title}</h1><p className="page-description">{description}</p></div>
    {actions && <div className="page-actions">{actions}</div>}
  </div>;
}

export function Section({ title, hint, actions, children }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode }) {
  return <section className="panel" style={{ marginBottom: 14 }}>
    <div className="panel-head"><div><h2>{title}</h2>{hint && <p className="panel-subtitle">{hint}</p>}</div>{actions}</div>
    <div className="panel-body">{children}</div>
  </section>;
}

export function TextField({ label, value, onChange, multiline = false, placeholder, rows = 3 }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean; placeholder?: string; rows?: number }) {
  return <label className="field">
    <span className="field-label">{label}</span>
    {multiline
      ? <textarea className="textarea-control" rows={rows} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
      : <input className="control" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />}
  </label>;
}

export function MetaControls({ value, onChange }: { value: RecordMeta; onChange: (patch: Partial<RecordMeta>) => void }) {
  return <span className="record-meta">
    <select className="select-control select-meta" aria-label="Origin" value={value.origin} onChange={(event) => onChange({ origin: event.target.value as RecordMeta['origin'] })}>
      {ORIGINS.map((origin) => <option key={origin.value} value={origin.value}>{origin.label}</option>)}
    </select>
    <select className={`select-control select-meta is-${value.verifyStatus}`} aria-label="Verify status" value={value.verifyStatus} onChange={(event) => onChange({ verifyStatus: event.target.value as RecordMeta['verifyStatus'] })}>
      {VERIFY_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
    </select>
  </span>;
}

export function MetaBadge({ value }: { value: RecordMeta }) {
  return <span className={`meta-badge is-${value.verifyStatus}`}>{`${originLabel(value.origin)} · ${verifyLabel(value.verifyStatus)}`}</span>;
}

/* ---------------------------------------------------------------- 1. Brand research */

export function BrandResearchView({ record, onChange }: { record: BrandResearch; onChange: (next: BrandResearch) => void }) {
  function patch(update: Partial<BrandResearch>) {
    onChange({ ...record, ...update, updatedAt: new Date().toISOString() });
  }
  function patchRow(id: string, update: Partial<BuyerJourneyRow>) {
    patch({ buyerJourney: record.buyerJourney.map((row) => (row.id === id ? { ...row, ...update } : row)) });
  }

  return <div>
    <PageHead
      eyebrow="RESEARCH · BRAND"
      title="Brand research"
      description="The eight-step read of one brand: setup, the scrape, what you saw before it, and the two hypotheses that decide everything after."
      actions={<MetaControls value={record} onChange={patch} />}
    />

    <Section title="Setup" hint="Who looked, at what, and when.">
      <div className="field-grid">
        <TextField label="Researcher" value={record.researcher} onChange={(value) => patch({ researcher: value })} placeholder="Who did the research" />
        <TextField label="Brand site" value={record.site} onChange={(value) => patch({ site: value })} placeholder="https://…" />
        <TextField label="Product link" value={record.productUrl} onChange={(value) => patch({ productUrl: value })} placeholder="https://…" />
        <TextField label="Date" value={record.researchDate} onChange={(value) => patch({ researchDate: value })} placeholder="YYYY-MM-DD" />
      </div>
    </Section>

    <Section title="Scrape output" hint="Where the scrape lives, and what you thought before you read it.">
      <div className="form-stack">
        <TextField label="Scrape output link" value={record.scrapeUrl} onChange={(value) => patch({ scrapeUrl: value })} placeholder="https://…" />
        <TextField label="First impression, before reading the scrape" multiline value={record.firstImpression} onChange={(value) => patch({ firstImpression: value })} placeholder="What you thought walking in cold" />
      </div>
    </Section>

    <Section title="The eight steps">
      <div className="form-stack">
        <TextField label="1. Core desire" multiline value={record.coreDesire} onChange={(value) => patch({ coreDesire: value })} placeholder="The want under the want" />
        <TextField label="2. Claim and mechanism" multiline value={record.claimMechanism} onChange={(value) => patch({ claimMechanism: value })} placeholder="What they promise, and the mechanism they name" />
        <TextField label="3. Positioning and voice" multiline value={record.positioningVoice} onChange={(value) => patch({ positioningVoice: value })} placeholder="Who it is for, how it talks" />
        <TextField label="4. Materials and build" multiline value={record.materialsBuild} onChange={(value) => patch({ materialsBuild: value })} placeholder="Fabric, weight, construction, origin" />
        <TextField label="5. Guarantee and refund terms" multiline value={record.guaranteeTerms} onChange={(value) => patch({ guaranteeTerms: value })} placeholder="Returns window, conditions, who pays" />
        <TextField label="6. Objections and labels from reviews" multiline value={record.objectionsLabels} onChange={(value) => patch({ objectionsLabels: value })} placeholder="What buyers complain about, in their words" />
        <TextField label="7. Did I buy and try it" multiline value={record.boughtTried} onChange={(value) => patch({ boughtTried: value })} placeholder="What arrived, what it felt like" />
      </div>
    </Section>

    <Section title="Buyer journey" hint="What I searched, where, and what it told me." actions={<button type="button" className="btn btn-small" onClick={() => patch({ buyerJourney: [...record.buyerJourney, { id: makeId('journey'), searched: '', where: '', told: '', origin: 'manual', verifyStatus: 'unverified' }] })}><Plus size={13} />Add step</button>}>
      {!record.buyerJourney.length ? <p className="field-help">No steps yet. Start where a buyer starts.</p> : <div className="form-stack">
        {record.buyerJourney.map((row) => <div className="research-source-row is-journey" key={row.id}>
          <input className="control" value={row.searched} onChange={(event) => patchRow(row.id, { searched: event.target.value })} placeholder="What I searched" aria-label="What I searched" />
          <input className="control" value={row.where} onChange={(event) => patchRow(row.id, { where: event.target.value })} placeholder="Where" aria-label="Where" />
          <input className="control" value={row.told} onChange={(event) => patchRow(row.id, { told: event.target.value })} placeholder="What it told me" aria-label="What it told me" />
          <MetaControls value={row} onChange={(update) => patchRow(row.id, update)} />
          <button type="button" className="icon-button-small" aria-label="Remove step" onClick={() => patch({ buyerJourney: record.buyerJourney.filter((item) => item.id !== row.id) })}><Trash2 size={13} /></button>
        </div>)}
      </div>}
    </Section>

    <Section title="Hypotheses">
      <div className="field-grid">
        <label className="field"><span className="field-label">Awareness hypothesis</span>
          <select className="select-control" value={record.awarenessStage} onChange={(event) => patch({ awarenessStage: event.target.value })}>
            <option value="">Not decided</option>
            {AWARENESS_HYPOTHESES.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
          </select>
        </label>
        <label className="field"><span className="field-label">Market sophistication</span>
          <select className="select-control" value={record.sophisticationLevel} onChange={(event) => patch({ sophisticationLevel: event.target.value })}>
            <option value="">Not decided</option>
            {SOPHISTICATION_LEVELS.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
          </select>
        </label>
      </div>
      <div className="form-stack">
        <TextField label="Evidence for the awareness stage" multiline value={record.awarenessEvidence} onChange={(value) => patch({ awarenessEvidence: value })} placeholder="What you saw that points to this stage" />
        <TextField label="Evidence for the sophistication level" multiline value={record.sophisticationEvidence} onChange={(value) => patch({ sophisticationEvidence: value })} placeholder="What the market is already saying" />
      </div>
    </Section>
  </div>;
}

export function emptyBrandResearchRecord() {
  return emptyBrandResearch(makeId('brand-research'));
}

/* ---------------------------------------------------------------- 2. Competitors */

export function CompetitorsView({ items, onChange }: { items: Competitor[]; onChange: (next: Competitor[]) => void }) {
  const [type, setType] = useState<'all' | 'direct' | 'indirect'>('all');
  const [openId, setOpenId] = useState('');
  const [openAdId, setOpenAdId] = useState('');
  const [pendingImport, setPendingImport] = useState<{ plan: ImportPlan; competitors: ImportCompetitorInput[] } | null>(null);
  const [importError, setImportError] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const visible = filterCompetitors(items, type);
  const patch = (id: string, update: Partial<Competitor>) => onChange(items.map((item) => (item.id === id ? { ...item, ...update } : item)));
  const patchAd = (competitorId: string, adId: string, update: Partial<CompetitorAd>) => {
    onChange(items.map((item) => (item.id === competitorId
      ? { ...item, ads: (item.ads || []).map((ad) => (ad.id === adId ? { ...ad, ...update } : ad)) }
      : item)));
  };
  const addAd = (competitorId: string) => {
    const ad = emptyCompetitorAd(makeId('ad'));
    onChange(items.map((item) => (item.id === competitorId ? { ...item, ads: [...(item.ads || []), ad] } : item)));
    setOpenAdId(ad.id);
  };
  const removeAd = (competitorId: string, adId: string) => {
    onChange(items.map((item) => (item.id === competitorId ? { ...item, ads: (item.ads || []).filter((ad) => ad.id !== adId) } : item)));
    setOpenAdId('');
  };

  async function readImportFile(file: File) {
    setImportError('');
    const raw = await file.text();
    const parsed = parseCompetitorImport(raw);
    if (!parsed.ok) {
      setImportError(parsed.reason);
      setPendingImport(null);
      return;
    }
    setPendingImport({ plan: planCompetitorImport(items, parsed.competitors), competitors: parsed.competitors });
  }

  function confirmImport() {
    if (!pendingImport) return;
    onChange(applyCompetitorImport(items, pendingImport.plan, makeId));
    setPendingImport(null);
    setImportError('');
  }

  const openCompetitor = items.find((item) => item.id === openId) || null;
  const openAd = openCompetitor ? (openCompetitor.ads || []).find((ad) => ad.id === openAdId) || null : null;

  if (openCompetitor && openAd) {
    return <AdPage
      competitor={openCompetitor}
      ad={openAd}
      onChange={(update) => patchAd(openCompetitor.id, openAd.id, update)}
      onRemove={() => removeAd(openCompetitor.id, openAd.id)}
      onBack={() => setOpenAdId('')}
    />;
  }

  if (openCompetitor) {
    return <CompetitorPage
      competitor={openCompetitor}
      onChange={(update) => patch(openCompetitor.id, update)}
      onRemove={() => { onChange(items.filter((item) => item.id !== openCompetitor.id)); setOpenId(''); setOpenAdId(''); }}
      onOpenAd={(adId) => setOpenAdId(adId)}
      onAddAd={() => addAd(openCompetitor.id)}
      onBack={() => { setOpenId(''); setOpenAdId(''); }}
    />;
  }

  return <div>
    <PageHead
      eyebrow="RESEARCH · COMPETITORS"
      title="Competitors"
      description="Direct and indirect, and the real ads each one is running: the thumbnail, the hook, the structure, and what to steal."
      actions={<>
        <select className="select-control" aria-label="Filter by type" value={type} onChange={(event) => setType(event.target.value as 'all' | 'direct' | 'indirect')}>
          <option value="all">All types</option>
          <option value="direct">Direct</option>
          <option value="indirect">Indirect</option>
        </select>
        <button type="button" className="btn" onClick={() => importRef.current?.click()}><Upload size={14} />Import competitors</button>
        <button type="button" className="btn btn-primary" onClick={() => { const competitor = emptyCompetitor(makeId('competitor')); onChange([...items, competitor]); setOpenId(competitor.id); }}><Plus size={14} />Add competitor</button>
        <input ref={importRef} className="settings-file-input" type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void readImportFile(file); event.target.value = ''; }} />
      </>}
    />
    <details className="import-format">
      <summary>Format</summary>
      <p className="field-help">A JSON file: either an array of competitors or <code>{'{ "competitors": [ ... ] }'}</code>. Each competitor needs a <code>name</code>; <code>url</code>, <code>type</code>, <code>hook</code>, <code>offer</code>, <code>price</code>, <code>proof</code>, <code>longestAd</code>, <code>origin</code>, <code>verifyStatus</code> and <code>ads</code> are optional. Each ad may carry <code>thumbnail</code> (an image data URL), <code>adUrl</code>, <code>format</code> (video, static, carousel, ugc), <code>hook</code>, <code>angle</code>, <code>awarenessStage</code> (unaware, problem-aware, solution-aware, product-aware, most-aware), <code>angleEvidence</code>, <code>awarenessEvidence</code>, <code>structure</code>, <code>proof</code>, <code>firstSeen</code>, <code>running</code>, <code>runningFor</code>, <code>whyItWorks</code>, <code>whatToSteal</code>, <code>origin</code> and <code>verifyStatus</code>. Import merges: a competitor matches by url first, then by name, and an ad matches by its ad url.</p>
    </details>
    {importError && <div className="notice error" role="alert">{importError}</div>}
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Competitor set</h2>
          <p className="panel-subtitle">{`${visible.length} of ${items.length} ${items.length === 1 ? 'competitor' : 'competitors'}`}</p>
        </div>
      </div>
      {!visible.length
        ? <div className="empty-state"><div className="empty-icon"><Check size={17} /></div><h2>No competitors yet</h2><p>Add the brands a buyer compares you with, direct or indirect.</p></div>
        : <div className="competitor-card-grid">
          {visible.map((item) => <CompetitorCard key={item.id} competitor={item} onOpen={() => setOpenId(item.id)} />)}
        </div>}
    </section>
    {pendingImport && <AccessibleDialog labelledBy="import-preview-title" onRequestClose={() => setPendingImport(null)}>
      <div className="modal-head">
        <div><h2 id="import-preview-title">Import competitors</h2><p className="panel-subtitle">Nothing is written until you confirm.</p></div>
        <button type="button" className="icon-button-small" onClick={() => setPendingImport(null)} aria-label="Cancel import"><Trash2 size={13} /></button>
      </div>
      <div className="modal-body form-stack">
        <div className="kpi-row">
          <div className="kpi-card"><span>New competitors</span><strong>{pendingImport.plan.created}</strong><small>Will be created</small></div>
          <div className="kpi-card"><span>Existing</span><strong>{pendingImport.plan.updated}</strong><small>Matched and updated</small></div>
          <div className="kpi-card"><span>Ads added</span><strong>{pendingImport.plan.adsAdded}</strong><small>Appended</small></div>
          <div className="kpi-card"><span>Ads updated</span><strong>{pendingImport.plan.adsUpdated}</strong><small>Matched by ad url</small></div>
        </div>
        <div className="import-preview-list">
          {pendingImport.plan.matches.map((match, index) => <div className="import-preview-row" key={`${match.incoming.name}-${index}`}>
            <strong>{match.incoming.name}</strong>
            <span className={`meta-badge is-${match.existing ? 'accepted' : 'open'}`}>{match.existing ? `Updates · matched by ${match.matchedBy}` : 'New'}</span>
            <span className="metadata">{`${match.adsAdded} ads added · ${match.adsUpdated} ads updated`}</span>
          </div>)}
        </div>
        <p className="field-help">{`${pendingImport.plan.totalAds} ads in this file. Thumbnails over the size cap import with their link and a placeholder.`}</p>
      </div>
      <div className="modal-foot">
        <button type="button" className="btn" onClick={() => setPendingImport(null)}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={confirmImport}>Confirm import</button>
      </div>
    </AccessibleDialog>}
  </div>;
}

function competitorTypeLabel(competitor: Competitor): string {
  return competitor.type === 'indirect' ? 'Indirect' : 'Direct';
}

function adFormatLabel(ad: CompetitorAd): string {
  return COMPETITOR_AD_FORMATS.find((format) => format.value === ad.format)?.label || ad.format || 'Format not set';
}

function CompetitorCard({ competitor, onOpen }: { competitor: Competitor; onOpen: () => void }) {
  const summary = competitorAdSummary(competitor);
  const thumbs = previewThumbnails(competitor, 4);
  return <article className="competitor-card">
    <div className="competitor-card-head">
      <div>
        <h3 className="competitor-card-name">{competitor.name || 'Untitled competitor'}</h3>
        <span className="meta-badge">{competitorTypeLabel(competitor)}</span>
      </div>
      <button type="button" className="btn btn-small" onClick={onOpen}>Open</button>
    </div>
    <p className="competitor-card-hook">{competitor.hook || 'No hook recorded yet'}</p>
    <div className="competitor-card-stats">
      <div><strong>{summary.ads}</strong><small>{summary.ads === 1 ? 'ad' : 'ads'}</small></div>
      <div><strong>{summary.running}</strong><small>running</small></div>
      <div><strong>{longestRunningLabel(competitor)}</strong><small>longest ad</small></div>
    </div>
    {thumbs.length
      ? <div className="competitor-thumb-strip">{thumbs.map((src, index) => <img key={`${competitor.id}-thumb-${index}`} src={src} alt={`${competitor.name || 'Competitor'} creative ${index + 1}`} />)}</div>
      : <div className="competitor-thumb-empty">No creatives yet</div>}
    <div className="competitor-card-foot">
      <MetaBadge value={competitor} />
      {competitor.url && <a className="link-button competitor-card-url" href={competitor.url} target="_blank" rel="noopener noreferrer">{competitor.url}</a>}
    </div>
  </article>;
}

function CompetitorPage({ competitor, onChange, onRemove, onOpenAd, onAddAd, onBack }: {
  competitor: Competitor;
  onChange: (update: Partial<Competitor>) => void;
  onRemove: () => void;
  onOpenAd: (adId: string) => void;
  onAddAd: () => void;
  onBack: () => void;
}) {
  const summary = competitorAdSummary(competitor);
  const ads = competitor.ads || [];
  return <div>
    <div className="page-head">
      <div>
        <button type="button" className="link-button research-back" onClick={onBack}><ArrowLeft size={13} />Back to competitors</button>
        <p className="page-eyebrow">COMPETITORS · COMPETITOR</p>
        <h1 className="page-title">{competitor.name || 'Untitled competitor'}</h1>
        <p className="page-description">{`${competitorTypeLabel(competitor)} · ${summary.ads} ${summary.ads === 1 ? 'ad' : 'ads'} · ${summary.running} running · longest ad ${longestRunningLabel(competitor)}`}</p>
        <div className="awareness-mix" aria-label={`Awareness mix: ${awarenessMixLabel(competitor)}`}>
          <span className="field-label">Awareness mix</span>
          {awarenessMix(competitor).length
            ? awarenessMix(competitor).map((entry) => <span className={`meta-badge${entry.value ? '' : ' is-open'}`} key={entry.value || 'unset'}>{`${entry.label} · ${entry.count}`}</span>)
            : <span className="metadata">No ads to read a stage from yet</span>}
        </div>
      </div>
      <div className="page-actions">
        <MetaControls value={competitor} onChange={onChange} />
        <button type="button" className="icon-button-small" aria-label="Remove competitor" onClick={onRemove}><Trash2 size={13} /></button>
      </div>
    </div>

    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Facts</h2>
          <p className="panel-subtitle">What this brand puts in front of a buyer, in its own words.</p>
        </div>
        {competitor.url && <a className="btn btn-small" href={competitor.url} target="_blank" rel="noopener noreferrer">Visit site</a>}
      </div>
      <div className="panel-body">
        <div className="competitor-facts">
          <label className="field"><span className="field-label">Name</span>
            <input className="control" value={competitor.name} onChange={(event) => onChange({ name: event.target.value })} />
          </label>
          <label className="field"><span className="field-label">Type</span>
            <select className="select-control" value={competitor.type} onChange={(event) => onChange({ type: event.target.value as Competitor['type'] })}>
              <option value="direct">Direct</option>
              <option value="indirect">Indirect</option>
            </select>
          </label>
          <label className="field"><span className="field-label">URL</span>
            <input className="control" value={competitor.url} onChange={(event) => onChange({ url: event.target.value })} placeholder="https://…" />
          </label>
          <label className="field"><span className="field-label">Hook</span>
            <input className="control" value={competitor.hook} onChange={(event) => onChange({ hook: event.target.value })} placeholder="The line they lead with" />
          </label>
          <label className="field"><span className="field-label">Offer</span>
            <input className="control" value={competitor.offer} onChange={(event) => onChange({ offer: event.target.value })} placeholder="What they dangle" />
          </label>
          <label className="field"><span className="field-label">Price</span>
            <input className="control" value={competitor.price} onChange={(event) => onChange({ price: event.target.value })} placeholder="Their asking price" />
          </label>
          <label className="field"><span className="field-label">Proof they use</span>
            <input className="control" value={competitor.proof} onChange={(event) => onChange({ proof: event.target.value })} placeholder="The evidence in their ads" />
          </label>
          <label className="field"><span className="field-label">Longest-running ad</span>
            <input className="control" value={competitor.longestAd} onChange={(event) => onChange({ longestAd: event.target.value })} placeholder="e.g. 172 days" />
          </label>
        </div>
      </div>
    </section>

    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{`Ads · ${summary.ads}`}</h2>
          <p className="panel-subtitle">{`${summary.running} running · ${summary.withThumbnail} with a creative. Open one for the full analysis.`}</p>
        </div>
        <button type="button" className="btn btn-small" onClick={onAddAd}><Plus size={13} />Add ad</button>
      </div>
      {!ads.length
        ? <div className="empty-state"><div className="empty-icon"><Check size={17} /></div><h2>No ads yet</h2><p>Add the ones that keep showing up, or import a file with their ads.</p></div>
        : <div className="ad-tile-grid">
          {ads.map((ad) => <button type="button" className="ad-tile" key={ad.id} onClick={() => onOpenAd(ad.id)}>
            <span className="ad-tile-creative">
              {ad.thumbnail
                ? <img src={ad.thumbnail} alt={`${ad.hook || 'Ad'} creative`} />
                : <span className="ad-thumb-placeholder">{ad.thumbnailError || 'No creative stored'}</span>}
            </span>
            <span className="ad-tile-body">
              <span className="ad-lead">
                <span className="field-label">Angle</span>
                <span className="ad-lead-value">{ad.angle || 'No angle recorded'}</span>
                {ad.angleEvidence && <span className="ad-evidence">{ad.angleEvidence}</span>}
              </span>
              <span className="ad-lead">
                <span className="field-label">Awareness</span>
                <span className="ad-lead-value">{awarenessStageLabel(ad.awarenessStage)}</span>
                {ad.awarenessEvidence && <span className="ad-evidence">{ad.awarenessEvidence}</span>}
              </span>
              <span className="ad-tile-hook">{ad.hook || 'Untitled hook'}</span>
              <span className="ad-tile-foot">
                <span className={`meta-badge is-${ad.running ? 'accepted' : 'open'}`}>{`${adFormatLabel(ad)} · ${ad.running ? 'running' : 'stopped'}`}</span>
                <span className="metadata">{ad.runningFor ? `Running ${ad.runningFor}` : 'Run length not recorded'}</span>
              </span>
            </span>
          </button>)}
        </div>}
    </section>
  </div>;
}

function AdPage({ competitor, ad, onChange, onRemove, onBack }: {
  competitor: Competitor;
  ad: CompetitorAd;
  onChange: (update: Partial<CompetitorAd>) => void;
  onRemove: () => void;
  onBack: () => void;
}) {
  const [imageError, setImageError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function pickThumbnail(file: File) {
    const result = await downscaleToThumbnail(file);
    if (result.thumbnail) {
      setImageError('');
      onChange({ thumbnail: result.thumbnail, thumbnailError: '' });
    } else {
      const message = result.error || 'The thumbnail could not be stored';
      setImageError(message);
      onChange({ thumbnail: '', thumbnailError: message });
    }
  }

  return <div>
    <div className="page-head">
      <div>
        <button type="button" className="link-button research-back" onClick={onBack}><ArrowLeft size={13} />{`Back to ${competitor.name || 'the competitor'}`}</button>
        <p className="page-eyebrow">COMPETITORS · AD</p>
        <h1 className="page-title">{ad.hook || 'Untitled ad'}</h1>
        <p className="page-description">{`${competitor.name || 'Competitor'} · ${adFormatLabel(ad)} · ${ad.running ? 'running' : 'stopped'}${ad.runningFor ? ` for ${ad.runningFor}` : ''}`}</p>
      </div>
      <div className="page-actions">
        {ad.adUrl && <a className="btn btn-small" href={ad.adUrl} target="_blank" rel="noopener noreferrer">Open ad</a>}
        <MetaControls value={ad} onChange={onChange} />
        <button type="button" className="icon-button-small" aria-label="Remove ad" onClick={onRemove}><Trash2 size={13} /></button>
      </div>
    </div>

    <div className="ad-detail-layout">
      <section className="panel">
        <div className="panel-head"><div><h2>The creative</h2><p className="panel-subtitle">The image as it was stored with this ad.</p></div></div>
        <div className="panel-body">
          <div className="ad-detail-creative">
            {ad.thumbnail
              ? <img src={ad.thumbnail} alt={`${ad.hook || 'Ad'} creative`} />
              : <span className="ad-thumb-placeholder">{ad.thumbnailError || 'No creative stored'}</span>}
          </div>
          <div className="ad-thumb-actions">
            <input ref={fileRef} className="settings-file-input" type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void pickThumbnail(file); event.target.value = ''; }} />
            <button type="button" className="btn btn-small" onClick={() => fileRef.current?.click()}>Choose image</button>
            {ad.thumbnail && <button type="button" className="btn btn-small" onClick={() => onChange({ thumbnail: '', thumbnailError: '' })}>Remove image</button>}
            {imageError && <p className="field-help error-text">{imageError}</p>}
          </div>
          {ad.adUrl && <p className="ad-detail-link"><a className="link-button" href={ad.adUrl} target="_blank" rel="noopener noreferrer">{ad.adUrl}</a></p>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><div><h2>The analysis</h2><p className="panel-subtitle">Every field the ad was researched with, in full.</p></div></div>
        <div className="panel-body form-stack">
          <div className="ad-lead-block">
            <TextField label="Angle in one line" multiline rows={2} value={ad.angle} onChange={(value) => onChange({ angle: value })} placeholder="What the ad argues" />
            <TextField label="Evidence for the angle" multiline rows={2} value={ad.angleEvidence} onChange={(value) => onChange({ angleEvidence: value })} placeholder="What in the ad backs that angle" />
          </div>
          <div className="ad-lead-block">
            <label className="field"><span className="field-label">Awareness stage</span>
              <select className="select-control" value={ad.awarenessStage} onChange={(event) => onChange({ awarenessStage: event.target.value })}>
                <option value="">Not set</option>
                {AWARENESS_STAGES.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
                {ad.awarenessStage && !AWARENESS_STAGES.some((stage) => stage.value === ad.awarenessStage)
                  ? <option value={ad.awarenessStage}>{ad.awarenessStage}</option>
                  : null}
              </select>
            </label>
            <TextField label="Evidence for the awareness call" multiline rows={2} value={ad.awarenessEvidence} onChange={(value) => onChange({ awarenessEvidence: value })} placeholder="What shows which stage this speaks to" />
          </div>
          <TextField label="Hook as it appears" multiline rows={2} value={ad.hook} onChange={(value) => onChange({ hook: value })} placeholder="The first line a viewer reads or hears" />
          <TextField label="Structure it follows" multiline rows={3} value={ad.structure} onChange={(value) => onChange({ structure: value })} placeholder="The beats, in order" />
          <TextField label="Proof it uses" multiline rows={2} value={ad.proof} onChange={(value) => onChange({ proof: value })} placeholder="The evidence on screen or in the caption" />
          <TextField label="Why it works" multiline rows={4} value={ad.whyItWorks} onChange={(value) => onChange({ whyItWorks: value })} placeholder="Why this earns attention" />
          <TextField label="What to steal" multiline rows={4} value={ad.whatToSteal} onChange={(value) => onChange({ whatToSteal: value })} placeholder="The move we can reuse" />
          <div className="field-grid">
            <label className="field"><span className="field-label">Format</span>
              <select className="select-control" value={ad.format} onChange={(event) => onChange({ format: event.target.value as CompetitorAd['format'] })}>
                {COMPETITOR_AD_FORMATS.map((format) => <option key={format.value} value={format.value}>{format.label}</option>)}
              </select>
            </label>
            <TextField label="Running for" value={ad.runningFor} onChange={(value) => onChange({ runningFor: value })} placeholder="e.g. 9 months" />
            <TextField label="First seen" value={ad.firstSeen} onChange={(value) => onChange({ firstSeen: value })} placeholder="YYYY-MM-DD" />
            <label className="field"><span className="field-label">Still running</span>
              <select className="select-control" value={ad.running ? 'yes' : 'no'} onChange={(event) => onChange({ running: event.target.value === 'yes' })}>
                <option value="yes">Still running</option>
                <option value="no">Stopped</option>
              </select>
            </label>
          </div>
        </div>
      </section>
    </div>
  </div>;
}

/* ---------------------------------------------------------------- 3. Hooks */

export function HooksView({ items, onChange }: { items: Hook[]; onChange: (next: Hook[]) => void }) {
  const [pattern, setPattern] = useState('');
  const [format, setFormat] = useState<'all' | Hook['format']>('all');
  const patterns = hookPatterns(items);
  const visible = filterHooks(items, pattern, format);
  const patch = (id: string, update: Partial<Hook>) => onChange(items.map((item) => (item.id === id ? { ...item, ...update } : item)));

  return <div>
    <PageHead
      eyebrow="RESEARCH · HOOKS"
      title="Hooks"
      description="The hook library: the pattern it uses, the format it ships in, and where it was found."
      actions={<>
        <select className="select-control" aria-label="Filter by pattern" value={pattern} onChange={(event) => setPattern(event.target.value)}>
          <option value="">All patterns</option>
          {patterns.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select className="select-control" aria-label="Filter by format" value={format} onChange={(event) => setFormat(event.target.value as 'all' | Hook['format'])}>
          <option value="all">All formats</option>
          {AD_FORMATS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <button type="button" className="btn btn-primary" onClick={() => onChange([...items, emptyHook(makeId('hook'))])}><Plus size={14} />Add hook</button>
      </>}
    />
    <section className="panel">
      <div className="panel-head"><div><h2>Hook library</h2><p className="panel-subtitle">{`${visible.length} of ${items.length} hooks`}</p></div></div>
      {!visible.length ? <div className="empty-state"><div className="empty-icon"><Check size={17} /></div><h2>No hooks yet</h2><p>Add the lines that stopped you scrolling, with the pattern they follow.</p></div>
        : <div className="data-table-wrap"><table className="data-table research-table">
          <thead><tr><th>Hook</th><th>Pattern</th><th>Format</th><th>Visual approach</th><th>Source</th><th>Origin / verify</th><th><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>{visible.map((item) => <tr key={item.id}>
            <td><input className="control" aria-label="Hook" value={item.text} onChange={(event) => patch(item.id, { text: event.target.value })} /></td>
            <td><input className="control" aria-label="Pattern" value={item.pattern} onChange={(event) => patch(item.id, { pattern: event.target.value })} /></td>
            <td><select className="select-control select-meta" aria-label="Format" value={item.format} onChange={(event) => patch(item.id, { format: event.target.value as Hook['format'] })}>{AD_FORMATS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></td>
            <td><input className="control" aria-label="Visual approach" value={item.visual} onChange={(event) => patch(item.id, { visual: event.target.value })} /></td>
            <td><input className="control" aria-label="Source URL" value={item.sourceUrl} onChange={(event) => patch(item.id, { sourceUrl: event.target.value })} /></td>
            <td><MetaControls value={item} onChange={(update) => patch(item.id, update)} /></td>
            <td><button type="button" className="icon-button-small" aria-label="Remove hook" onClick={() => onChange(items.filter((row) => row.id !== item.id))}><Trash2 size={13} /></button></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </div>;
}

/* ---------------------------------------------------------------- 4. Reconcile */

export function ReconcileView({ items, onChange, onAccept }: { items: ReconcileItem[]; onChange: (next: ReconcileItem[]) => void; onAccept: (item: ReconcileItem) => void }) {
  const groups = groupReconcileItems(items);
  const patch = (id: string, update: Partial<ReconcileItem>) => onChange(items.map((item) => (item.id === id ? { ...item, ...update } : item)));

  return <div>
    <PageHead
      eyebrow="RESEARCH · RECONCILE"
      title="Reconcile"
      description="The merge screen for the two research tracks. Accept a row and it moves into the page it belongs to."
      actions={<button type="button" className="btn btn-primary" onClick={() => onChange([...items, emptyReconcileItem(makeId('reconcile'), 'to-verify')])}><Plus size={14} />Add row</button>}
    />
    {RECONCILE_GROUPS.map((group) => {
      const rows = groups[group.value];
      return <Section key={group.value} title={group.label} hint={group.hint}>
        {!rows.length ? <p className="field-help">Nothing in this group yet.</p> : <div className="form-stack">
          {rows.map((item) => <div className="reconcile-row" key={item.id}>
            <input className="control" aria-label="Row text" value={item.text} onChange={(event) => patch(item.id, { text: event.target.value })} placeholder="What was found" />
            <select className="select-control select-meta" aria-label="Moves to" value={item.target} onChange={(event) => patch(item.id, { target: event.target.value as ReconcileItem['target'] })}>
              {RESEARCH_TARGETS.map((target) => <option key={target.value} value={target.value}>{target.label}</option>)}
            </select>
            <MetaControls value={item} onChange={(update) => patch(item.id, update)} />
            <span className={`meta-badge is-${item.state}`}>{item.state}</span>
            <div className="reconcile-actions">
              <button type="button" className="btn btn-small" disabled={item.state === 'accepted'} onClick={() => onAccept(item)}>Accept</button>
              <button type="button" className="btn btn-small" onClick={() => patch(item.id, { state: 'to-verify' })}>Send to verify</button>
              <button type="button" className="btn btn-small btn-danger" onClick={() => patch(item.id, { state: 'rejected' })}>Reject</button>
              <button type="button" className="icon-button-small" aria-label="Remove row" onClick={() => onChange(items.filter((row) => row.id !== item.id))}><Trash2 size={13} /></button>
            </div>
          </div>)}
        </div>}
      </Section>;
    })}
  </div>;
}

/* ---------------------------------------------------------------- 5. Strategy */

export function StrategyDecisionsView({ doc, onChange }: { doc: StrategyDoc; onChange: (next: StrategyDoc) => void }) {
  function patch(update: Partial<StrategyDoc>) {
    onChange({ ...doc, ...update, updatedAt: new Date().toISOString() });
  }
  const blocks = [
    { key: 'positioning' as const, title: 'Positioning recommendation', hint: 'The decision, the reasoning, and the evidence it rests on.' },
    { key: 'message' as const, title: 'Message strategy', hint: 'What the message must do, and why.' },
    { key: 'channel' as const, title: 'Channel strategy', hint: 'Where it runs, and why there.' },
  ];

  return <div>
    <PageHead
      eyebrow="RESEARCH · STRATEGY"
      title="Strategy"
      description="Decisions, not research. Every field cites the evidence it rests on."
      actions={<MetaControls value={doc} onChange={patch} />}
    />
    {blocks.map((block) => <Section key={block.key} title={block.title} hint={block.hint}>
      <div className="form-stack">
        <TextField label="Decision" multiline rows={2} value={doc[block.key].text} onChange={(value) => patch({ [block.key]: { ...doc[block.key], text: value } } as Partial<StrategyDoc>)} />
        <TextField label="Rationale" multiline value={doc[block.key].rationale} onChange={(value) => patch({ [block.key]: { ...doc[block.key], rationale: value } } as Partial<StrategyDoc>)} />
        <TextField label="Evidence it rests on" value={doc[block.key].evidence} onChange={(value) => patch({ [block.key]: { ...doc[block.key], evidence: value } } as Partial<StrategyDoc>)} placeholder="VOC topic, competitor, proof, or test" />
      </div>
    </Section>)}
    <Section title="Roadmap" hint="What happens in the first three months, then three to six, then six to twelve." actions={<button type="button" className="btn btn-small" onClick={() => patch({ roadmap: [...doc.roadmap, { id: makeId('step'), horizon: '1-3', text: '', evidence: '' }] })}><Plus size={13} />Add step</button>}>
      {!doc.roadmap.length ? <p className="field-help">No steps yet.</p> : <div className="form-stack">
        {doc.roadmap.map((step) => <div className="research-source-row is-roadmap" key={step.id}>
          <select className="select-control select-meta" aria-label="Horizon" value={step.horizon} onChange={(event) => patch({ roadmap: doc.roadmap.map((row) => (row.id === step.id ? { ...row, horizon: event.target.value as typeof step.horizon } : row)) })}>
            {ROADMAP_HORIZONS.map((horizon) => <option key={horizon.value} value={horizon.value}>{horizon.label}</option>)}
          </select>
          <input className="control" aria-label="Step" value={step.text} onChange={(event) => patch({ roadmap: doc.roadmap.map((row) => (row.id === step.id ? { ...row, text: event.target.value } : row)) })} placeholder="What we do" />
          <input className="control" aria-label="Step evidence" value={step.evidence} onChange={(event) => patch({ roadmap: doc.roadmap.map((row) => (row.id === step.id ? { ...row, evidence: event.target.value } : row)) })} placeholder="Evidence" />
          <button type="button" className="icon-button-small" aria-label="Remove step" onClick={() => patch({ roadmap: doc.roadmap.filter((row) => row.id !== step.id) })}><Trash2 size={13} /></button>
        </div>)}
      </div>}
    </Section>
  </div>;
}

export function emptyStrategyRecord() {
  return emptyStrategyDoc(makeId('strategy'));
}

/* ---------------------------------------------------------------- 6. Concepts */

export function ConceptsView({ items, topics, onChange }: { items: Concept[]; topics: TopicResearch[]; onChange: (next: Concept[]) => void }) {
  const patch = (id: string, update: Partial<Concept>) => onChange(items.map((item) => (item.id === id ? { ...item, ...update } : item)));

  return <div>
    <PageHead
      eyebrow="RESEARCH · CONCEPTS"
      title="Concepts"
      description="Ad concepts built on the VOC topics and the proof behind them. A concept cannot be marked ready without proof."
      actions={<button type="button" className="btn btn-primary" onClick={() => onChange([...items, emptyConcept(makeId('concept'))])}><Plus size={14} />Add concept</button>}
    />
    {!items.length ? <section className="panel"><div className="empty-state"><div className="empty-icon"><Check size={17} /></div><h2>No concepts yet</h2><p>Add a concept once a VOC topic has proof behind it.</p></div></section>
      : items.map((concept) => {
        const readiness = conceptReadiness(concept);
        return <section className="panel" style={{ marginBottom: 14 }} key={concept.id}>
          <div className="panel-head">
            <div>
              <h2>{concept.name || 'Untitled concept'}</h2>
              <p className="panel-subtitle">{`${concept.format} · ${concept.vocTopics.length} VOC ${concept.vocTopics.length === 1 ? 'topic' : 'topics'} · ${concept.proof ? 'proof attached' : 'no proof'}`}</p>
            </div>
            <div className="page-actions">
              <MetaBadge value={concept} />
              <span className={`meta-badge is-${concept.ready ? 'accepted' : 'open'}`}>{concept.ready ? 'Ready' : 'Not ready'}</span>
              <button type="button" className="btn btn-small" disabled={!readiness.ready} onClick={() => patch(concept.id, { ready: !concept.ready })}>{concept.ready ? 'Unmark ready' : 'Mark ready'}</button>
              <button type="button" className="icon-button-small" aria-label="Remove concept" onClick={() => onChange(items.filter((item) => item.id !== concept.id))}><Trash2 size={13} /></button>
            </div>
          </div>
          <div className="panel-body form-stack">
            {!readiness.ready && <p className="field-help">{`Cannot be marked ready: ${readiness.blockers.join(' · ')}`}</p>}
            <div className="field-grid">
              <TextField label="Name" value={concept.name} onChange={(value) => patch(concept.id, { name: value })} />
              <label className="field"><span className="field-label">Format</span>
                <select className="select-control" value={concept.format} onChange={(event) => patch(concept.id, { format: event.target.value as Concept['format'] })}>{AD_FORMATS.map((format) => <option key={format.value} value={format.value}>{format.label}</option>)}</select>
              </label>
              <TextField label="Primary avatar" value={concept.avatar} onChange={(value) => patch(concept.id, { avatar: value })} />
              <TextField label="Key desire or pain" value={concept.desirePain} onChange={(value) => patch(concept.id, { desirePain: value })} />
            </div>
            <TextField label="Positioning strategy" multiline rows={2} value={concept.positioning} onChange={(value) => patch(concept.id, { positioning: value })} />
            <div>
              <div className="control-heading"><strong>Hook variations</strong><span className="metadata">Five to seven, each a different angle</span></div>
              {concept.hooks.map((hook, index) => <div className="research-source-row is-hooks" key={index}>
                <input className="control" aria-label={`Hook ${index + 1}`} value={hook} onChange={(event) => patch(concept.id, { hooks: concept.hooks.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)) })} />
                <button type="button" className="icon-button-small" aria-label={`Remove hook ${index + 1}`} onClick={() => patch(concept.id, { hooks: concept.hooks.filter((_, itemIndex) => itemIndex !== index) })}><Trash2 size={13} /></button>
              </div>)}
              <button type="button" className="btn btn-small" onClick={() => patch(concept.id, { hooks: [...concept.hooks, ''] })}><Plus size={13} />Add hook</button>
            </div>
            <TextField label="Visual concept" multiline rows={2} value={concept.visualConcept} onChange={(value) => patch(concept.id, { visualConcept: value })} />
            <TextField label="Structure" multiline rows={2} value={concept.structure} onChange={(value) => patch(concept.id, { structure: value })} />
            <TextField label="Script draft" multiline rows={4} value={concept.scriptDraft} onChange={(value) => patch(concept.id, { scriptDraft: value })} />
            <TextField label="Visual proof elements" multiline rows={2} value={concept.proofElements} onChange={(value) => patch(concept.id, { proofElements: value })} />
            <div className="field-grid">
              <TextField label="CTA" value={concept.cta} onChange={(value) => patch(concept.id, { cta: value })} />
              <TextField label="Urgency" value={concept.urgency} onChange={(value) => patch(concept.id, { urgency: value })} />
            </div>
            <TextField label="Objection handling" multiline rows={2} value={concept.objectionHandling} onChange={(value) => patch(concept.id, { objectionHandling: value })} />
            <TextField label="Why it works" multiline rows={2} value={concept.whyItWorks} onChange={(value) => patch(concept.id, { whyItWorks: value })} />
            <div className="field-grid">
              <label className="field"><span className="field-label">VOC topics it is built on</span>
                <select className="select-control" aria-label="Add a VOC topic" value="" onChange={(event) => { const value = event.target.value; if (value && !concept.vocTopics.includes(value)) patch(concept.id, { vocTopics: [...concept.vocTopics, value] }); }}>
                  <option value="">Add a topic…</option>
                  {topics.map((topic) => <option key={topic.topic} value={topic.topic}>{topic.topic}</option>)}
                </select>
              </label>
              <TextField label="Proof it stands on" value={concept.proof} onChange={(value) => patch(concept.id, { proof: value })} placeholder="The number or test behind the claim" />
            </div>
            {concept.vocTopics.length > 0 && <div className="topic-chips">{concept.vocTopics.map((topic) => <span className="topic-chip" key={topic}>{topic}<button type="button" aria-label={`Remove ${topic}`} onClick={() => patch(concept.id, { vocTopics: concept.vocTopics.filter((item) => item !== topic) })}>×</button></span>)}</div>}
          </div>
        </section>;
      })}
  </div>;
}
