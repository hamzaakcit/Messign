/**
 * Responsive property override resolver (Phase 8D.5A). Implements the desktop-first cascade the schema
 * already encodes (`docs/architecture/phase-8d5-responsive-and-multistep-architecture.md` §3.1):
 * `responsive: { tablet?: StyleOverrides, mobile?: StyleOverrides }` on every node
 * (`server/src/engage/website/popupSchema.ts`'s `styleOverrides`/`responsive`). Desktop is never a
 * `responsive` override itself — it is whatever each individual field's own base-prop or implicit
 * default already is (see `resolveDesktopBaseline` below); tablet and mobile only ever carry the fields
 * that actually differ from what they'd otherwise inherit.
 *
 * Mirrored by hand in `sdk/src/responsiveOverrides.ts` (same convention `popupSchema.ts`/
 * `structuralRules.ts`'s caps already use: one small table, kept in sync by hand across the editor and
 * the SDK, not a shared cross-package import — this codebase has no existing client→sdk dependency to
 * build on, confirmed before adding one). Both copies must resolve a given `(props, responsive,
 * breakpoint)` triple to the exact same `StyleOverrides`, or a marketer's editor preview and a real
 * visitor's rendered page can disagree — re-verify this file against its SDK twin whenever either
 * changes.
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

/**
 * Desktop's own resolved value for each of the five override fields. Two of the five (`align`,
 * `padding`) exist as real base props on some node types (`align` on `heading`/`text`; `padding` on
 * `container` — confirmed by rereading `popupSchema.ts`, not assumed) and are read from there when
 * present. The other three (`hidden`, `fontSize`, `widthPercent`) have **no base-prop equivalent on any
 * node type** — they are an override-only vocabulary layered on top of a node's own content props, not a
 * breakpoint override of an identically-named base field. Their desktop value is therefore always an
 * implicit default, never read off `props`: a node is never hidden by default, has no explicit font-size
 * override by default (the renderer's own natural size applies), and has no explicit width override by
 * default (the node's natural width applies). Getting this right matters: treating `fontSize`/
 * `widthPercent` as "read the base prop" would silently resolve to `undefined` either way (there's
 * nothing there to read), but documenting *why* avoids a future reader assuming a missing base prop is a
 * bug rather than this field's actual, intended desktop baseline.
 */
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

/**
 * Resolves the effective `StyleOverrides` for one node at one breakpoint, cascading desktop → tablet →
 * mobile per field (`docs/architecture/phase-8d5-responsive-and-multistep-architecture.md` §3.1): an
 * override object only ever carries the keys a marketer actually set (the schema's `.optional()` fields
 * are omitted, never explicitly `undefined`, so a plain object spread is safe here — overriding never
 * reintroduces a key the narrower breakpoint didn't set). The one caller-visible contract: pass the
 * node's own `props` (for `align`/`padding`'s real base-prop fallback) and its `responsive` field
 * untouched — this function never mutates either.
 */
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

/** True when `breakpoint`'s own override object (not the cascaded/resolved value) actually sets `field`
 * — the override-indicator question (§3.4: "inherited vs. explicitly set at this breakpoint"), which is
 * deliberately a different question from what `resolveResponsiveProps` answers. Always `false` at
 * `desktop`: desktop is the baseline every other breakpoint overrides, never an override itself. */
export function isFieldOverriddenAt(
  responsive: ResponsiveOverrides | undefined,
  breakpoint: Breakpoint,
  field: keyof StyleOverrides,
): boolean {
  if (breakpoint === 'desktop') return false;
  const overrides = breakpoint === 'tablet' ? responsive?.tablet : responsive?.mobile;
  return overrides !== undefined && field in overrides;
}
