import { useContext, useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import {
  ArrowRight, Braces, ChevronDown, Compass, Layers,
  Menu, Network, Orbit, Sparkles, UserRound, X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { LanguageSelector, requestContentFocusAt } from '../i18n/LanguageSelector';
import { useCatalog, useLocale } from '../i18n/LocaleContext';
import { SiteMark } from '../ui';
import { navigationCopy } from './messages';
import { MenuPreview } from './MenuPreview';
import { availableGroups, menuOverview, NAVIGATION_ORDER, type ItemId, type MenuId } from './registry';
import { LinkResolverContext } from './linkResolver';
import './navigation.css';

const MENU_ICON = {
  products: Layers, lucy: Sparkles, messaging: Orbit, solutions: Compass, resources: Braces, company: UserRound,
};
const FOCUSABLE = 'button:not([disabled]), a[href]';

export function NavigationHeader({ isAuthenticated, campaignImage }: { isAuthenticated: boolean; campaignImage?: string }) {
  const catalog = useCatalog();
  const locale = useLocale();
  const copy = navigationCopy(locale.id);
  const { key } = useLocation();
  const baseId = useId();
  const header = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const triggers = useRef<Partial<Record<MenuId, HTMLButtonElement | null>>>({});
  const [open, setOpen] = useState<MenuId | null>(null);
  const [selected, setSelected] = useState<ItemId | null>(null);
  const [mobile, setMobile] = useState(false);
  const [category, setCategory] = useState<MenuId | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const account = isAuthenticated ? '/dashboard' : '/login';
  const accountLabel = isAuthenticated ? catalog.chrome.workspace : catalog.chrome.login;
  const resolve = useContext(LinkResolverContext);
  const hrefFor = (route: 'home' | 'contact' | 'experience') => resolve(route, locale)!;

  function desktopMenu(menu: MenuId | null) {
    setOpen(menu);
    setSelected(null);
  }

  function closeDrawer() {
    dialog.current?.close();
    setMobile(false);
  }

  useEffect(() => {
    setOpen(null);
    setSelected(null);
    setMobile(false);
  }, [key]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      triggers.current[open]?.focus();
      setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  useEffect(() => {
    const element = dialog.current;
    if (!mobile || !element) return;
    element.showModal();
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const breakpoint = window.matchMedia('(min-width: 1160px)');
    const resize = () => {
      if (!breakpoint.matches) return;
      closeDrawer();
      triggers.current.products?.focus();
    };
    breakpoint.addEventListener('change', resize);
    return () => {
      element.close();
      document.body.style.overflow = previous;
      breakpoint.removeEventListener('change', resize);
    };
  }, [mobile]);

  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    requestContentFocusAt(event.currentTarget.pathname);
    desktopMenu(null);
    closeDrawer();
  }

  function linkGroup(menu: MenuId, entry: ReturnType<typeof availableGroups>[number], inDrawer: boolean) {
    const id = `${baseId}-${inDrawer ? 'mobile' : 'desktop'}-${menu}-${entry.id}`;
    return (
      <div key={entry.id} className="mn-group">
        {inDrawer ? (
          <h3><button className="mn-group__toggle" type="button" aria-expanded={group === entry.id} aria-controls={id}
            onClick={() => setGroup(group === entry.id ? null : entry.id)}>
            {copy.groups[entry.id]}<ChevronDown size={14} aria-hidden />
          </button></h3>
        ) : <h3 id={id}>{copy.groups[entry.id]}</h3>}
        <ul id={inDrawer ? id : undefined} aria-labelledby={inDrawer ? undefined : id} hidden={inDrawer && group !== entry.id}>
          {entry.items.map((item) => (
            <li key={item.id}>
              <Link to={item.href} onClick={follow} data-nav-entry={item.id}
                onFocus={inDrawer ? undefined : () => setSelected(item.id)}
                onPointerEnter={inDrawer ? undefined : () => setSelected(item.id)}>
                {copy.items[item.id]}<ArrowRight size={15} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <header ref={header} className="mn-header" onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(null);
    }}>
      <div className="mn-bar" data-navigation="sprint03">
        <Link className="mn-brand" to={hrefFor('home')} aria-label={catalog.chrome.homeLabel} onClick={follow}>
          <SiteMark size={30} /><span>{catalog.chrome.brand}</span>
        </Link>
        <nav className="mn-desktop" aria-label={catalog.chrome.primaryNav}>
          <ul>
            {NAVIGATION_ORDER.map((id) => {
              if (id === 'experience') return (
                <li key={id}><Link className="mn-trigger" to={hrefFor(id)} onClick={follow}>{copy.experience}</Link></li>
              );
              const expanded = open === id;
              const menu = copy.menus[id];
              const overview = menuOverview(id, locale, resolve);
              const panel = `${baseId}-${id}`;
              return (
                <li key={id}>
                  <button ref={(element) => { triggers.current[id] = element; }} type="button" className="mn-trigger"
                    aria-expanded={expanded} aria-controls={panel}
                    onClick={() => desktopMenu(expanded ? null : id)}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowDown') return;
                      event.preventDefault();
                      desktopMenu(id);
                      requestAnimationFrame(() => document.getElementById(panel)?.querySelector<HTMLElement>('a[href]')?.focus());
                    }}>
                    {menu.label}<ChevronDown size={13} aria-hidden />
                  </button>
                  <div id={panel} className="mn-panel" data-menu={id} hidden={!expanded}>
                    {expanded && <>
                      <div className="mn-panel__intro">
                        <h2>{menu.heading}</h2>
                        {overview && <Link className="mn-overview" to={overview} onClick={follow}
                          onFocus={() => setSelected(null)} onPointerEnter={() => setSelected(null)}>
                          {id !== 'company' && copy.menus[id].overview}<ArrowRight size={15} aria-hidden />
                        </Link>}
                      </div>
                      <div className="mn-panel__groups">{availableGroups(id, locale, resolve).map((entry) => linkGroup(id, entry, false))}</div>
                      {id !== 'company' && <MenuPreview menu={id} selected={selected} campaignImage={campaignImage} />}
                    </>}
                  </div>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mn-actions">
          <div className="mn-desktop-language"><LanguageSelector compact shortLabels /></div>
          <Link className="mn-login" to={account} onClick={follow}>{accountLabel}</Link>
          <Link className="mn-cta" to={hrefFor('contact')} aria-label={copy.accountAccess} onClick={follow}>
            {copy.getStarted}<ArrowRight size={16} aria-hidden />
          </Link>
          <button ref={mobileToggle} className="mn-toggle" type="button" aria-expanded={mobile} aria-controls={`${baseId}-drawer`}
            aria-label={catalog.chrome.openMenu} onClick={() => {
              desktopMenu(null);
              setCategory(null);
              setGroup(null);
              setMobile(true);
            }}><Menu size={21} aria-hidden /></button>
        </div>
      </div>
      <dialog id={`${baseId}-drawer`} ref={dialog} aria-label={catalog.chrome.mobileDialog} className="mn-drawer"
        onCancel={(event) => {
          event.preventDefault();
          closeDrawer();
          mobileToggle.current?.focus();
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX >= bounds.left && event.clientX <= bounds.right &&
              event.clientY >= bounds.top && event.clientY <= bounds.bottom) return;
          closeDrawer();
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.getClientRects().length);
          const last = items[items.length - 1];
          const wrap = event.shiftKey ? items[0] : last;
          if (document.activeElement !== wrap) return;
          event.preventDefault();
          (event.shiftKey ? last : items[0])?.focus();
        }}>
        {mobile && <>
          <div className="mn-drawer__top">
            <Link className="mn-brand" to={hrefFor('home')} aria-label={catalog.chrome.homeLabel} onClick={follow}>
              <SiteMark size={28} /><span>{catalog.chrome.brand}</span>
            </Link>
            <button ref={closeButton} className="mn-toggle" type="button" aria-label={catalog.chrome.closeMenu} onClick={closeDrawer}>
              <X size={21} aria-hidden />
            </button>
          </div>
          <nav className="mn-drawer__scroll" aria-label={catalog.chrome.primaryNav}>
            {NAVIGATION_ORDER.map((id) => {
              if (id === 'experience') return (
                <Link key={id} className="mn-category" to={hrefFor(id)} onClick={follow}>
                  <span><Network size={18} aria-hidden />{copy.experience}</span><ArrowRight size={16} aria-hidden />
                </Link>
              );
              const groups = availableGroups(id, locale, resolve);
              const menu = copy.menus[id];
              const overview = menuOverview(id, locale, resolve);
              const Icon = MENU_ICON[id];
              const panel = `${baseId}-drawer-${id}`;
              return (
                <div key={id}>
                  <h2><button className="mn-category" type="button" aria-expanded={category === id} aria-controls={panel} onClick={() => {
                    setCategory(category === id ? null : id);
                    setGroup(category === id ? null : groups[0]?.id ?? null);
                  }}>
                    <span><Icon size={18} aria-hidden />{menu.label}</span><ChevronDown size={16} aria-hidden />
                  </button></h2>
                  <div className="mn-category__body" id={panel} hidden={category !== id}>
                    {overview && <Link className="mn-overview" to={overview} onClick={follow}>
                      {id !== 'company' && copy.menus[id].overview}<ArrowRight size={14} aria-hidden />
                    </Link>}
                    {groups.map((entry) => linkGroup(id, entry, true))}
                  </div>
                </div>
              );
            })}
          </nav>
          <div className="mn-drawer__actions">
            <div onClick={(event) => { if ((event.target as HTMLElement).closest('a')) closeDrawer(); }}>
              <LanguageSelector />
            </div>
            <div className="mn-drawer__links">
              <Link className="mn-login" to={account} onClick={follow}>{accountLabel}</Link>
              <Link className="mn-cta" to={hrefFor('contact')} aria-label={copy.accountAccess} onClick={follow}>
                {copy.getStarted}<ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          </div>
        </>}
      </dialog>
    </header>
  );
}
