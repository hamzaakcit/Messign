import { useId } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCatalog, useLocale } from './LocaleContext';
import { type LocaleEntry } from './locales';
import { usePublicSiteConfig } from './config';
import { localizedPath, splitLocalePath } from './paths';
import { browserStorage, selectableLocales, writeSavedLocale } from './preference';

/**
 * Language choice for the public site. It is a native <select>, so it needs no focus management and cannot trap focus in
 * the desktop header or in the mobile dialog. Each option is labelled with its native name.
 *
 * It renders nothing unless at least two locales are published: a one-item list would look like a choice that does not
 * exist. Choosing a language opens the same page in that locale and remembers the choice.
 */
export function LanguageSelector({ registry: override }: { registry?: readonly LocaleEntry[] }): JSX.Element | null {
  const registry = override ?? usePublicSiteConfig().registry;
  const current = useLocale();
  const catalog = useCatalog();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const id = useId();
  const options = selectableLocales(registry);

  if (options.length < 2) return null;

  const rest = splitLocalePath(pathname, registry).rest;
  return (
    <div className="ms-language">
      <label htmlFor={id} className="ms-language__label">
        {catalog.localeUi.selector.label}
      </label>
      <select
        id={id}
        className="ms-language__select"
        value={current.id}
        onChange={(event) => {
          const next = options.find((entry) => entry.id === event.target.value);
          if (!next) return;
          writeSavedLocale(browserStorage(), next.id, registry);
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
