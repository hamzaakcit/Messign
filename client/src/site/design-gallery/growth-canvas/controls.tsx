import { useContext, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../i18n/LocaleContext';
import { LinkResolverContext } from '../../navigation/linkResolver';
import type { PublicRouteId } from '../../release/registry';

export function Tabs<T extends string>({
  items, selected, onSelect, label, prefix, children,
}: {
  items: readonly T[]; selected: T; onSelect: (id: T) => void; label: string; prefix: string;
  children: (id: T) => ReactNode;
}) {
  return <div className="gc-tabs" role="tablist" aria-label={label}>
    {items.map((item, index) => <button
      key={item} id={`${prefix}-${item}`} type="button" role="tab"
      aria-selected={item === selected} aria-controls={`${prefix}-panel`} tabIndex={item === selected ? 0 : -1}
      onClick={() => onSelect(item)}
      onKeyDown={(event) => {
        const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        const next = event.key === 'Home' ? items[0] : event.key === 'End' ? items[items.length - 1]
          : delta ? items[(index + delta + items.length) % items.length] : undefined;
        if (!next) return;
        event.preventDefault();
        onSelect(next);
        document.getElementById(`${prefix}-${next}`)?.focus();
      }}
    >{children(item)}</button>)}
  </div>;
}

export function SectionLink({ route, children }: { route: PublicRouteId; children: ReactNode }) {
  const locale = useLocale();
  const destination = useContext(LinkResolverContext)(route, locale);
  // A destination that is only an anchor on this homepage has no separate page to open, so the section offers no link to itself.
  if (!destination || /^\/[^/]+\/#/.test(destination)) return null;
  return <Link className="gc-link" to={destination}>{children}<ArrowRight size={17} aria-hidden /></Link>;
}
