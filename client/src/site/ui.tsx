import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PilotPlaneSVG } from '@/components/dora/pilot/PilotPlaneSVG';
import { cn } from '@/lib/utils';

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
    <p className={cn('text-[12px] font-medium uppercase tracking-[0.16em]', tone === 'ink' ? 'text-[#9db7ff]' : 'text-[#1a56db]')}>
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

/** Filled action. */
export function PrimaryLink({ href, children }: { href: string; children: ReactNode }): JSX.Element {
  return (
    <Link
      to={href}
      className="inline-flex items-center gap-2 rounded-full bg-[#1a56db] px-5 py-3 text-[15px] font-medium text-white transition-colors hover:bg-[#1648b8]"
    >
      {children}
      <ArrowRight className="h-4 w-4" aria-hidden />
    </Link>
  );
}

/** Text action on the paper background. */
export function SecondaryLink({ href, children }: { href: string; children: ReactNode }): JSX.Element {
  return (
    <Link
      to={href}
      className="inline-flex items-center gap-2 rounded-full px-4 py-3 text-[15px] font-medium text-[#101828] transition-colors hover:bg-[#e7edf5]"
    >
      {children}
      <ArrowRight className="h-4 w-4" aria-hidden />
    </Link>
  );
}

/**
 * Sets the document title and meta description while a public page is mounted, then restores the previous values.
 * A description is written only when the page supplies one, so every public route carries its own truthful text.
 */
export function useSiteMeta(title: string, description?: string): void {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;

    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const created = !meta;
    const previousDescription = meta?.getAttribute('content') ?? null;
    if (description !== undefined) {
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'description');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', description);
    }

    return () => {
      document.title = previousTitle;
      if (!meta) return;
      if (created) meta.remove();
      else if (previousDescription !== null) meta.setAttribute('content', previousDescription);
    };
  }, [title, description]);
}

/** Title only, for pages that do not need a description. Kept for existing callers. */
export function useSiteTitle(title: string): void {
  useSiteMeta(title);
}
