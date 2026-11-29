import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SITE_MENUS, type SiteMenu } from './content';
import { SiteContainer, SiteMark } from './ui';

interface SiteNavProps {
  isAuthenticated: boolean;
}

type MenuId = SiteMenu['id'];

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Primary navigation. Desktop opens a panel from the header on hover, focus, or click.
 * Small screens use a full-height dialog with the same links.
 *
 * Keyboard and focus:
 * - Escape closes the open desktop panel or the mobile dialog and returns focus to the control that opened it.
 * - Moving focus out of the header closes the desktop panel.
 * - Opening the mobile dialog moves focus into it; Tab cycles inside it while it is open; closing it returns focus
 *   to the menu button.
 * - The body does not scroll behind the mobile dialog.
 */
export function SiteNav({ isAuthenticated }: SiteNavProps): JSX.Element {
  const [open, setOpen] = useState<MenuId | null>(null);
  const [mobile, setMobile] = useState(false);
  const panelId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const menuButtonRefs = useRef<Partial<Record<MenuId, HTMLButtonElement | null>>>({});
  const active = SITE_MENUS.find((menu) => menu.id === open) ?? null;

  // Escape closes whatever is open and returns focus to the control that owns it.
  useEffect(() => {
    if (!mobile && !open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (mobile) {
        setMobile(false);
      } else if (open) {
        menuButtonRefs.current[open]?.focus();
        setOpen(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobile, open]);

  // Lock the page behind the mobile dialog.
  useEffect(() => {
    document.body.style.overflow = mobile ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobile]);

  // Focus moves into the mobile dialog when it opens, and back to its toggle when it closes.
  const wasMobile = useRef(false);
  useEffect(() => {
    if (mobile) {
      const first = dialogRef.current?.querySelector<HTMLElement>('a[href], button');
      first?.focus();
    } else if (wasMobile.current) {
      mobileToggleRef.current?.focus();
    }
    wasMobile.current = mobile;
  }, [mobile]);

  const onDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <header
      className="sticky top-0 z-40 border-b border-[#101828]/10 bg-[#f3f5f8]/90 backdrop-blur-md"
      onMouseLeave={() => setOpen(null)}
    >
      <SiteContainer>
        <div className="flex h-16 items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 rounded-md text-[#101828]" aria-label="Messign home">
            <SiteMark size={32} />
            <span className="text-[16px] font-medium tracking-[-0.02em]">Messign</span>
          </Link>

          <nav
            className="hidden items-center gap-1 lg:flex"
            aria-label="Primary"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(null);
            }}
          >
            {SITE_MENUS.map((menu) => {
              const expanded = open === menu.id;
              return (
                <button
                  key={menu.id}
                  ref={(element) => {
                    menuButtonRefs.current[menu.id] = element;
                  }}
                  type="button"
                  className={cn(
                    'rounded-full px-3 py-2 text-[14px] text-[#3d4d63] transition-colors hover:bg-[#e7edf5] hover:text-[#101828]',
                    expanded && 'bg-[#e7edf5] text-[#101828]',
                  )}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onMouseEnter={() => setOpen(menu.id)}
                  onFocus={() => setOpen(menu.id)}
                  onClick={() => setOpen(expanded ? null : menu.id)}
                >
                  {menu.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Link to="/dashboard" className="hidden text-[14px] font-medium text-[#101828] lg:inline">
                Workspace
              </Link>
            ) : (
              <Link
                to="/login"
                data-testid="site-login"
                className="hidden rounded-full px-3 py-2 text-[14px] font-medium text-[#101828] hover:bg-[#e7edf5] lg:inline"
              >
                Login
              </Link>
            )}
            <Link
              to="/engage"
              className="rounded-full bg-[#101828] px-3.5 py-2 text-[14px] font-medium text-white hover:bg-[#1c283d] sm:px-4"
            >
              Explore Engage
            </Link>
            <button
              ref={mobileToggleRef}
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#101828]/10 lg:hidden"
              aria-expanded={mobile}
              aria-controls={mobile ? 'site-mobile-menu' : undefined}
              aria-label={mobile ? 'Close menu' : 'Open menu'}
              onClick={() => {
                setMobile((value) => !value);
                setOpen(null);
              }}
            >
              {mobile ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </button>
          </div>
        </div>
      </SiteContainer>

      {/* The wrapper always exists, so every menu button's aria-controls points at a real element. */}
      <div id={panelId}>
        {active ? (
          <div className="ms-menu hidden border-t border-[#101828]/10 bg-white lg:block">
          <SiteContainer className="py-8">
            <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#1a56db]">{active.label}</p>
            <ul className="mt-4 grid gap-1 sm:grid-cols-2">
              {active.links.map((link) => (
                <li key={`${active.id}-${link.href}`}>
                  <NavLink to={link.href} onClick={() => setOpen(null)} className="block rounded-xl px-3 py-2.5 hover:bg-[#f3f5f8]">
                    <span className="block text-[15px] font-medium text-[#101828]">{link.label}</span>
                    <span className="mt-1 block text-[13px] leading-5 text-[#3d4d63]">{link.detail}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </SiteContainer>
          </div>
        ) : null}
      </div>

      {mobile ? (
        <div
          id="site-mobile-menu"
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onKeyDown={onDialogKeyDown}
          className="fixed inset-x-0 bottom-0 top-16 z-30 overflow-y-auto bg-[#f3f5f8] lg:hidden"
        >
          <SiteContainer className="py-6">
            <div className="mb-6 flex flex-wrap gap-3">
              <Link
                to="/engage"
                onClick={() => setMobile(false)}
                className="rounded-full bg-[#101828] px-4 py-2 text-[14px] text-white"
              >
                Explore Engage
              </Link>
              {isAuthenticated ? (
                <Link to="/dashboard" onClick={() => setMobile(false)} className="rounded-full border border-[#101828]/15 px-4 py-2 text-[14px]">
                  Workspace
                </Link>
              ) : (
                <Link
                  to="/login"
                  data-testid="site-login-mobile"
                  onClick={() => setMobile(false)}
                  className="rounded-full border border-[#101828]/15 px-4 py-2 text-[14px]"
                >
                  Login
                </Link>
              )}
            </div>
            {SITE_MENUS.map((menu) => (
              <section key={menu.id} aria-labelledby={`mobile-${menu.id}`} className="border-t border-[#101828]/10 py-5">
                <h2 id={`mobile-${menu.id}`} className="text-[13px] font-medium uppercase tracking-[0.16em] text-[#1a56db]">
                  {menu.label}
                </h2>
                <ul className="mt-3 space-y-3">
                  {menu.links.map((link) => (
                    <li key={`${menu.id}-${link.href}`}>
                      <Link to={link.href} onClick={() => setMobile(false)} className="block">
                        <span className="text-[16px] text-[#101828]">{link.label}</span>
                        <span className="mt-1 block text-[13px] text-[#3d4d63]">{link.detail}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </SiteContainer>
        </div>
      ) : null}
    </header>
  );
}
