import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PilotPlaneSVG } from '@/components/dora/pilot/PilotPlaneSVG';
import { cn } from '@/lib/utils';
import { useSiteHref } from './i18n/hooks';
import { usePublicSiteConfig } from './i18n/config';
import { applyPageHead } from './i18n/head';
import { canonicalPathFor } from './i18n/paths';

export interface SiteMarkProps {
  size?: number;
}

/**
 * Company mark for the public site: Dora's paper plane, with the face left off.
 */
export function SiteMark({ size = 28 }: SiteMarkProps): JSX.Element {
  return (
    <span className="inline-flex shrink-0" aria-hidden>
      <PilotPlaneSVG size={size} showFace={false} />
    </span>
  );
}

/** Shared horizontal measure for the public site. */
export function SiteContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return <div className={cn('mx-auto w-full max-w-[1120px] px-5 sm:px-8', className)}>{children}</div>;
}

/**
 * Small label above a headline. The accent is darker on paper and lighter on the navy sections, so the label passes
 * 4.5:1 on either ground.
 */
export function Kicker({ children, tone = 'paper' }: { children: ReactNode; tone?: 'paper' | 'ink' }): JSX.Element {
  return (
    <p className={cn('text-[13px] font-medium uppercase tracking-[0.14em]', tone === 'ink' ? 'text-[#9db7ff]' : 'text-[#1a56db]')}>
      {children}
    </p>
  );
}

/** Page title block used on every page after the homepage. */
export function PageHeader({
  kicker,
  title,
  lede,
  tone = 'paper',
}: {
  kicker: string;
  title: string;
  lede: string;
  tone?: 'paper' | 'ink';
}): JSX.Element {
  const onInk = tone === 'ink';
  return (
    <header className="max-w-[40rem] pt-16 pb-12 sm:pt-20">
      <Kicker tone={tone}>{kicker}</Kicker>
      <h1
        className={cn(
          'mt-4 text-[clamp(2.1rem,4.4vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.035em]',
          onInk ? 'text-white' : 'text-[#101828]',
        )}
      >
        {title}
      </h1>
      <p className={cn('mt-5 text-[17px] leading-7', onInk ? 'text-[#c9d3e3]' : 'text-[#3d4d63]')}>{lede}</p>
    </header>
  );
}

/**
 * Filled action. `href` is a site path (for example "/engage"); the link is written in the current locale. The arrow is
 * flagged as directional, so right-to-left layouts mirror it, and nothing else is mirrored.
 */
export function PrimaryLink({ href, children }: { href: string; children: ReactNode }): JSX.Element {
  const hrefFor = useSiteHref();
  return (
    <Link
      to={hrefFor(href)}
      className="inline-flex items-center gap-2 rounded-full bg-[#1a56db] px-5 py-3 text-[15px] font-medium text-white transition-colors hover:bg-[#1648b8]"
    >
      {children}
      <ArrowRight className="ms-icon-directional h-4 w-4" aria-hidden />
    </Link>
  );
}

/** Text action on the paper background. See PrimaryLink for how the href and the arrow are handled. */
export function SecondaryLink({ href, children }: { href: string; children: ReactNode }): JSX.Element {
  const hrefFor = useSiteHref();
  return (
    <Link
      to={hrefFor(href)}
      className="inline-flex items-center gap-2 rounded-full px-4 py-3 text-[15px] font-medium text-[#101828] transition-colors hover:bg-[#e7edf5]"
    >
      {children}
      <ArrowRight className="ms-icon-directional h-4 w-4" aria-hidden />
    </Link>
  );
}

/**
 * Sets the document head while a public page is mounted and restores the previous head on unmount: title, description
 * (only when the page supplies one), canonical (the English form of the route), hreflang alternates (only when more than
 * one locale is published), and robots noindex when the page asks for it.
 */
export function useSiteMeta(title: string, description?: string, options: { noindex?: boolean } = {}): void {
  const { pathname } = useLocation();
  const noindex = options.noindex === true;
  const { registry } = usePublicSiteConfig();
  useEffect(
    () =>
      applyPageHead({
        title,
        description,
        // A noindex page names no canonical address: it is not a search result, so it has nothing to canonicalise to.
        canonicalPath: noindex ? undefined : canonicalPathFor(pathname, registry),
        noindex,
        registry,
      }),
    [title, description, pathname, noindex, registry],
  );
}

/** Title only, for pages that do not need a description. Kept for existing callers. */
export function useSiteTitle(title: string): void {
  useSiteMeta(title);
}
