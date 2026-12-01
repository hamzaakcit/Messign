import { useId } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCatalog, useLocale } from './LocaleContext';
import { type LocaleEntry } from './locales';
import { usePublicSiteConfig } from './config';
import { localizedPath, splitLocalePath } from './paths';
import { browserStorage, selectableLocales, writeSavedLocale } from './preference';

/**
 * A choice the visitor made in the selector asks for the new page's content to take focus once it is shown. The selector's
 * own element can be replaced while the new language loads, so focus would otherwise be lost to the page body.
 */
let contentFocusRequested = false;

/** Returns true once after a language choice made in the selector. The site shell uses it to move focus to the content. */
export function consumeContentFocusRequest(): boolean {
  const requested = contentFocusRequested;
  contentFocusRequested = false;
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
}: {
  registry?: readonly LocaleEntry[];
  current?: LocaleEntry;
  label?: string;
}): JSX.Element | null {
  const registry = override ?? usePublicSiteConfig().registry;
  const providedLocale = useLocale();
  const catalog = useCatalog();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const id = useId();
  const options = selectableLocales(registry);
  const current = currentOverride ?? providedLocale;

  if (options.length < 2) return null;

  const rest = splitLocalePath(pathname, registry).rest;
  return (
    <div className="ms-language">
      <label htmlFor={id} className="ms-language__label">
        {label ?? catalog.localeUi.selector.label}
      </label>
      <select
        id={id}
        className="ms-language__select"
        value={current.id}
        onChange={(event) => {
          const next = options.find((entry) => entry.id === event.target.value);
          if (!next) return;
          writeSavedLocale(browserStorage(), next.id, registry);
          contentFocusRequested = true;
          navigate(localizedPath(`${rest}${search}${hash}`, next));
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
