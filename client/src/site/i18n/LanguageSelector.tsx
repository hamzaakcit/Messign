import { useId } from 'react';
import { Globe2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useCatalog, useLocale } from './LocaleContext';
import { type LocaleEntry } from './locales';
import { usePublicSiteConfig } from './config';
import { localizedPath, splitLocalePath } from './paths';
import { browserStorage, selectableLocales, writeSavedLocale } from './preference';
import { RELEASE_ENABLED, RELEASE_LOCALES, releaseEquivalent } from '../release/request';

/**
 * The page a language choice opened, by pathname. When that page is shown, its focus is set by the site shell: the selector
 * can be replaced while the new language loads, so focus would otherwise be lost to the page body.
 */
let pendingFocusPathname: string | null = null;

export function requestContentFocusAt(pathname: string): void {
  pendingFocusPathname = pathname;
}

/**
 * True once, when the page now shown is the one a language choice opened. Every page change clears the request, so one that
 * never rendered (a failed catalog, or a back or forward step) cannot move focus later.
 */
export function takeContentFocusRequest(pathname: string): boolean {
  const requested = pendingFocusPathname === pathname;
  pendingFocusPathname = null;
  return requested;
}

/**
 * Language choice for the public site. It is a native <select>, so it needs no focus management and cannot trap focus in
 * the desktop header or in the mobile dialog. Each option is labelled with its native name.
 *
 * It renders nothing unless at least two locales are published: a one-item list would look like a choice that does not
 * exist. Choosing a language opens the same page in that locale and remembers the choice.
 *
 * `current` and `label` are given when the selector is shown outside a locale's provider, while that locale's catalog is
 * still loading. Then the label comes from the status copy, and the selected option is the page's own locale.
 */
export function LanguageSelector({
  registry: override,
  current: currentOverride,
  label,
  compact = false,
  shortLabels = false,
}: {
  registry?: readonly LocaleEntry[];
  current?: LocaleEntry;
  label?: string;
  compact?: boolean;
  shortLabels?: boolean;
}): JSX.Element | null {
  const config = usePublicSiteConfig();
  const registry = override ?? (RELEASE_ENABLED ? RELEASE_LOCALES : config.registry);
  const providedLocale = useLocale();
  const catalog = useCatalog();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const id = useId();
  const options = selectableLocales(registry);
  const current = currentOverride ?? providedLocale;

  if (options.length < 2) return null;

  if (RELEASE_ENABLED) {
    return (
      <nav aria-label={label ?? catalog.localeUi.selector.label} className={`ms-language gap-2${compact ? ' ms-language--compact' : ''}`}>
        {compact && !shortLabels && <Globe2 className="ms-language__icon" size={19} aria-hidden />}
        {options.map((entry) => {
          const target = releaseEquivalent(`${pathname}${search}${hash}`, entry);
          return <Link key={entry.id} to={target} lang={entry.tag} dir={entry.dir}
            aria-label={shortLabels ? entry.nativeName : undefined}
            aria-current={current.id === entry.id ? 'page' : undefined}
            className={current.id === entry.id ? 'font-semibold underline underline-offset-4' : 'hover:underline'}
            onClick={() => {
              writeSavedLocale(browserStorage(), entry.id, registry);
              requestContentFocusAt(target.split(/[?#]/)[0]!);
            }}>{shortLabels ? entry.segment.toUpperCase() : entry.nativeName}</Link>;
        })}
      </nav>
    );
  }

  const rest = splitLocalePath(pathname, registry).rest;
  return (
    <div className={`ms-language${compact ? ' ms-language--compact' : ''}`}>
      <label htmlFor={id} className={compact ? 'sr-only' : 'ms-language__label'}>
        {label ?? catalog.localeUi.selector.label}
      </label>
      {compact && <Globe2 className="ms-language__icon" size={19} aria-hidden />}
      <select
        id={id}
        className="ms-language__select"
        value={current.id}
        onChange={(event) => {
          const next = options.find((entry) => entry.id === event.target.value);
          if (!next) return;
          writeSavedLocale(browserStorage(), next.id, registry);
          const target = localizedPath(`${rest}${search}${hash}`, next);
          requestContentFocusAt(target.split(/[?#]/)[0] ?? target);
          navigate(target);
        }}
      >
        {options.map((entry) => (
          <option key={entry.id} value={entry.id} lang={entry.tag}>
            {entry.nativeName}
          </option>
        ))}
      </select>
    </div>
  );
}
