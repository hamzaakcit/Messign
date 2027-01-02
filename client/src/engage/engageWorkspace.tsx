import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, Globe, Mail, Send, Settings, Sparkles, Users, Workflow } from 'lucide-react';
import { SlideOverPanel } from '@/components/ui/SlideOverPanel';
import { cn } from '@/lib/utils';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/stores/authStore';
import { CampaignPanel, CampaignsSection, NewCampaignPanel } from './CampaignsView';
import { CustomerDetailPage } from './CustomerDetailPage';
import { NewCustomerPanel } from './NewCustomerPanel';
import { CustomersSection } from './CustomersPage';
import { CodeListsPanel } from './CodeListsView';
import { JourneyEditPanel, JourneyPanel, JourneysSection } from './JourneysView';
import { NewSegmentPanel, SegmentPanel, SegmentsSection } from './SegmentsView';
import { NewTemplatePanel, TemplatePanel, TemplatesSection } from './TemplatesView';
import { CopyDraftsPanel } from './CopyDraftsView';
import { SettingsSection } from './SettingsView';
import { useAttention } from './useAttention';
import { allowEngageLeave } from './leaveGuard';
import { VisitorDetail, WebsiteSection, type SiteStart, type WebsiteArea } from './WebsiteView';
import { useInFrame } from './shell/frameContext';
import type { WorkRef } from './work/workApi';
import { LucyMessagesView } from './LucyMessagesView';

export { useEngageAccess, type EngageAccess } from './engageAccess';

/**
 * The engage parts of the Lucy page (ADR-015, ADR-016): the sections as tabs, the "Go to" tiles and quick actions,
 * and the panels that records and editors open in. Two hosts use them: the engage hub (engage surface, tenants) and the
 * Lucy page itself (all surface, where the Lucy chat is one more tab). The state lives in {@link useEngageWorkspace};
 * the host decides where each part goes.
 */

export type Section = 'customers' | 'journeys' | 'campaigns' | 'segments' | 'templates' | 'lucy-messages' | 'website' | 'settings';
/**
 * Places that only the new frame has (ADR-062): the parts of the website section, each on the page it belongs to, and its
 * own screens.
 */
export type FramePlace = 'customers-add' | 'site-popups' | 'site-results' | 'site-setup' | 'settings-rules' | 'brand' | 'account' | 'offers';
/** `lucy` is the Company-OS chat on the Lucy page, and the first page in the new frame. */
export type Tab = 'lucy' | Section | FramePlace;
export type Panel =
  | { kind: 'customer'; id: string }
  | { kind: 'customer-new' }
  | { kind: 'journey'; id: string }
  | { kind: 'journey-new' }
  | { kind: 'journey-version'; id: string; from: number }
  | { kind: 'code-lists' }
  | { kind: 'campaign'; id: string }
  | { kind: 'campaign-new'; templateId?: string; segmentId?: string }
  | { kind: 'segment'; id: string }
  | { kind: 'segment-new' }
  | { kind: 'template'; id: string }
  | { kind: 'template-new' }
  | { kind: 'copy-drafts' }
  | { kind: 'visitor'; id: string }
  /** One of the things on the Campaigns page of the new frame, which draws it itself (shell/WorkPanel.tsx). */
  | { kind: 'work'; of: WorkRef }
  | null;

export const SECTIONS: Array<{ id: Section; label: string; icon: typeof Users; tint: string }> = [
  { id: 'customers', label: 'Customers', icon: Users, tint: 'text-sky-400/90' },
  { id: 'journeys', label: 'Journeys', icon: Workflow, tint: 'text-amber-400/90' },
  { id: 'campaigns', label: 'Campaigns', icon: Send, tint: 'text-rose-400/90' },
  { id: 'segments', label: 'Segments', icon: Filter, tint: 'text-violet-400/90' },
  { id: 'templates', label: 'Templates', icon: Mail, tint: 'text-emerald-400/90' },
];
/** Tenant admins only: website visitors, then sending settings. */
const ADMIN_SECTIONS: Array<{ id: Section; label: string; icon: typeof Users; tint: string }> = [
  { id: 'lucy-messages', label: 'Lucy Studio', icon: Sparkles, tint: 'text-violet-400/90' },
  { id: 'website', label: 'Website', icon: Globe, tint: 'text-cyan-300/90' },
  { id: 'settings', label: 'Settings', icon: Settings, tint: 'text-slate-300/90' },
];

/** The sections this user sees: the shared sections for everyone, website and settings for a tenant admin. */
export function sectionsFor(isAdmin: boolean): Array<{ id: Section; label: string; icon: typeof Users; tint: string }> {
  return isAdmin ? [...SECTIONS, ...ADMIN_SECTIONS] : SECTIONS;
}

type SlidePanel = Exclude<Panel, null | { kind: 'work' }>;
const TITLES: Record<SlidePanel['kind'], string> = {
  customer: 'Customer',
  'customer-new': 'Add a customer',
  journey: 'Journey',
  'journey-new': 'New journey',
  'journey-version': 'New journey version',
  'code-lists': 'Discount codes',
  campaign: 'Campaign',
  'campaign-new': 'New campaign',
  segment: 'Segment',
  'segment-new': 'New segment',
  template: 'Email template',
  'template-new': 'New template',
  'copy-drafts': 'AI copy drafts',
  visitor: 'Visitor',
};
const PANEL_WIDTH: Record<SlidePanel['kind'], number> = {
  customer: 900, 'customer-new': 760, journey: 900, 'journey-new': 960, 'journey-version': 960, 'code-lists': 760, campaign: 900, 'campaign-new': 860, segment: 900, 'segment-new': 900, template: 900, 'template-new': 800, 'copy-drafts': 860, visitor: 760,
};

export const TILE_BTN =
  'inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-app-border bg-app-card px-2 py-1.5 text-xs font-medium text-app-text shadow-sm transition-colors hover:bg-app-hover sm:justify-start';
export const PRIMARY_CREATE =
  'inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-primary-500/40 bg-primary-500/10 px-2 py-1.5 text-xs font-medium text-app-text transition-colors hover:bg-primary-500/20 sm:justify-start';

export interface EngageWorkspace {
  tab: Tab;
  panel: Panel;
  isAdmin: boolean;
  /** Shows a tab and closes any panel. False when an editor with unsaved work refused. */
  goTo: (tab: Tab) => boolean;
  /** Shows a tab and opens a panel over it (after a record was saved). */
  show: (tab: Tab, panel: Panel) => void;
  open: (panel: Panel) => void;
  close: () => void;
  /** Opens one pop-up or notification on its page (new frame). */
  openSite: (start: SiteStart) => void;
  siteStart: SiteStart | null;
}

export function useEngageWorkspace(initial: Tab, isAdmin: boolean): EngageWorkspace {
  const [tab, setTab] = useState<Tab>(initial);
  const [panel, setPanel] = useState<Panel>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkConsumed = useRef(false);
  const [siteStart, setSiteStart] = useState<SiteStart | null>(null);
  const move = useCallback((t: Tab, p: Panel, start: SiteStart | null) => { if (!allowEngageLeave(t)) return false; setTab(t); setPanel(p); setSiteStart(start); return true; }, []);
  const goTo = useCallback((t: Tab) => move(t, null, null), [move]);
  const show = useCallback((t: Tab, p: Panel) => { move(t, p, null); }, [move]);
  const openSite = useCallback((start: SiteStart) => { move('site-popups', null, start); }, [move]);
  const close = useCallback(() => setPanel(null), []);

  useEffect(() => {
    const engageTab = searchParams.get('engageTab');
    if (!engageTab) deepLinkConsumed.current = false; // the next one is a new visit (the new frame stays drawn between them)
    if (deepLinkConsumed.current || !isAdmin) return;
    const engagePanel = searchParams.get('engagePanel');
    const templateId = searchParams.get('templateId') ?? undefined;
    if (engageTab === 'templates' && engagePanel === 'template-new') {
      deepLinkConsumed.current = true;
      setTab('templates');
      setPanel({ kind: 'template-new' });
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('engageTab');
        next.delete('engagePanel');
        next.delete('templateId');
        return next;
      }, { replace: true });
      return;
    }
    if (engageTab === 'campaigns' && engagePanel === 'campaign-new') {
      deepLinkConsumed.current = true;
      setTab('campaigns');
      setPanel({ kind: 'campaign-new', ...(templateId ? { templateId } : {}) });
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('engageTab');
        next.delete('engagePanel');
        next.delete('templateId');
        return next;
      }, { replace: true });
    }
  }, [isAdmin, searchParams, setSearchParams]);

  return { tab, panel, isAdmin, goTo, show, open: setPanel, close, openSite, siteStart };
}

/** The tab row. `withLucy` puts the marketing home first (the Lucy page); the engage hub has none. */
export function EngageTabStrip({ workspace, withLucy = false, lucyLabel = 'Lucy' }: { workspace: EngageWorkspace; withLucy?: boolean; lucyLabel?: string }): JSX.Element {
  const tabs: Array<{ id: Tab; label: string }> = [...(withLucy ? [{ id: 'lucy' as const, label: lucyLabel }] : []), ...sectionsFor(workspace.isAdmin)];
  const attention = useAttention(workspace.isAdmin).data ?? [];
  const worst = attention.some((a) => a.severity === 'critical') ? 'critical' : attention.length ? 'warning' : null;
  return (
    <div role="tablist" aria-label="Page sections" className="flex flex-wrap gap-1.5">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={workspace.tab === t.id}
          data-testid={`hub-tab-${t.id}`}
          onClick={() => workspace.goTo(t.id)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            workspace.tab === t.id ? 'border-violet-400/60 bg-violet-500/15 text-app-text' : 'border-app-border text-app-muted hover:text-app-text',
          )}
        >
          {t.label}
          {t.id === 'settings' && worst && (
            <span data-testid="settings-attention-dot" role="img" aria-label="needs attention" className={cn('ml-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle', worst === 'critical' ? 'bg-red-500' : 'bg-amber-400')} />
          )}
        </button>
      ))}
    </div>
  );
}

/** Which parts of the website section each place of the new frame shows. */
const WEBSITE_PARTS = {
  'site-popups': ['popups', 'push'],
  'site-results': ['analytics', 'visitors'],
  'site-setup': ['setup', 'consent'],
} as const satisfies Partial<Record<Tab, readonly WebsiteArea[]>>;

/** The section the workspace is on. Renders nothing while the Lucy chat tab is active. */
export function EngageSectionBody({ workspace }: { workspace: EngageWorkspace }): JSX.Element | null {
  const { tab, open } = workspace;
  const userId = useAuthStore((state) => state.user?.id);
  if (tab === 'customers') return <CustomersSection onOpen={(id) => open({ kind: 'customer', id })} onNew={workspace.isAdmin ? () => open({ kind: 'customer-new' }) : undefined} />;
  if (tab === 'journeys') return <JourneysSection onOpen={(id) => open({ kind: 'journey', id })} onNew={() => open({ kind: 'journey-new' })} onCodes={() => open({ kind: 'code-lists' })} />;
  if (tab === 'campaigns') return <CampaignsSection onOpen={(id) => open({ kind: 'campaign', id })} onNew={() => open({ kind: 'campaign-new' })} />;
  if (tab === 'segments') return <SegmentsSection onOpen={(id) => open({ kind: 'segment', id })} onNew={() => open({ kind: 'segment-new' })} />;
  if (tab === 'templates') return <TemplatesSection onOpen={(id) => open({ kind: 'template', id })} onNew={() => open({ kind: 'template-new' })} onDrafts={() => open({ kind: 'copy-drafts' })} />;
  if (tab === 'lucy-messages' && workspace.isAdmin) return <LucyMessagesView key={userId} />;
  if (tab === 'website' && workspace.isAdmin) return <WebsiteSection onOpen={(id) => open({ kind: 'visitor', id })} onHubLeave={workspace.goTo} />;
  if ((tab === 'settings' || tab === 'settings-rules') && workspace.isAdmin) return <SettingsSection />;
  if (tab in WEBSITE_PARTS && workspace.isAdmin) {
    const place = tab as keyof typeof WEBSITE_PARTS;
    return (
      <WebsiteSection
        key={place} place={place} areas={WEBSITE_PARTS[place]} start={place === 'site-popups' ? workspace.siteStart ?? undefined : undefined}
        onOpen={(id) => open({ kind: 'visitor', id })} onHubLeave={workspace.goTo} onSetUp={() => workspace.goTo('site-setup')}
      />
    );
  }
  return null;
}

/** The "Go to" tiles for the sections this user sees. */
export function EngageGoToTiles({ workspace }: { workspace: EngageWorkspace }): JSX.Element {
  return (
    <div className="mt-1 grid grid-cols-2 gap-1.5">
      {sectionsFor(workspace.isAdmin).map((s) => (
        <button key={s.id} type="button" onClick={() => workspace.goTo(s.id)} className={TILE_BTN} data-testid={`hub-go-${s.id}`}>
          <s.icon className={cn('h-3.5 w-3.5 shrink-0', s.tint)} />
          <span className="truncate">{s.label}</span>
        </button>
      ))}
    </div>
  );
}

/** New journey, segment and email template. Tenant admins only; a member is told why the buttons are missing. */
export function EngageQuickActions({ workspace }: { workspace: EngageWorkspace }): JSX.Element {
  if (!workspace.isAdmin) {
    return <p className="col-span-2 text-xs text-app-muted">Only a tenant admin can create or change journeys, segments and templates.</p>;
  }
  return (
    <>
      <button type="button" onClick={() => workspace.show('campaigns', { kind: 'campaign-new' })} className={cn(PRIMARY_CREATE, 'col-span-2')} data-testid="hub-new-campaign">
        <Send className="h-3.5 w-3.5 shrink-0 text-rose-300" /><span className="truncate">Send an email now</span>
      </button>
      <button type="button" onClick={() => workspace.show('journeys', { kind: 'journey-new' })} className={TILE_BTN} data-testid="hub-new-journey">
        <Workflow className="h-3.5 w-3.5 shrink-0 text-amber-400/90" /><span className="truncate">New journey</span>
      </button>
      <button type="button" onClick={() => workspace.show('segments', { kind: 'segment-new' })} className={TILE_BTN} data-testid="hub-new-segment">
        <Filter className="h-3.5 w-3.5 shrink-0 text-violet-400/90" /><span className="truncate">New segment</span>
      </button>
      <button type="button" onClick={() => workspace.show('templates', { kind: 'template-new' })} className={TILE_BTN} data-testid="hub-new-template">
        <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-400/90" /><span className="truncate">New template</span>
      </button>
      <Link to={ROUTES.MARKETING_EMAIL_STUDIO} className={TILE_BTN} data-testid="hub-ai-email-studio">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" /><span className="truncate">AI Email Studio</span>
      </Link>
    </>
  );
}

/** The panel over the page for a record or an editor. */
export function EngagePanels({ workspace }: { workspace: EngageWorkspace }): JSX.Element {
  const qc = useQueryClient();
  const { show, close } = workspace;
  const inFrame = useInFrame();
  const panel = workspace.panel?.kind === 'work' ? null : workspace.panel;
  const refreshAll = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['engage', 'customers'] }),
    qc.invalidateQueries({ queryKey: ['engage', 'journeys'] }),
    qc.invalidateQueries({ queryKey: ['engage', 'campaigns'] }),
    qc.invalidateQueries({ queryKey: ['engage', 'segments'] }),
    qc.invalidateQueries({ queryKey: ['engage', 'templates'] }),
    qc.invalidateQueries({ queryKey: ['engage', 'website'] }),
    qc.invalidateQueries({ queryKey: ['engage', 'work', 'list'] }),
  ]);

  const render = (p: SlidePanel): JSX.Element => {
    switch (p.kind) {
      case 'customer': return <CustomerDetailPage id={p.id} isAdmin={workspace.isAdmin} />;
      case 'customer-new': return <NewCustomerPanel onSaved={(id) => { void refreshAll(); show('customers', { kind: 'customer', id }); }} />;
      case 'journey': return <JourneyPanel id={p.id} onNewVersion={(from) => show('journeys', { kind: 'journey-version', id: p.id, from })} />;
      case 'journey-new': return <JourneyEditPanel onSaved={(id) => { void refreshAll(); show('journeys', { kind: 'journey', id }); }} />;
      case 'journey-version': return <JourneyEditPanel journeyId={p.id} from={p.from} onSaved={(id) => { void refreshAll(); show('journeys', { kind: 'journey', id }); }} />;
      case 'code-lists': return <CodeListsPanel isAdmin={workspace.isAdmin} />;
      case 'campaign': return <CampaignPanel id={p.id} isAdmin={workspace.isAdmin} />;
      case 'campaign-new': return (
        // Another group is another campaign: the panel that is still sliding away must not lend its choices to the next one.
        <NewCampaignPanel
          key={`${p.templateId}|${p.segmentId}`}
          initialTemplateId={p.templateId}
          initialSegmentId={p.segmentId}
          onSent={(id) => { void refreshAll(); show('campaigns', inFrame ? { kind: 'work', of: { kind: 'email', id } } : { kind: 'campaign', id }); }}
        />
      );
      case 'segment': return <SegmentPanel id={p.id} />;
      case 'segment-new': return <NewSegmentPanel onSaved={(id) => { void refreshAll(); show('segments', { kind: 'segment', id }); }} />;
      case 'template': return <TemplatePanel id={p.id} />;
      case 'template-new': return <NewTemplatePanel onSaved={(id) => { void refreshAll(); show('templates', { kind: 'template', id }); }} />;
      case 'copy-drafts': return <CopyDraftsPanel isAdmin={workspace.isAdmin} />;
      case 'visitor': return <VisitorDetail id={p.id} />;
    }
  };

  return (
    <SlideOverPanel
      isOpen={panel !== null}
      onClose={close}
      title={panel ? TITLES[panel.kind] : ''}
      width={panel ? PANEL_WIDTH[panel.kind] : 900}
    >
      {panel && <div data-testid="hub-panel" className="lw-panel">{render(panel)}</div>}
    </SlideOverPanel>
  );
}
