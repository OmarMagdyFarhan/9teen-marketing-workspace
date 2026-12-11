import { useRef, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, Check, ImagePlus, Plus, X } from 'lucide-react';
import { AccessibleDialog } from '../components/AccessibleDialog';
import type { Brand } from '../domain/types';

interface HomeProps {
  brands: Brand[];
  activeBrandId: string;
  onSelectBrand: (id: string) => void;
  onCreateBrand: (name: string, logo?: string) => void;
  insights: Record<string, { readers: number; awareness: number; sources: number; views: number }>;
}

export default function HomeView({ brands, activeBrandId, onSelectBrand, onCreateBrand, insights }: HomeProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [logo, setLogo] = useState('');
  const nameInputRef = useRef<HTMLInputElement>(null);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) return;
    onCreateBrand(value, logo || undefined);
    setName('');
    setLogo('');
    setDialogOpen(false);
  };
  return <div className="home-standalone">
    <header className="home-header"><div className="home-logo"><img src="/brand-mark.svg" alt="" /><span><strong>Voiceflow</strong><small>Workspaces</small></span></div><span className="home-header-label">WORKSPACE HUB</span></header>
    <main className="home-inner">
      <section className="home-hero"><div><p className="page-eyebrow">YOUR WORKSPACES</p><h1>Choose a brand to work on</h1><p>Every brand keeps its own sources, Readers, analyses, and Views.</p></div><button className="btn btn-primary home-add-button" type="button" onClick={() => setDialogOpen(true)}><Plus size={15} />Add brand</button></section>
      {activeBrandId && <section className="home-insights" aria-label="Brand insights"><div className="home-insights-heading"><span className="page-eyebrow">AT A GLANCE</span><strong>{brands.find((brand) => brand.id === activeBrandId)?.name}</strong></div><div className="home-insight-grid"><div><strong>{insights[activeBrandId]?.readers || 0}</strong><span>Readers</span></div><div><strong>{insights[activeBrandId]?.awareness || 0}</strong><span>Awareness degrees</span></div><div><strong>{insights[activeBrandId]?.sources || 0}</strong><span>Sources</span></div><div><strong>{insights[activeBrandId]?.views || 0}</strong><span>Saved Views</span></div></div></section>}
      <section className="home-brand-grid" aria-label="Brands">{brands.map((brand) => <button type="button" key={brand.id} className={`home-brand-card ${brand.id === activeBrandId ? 'is-active' : ''}`} aria-pressed={brand.id === activeBrandId} onClick={() => onSelectBrand(brand.id)}><span className="home-brand-mark" style={{ background: brand.color }}>{brand.logo ? <img src={brand.logo} alt="" /> : brand.name.slice(0, 1).toUpperCase()}</span><span className="home-brand-copy"><strong>{brand.name}</strong><small>Independent workspace</small><span className="home-brand-insights">{insights[brand.id]?.readers || 0} Readers · {insights[brand.id]?.awareness || 0} Awareness degrees</span></span>{brand.id === activeBrandId ? <span className="home-brand-current"><Check size={12} />Active</span> : <ArrowRight size={15} className="home-brand-arrow" />}</button>)}<button type="button" className="home-brand-card home-brand-add" onClick={() => setDialogOpen(true)}><span className="home-brand-mark home-brand-add-mark"><Plus size={18} /></span><span className="home-brand-copy"><strong>Add a new brand</strong><small>Create an independent workspace</small></span></button></section>
      <section className="home-guidance"><BriefcaseBusiness size={17} /><div><strong>Your data stays organized by brand</strong><p>Switch between brands without moving or mixing their data.</p></div></section>
    </main>
    {dialogOpen && <AccessibleDialog labelledBy="new-brand-title" onRequestClose={() => setDialogOpen(false)} initialFocusRef={nameInputRef}><form className="home-dialog" onSubmit={submit}><div className="home-dialog-head"><div><p className="page-eyebrow">NEW WORKSPACE</p><h2 id="new-brand-title">Add a brand</h2></div><button type="button" className="header-icon-button" onClick={() => setDialogOpen(false)} aria-label="Close"><X size={16} /></button></div><div className="home-dialog-brand-row"><label className="home-logo-upload"><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setLogo(String(reader.result || '')); reader.readAsDataURL(file); }} /><span className="home-logo-preview">{logo ? <img src={logo} alt="" /> : <ImagePlus size={18} />}</span><small>Add logo</small></label><label className="field"><span className="field-label">Brand name</span><input ref={nameInputRef} className="control" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Acme" /></label></div><div className="home-dialog-actions"><button type="button" className="btn" onClick={() => setDialogOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={!name.trim()}><Plus size={14} />Create brand</button></div></form></AccessibleDialog>}
  </div>;
}
