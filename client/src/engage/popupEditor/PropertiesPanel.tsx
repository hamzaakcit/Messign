import { useEditor } from '@craftjs/core';
import { LIBRARY_ITEMS } from './componentLibrary';
import {
  ColorPropertyField, MultilinePropertyField, NumberPropertyField, PropertyGroup,
  SegmentedPropertyField, SelectPropertyField, TextPropertyField,
} from './propertyControls';
import { ActionPropertyField } from './actionEditor';
import { PROPERTY_GROUP_LABELS, PROPERTY_REGISTRY, type PropertyFieldDef, type PropertyGroupName } from './propertyRegistry';

/**
 * Right sidebar (Phase 8D.3B/C/F). A registry-driven property editor for the component types
 * `propertyRegistry.ts` covers; every other type keeps the Phase 8D.2 summary view unchanged, so nothing
 * here claims a capability that isn't actually wired up (phase-8d3a-architecture-audit.md §4).
 *
 * Every write goes through Craft's own `actions.setProp` — the only mutation path into the live node tree
 * — which `craftSchema.ts` already round-trips unchanged into the canonical `PopupDesignDocument` on save
 * (no new persistence code needed here). A reset deletes the key rather than writing the default back in,
 * matching the "absent means default" convention the schema and the children-omission fix already use.
 */

function readProp(props: Record<string, unknown>, field: PropertyFieldDef): unknown {
  return props[field.key] ?? field.default;
}

function GenericField({
  field, props, setProp, testIdBase,
}: {
  field: PropertyFieldDef; props: Record<string, unknown>; setProp: (cb: (p: Record<string, unknown>) => void) => void; testIdBase: string;
}): JSX.Element {
  const value = readProp(props, field);
  const hasOverride = props[field.key] !== undefined;
  const onReset = hasOverride ? () => setProp((p) => { delete p[field.key]; }) : undefined;
  const testId = `${testIdBase}-${field.key}`;

  switch (field.control.kind) {
    case 'text':
      return (
        <TextPropertyField
          label={field.label} value={String(value ?? '')} maxLength={field.control.maxLength} placeholder={field.control.placeholder}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    case 'multiline':
      return (
        <MultilinePropertyField
          label={field.label} value={String(value ?? '')} maxLength={field.control.maxLength}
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
          onCommit={(v) => setProp((p) => { p[field.key] = numeric ? Number(v) : v; })} onReset={onReset} testId={testId}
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
      return (
        <ColorPropertyField
          label={field.label} value={value as string | undefined}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    case 'url':
      return (
        <TextPropertyField
          label={field.label} value={String(value ?? '')}
          onCommit={(v) => setProp((p) => { p[field.key] = v; })} onReset={onReset} testId={testId}
        />
      );
    default:
      return <></>;
  }
}

function RegistryFields({
  type, props, setProp,
}: {
  type: string; props: Record<string, unknown>; setProp: (cb: (p: Record<string, unknown>) => void) => void;
}): JSX.Element {
  const fields = PROPERTY_REGISTRY[type] ?? [];
  const groups: PropertyGroupName[] = ['content', 'style', 'layout'];
  return (
    <div className="space-y-3" data-testid="properties-fields">
      {groups.map((group) => {
        const groupFields = fields.filter((f) => f.group === group);
        if (groupFields.length === 0 && !(group === 'content' && type === 'button')) return null;
        return (
          <PropertyGroup key={group} title={PROPERTY_GROUP_LABELS[group]}>
            {groupFields.map((field) => (
              <GenericField key={field.key} field={field} props={props} setProp={setProp} testIdBase={`prop-${type}`} />
            ))}
            {group === 'content' && type === 'button' && (
              <ActionPropertyField
                label="When clicked"
                value={props.action}
                onCommit={(action) => setProp((p) => { p.action = action; })}
                testId={`prop-${type}-action`}
              />
            )}
          </PropertyGroup>
        );
      })}
    </div>
  );
}

export function PropertiesPanel(): JSX.Element {
  const { selected, actions } = useEditor((state) => {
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

  return (
    <div data-testid="properties-panel" className="space-y-3 p-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">Component</p>
        <p className="text-sm font-medium text-app-text" data-testid="properties-name">{selected.displayName}</p>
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
        <RegistryFields type={selected.type} props={selected.props} setProp={setProp} />
      ) : (
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">ID</p>
            <p className="font-mono text-xs text-app-muted" data-testid="properties-id">{selected.id}</p>
          </div>
          <p className="pt-2 text-xs text-app-muted">Full editing controls for this component arrive in a later update.</p>
        </>
      )}
    </div>
  );
}
