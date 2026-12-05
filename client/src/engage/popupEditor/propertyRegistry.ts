/**
 * Property registry (Phase 8D.3B/C), scoped to the vertical slice this checkpoint implements:
 * heading, text, button, container, image, spacer. See phase-8d3a-architecture-audit.md §2/§3 for the
 * full 18-type inventory and the reasoning behind this shape.
 *
 * This is a data table describing *how* an already-schema-valid property is edited — it has no authority
 * over what is valid. Every `control`'s constraints below are copied by hand from the corresponding zod
 * shape in `server/src/engage/website/popupSchema.ts` (the actual trust boundary); this file must be kept
 * in sync with that one the same way the SDK's own hand-rolled schema already is (ADR-028/029), not
 * re-derived automatically — there is no runtime zod-introspection step, by design (audit §3).
 *
 * A type with no entry here (every type outside the slice above) is not claimed as done: `PropertiesPanel`
 * falls back to the pre-8D.3 summary view for it, same as before this change.
 */

export type ControlKind =
  | { kind: 'text'; maxLength?: number; placeholder?: string }
  | { kind: 'multiline'; maxLength?: number }
  | { kind: 'number'; min: number; max: number; step?: number }
  | { kind: 'select'; options: ReadonlyArray<{ value: string; label: string }>; numeric?: boolean }
  | { kind: 'segmented'; options: ReadonlyArray<{ value: string; label: string }> }
  | { kind: 'toggle' }
  | { kind: 'color' }
  | { kind: 'url' };

export type PropertyGroupName = 'content' | 'style' | 'layout';

export interface PropertyFieldDef {
  key: string;
  label: string;
  group: PropertyGroupName;
  control: ControlKind;
  /** Absent in the document means "renderer default" — a reset deletes the key rather than writing this
   * value back in (audit §3's normalization contract). This value is only what the control displays when
   * the key is absent. */
  default: unknown;
}

const ALIGN_OPTIONS = [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }] as const;

export const PROPERTY_REGISTRY: Record<string, PropertyFieldDef[]> = {
  heading: [
    { key: 'text', label: 'Text', group: 'content', control: { kind: 'text', maxLength: 300 }, default: 'Heading' },
    {
      key: 'level', label: 'Heading level', group: 'content', default: 2,
      control: { kind: 'select', numeric: true, options: [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `H${n}` })) },
    },
    { key: 'align', label: 'Alignment', group: 'style', control: { kind: 'segmented', options: ALIGN_OPTIONS }, default: 'left' },
    { key: 'color', label: 'Text color', group: 'style', control: { kind: 'color' }, default: undefined },
  ],
  text: [
    { key: 'text', label: 'Text', group: 'content', control: { kind: 'multiline', maxLength: 2000 }, default: 'Text' },
    { key: 'align', label: 'Alignment', group: 'style', control: { kind: 'segmented', options: ALIGN_OPTIONS }, default: 'left' },
    { key: 'color', label: 'Text color', group: 'style', control: { kind: 'color' }, default: undefined },
  ],
  image: [
    { key: 'src', label: 'Image URL', group: 'content', control: { kind: 'url' }, default: '' },
    { key: 'alt', label: 'Alt text', group: 'content', control: { kind: 'text', maxLength: 300, placeholder: 'Describes the image for screen readers' }, default: '' },
    {
      key: 'objectFit', label: 'Fit', group: 'style', default: 'cover',
      control: { kind: 'select', options: [{ value: 'cover', label: 'Cover (crop to fill)' }, { value: 'contain', label: 'Contain (show whole image)' }] },
    },
  ],
  button: [
    { key: 'label', label: 'Label', group: 'content', control: { kind: 'text', maxLength: 100 }, default: 'Button' },
    {
      key: 'style', label: 'Style', group: 'style', default: 'primary',
      control: { kind: 'segmented', options: [{ value: 'primary', label: 'Primary' }, { value: 'secondary', label: 'Secondary' }, { value: 'link', label: 'Link' }] },
    },
    // `action` is a discriminated union, not a flat field — handled by ButtonActionEditor (actions.tsx), not this table.
  ],
  spacer: [
    { key: 'height', label: 'Height (px)', group: 'layout', control: { kind: 'number', min: 0, max: 400 }, default: 16 },
  ],
  container: [
    { key: 'background', label: 'Background color', group: 'style', control: { kind: 'color' }, default: undefined },
    { key: 'borderRadius', label: 'Corner radius (px)', group: 'style', control: { kind: 'number', min: 0, max: 64 }, default: 0 },
    { key: 'padding', label: 'Padding (px)', group: 'layout', control: { kind: 'number', min: 0, max: 200 }, default: 0 },
  ],
};

export const PROPERTY_GROUP_LABELS: Record<PropertyGroupName, string> = { content: 'Content', style: 'Style', layout: 'Layout' };
