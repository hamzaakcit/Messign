import { absoluteUrl, alternateLinksFor } from './paths';
import type { LocaleEntry } from './locales';

/**
 * Document head for a public page: title, description, canonical, hreflang alternates and robots. The function applies the
 * values and returns a cleanup that restores what was there before, so client-side navigation leaves no stale metadata.
 *
 * Limits: this is client-side. A crawler that does not run scripts sees the static index.html head, not these values.
 * See docs/public-site/localization/README.md, "Metadata and hosting limits".
 */

export interface PageHead {
  readonly title: string;
  /** Written only when the page supplies one, so every public route carries its own description or none. */
  readonly description?: string;
  /** The canonical path, for example "/en/engage". Made absolute with the site origin. Omitted for noindex pages. */
  readonly canonicalPath?: string;
  readonly noindex?: boolean;
  /** Registry used for alternates. Defaults to the production registry. */
  readonly registry?: readonly LocaleEntry[];
}

interface Restore {
  (): void;
}

function setOrCreateMeta(doc: Document, name: string, content: string): Restore {
  let element = doc.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  const created = !element;
  const previous = element?.getAttribute('content') ?? null;
  if (!element) {
    element = doc.createElement('meta');
    element.setAttribute('name', name);
    doc.head.appendChild(element);
  }
  element.setAttribute('content', content);
  const target = element;
  return () => {
    if (created) target.remove();
    else if (previous !== null) target.setAttribute('content', previous);
    else target.removeAttribute('content');
  };
}

function setOrCreateCanonical(doc: Document, href: string): Restore {
  let element = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const created = !element;
  const previous = element?.getAttribute('href') ?? null;
  if (!element) {
    element = doc.createElement('link');
    element.setAttribute('rel', 'canonical');
    doc.head.appendChild(element);
  }
  element.setAttribute('href', href);
  const target = element;
  return () => {
    if (created) target.remove();
    else if (previous !== null) target.setAttribute('href', previous);
  };
}

export function applyPageHead(head: PageHead, doc: Document = document): Restore {
  const previousTitle = doc.title;
  doc.title = head.title;
  const restores: Restore[] = [() => {
    doc.title = previousTitle;
  }];

  if (head.description !== undefined) restores.push(setOrCreateMeta(doc, 'description', head.description));

  if (head.canonicalPath !== undefined) restores.push(setOrCreateCanonical(doc, absoluteUrl(head.canonicalPath)));

  if (head.noindex) {
    restores.push(setOrCreateMeta(doc, 'robots', 'noindex'));
  }

  const alternates = head.canonicalPath !== undefined ? alternateLinksFor(head.canonicalPath, head.registry) : [];
  const created: HTMLLinkElement[] = alternates.map((alternate) => {
    const link = doc.createElement('link');
    link.setAttribute('rel', 'alternate');
    link.setAttribute('hreflang', alternate.hreflang);
    link.setAttribute('href', alternate.href);
    link.setAttribute('data-site-managed', 'alternate');
    doc.head.appendChild(link);
    return link;
  });
  restores.push(() => {
    for (const link of created) link.remove();
  });

  return () => {
    for (const restore of restores.reverse()) restore();
  };
}
