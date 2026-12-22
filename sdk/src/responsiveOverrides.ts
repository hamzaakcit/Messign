/**
 * Responsive property override resolver (Phase 8D.5A) — the production-rendering twin of
 * `client/src/engage/popupEditor/responsiveOverrides.ts`. Same desktop-first cascade, same five-field
 * vocabulary, same reasoning for why `hidden`/`fontSize`/`widthPercent` have no base-prop fallback (see
 * the editor copy's own header comment for the full explanation) — kept in sync by hand across the
 * editor and the SDK, the same convention `popupSchema.ts`'s caps already use between this package and
 * the server. Both copies must resolve a given `(props, responsive, breakpoint)` triple identically, or a
 * marketer's editor preview and a real visitor's rendered page can disagree.
 */

export type Breakpoint = 'desktop' | 'tablet' | 'mobile';

export interface StyleOverrides {
  hidden?: boolean;
  align?: 'left' | 'center' | 'right';
  fontSize?: number;
  padding?: number;
  widthPercent?: number;
}

export interface ResponsiveOverrides {
  tablet?: StyleOverrides;
  mobile?: StyleOverrides;
}

function resolveDesktopBaseline(baseProps: Record<string, unknown>): StyleOverrides {
  const align = baseProps.align;
  const padding = baseProps.padding;
  return {
    hidden: false,
    align: align === 'left' || align === 'center' || align === 'right' ? align : undefined,
    fontSize: undefined,
    padding: typeof padding === 'number' ? padding : undefined,
    widthPercent: undefined,
  };
}

/** Resolves the effective `StyleOverrides` for one node at one breakpoint — see the editor copy's header
 * comment for the full cascade rationale. Never mutates `baseProps`/`responsive`. */
export function resolveResponsiveProps(
  baseProps: Record<string, unknown>,
  responsive: ResponsiveOverrides | undefined,
  breakpoint: Breakpoint,
): StyleOverrides {
  const desktop = resolveDesktopBaseline(baseProps);
  if (breakpoint === 'desktop') return desktop;
  const tablet: StyleOverrides = { ...desktop, ...(responsive?.tablet ?? {}) };
  if (breakpoint === 'tablet') return tablet;
  return { ...tablet, ...(responsive?.mobile ?? {}) };
}
