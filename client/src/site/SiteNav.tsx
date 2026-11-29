import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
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
 * Primary navigation.
 *
 * Desktop: each trigger (Products, Developers, Company) opens its panel on hover, on focus, or on click. The panel is
 * rendered inside its own list item, directly after its trigger, so Tab from the trigger reaches the panel's first link,
 * and the links follow in order. The panel is positioned across the full header width, so the layout stays a mega menu.
 * Only one panel is open at a time.
 *
 * Small screens: a full-height dialog with the same links.
 *
 * Keyboard and focus:
 * - Escape closes the open desktop panel or the mobile dialog. Focus returns to the trigger that owns the panel, and the
 *   return does not reopen it.
 * - The focus boundary is the header. Moving focus between the header's controls (triggers, panel links, Login, Explore
 *   Engage, the mobile toggle) keeps the open panel open. Focus leaving the header closes it.
 * - Leaving the header with the pointer closes the open panel.
 * - Opening the mobile dialog moves focus into it; Tab cycles inside it while it is open; closing it returns focus to
 *   the menu toggle. The body does not scroll behind the dialog.
 */
export function SiteNav({ isAuthenticated }: SiteNavProps): JSX.Element {
  const [open, setOpen] = useState<MenuId | null>(null);
  const [mobile, setMobile] = useState(false);
  const baseId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const menuButtonRefs = useRef<Partial<Record<MenuId, HTMLButtonElement | null>>>({});
  /** True only while Escape hands focus back to a trigger, so that focus event does not reopen its panel. */
  const suppressOpenOnFocus = useRef(false);

  const panelIdFor = (menuId: MenuId): string => `${baseId}-menu-${menuId}`;

  const returnFocusTo = (menuId: MenuId): void => {
    suppressOpenOnFocus.current = true;
    try {
      menuButtonRefs.current[menuId]?.focus();
    } finally {
      suppressOpenOnFocus.current = false;
    }
  };

  // Escape closes whatever is open and returns focus to the control that owns it.
  useEffect(() => {
    if (!mobile && !open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (mobile) {
        setMobile(false);
      } else if (open) {
        returnFocusTo(open);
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

  /** The header is the focus boundary: focus that stays inside it keeps the open panel open. */
  const onHeaderBlur = (event: ReactFocusEvent<HTMLElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setOpen(null);
  };

  return (
    <header
      className="sticky top-0 z-40 border-b border-[#101828]/10 bg-[#f3f5f8]/90 backdrop-blur-md"
      onMouseLeave={() => setOpen(null)}
      onBlur={onHeaderBlur}
    >
      <SiteContainer>
        <div className="flex h-16 items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 rounded-md text-[#101828]" aria-label="Messign home">
            <SiteMark size={32} />
            <span className="text-[16px] font-medium tracking-[-0.02em]">Messign</span>
          </Link>

          <nav className="hidden lg:block" aria-label="Primary">
            <ul className="flex items-center gap-1">
              {SITE_MENUS.map((menu) => {
                const expanded = open === menu.id;
                const panelId = panelIdFor(menu.id);
                return (
                  <li key={menu.id}>
                    <button
                      ref={(element) => {
                        menuButtonRefs.current[menu.id] = element;
                      }}
                      type="button"
                      className={cn(
                        'rounded-full px-3 py-2 text-[14px] text-[#3d4d63] transition-colors hover:bg-[#e7edf5] hover:text-[#101828]',
                        expanded && 'bg-[#e7edf5] text-[#101828]',
                      )}
                      aria-expanded={expanded}
                      aria-controls={expanded ? panelId : undefined}
                      onMouseEnter={() => setOpen(menu.id)}
                      onFocus={() => {
                        if (!suppressOpenOnFocus.current) setOpen(menu.id);
                      }}
                      onClick={() => setOpen(menu.id)}
                    >
                      {menu.label}
                    </button>
                    {expanded ? (
                      <div
                        id={panelId}
                        className="ms-menu absolute inset-x-0 top-full border-t border-[#101828]/10 bg-white"
                      >
                        <SiteContainer className="py-8">
                          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#1a56db]">{menu.label}</p>
                          <ul className="mt-4 grid gap-1 sm:grid-cols-2">
                            {menu.links.map((link) => (
                              <li key={`${menu.id}-${link.href}`}>
                                <NavLink
                                  to={link.href}
                                  onClick={() => setOpen(null)}
                                  className="block rounded-xl px-3 py-2.5 hover:bg-[#f3f5f8]"
                                >
                                  <span className="block text-[15px] font-medium text-[#101828]">{link.label}</span>
                                  <span className="mt-1 block text-[13px] leading-5 text-[#3d4d63]">{link.detail}</span>
                                </NavLink>
                              </li>
                            ))}
                          </ul>
                        </SiteContainer>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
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
