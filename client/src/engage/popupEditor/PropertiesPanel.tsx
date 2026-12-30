import { useEffect, useRef, useState } from 'react';
import { useEditor, type SerializedNodes } from '@craftjs/core';
import { Copy, Trash2 } from 'lucide-react';
import { LIBRARY_ITEMS } from './componentLibrary';
import {
  ColorPropertyField, DateTimePropertyField, ImagePropertyField, MultilinePropertyField, NumberPropertyField,
  PropertyGroup, SegmentedPropertyField, SelectPropertyField, TextPropertyField, TogglePropertyField,
} from './propertyControls';
import { ActionPropertyField } from './actionEditor';
import { FocusPropertyField, IconPropertyField, StarsPropertyField, VideoPropertyField } from './partControls';
import { PROPERTY_GROUP_LABELS, PROPERTY_REGISTRY, type PropertyFieldDef, type PropertyGroupName } from './propertyRegistry';
import { craftNodesToPopupDocument } from './craftSchema';
import { languageOf } from './FormatCanvas';
import { isRewritable, REWRITABLE, RewriteWithAi, type RewritableType } from './RewriteWithAi';
import { canDuplicateNode, deleteNode, duplicateNode } from './structuralActions';
import {
  isFieldOverriddenAt, resolveResponsiveProps, type Breakpoint, type ResponsiveOverrides, type StyleOverrides,
} from './responsiveOverrides';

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
 * Phase 8D.4E: the color field is this registry's one continuous control, so its `onCommit` goes through
 * `setPropThrottled` (`actions.history.throttle(300)`) instead of the plain `setProp` every other field
 * uses — grouping a drag through the browser's native color picker into one undo step, per the
 * architecture doc §7.
 *
 * `setPropThrottled` only hands Craft's own `history.throttle(300)` the *continuation* of a drag already
 * in progress on this exact node+key — not the drag's first tick. Craft's `throttleAdd` merges onto
 * whatever history entry is currently on top purely by elapsed time, with no idea which action produced
 * it; calling `history.throttle(300).setProp(...)` for a color drag's first tick right after an unrelated
 * action (inserting the node, selecting it) would merge the color change into THAT action's own entry if
 * the two landed within 300ms of each other — one undo would then wrongly revert both as a single step.
 * The first tick of every drag goes through the plain, un-throttled `setProp` instead, which always opens
 * its own fresh entry; only a second tick on the very same field within 300ms of the first is allowed to
 * merge, matching the architecture doc's "one undo reverses one adjustment" intent exactly.
 */

function readProp(props: Record<string, unknown>, field: PropertyFieldDef): unknown {
  return props[field.key] ?? field.default;
}

function GenericField({
  field, props, setProp, setPropThrottled, testIdBase, installationId,
}: {
  field: PropertyFieldDef; props: Record<string, unknown>; setProp: (cb: (p: Record<string, unknown>) => void) => void;
  setPropThrottled: (key: string, value: unknown) => void; testIdBase: string; installationId: string;
}): JSX.Element {
  const value = readProp(props, field);
  // A required field (`optional: false`) is always present (every node is created with it already set —
  // see propertyRegistry.ts's file header) and must never offer Reset: deleting it would make the document
  // fail server validation on save, not revert to a renderer default that doesn't exist for this key.
  const hasOverride = field.optional && props[field.key] !== undefined;
  const onReset = hasOverride ? () => setProp((p) => { delete p[field.key]; }) : undefined;
  const testId = `${testIdBase}-${field.key}`;
  const put = (v: unknown): void => setProp((p) => { if (v === undefined) delete p[field.key]; else p[field.key] = v; });

  switch (field.control.kind) {
    case 'text':
      return (
        <TextPropertyField
          label={field.label} value={String(value ?? '')} maxLength={field.control.maxLength} placeholder={field.control.placeholder}
          pattern={field.control.pattern} patternHint={field.control.patternHint} required={field.control.required}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    case 'multiline':
      return (
        <MultilinePropertyField
          label={field.label} value={String(value ?? '')} maxLength={field.control.maxLength} required={field.control.required}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    case 'number':
      return (
        <NumberPropertyField
          label={field.label} value={Number(value ?? 0)} min={field.control.min} max={field.control.max} step={field.control.step}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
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
      // `actions.history.throttle(300)` groups everything within a 300ms window into one history entry —
      // Craft's own primitive for exactly this, not a debounce built here.
      return (
        <ColorPropertyField
          label={field.label} value={value as string | undefined}
          onCommit={(v) => setPropThrottled(field.key, v)} onReset={onReset} testId={testId}
        />
      );
    case 'url':
      return (
        <TextPropertyField
          label={field.label} value={String(value ?? '')}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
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
  type, isRoot, inCarousel, props, setProp, setPropThrottled, installationId,
}: {
  type: string; isRoot: boolean; inCarousel: boolean; props: Record<string, unknown>; setProp: (cb: (p: Record<string, unknown>) => void) => void;
  setPropThrottled: (key: string, value: unknown) => void; installationId: string;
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
              <div key={field.key}>
                <GenericField
                  field={field} props={props} setProp={setProp} setPropThrottled={setPropThrottled}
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
 * (`useState` below) is deliberately pure component-local view state — it is never written to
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
  baseProps, responsive, setProp,
}: {
  baseProps: Record<string, unknown>; responsive: ResponsiveOverrides | undefined;
  setProp: (cb: (p: Record<string, unknown>) => void) => void;
}): JSX.Element {
  const [breakpoint, setBreakpoint] = useState<Breakpoint>('desktop');

  function setOverride(field: keyof StyleOverrides, value: StyleOverrides[keyof StyleOverrides]): void {
    if (breakpoint === 'desktop') return; // nothing to write; desktop is edited via the fields above
    setProp((p) => {
      const current = (p.responsive as ResponsiveOverrides | undefined) ?? {};
      const atBreakpoint = { ...(current[breakpoint] ?? {}), [field]: value };
      p.responsive = { ...current, [breakpoint]: atBreakpoint };
    });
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

  return (
    <PropertyGroup title="Responsive">
      <div role="group" aria-label="Breakpoint" className="flex overflow-hidden rounded-md border border-app-border" data-testid="responsive-breakpoint">
        {(['desktop', 'tablet', 'mobile'] as const).map((bp) => (
          <button
            key={bp}
            type="button"
            aria-pressed={breakpoint === bp}
            onClick={() => setBreakpoint(bp)}
            data-testid={`responsive-breakpoint-${bp}`}
            className={`flex-1 px-2 py-1 text-xs capitalize focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-inset ${breakpoint === bp ? 'bg-primary-500/15 text-primary-600' : 'text-app-muted hover:bg-app-muted/10'}`}
          >
            {bp}
          </button>
        ))}
      </div>
      {breakpoint === 'desktop' ? (
        <p className="text-[11px] text-app-muted">Desktop is the base design — edit it with the fields above. Switch to Tablet or Mobile to override it for smaller screens.</p>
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
          <SegmentedPropertyField
            label="Alignment"
            value={resolved.align ?? 'left'}
            options={ALIGN_OPTIONS}
            onCommit={(v) => setOverride('align', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'align') ? () => resetOverride('align') : undefined}
            testId={`responsive-${breakpoint}-align`}
          />
          <NumberPropertyField
            label="Font size (px)"
            value={resolved.fontSize ?? 16}
            min={8}
            max={96}
            onCommit={(v) => setOverride('fontSize', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'fontSize') ? () => resetOverride('fontSize') : undefined}
            testId={`responsive-${breakpoint}-fontSize`}
          />
          <NumberPropertyField
            label="Padding (px)"
            value={resolved.padding ?? 0}
            min={0}
            max={200}
            onCommit={(v) => setOverride('padding', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'padding') ? () => resetOverride('padding') : undefined}
            testId={`responsive-${breakpoint}-padding`}
          />
          <NumberPropertyField
            label="Width (%)"
            value={resolved.widthPercent ?? 100}
            min={1}
            max={100}
            onCommit={(v) => setOverride('widthPercent', v)}
            onReset={isFieldOverriddenAt(responsive, breakpoint, 'widthPercent') ? () => resetOverride('widthPercent') : undefined}
            testId={`responsive-${breakpoint}-widthPercent`}
          />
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

export function PropertiesPanel({ installationId }: { installationId: string }): JSX.Element {
  useCommitBeforeLeaving();
  const lastThrottleCommitRef = useRef<{ nodeId: string; key: string; timestamp: number } | null>(null);
  const { selected, actions, query } = useEditor((state) => {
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
  const setPropThrottled = (key: string, value: unknown): void => {
    const now = Date.now();
    const last = lastThrottleCommitRef.current;
    const continuingSameDrag = last !== null && last.nodeId === selected.id && last.key === key && now - last.timestamp < 300;
    if (continuingSameDrag) {
      actions.history.throttle(300).setProp(selected.id, (p) => { p[key] = value; });
    } else {
      actions.setProp(selected.id, (p) => { p[key] = value; });
    }
    lastThrottleCommitRef.current = { nodeId: selected.id, key, timestamp: now };
  };
  const isRoot = selected.id === 'ROOT';
  const canDuplicate = !isRoot && canDuplicateNode(query.node, selected.id);

  return (
    <div data-testid="properties-panel" className="space-y-3 p-4">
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

      {hasRegistryEntry ? (
        <RegistryFields
          key={`fields-${selected.id}`} // what is half typed for one component must not turn up in the next one
          type={selected.type} isRoot={isRoot} inCarousel={selected.inCarousel} props={selected.props} setProp={setProp} setPropThrottled={setPropThrottled}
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
          baseProps={selected.props}
          responsive={selected.props.responsive as ResponsiveOverrides | undefined}
          setProp={setProp}
        />
      )}
    </div>
  );
}
