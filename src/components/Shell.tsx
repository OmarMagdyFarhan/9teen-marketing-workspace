import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Building2, ChartNoAxesCombined, ClipboardList, GitMerge, Lightbulb, Menu, Sparkles, Swords, Target, MessageSquareQuote, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import type { AppView, Brand, Theme } from '../domain/types';

interface ShellProps {
  view: AppView;
  theme: Theme;
  brands: Brand[];
  activeBrandId: string;
  storageStatus: 'saved' | 'saving' | 'error';
  storageWarning: boolean;
  onView: (view: AppView) => void;
  onSelectBrand: (id: string) => void;
  onTheme: (theme: Theme) => void;
  children: ReactNode;
}

type LinkView = 'messages' | 'pivot' | 'research' | 'brand-research' | 'competitors' | 'hooks' | 'reconcile' | 'strategy-decisions' | 'concepts';

export default function Shell({
  view, theme, brands, activeBrandId, storageStatus, storageWarning, onView, onSelectBrand, onTheme, children,
}: ShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches);
  const sidebarRef = useRef<HTMLElementTagNameMap['aside']>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titles: Record<string, string> = {
    messages: 'Customer Voice',
    research: 'Product Research',
    'brand-research': 'Brand Research',
    competitors: 'Competitors',
    hooks: 'Hooks',
    reconcile: 'Reconcile',
    'strategy-decisions': 'Strategy',
    concepts: 'Concepts',
    pivot: 'Pivot Analysis',
  };
  const currentTitle = titles[view] || 'Pivot Analysis';
  // Only these pages are in the navigation right now. The rest keep their code and data
  // and stay reachable through the app's views, so they can come back later.
  const visibleLinks = new Set<LinkView>(['messages', 'research', 'competitors', 'pivot']);
  const allLinks: { id: LinkView; label: string; Icon: typeof MessageSquareQuote }[] = [
    { id: 'messages', label: 'Customer Voice', Icon: MessageSquareQuote },
    { id: 'research', label: 'Product Research', Icon: ClipboardList },
    { id: 'brand-research', label: 'Brand Research', Icon: Building2 },
    { id: 'competitors', label: 'Competitors', Icon: Swords },
    { id: 'hooks', label: 'Hooks', Icon: Sparkles },
    { id: 'reconcile', label: 'Reconcile', Icon: GitMerge },
    { id: 'strategy-decisions', label: 'Strategy', Icon: Target },
    { id: 'concepts', label: 'Concepts', Icon: Lightbulb },
    { id: 'pivot', label: 'Pivot Analysis', Icon: ChartNoAxesCombined },
  ];
  const links = allLinks.filter((link) => visibleLinks.has(link.id));
  const nonPivotViews = new Set(['messages', 'research', 'brand-research', 'competitors', 'hooks', 'reconcile', 'strategy-decisions', 'concepts']);
  const isActive = (item: LinkView) => item === view || (item === 'pivot' && !nonPivotViews.has(view));

  function closeMobile() {
    setMobileOpen(false);
    if (isMobile) menuButtonRef.current?.focus();
  }

  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)');
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const panel = sidebarRef.current;
    if (!panel) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((element) => element.getClientRects().length > 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      } else if (event.key === 'Tab') {
        const items = focusable();
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || !panel.contains(active))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (active === last || !panel.contains(active))) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      menuButtonRef.current?.focus();
    };
  }, [mobileOpen]);

  return (
    <div className="app-shell">
      <AnimatePresence>
        {mobileOpen && <motion.button className="mobile-scrim" aria-label="Close navigation" onClick={closeMobile} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
      </AnimatePresence>
      <motion.aside
        ref={sidebarRef}
        id="primary-navigation"
        className={`sidebar ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        initial={false}
        animate={{ width: collapsed ? 72 : 252 }}
        transition={{ duration: .18, ease: [.2, .8, .2, 1] }}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-hidden={isMobile && !mobileOpen}
        inert={isMobile && !mobileOpen}
        aria-label="Main navigation"
      >
        <div className="sidebar-brand"><button type="button" className="sidebar-home-button" onClick={() => { onView('pivot'); closeMobile(); }} title="Pivot Analysis" aria-label="Pivot Analysis">
          <img src="/brand-mark.svg" className="brand-mark" alt="" />
          <span className="brand-copy"><span className="brand-name">Voiceflow</span><span className="brand-subtitle">Marketing workspace</span></span>
        </button><button type="button" className="sidebar-collapse" onClick={() => setCollapsed((value) => !value)} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} aria-controls="primary-navigation">
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button><button ref={closeButtonRef} type="button" className="mobile-close" onClick={closeMobile} aria-label="Close navigation"><X size={16} /></button>
        </div>
        {!collapsed && brands.length > 0 && <label className="brand-select-label"><span>ACTIVE BRAND</span><select value={activeBrandId} onChange={(event) => { onSelectBrand(event.target.value); closeMobile(); }} aria-label="Select brand">{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>}
        <div className="sidebar-section-label">WORKSPACE</div>
        <nav id="primary-navigation" className="sidebar-nav" aria-label="Primary navigation">
          {links.map(({ id, label, Icon }) => <button key={id} type="button" className={`nav-item ${isActive(id) ? 'is-active' : ''}`} onClick={() => { onView(id); closeMobile(); }} aria-current={isActive(id) ? 'page' : undefined} title={collapsed ? label : undefined}><Icon className="nav-icon" strokeWidth={1.8} /><span className="nav-label">{label}</span></button>)}
        </nav>
        <div className="sidebar-footer"><span>Local · saved on this device</span></div>
      </motion.aside>

      <div className="main-column" aria-hidden={mobileOpen || undefined} inert={mobileOpen}>
        <header className="topbar">
          <div className="topbar-start"><button ref={menuButtonRef} className="header-icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-expanded={mobileOpen} aria-controls="primary-navigation"><Menu size={17} /></button><div className="breadcrumbs"><button type="button" className="breadcrumb-root" onClick={() => onView('pivot')} title="Pivot Analysis" aria-label="Pivot Analysis"><ChartNoAxesCombined size={13} /></button><span className="breadcrumb-muted">{brands.find((brand) => brand.id === activeBrandId)?.name}</span><strong>{currentTitle}</strong></div></div>
          <div className="topbar-end"><div className="storage-state" title={storageWarning ? 'Check the recovery snapshot' : 'Local data'}><span className={`storage-dot ${storageStatus === 'error' || storageWarning ? 'warn' : ''}`} /><span className="storage-label">{storageStatus === 'saving' ? 'Saving' : storageStatus === 'error' || storageWarning ? 'Needs attention' : 'Saved locally'}</span></div><button type="button" className="header-icon-button theme-toggle" onClick={() => onTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button></div>
        </header>
        <main className="workspace-content">{children}</main>
      </div>
    </div>
  );
}
