import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, CalendarDays, Clapperboard, LayoutTemplate, MoreHorizontal, Plus, Store, Tag, type LucideIcon } from 'lucide-react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/stores/authStore';
import type { EngageAccess } from '../engageAccess';
import { EngagePanels, EngageSectionBody, useEngageWorkspace, type Tab } from '../engageWorkspace';
import { allowEngageLeave } from '../leaveGuard';
import { holdOf } from '../state/words';
import { useShopState } from '../state/useShopState';
import { useAttention } from '../useAttention';
import { AddCustomersPage } from './AddCustomersPage';
import { BrandPage } from './BrandPage';
import { BrandMark } from './BrandMark';
import { InFrameProvider } from './frameContext';
import { HoldNotice } from './HoldNotice';
import { HomePage } from './HomePage';
import { LwButton, Notice, PageHead } from './parts';
import { GroupsPage, useGroups } from './GroupsPage';
import { PeoplePage, usePeopleCounts } from './PeoplePage';
import { SettingsPage } from './SettingsPage';
import { firstTab, hrefOf, pageOf, PAGES, tabInAddress, viewsFor, type PlacePage } from './places';
import { useFrameAddress } from './useFrameAddress';
import './frame.css';

/**
 * The new look of the Lucy page (ADR-062): six places in a menu instead of a row of tabs, on a phone a bar at the bottom.
 * It is still `/marketing`, with the same records and the same section screens inside; those get their own new design one
 * by one. In Messign's own workspace the Company-OS pages of Lucy are under "More", unchanged.
 */

const MAIN_PAGES = PAGES.filter((p) => p.id !== 'settings');
const SETTINGS = PAGES.find((p) => p.id === 'settings')!;
/** The phone bar holds four places; the rest is behind its "More". */
const PHONE_PAGES = PAGES.slice(0, 4);
const PHONE_MORE = PAGES.slice(4);

interface Extra { id: string; label: string; icon: LucideIcon; to: string }
/** Messign's own workspace only: the Company-OS side of the Lucy page (ADR-016) and the way back to the other modules. */
const COMPANY_LINKS: readonly Extra[] = [
  { id: 'offers', label: 'Offers', icon: Tag, to: hrefOf('offers') },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, to: ROUTES.MARKETING_CALENDAR },
  { id: 'builder', label: 'Builder', icon: LayoutTemplate, to: ROUTES.MARKETING_BUILDER },
  { id: 'reels', label: 'Saved Reels', icon: Clapperboard, to: ROUTES.MARKETING_REELS },
  { id: 'shop', label: 'Shop settings', icon: Store, to: ROUTES.MARKETING_SHOP },
  { id: 'workspace', label: 'Company workspace', icon: Building2, to: ROUTES.DASHBOARD },
];

/** A real link (it can be opened in a new tab) that moves inside the page on a plain click. */
function PlaceLink({ to, onGo, current, className, testId, children }: {
  to: string; onGo: () => void; current?: boolean; className?: string; testId?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Link
      to={to}
      className={className}
      data-testid={testId}
      aria-current={current ? 'page' : undefined}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onGo();
      }}
    >
      {children}
    </Link>
  );
}

export function EngageFrame({ access, lucy, emailStudio }: { access: EngageAccess; lucy: ReactNode; emailStudio: ReactNode }): JSX.Element {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const hasCompanyPages = access.product === 'all';
  const isEmailStudio = /^\/marketing\/email-studio\/?$/.test(pathname);
  /** A tenant has nothing under /marketing but this page and the email studio, whatever the address says. */
  const onHub = !isEmailStudio && (!hasCompanyPages || /^\/marketing\/?$/.test(pathname));

  const workspace = useEngageWorkspace(onHub ? tabInAddress(search, hasCompanyPages) ?? 'lucy' : 'lucy', access.isAdmin);
  useFrameAddress(workspace, { onHub, hasOffers: hasCompanyPages });
  const { tab } = workspace;
  const page = isEmailStudio ? PAGES[0]! : onHub ? pageOf(tab) : null;
  const companyId = page ? null : onHub ? 'offers' : COMPANY_LINKS.find((l) => pathname.startsWith(l.to))?.id ?? null;

  const attention = useAttention(access.isAdmin).data ?? [];
  const shop = useShopState().data;
  const held = shop !== undefined && holdOf(shop) !== null;
  const dot = held || attention.length > 0 ? <Dot critical={held || attention.some((a) => a.severity === 'critical')} /> : null;
  const go = (to: Tab): void => { if (onHub) workspace.goTo(to); else void navigate(hrefOf(to)); };

  // A new page starts at its top, and a screen reader hears its title. A change within a page keeps the place and focus.
  const mainRef = useRef<HTMLElement>(null);
  const view = page?.views.find((v) => v.tab === tab);
  const shownPage = view?.behind || view?.quiet ? tab : page?.id ?? companyId;
  const lastPage = useRef(shownPage === 'account' ? null : shownPage);
  const panelOpen = workspace.panel !== null;
  useEffect(() => {
    if (lastPage.current === shownPage) return;
    lastPage.current = shownPage;
    const main = mainRef.current;
    if (!main) return;
    main.scrollTop = 0;
    // "You" is the last part of Settings and has its own address.
    const you = shownPage === 'account' ? main.querySelector<HTMLElement>('#settings-you-title') : null;
    you?.scrollIntoView?.({ block: 'center' });
    if (!panelOpen) (you ?? main.querySelector<HTMLElement>('h1[tabindex]') ?? main).focus({ preventScroll: true });
  }, [shownPage, panelOpen]);

  const item = (p: PlacePage, kind: 'menu' | 'bar' | 'more', after?: () => void): JSX.Element => {
    const to = firstTab(p, access.isAdmin);
    return (
      <PlaceLink key={p.id} to={hrefOf(to)} onGo={() => { after?.(); go(to); }} current={page?.id === p.id} testId={`${kind}-${p.id}`}>
        <p.icon size={kind === 'bar' ? 22 : 20} strokeWidth={1.9} aria-hidden />
        <span>{p.label}</span>
        {p.id === 'settings' && dot}
      </PlaceLink>
    );
  };
  const companyLinks = (kind: 'company' | 'more', after?: () => void): JSX.Element[] => COMPANY_LINKS.map((l) => (
    <PlaceLink key={l.id} to={l.to} current={companyId === l.id} testId={`${kind}-${l.id}`}
      onGo={() => {
        after?.();
        if (l.id === 'offers') go('offers');
        else if (!onHub || allowEngageLeave('offers')) void navigate(l.to);
      }}>
      <l.icon size={20} strokeWidth={1.9} aria-hidden /><span>{l.label}</span>
    </PlaceLink>
  ));

  const wide = isEmailStudio || !page;
  return (
    <InFrameProvider value>
      <div className="lw" data-testid="engage-frame">
        <nav className="lw-menu" aria-label="Main">
          <PlaceLink to={hrefOf('lucy')} onGo={() => go('lucy')} className="lw-logo"><BrandMark size={28} />Messign</PlaceLink>
          {MAIN_PAGES.map((p) => item(p, 'menu'))}
          {hasCompanyPages && (
            <Company open={!page}>{companyLinks('company')}</Company>
          )}
          <span className="lw-space" />
          {item(SETTINGS, 'menu')}
          <PlaceLink to={hrefOf('account')} onGo={() => go('account')} className="lw-me" testId="menu-me">
            <span className="lw-avatar" aria-hidden>{(user?.name || user?.email || '?').trim().charAt(0).toUpperCase()}</span>
            <span className="lw-me-text"><b>{user?.name || user?.email}</b><small>{access.isAdmin ? 'Admin' : 'Member'}</small></span>
          </PlaceLink>
        </nav>

        <main ref={mainRef} id="main-content" className={wide ? 'lw-main lw-wide' : 'lw-main'} tabIndex={-1}>
          <ErrorBoundary resetKey={`${pathname}-${tab}`}>
            {isEmailStudio ? emailStudio : !page ? lucy : (
              tab === 'lucy' ? <HomePage isAdmin={access.isAdmin} held={held} attention={attention.length} go={go} show={workspace.show} />
                : <Place page={page} tab={tab} access={access} go={go} workspace={workspace} />
            )}
          </ErrorBoundary>
        </main>

        <PhoneBar moreCurrent={!page || PHONE_MORE.some((p) => p.id === page.id)} dot={dot}
          more={(close) => <>{PHONE_MORE.map((p) => item(p, 'more', close))}{hasCompanyPages && companyLinks('more', close)}</>}>
          {PHONE_PAGES.map((p) => item(p, 'bar'))}
        </PhoneBar>

        <EngagePanels workspace={workspace} />
      </div>
    </InFrameProvider>
  );
}

/** One place: its title, the switch between its parts, and the part that is open. */
function Place({ page, tab, access, go, workspace }: {
  page: PlacePage; tab: Tab; access: EngageAccess; go: (tab: Tab) => void; workspace: ReturnType<typeof useEngageWorkspace>;
}): JSX.Element {
  const { id } = page;
  const view = page.views.find((v) => v.tab === tab)!;
  const views = viewsFor(page, access.isAdmin);
  /** The list of customers that was just sent, so the Customers page can say how it went. */
  const [sentList, setSentList] = useState<string | null>(null);
  useEffect(() => { if (tab !== 'customers') setSentList(null); }, [tab]);
  const allowed = access.isAdmin || !view.adminOnly;
  const people = usePeopleCounts(tab === 'customers');
  const [adding, setAdding] = useState(false);
  const groups = useGroups(tab === 'segments');
  const [making, setMaking] = useState(false);
  const canMake = tab === 'segments' && access.isAdmin && groups.data?.hasOrders === true;
  /** While there is nobody yet, the page itself says how to begin. */
  const canAdd = tab === 'customers' && access.isAdmin && !people.isPending && people.data?.all !== 0;
  // On a phone the switch is wider than the screen: the open part is always in sight.
  const switchRef = useRef<HTMLElement>(null);
  useEffect(() => { switchRef.current?.querySelector('[aria-current]')?.scrollIntoView?.({ inline: 'center', block: 'nearest' }); }, [tab]);
  const adminOnly = <Notice testId="admin-only">Only an admin of your shop can see and change this. Ask your admin if you need something from here.</Notice>;
  const { behind } = view;
  if (behind) {
    return (
      <>
        <PlaceLink to={hrefOf(behind)} onGo={() => go(behind)} className="lw-back"><ArrowLeft size={18} aria-hidden />{page.label}</PlaceLink>
        {tab === 'customers-add' && allowed ? <AddCustomersPage onAdded={(list) => { setSentList(list); go('customers'); }} /> : (
          <>
            <PageHead title={view.label} text={view.text} />
            {allowed ? <div className="lw-old"><EngageSectionBody workspace={workspace} /></div> : adminOnly}
          </>
        )}
      </>
    );
  }
  return (
    <>
      <PageHead title={page.label} text={page.text} action={canAdd ? <LwButton onClick={() => setAdding(true)} testId="new-customer"><Plus size={19} aria-hidden />Add people</LwButton>
        : canMake && <LwButton onClick={() => setMaking(true)} testId="make-group"><Plus size={19} aria-hidden />Make a group</LwButton>} />
      {views.length > 1 && (
        <nav ref={switchRef} className="lw-views" aria-label={`${page.label}: parts`}>
          {views.map((v) => (
            <PlaceLink key={v.tab} to={hrefOf(v.tab)} onGo={() => go(v.tab)} current={v.tab === tab} testId={`view-${v.tab}`}>{v.label}</PlaceLink>
          ))}
        </nav>
      )}
      {(tab === 'campaigns' || tab === 'journeys') && <HoldNotice isAdmin={access.isAdmin} go={go} quiet />}
      {!allowed ? adminOnly
        : tab === 'brand' ? <BrandPage onSetUp={() => go('site-setup')} />
          : tab === 'settings' || tab === 'account' ? <SettingsPage isAdmin={access.isAdmin} go={go} />
            : tab === 'customers' ? <PeoplePage isAdmin={access.isAdmin} counts={people} adding={adding} setAdding={setAdding} sentList={sentList} go={go} />
              : tab === 'segments' ? (
                <GroupsPage isAdmin={access.isAdmin} groups={groups} making={making} setMaking={setMaking} onAddPeople={() => go('customers-add')}
                  onWrite={(segmentId) => workspace.show('campaigns', { kind: 'campaign-new', segmentId })} />
              ) : <div className="lw-old"><EngageSectionBody workspace={workspace} /></div>}
      {id === 'results' && (
        <p className="lw-foot">
          The results of an email or an automatic message are on its own page.{' '}
          <PlaceLink to={hrefOf('campaigns')} onGo={() => go('campaigns')} className="lw-link">Open Campaigns</PlaceLink>
        </p>
      )}
    </>
  );
}

function Dot({ critical }: { critical: boolean }): JSX.Element {
  return <span className={critical ? 'lw-dot lw-dot-red' : 'lw-dot'} role="img" aria-label="needs attention" data-testid="settings-attention-dot" />;
}

/** The Company-OS links of Messign's own workspace: closed until needed, open while one of them is on the screen. */
function Company({ open, children }: { open: boolean; children: ReactNode }): JSX.Element {
  const [shown, setShown] = useState(open);
  const id = useId();
  useEffect(() => { if (open) setShown(true); }, [open]);
  return (
    <>
      <button type="button" className="lw-more-toggle" aria-expanded={shown} aria-controls={id} onClick={() => setShown((s) => !s)} data-testid="menu-more">
        <MoreHorizontal size={20} strokeWidth={1.9} aria-hidden /><span>More</span>
      </button>
      <div id={id} className="lw-company" hidden={!shown}>{children}</div>
    </>
  );
}

function PhoneBar({ children, more, moreCurrent, dot }: {
  children: ReactNode; more: (close: () => void) => ReactNode; moreCurrent: boolean; dot: ReactNode;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    const onDown = (e: PointerEvent): void => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [open]);
  return (
    <nav ref={box} className="lw-bar" aria-label="Main">
      {children}
      <button ref={toggle} type="button" aria-expanded={open} aria-controls={id} className={moreCurrent ? 'lw-on' : undefined} onClick={() => setOpen((o) => !o)} data-testid="bar-more">
        <MoreHorizontal size={22} strokeWidth={1.9} aria-hidden /><span>More</span>
        {!open && dot}
      </button>
      <div id={id} className="lw-sheet" hidden={!open}>{more(() => setOpen(false))}</div>
    </nav>
  );
}
