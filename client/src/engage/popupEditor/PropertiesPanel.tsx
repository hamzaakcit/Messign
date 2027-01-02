import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useEditor, type SerializedNodes } from '@craftjs/core';
import { Copy, Trash2 } from 'lucide-react';
import { LIBRARY_ITEMS } from './componentLibrary';
import {
  ColorPropertyField, DateTimePropertyField, ImagePropertyField, MultilinePropertyField, NumberPropertyField,
  PropertyGroup, SegmentedPropertyField, SelectPropertyField, TextPropertyField, TogglePropertyField,
} from './propertyControls';
import { ActionPropertyField } from './actionEditor';
import { FocusPropertyField, IconPropertyField, StarsPropertyField, VideoPropertyField } from './partControls';
import { PROPERTY_GROUP_LABELS, PROPERTY_REGISTRY, wordsKey, type PropertyFieldDef, type PropertyGroupName } from './propertyRegistry';
import { craftNodesToPopupDocument } from './craftSchema';
import { languageOf } from './FormatCanvas';
import { isRewritable, REWRITABLE, RewriteWithAi, type RewritableType } from './RewriteWithAi';
import { canDuplicateNode, deleteNode, duplicateNode } from './structuralActions';
import {
  isFieldOverriddenAt, resolveResponsiveProps, type Breakpoint, type ResponsiveOverrides, type StyleOverrides,
} from './responsiveOverrides';
import { asDrawn, responsiveFieldsFor, type Drawn } from './responsiveFields';

/**
 * Right sidebar (Phase 8D.3B/C/F). A registry-driven property editor for the component types
 * `propertyRegistry.ts` covers; every other type keeps the Phase 8D.2 summary view unchanged, so nothing
 * here claims a capability that isn't actually wired up (phase-8d3a-architecture-audit.md §4).
 *
 * Every write goes through Craft's own `actions.setProp` — the only mutation path into the live node tree
 * — which `craftSchema.ts` already round-trips unchanged into the canonical `PopupDesignDocument` on save
 * (no new persistence code needed here). A reset deletes the key rather than writing the default back in,
 * matching the "absent means default" convention the schema and the children-omission fix already use.
 *
 * Phase 8D.4D: the header also carries Duplicate/Delete for the selected component (root excluded — it's
 * neither duplicable nor deletable), via the same `structuralActions.ts` helpers `LayersPanel.tsx` and the
 * Cmd/Ctrl+D/Delete keyboard shortcuts use, so all three triggers share one behavior.
 *
 * Some fields write many times for one change: a colour while the picker is dragged (Phase 8D.4E), words and numbers while
 * they are typed (PX-19, C7). Those go through `setPropSteady`, so that one undo takes back the whole change. Its first
 * write opens a history entry of its own, and the next ones join that entry as long as it is still the last one, for the
 * same component and field, until the field is left (colours: until 300 ms pass). Craft's `history.throttle` alone goes by
 * time only, and would also join a change to whatever happened just before it.
 */
type SetProp = (cb: (p: Record<string, unknown>) => void) => void;
type SetPropSteady = (key: string, cb: (p: Record<string, unknown>) => void, pauseMs?: number) => void;

function readProp(props: Record<string, unknown>, field: PropertyFieldDef): unknown {
  return props[field.key] ?? field.defaultFor?.(props) ?? field.default;
}

function GenericField({
  field, props, setProp, setPropSteady, testIdBase, installationId,
}: {
  field: PropertyFieldDef; props: Record<string, unknown>; setProp: SetProp;
  setPropSteady: SetPropSteady; testIdBase: string; installationId: string;
}): JSX.Element {
  const value = readProp(props, field);
  // A required field (`optional: false`) is always present (every node is created with it already set —
  // see propertyRegistry.ts's file header) and must never offer Reset: deleting it would make the document
  // fail server validation on save, not revert to a renderer default that doesn't exist for this key.
  const hasOverride = field.optional && props[field.key] !== undefined;
  const onReset = hasOverride ? () => setProp((p) => { delete p[field.key]; }) : undefined;
  const testId = `${testIdBase}-${field.key}`;
  const typed = (v: string | number): void => setPropSteady(field.key, (p) => { p[field.key] = v; });
  const put = (v: unknown): void => setProp((p) => { if (v === undefined) delete p[field.key]; else p[field.key] = v; });

  switch (field.control.kind) {
    case 'text':
      return (
        <TextPropertyField
          label={field.label} value={String(value ?? '')} maxLength={field.control.maxLength} placeholder={field.control.placeholder}
          pattern={field.control.pattern} patternHint={field.control.patternHint} required={field.control.required}
          onCommit={typed} onReset={onReset} testId={testId}
        />
      );
    case 'multiline':
      return (
        <MultilinePropertyField
          label={field.label} value={String(value ?? '')} maxLength={field.control.maxLength} required={field.control.required}
          onCommit={typed} onReset={onReset} testId={testId}
        />
      );
    case 'number':
      return (
        <NumberPropertyField
          label={field.label} value={Number(value ?? 0)} min={field.control.min} max={field.control.max} step={field.control.step}
          onCommit={typed} onReset={onReset} testId={testId}
        />
      );
    case 'select': {
      const numeric = field.control.numeric === true;
      return (
        <SelectPropertyField
          label={field.label} value={String(value)} options={field.control.options}
          onCommit={(v) => setProp((p) => { if (v === '') delete p[field.key]; else p[field.key] = numeric ? Number(v) : v; })} onReset={onReset} testId={testId}
        />
      );
    }
    case 'segmented':
      return (
        <SegmentedPropertyField
          label={field.label} value={String(value)} options={field.control.options}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    case 'toggle':
      return (
        <div className="text-xs">
          <label className="flex items-center justify-between font-medium text-app-text">
            {field.label}
            <input
              type="checkbox" checked={Boolean(value)} data-testid={testId}
              onChange={(e) => setProp((p) => { p[field.key] = e.target.checked; })}
              className="h-4 w-4"
            />
          </label>
        </div>
      );
    case 'color':
      // Phase 8D.4E (architecture doc §7): the one continuous control in today's registry — a native
      // `<input type="color">` fires onChange on every tick while the browser's own picker is dragged, so
      // committing straight through `setProp` would turn one color pick into dozens of undo steps.
      return (
        <ColorPropertyField
          label={field.label} value={value as string | undefined}
          onCommit={(v) => setPropSteady(field.key, (p) => { p[field.key] = v; }, 300)} onReset={onReset} testId={testId}
        />
      );
    case 'url':
      return (
        <TextPropertyField
          label={field.label} value={String(value ?? '')}
          onCommit={typed} onReset={onReset} testId={testId}
        />
      );
    case 'image':
      return (
        <ImagePropertyField
          label={field.label} value={String(value ?? '')} installationId={installationId}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    case 'datetime':
      return (
        <DateTimePropertyField
          label={field.label} value={String(value ?? '')}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    case 'action':
      return (
        <ActionPropertyField
          label={field.label} value={value}
          onCommit={(action) => setProp((p) => { p[field.key] = action; })} testId={testId}
        />
      );
    case 'stars':
      return <StarsPropertyField label={field.label} value={value as number | undefined} testId={testId} onCommit={put} />;
    case 'icon':
      return <IconPropertyField label={field.label} value={String(value)} testId={testId} onCommit={put} />;
    case 'video':
      return <VideoPropertyField label={field.label} value={String(value ?? '')} installationId={installationId} testId={testId} onCommit={put} />;
    case 'focus':
      return (
        <FocusPropertyField
          label={field.label} src={String(props.src ?? '')} x={Number(props.focusX ?? 50)} y={Number(props.focusY ?? 50)} testId={testId}
          onCommit={(x, y) => setProp((p) => { p.focusX = x; p.focusY = y; })}
          onReset={props.focusX !== undefined || props.focusY !== undefined ? () => setProp((p) => { delete p.focusX; delete p.focusY; }) : undefined}
        />
      );
    default:
      return <></>;
  }
}

function RegistryFields({
  type, isRoot, inCarousel, props, setProp, setPropSteady, installationId,
}: {
  type: string; isRoot: boolean; inCarousel: boolean; props: Record<string, unknown>; setProp: SetProp;
  setPropSteady: SetPropSteady; installationId: string;
}): JSX.Element {
  const fields = PROPERTY_REGISTRY[type] ?? [];
  if (fields.length === 0) {
    return <p className="text-xs text-app-muted" data-testid="properties-fields-empty">This component has no editable properties.</p>;
  }
  const groups: PropertyGroupName[] = ['content', 'style', 'layout'];
  return (
    <div className="space-y-3" data-testid="properties-fields">
      {groups.map((group) => {
        // Progressive disclosure (spec §15): a field whose `visibleWhen` sibling doesn't currently match
        // is left out entirely, not shown disabled — e.g. `countdown.expiredMessage` only appears once
        // `expiredBehavior` is actually `show_message`. The sibling being checked is always a required
        // field (present on every node of this type), so reading it directly off `props` is exact.
        const groupFields = fields.filter((f) => f.group === group && (isRoot || !f.rootOnly) && !(inCarousel && f.notInCarousel) && (!f.visibleIf || f.visibleIf(props)) && (!f.visibleWhen || props[f.visibleWhen.key] === f.visibleWhen.equals));
        if (groupFields.length === 0) return null;
        return (
          <PropertyGroup key={group} title={PROPERTY_GROUP_LABELS[group]}>
            {groupFields.map((field) => (
              <div key={field.key} {...(field.key === wordsKey(type) ? { 'data-words': '' } : {})}>
                <GenericField
                  field={field} props={props} setProp={setProp} setPropSteady={setPropSteady}
                  testIdBase={`prop-${type}`} installationId={installationId}
                />
                {field.hint && <p className="mt-1 text-xs text-app-muted">{field.hint}</p>}
              </div>
            ))}
          </PropertyGroup>
        );
      })}
    </div>
  );
}

const ALIGN_OPTIONS = [
  { value: 'left' as const, label: 'Left' },
  { value: 'center' as const, label: 'Center' },
  { value: 'right' as const, label: 'Right' },
];

/**
 * Responsive-override inspector (Phase 8D.5C, architecture doc §3.4/§3.5). The breakpoint selector
 * is the view the design is shown in, so that a change is always in sight (PX-19, C5) — it is never written to
 * `selected.props`, so switching it never calls `actions.setProp` and therefore never dirties the
 * document (`documentEquality.ts`'s structural diff) or opens a Craft history entry; only an actual field
 * edit does either of those.
 *
 * Each field's displayed value is the *resolved* (cascaded) value from `resolveResponsiveProps` — what
 * will actually render at this breakpoint, inherited or not — so the control is never empty just because
 * nothing was overridden here. `isFieldOverriddenAt` answers the separate question of whether *this*
 * breakpoint, specifically, set the field (not an ancestor breakpoint), which is what decides whether the
 * reset button appears: resetting removes only this breakpoint's own override, never a wider one it was
 * inheriting from.
 */
function ResponsiveSection({
  type, inCarousel, baseProps, responsive, setProp, setPropSteady, breakpoint, onBreakpoint,
}: {
  type: string; inCarousel: boolean; baseProps: Record<string, unknown>; responsive: ResponsiveOverrides | undefined;
  setProp: SetProp; setPropSteady: SetPropSteady; breakpoint: Breakpoint; onBreakpoint: (b: Breakpoint) => void;
}): JSX.Element {
  // After every change, and not once: another view or another size of the text changes what it has by itself.
  const [drawn, setDrawn] = useState<Drawn>({});
  useLayoutEffect(() => {
    // By its mark, since Craft's own `dom` is the row in Layers while that panel is open.
    const now = asDrawn(document.querySelector<HTMLElement>('.ms-canvas [data-ms-selected]'));
    if (now.align !== drawn.align || now.fontSize !== drawn.fontSize || now.padding !== drawn.padding) setDrawn(now);
  });

  function setOverride(field: keyof StyleOverrides, value: StyleOverrides[keyof StyleOverrides]): void {
    if (breakpoint === 'desktop') return; // nothing to write; desktop is edited via the fields above
    const write = (p: Record<string, unknown>): void => {
      const current = (p.responsive as ResponsiveOverrides | undefined) ?? {};
      const atBreakpoint = { ...(current[breakpoint] ?? {}), [field]: value };
      p.responsive = { ...current, [breakpoint]: atBreakpoint };
    };
    if (typeof value === 'number') setPropSteady(`${breakpoint}-${field}`, write); else setProp(write);
  }
  function resetOverride(field: keyof StyleOverrides): void {
    if (breakpoint === 'desktop') return;
    setProp((p) => {
      const current = (p.responsive as ResponsiveOverrides | undefined) ?? {};
      const atBreakpoint = { ...(current[breakpoint] ?? {}) };
      delete atBreakpoint[field];
      const next = { ...current };
      if (Object.keys(atBreakpoint).length > 0) next[breakpoint] = atBreakpoint;
      else delete next[breakpoint];
      if (Object.keys(next).length > 0) p.responsive = next;
      else delete p.responsive;
    });
  }

  const resolved = resolveResponsiveProps(baseProps, responsive, breakpoint);
  const useful = responsiveFieldsFor(type, baseProps, inCarousel);
  /** One that was set before stays, or nobody could take it back. */
  const offers = (field: Exclude<keyof StyleOverrides, 'hidden'>): boolean => useful.includes(field) || isFieldOverriddenAt(responsive, breakpoint, field);

  return (
    <PropertyGroup title="Responsive">
      <div role="group" aria-label="Breakpoint" className="flex overflow-hidden rounded-md border border-app-border" data-testid="responsive-breakpoint">
        {(['desktop', 'tablet', 'mobile'] as const).map((bp) => (
          <button
            key={bp}
            type="button"
            aria-pressed={breakpoint === bp}
            onClick={() => onBreakpoint(bp)}
            data-testid={`responsive-breakpoint-${bp}`}
            className={`flex-1 px-2 py-1 text-xs capitalize focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-inset ${breakpoint === bp ? 'bg-primary-500/15 text-primary-600' : 'text-app-muted hover:bg-app-muted/10'}`}
          >
            {bp}
          </button>
        ))}
      </div>
      {breakpoint === 'desktop' ? (
        <p className="text-[11px] text-app-muted">Desktop is the base design — edit it with the fields above. Switch to Tablet or Mobile to override it for smaller screens. The design switches with you.</p>
      ) : (
        <div className="space-y-2" data-testid={`responsive-overrides-${breakpoint}`}>
          <p className="text-[11px] text-app-muted">
            Overrides here apply at {breakpoint} and narrower, unless a narrower breakpoint sets its own. Unset fields inherit from {breakpoint === 'mobile' ? 'Tablet, or Desktop if Tablet has no override' : 'Desktop'}.
          </p>
          <TogglePropertyField
            label="Hide at this breakpoint"
            value={resolved.hidden ?? false}
            onCommit={(v) => setOverride('hidden', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'hidden') ? () => resetOverride('hidden') : undefined}
            testId={`responsive-${breakpoint}-hidden`}
          />
          {offers('align') && <SegmentedPropertyField
            label="Alignment"
            value={resolved.align ?? drawn.align ?? 'left'}
            options={ALIGN_OPTIONS}
            onCommit={(v) => setOverride('align', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'align') ? () => resetOverride('align') : undefined}
            testId={`responsive-${breakpoint}-align`}
          />}
          {offers('fontSize') && <NumberPropertyField
            label="Font size (px)"
            value={resolved.fontSize ?? drawn.fontSize}
            min={8}
            max={96}
            onCommit={(v) => setOverride('fontSize', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'fontSize') ? () => resetOverride('fontSize') : undefined}
            testId={`responsive-${breakpoint}-fontSize`}
          />}
          {offers('padding') && <NumberPropertyField
            label="Padding (px)"
            value={resolved.padding ?? drawn.padding}
            placeholder="Automatic"
            min={0}
            max={200}
            onCommit={(v) => setOverride('padding', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'padding') ? () => resetOverride('padding') : undefined}
            testId={`responsive-${breakpoint}-padding`}
          />}
          {offers('widthPercent') && <NumberPropertyField
            label="Width (%)"
            value={resolved.widthPercent}
            placeholder="Automatic"
            min={1}
            max={100}
            onCommit={(v) => setOverride('widthPercent', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'widthPercent') ? () => resetOverride('widthPercent') : undefined}
            testId={`responsive-${breakpoint}-widthPercent`}
          />}
        </div>
      )}
    </PropertyGroup>
  );
}

/**
 * The fields save when they lose focus, but a press on something draggable (a layer, a component on the canvas) leaves
 * the focus where it is in Chrome. The click then selects the other component, and what was typed is gone. So the field
 * is left here first: in the capture phase, before Craft and the layers panel handle the press.
 */
function useCommitBeforeLeaving(): void {
  useEffect(() => {
    const leaveField = (e: MouseEvent): void => {
      const field = document.activeElement;
      const panel = field?.closest('[data-testid="properties-panel"]');
      if (panel && !panel.contains(e.target as Node | null)) (field as HTMLElement).blur();
    };
    document.addEventListener('mousedown', leaveField, true);
    return () => document.removeEventListener('mousedown', leaveField, true);
  }, []);
}

/** What the pop-up says besides one component, so that new words for it fit and repeat nothing. */
function otherWords(nodes: SerializedNodes, except: string): string {
  return Object.entries(nodes)
    .filter(([id]) => id !== except)
    .flatMap(([, node]) => [node.props.text, node.props.label, node.props.successMessage])
    .filter((words): words is string => typeof words === 'string' && words.trim() !== '')
    .join('\n');
}

export function PropertiesPanel({ installationId, viewport, onViewport }: {
  installationId: string;
  /** The view of the design. Without one, the panel keeps its own. */
  viewport?: Breakpoint; onViewport?: (v: Breakpoint) => void;
}): JSX.Element {
  const [ownView, setOwnView] = useState<Breakpoint>('desktop');
  const view = viewport ?? ownView;
  useCommitBeforeLeaving();
  /** The change in progress, and the history entry it is in. */
  const lastWrite = useRef<{ nodeId: string; key: string; entry: number; at: number } | null>(null);
  const { selected, actions, query, store } = useEditor((state) => {
    const [id] = Array.from(state.events.selected);
    if (!id || !state.nodes[id]) return { selected: null };
    const node = state.nodes[id];
    return {
      selected: {
        id,
        displayName: node.data.displayName,
        type: (node.data.custom as { msType?: string } | undefined)?.msType ?? String(node.data.displayName),
        isCanvas: node.data.isCanvas,
        childCount: node.data.nodes?.length ?? 0,
        props: node.data.props as Record<string, unknown>,
        inCarousel: (state.nodes[node.data.parent ?? '']?.data.custom as { msType?: string } | undefined)?.msType === 'carousel',
      },
    };
  });

  if (!selected) {
    return (
      <div data-testid="properties-panel-empty" className="p-4 text-sm text-app-muted">
        Select a component on the canvas to see its details.
      </div>
    );
  }

  const meta = LIBRARY_ITEMS.find((i) => i.type === selected.type);
  const hasRegistryEntry = selected.type in PROPERTY_REGISTRY;
  const setProp = (cb: (p: Record<string, unknown>) => void): void => actions.setProp(selected.id, cb);
  const setPropSteady: SetPropSteady = (key, cb, pauseMs = Infinity) => {
    // Each entry has its own time of birth, which it keeps while it grows.
    const entry = (): number => store.history.timeline[store.history.pointer]?.timestamp ?? 0;
    const last = lastWrite.current;
    const before = entry();
    const goesOn = last !== null && last.nodeId === selected.id && last.key === key && last.entry === before && Date.now() - last.at < pauseMs;
    if (goesOn) actions.history.throttle(Infinity).setProp(selected.id, cb); else actions.setProp(selected.id, cb);
    lastWrite.current = { nodeId: selected.id, key, entry: entry(), at: Date.now() };
  };
  const isRoot = selected.id === 'ROOT';
  const canDuplicate = !isRoot && canDuplicateNode(query.node, selected.id);

  return (
    <div data-testid="properties-panel" className="space-y-3 p-4" onBlur={() => { lastWrite.current = null; }}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">Component</p>
          <p className="text-sm font-medium text-app-text" data-testid="properties-name">{selected.displayName}</p>
        </div>
        {!isRoot && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={!canDuplicate}
              onClick={() => duplicateNode(actions, query, selected.id)}
              aria-label="Duplicate component"
              title="Duplicate"
              className="rounded p-1 hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:pointer-events-none disabled:opacity-30"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteNode(actions, query, selected.id)}
              aria-label="Delete component"
              title="Delete"
              className="rounded p-1 hover:bg-danger/10 hover:text-danger focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">Type</p>
        <p className="text-sm text-app-text" data-testid="properties-type">{meta?.label ?? selected.type}</p>
      </div>
      {selected.isCanvas && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">Contains</p>
          <p className="text-sm text-app-text">{selected.childCount} component{selected.childCount === 1 ? '' : 's'}</p>
        </div>
      )}

      {view !== 'desktop' && !isRoot && hasRegistryEntry && (
        <p className="text-[11px] text-app-muted" data-testid="every-screen-note">These settings count on every screen. Those for {view} only are under Responsive, below.</p>
      )}
      {hasRegistryEntry ? (
        <RegistryFields
          key={`fields-${selected.id}`} // what is half typed for one component must not turn up in the next one
          type={selected.type} isRoot={isRoot} inCarousel={selected.inCarousel} props={selected.props} setProp={setProp} setPropSteady={setPropSteady}
          installationId={installationId}
        />
      ) : (
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">ID</p>
            <p className="font-mono text-xs text-app-muted" data-testid="properties-id">{selected.id}</p>
          </div>
          <p className="pt-2 text-xs text-app-muted">Full editing controls for this component arrive in a later update.</p>
        </>
      )}

      {isRewritable(selected.type) && (
        <RewriteWithAi
          key={selected.id} installationId={installationId} type={selected.type}
          words={String(selected.props[REWRITABLE[selected.type].key] ?? '')}
          around={() => otherWords(query.getSerializedNodes(), selected.id)}
          language={() => languageOf(craftNodesToPopupDocument(query.getSerializedNodes()))}
          onUse={(words) => { const { key } = REWRITABLE[selected.type as RewritableType]; setProp((p) => { p[key] = words; }); }}
        />
      )}

      {!isRoot && (
        <ResponsiveSection
          key={`responsive-${selected.id}`}
          type={selected.type} inCarousel={selected.inCarousel} setPropSteady={setPropSteady}
          breakpoint={view} onBreakpoint={(v) => { setOwnView(v); onViewport?.(v); }}
          baseProps={selected.props}
          responsive={selected.props.responsive as ResponsiveOverrides | undefined}
          setProp={setProp}
        />
      )}
    </div>
  );
}
