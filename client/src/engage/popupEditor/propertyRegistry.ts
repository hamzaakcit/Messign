import { DEFAULT_VEIL, DUOTONE } from '../../../../sdk/src/popupLook.js';

/**
 * Property registry (Phase 8D.3B/C/F). Covers all component types the schema defines — see
 * phase-8d3a-architecture-audit.md §2/§3 for the full inventory and the reasoning behind this shape.
 *
 * This is a data table describing *how* an already-schema-valid property is edited — it has no authority
 * over what is valid. Every `control`'s constraints below are copied by hand from the corresponding zod
 * shape in `server/src/engage/website/popupSchema.ts` (the actual trust boundary); this file must be kept
 * in sync with that one the same way the SDK's own hand-rolled schema already is (ADR-028/029), not
 * re-derived automatically — there is no runtime zod-introspection step, by design (audit §3). A field
 * only appears here when the SDK renderer (`sdk/src/popupRender.ts`) actually reads it — e.g. `checkbox`'s
 * schema shape (`fieldProps`) technically allows a `placeholder`, but `renderCheckbox` never reads one, so
 * it is deliberately left out of this table rather than exposed as a dead control.
 *
 * `optional` must match the zod shape exactly: `true` for a prop the shape marks `.optional()` (omitting
 * the key is valid, so a Reset button may delete it), `false` for one the shape requires (every node of
 * this type is created with the key already present — see each component's `.craft.props` default in
 * `craftComponents.tsx` — and deleting it would make the document fail server validation on save, so no
 * Reset is offered; `GenericField` enforces this). Getting this wrong in either direction is a correctness
 * bug, not a cosmetic one: marking a required field `optional` lets a user reset their way to an
 * unsaveable document; marking an optional field `false` permanently denies "revert to renderer default."
 *
 * A type with no entry here is not claimed as done: `PropertiesPanel` falls back to the pre-8D.3 summary
 * view for it.
 */

export type ControlKind =
  /** `required`: the server refuses an empty one, and the whole design with it. */
  | { kind: 'text'; maxLength?: number; placeholder?: string; pattern?: RegExp; patternHint?: string; required?: boolean }
  | { kind: 'multiline'; maxLength?: number; required?: boolean }
  | { kind: 'number'; min: number; max: number; step?: number }
  | { kind: 'select'; options: ReadonlyArray<{ value: string; label: string }>; numeric?: boolean }
  | { kind: 'segmented'; options: ReadonlyArray<{ value: string; label: string }> }
  | { kind: 'toggle' }
  | { kind: 'color' }
  | { kind: 'url' }
  /** Renders `ImagePropertyField` (propertyControls.tsx, Phase 8D.6C) — upload or pick an existing asset
   * for this installation instead of typing a URL by hand. Still just a plain http(s) URL in the document
   * once committed, so no schema change was needed (`popupSchema.ts`'s `imageSrc` already accepts one). */
  | { kind: 'image' }
  | { kind: 'datetime' }
  /** Renders `ActionPropertyField` (actionEditor.tsx) against this field's own key — `button.action` and
   * `form.submitAction` both use this, generically, instead of PropertiesPanel special-casing a type name. */
  | { kind: 'action' }
  // PX-16 (partControls.tsx). `focus` writes `focusX` and `focusY` together, `video` asks the server about the file first.
  | { kind: 'stars' } | { kind: 'icon' } | { kind: 'focus' } | { kind: 'video' };

export type PropertyGroupName = 'content' | 'style' | 'layout';

export interface PropertyFieldDef {
  key: string;
  label: string;
  group: PropertyGroupName;
  control: ControlKind;
  /** Whether the server's zod shape marks this prop `.optional()` — see the file-level comment; governs
   * whether a Reset control may ever be shown for this field. */
  optional: boolean;
  /** Absent in the document means "renderer default" — a reset deletes the key rather than writing this
   * value back in (audit §3's normalization contract). This value is only what the control displays when
   * the key is absent. For a required field (`optional: false`) this is only the seed value new instances
   * are created with (`craftComponents.tsx`'s `.craft.props`), never a state the control can revert to. */
  default: unknown;
  /** Where that depends on the other settings: a first-level heading is larger than a third-level one. */
  defaultFor?: (props: Record<string, unknown>) => unknown;
  /** Progressive disclosure (spec §15): hide this field unless a sibling prop currently equals the given
   * value — e.g. `countdown.expiredMessage` only makes sense once `expiredBehavior` is `show_message`.
   * Purely a display filter; never affects what is read, written or validated. */
  visibleWhen?: { key: string; equals: unknown };
  /** One sentence under the control, for what the label cannot say. */
  hint?: string;
  /** Only the outermost container does something with it. */
  rootOnly?: boolean;
  /** The carousel decides this for its pictures. */
  notInCarousel?: boolean;
  /** As `visibleWhen`, for what one value cannot say. */
  visibleIf?: (props: Record<string, unknown>) => boolean;
}

const ALIGN_OPTIONS = [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }] as const;
const HEADING_SIZES = [32, 24, 19, 16, 13, 11]; // what a browser makes of h1 to h6, at 16 for plain text
const typography = (size: number, sizeFor: (props: Record<string, unknown>) => number): PropertyFieldDef[] => [
  { key: 'fontSize', label: 'Text size (px)', group: 'style', optional: true, control: { kind: 'number', min: 8, max: 96 }, default: size, defaultFor: sizeFor },
  {
    key: 'weight', label: 'Weight', group: 'style', optional: true, default: undefined,
    control: { kind: 'segmented', options: [{ value: 'normal', label: 'Normal' }, { value: 'medium', label: 'Medium' }, { value: 'bold', label: 'Bold' }, { value: 'heavy', label: 'Heavy' }] },
  },
];
const FIELD_NAME_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
const FIELD_NAME_HINT = 'Lowercase letters, numbers and underscores only, starting with a letter.';

/** `name`/`label`[/`placeholder`/`required`] for `input_field`/`email_field`/`phone_field` — identical
 * shape (`fieldProps`), differing only in which fields the renderer reads (see file header; `checkbox`
 * shares the schema shape but not this helper, since it has no `placeholder`). */
function textFieldEntries(): PropertyFieldDef[] {
  return [
    { key: 'name', label: 'Field name', group: 'content', optional: false, default: 'field_name', control: { kind: 'text', maxLength: 64, required: true, pattern: FIELD_NAME_PATTERN, patternHint: FIELD_NAME_HINT } },
    { key: 'label', label: 'Label', group: 'content', optional: false, default: 'Label', control: { kind: 'text', maxLength: 150 } },
    { key: 'placeholder', label: 'Placeholder', group: 'content', optional: true, default: '', control: { kind: 'text', maxLength: 150 } },
    { key: 'required', label: 'Required field', group: 'content', optional: true, default: false, control: { kind: 'toggle' } },
  ];
}

export const PROPERTY_REGISTRY: Record<string, PropertyFieldDef[]> = {
  heading: [
    { key: 'text', label: 'Text', group: 'content', optional: false, control: { kind: 'text', maxLength: 300 }, default: 'Heading' },
    {
      key: 'level', label: 'Heading level', group: 'content', optional: false, default: 2,
      control: { kind: 'select', numeric: true, options: [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `H${n}` })) },
    },
    { key: 'align', label: 'Alignment', group: 'style', optional: true, control: { kind: 'segmented', options: ALIGN_OPTIONS }, default: 'left' },
    { key: 'color', label: 'Text color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    ...typography(24, (p) => HEADING_SIZES[Number(p.level ?? 2) - 1] ?? 24),
  ],
  text: [
    { key: 'text', label: 'Text', group: 'content', optional: false, control: { kind: 'multiline', maxLength: 2000 }, default: 'Text' },
    { key: 'align', label: 'Alignment', group: 'style', optional: true, control: { kind: 'segmented', options: ALIGN_OPTIONS }, default: 'left' },
    { key: 'color', label: 'Text color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    ...typography(16, (p) => (p.variant === 'eyebrow' || p.variant === 'badge' ? 13 : p.variant === 'small' ? 12 : 16)),
    {
      key: 'variant', label: 'Kind of text', group: 'style', optional: true, default: 'normal',
      control: { kind: 'select', options: [{ value: 'normal', label: 'Normal' }, { value: 'eyebrow', label: 'Small line above a title' }, { value: 'badge', label: 'Label' }, { value: 'small', label: 'Small print' }] },
    },
    { key: 'background', label: 'Label color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined, visibleWhen: { key: 'variant', equals: 'badge' } },
  ],
  image: [
    { key: 'src', label: 'Image', group: 'content', optional: false, control: { kind: 'image' }, default: '' },
    { key: 'alt', label: 'Alt text', group: 'content', optional: false, control: { kind: 'text', maxLength: 300, placeholder: 'Describes the image for screen readers' }, default: '' },
    {
      key: 'objectFit', label: 'Fit', group: 'style', optional: true, default: 'cover',
      control: { kind: 'select', options: [{ value: 'cover', label: 'Cover (crop to fill)' }, { value: 'contain', label: 'Contain (show whole image)' }] },
    },
    {
      key: 'shape', label: 'Crop to a shape', group: 'style', optional: true, default: '', notInCarousel: true, visibleIf: (p) => p.fill !== true && p.height === undefined,
      control: { kind: 'select', options: [{ value: '', label: 'Whole picture' }, { value: 'square', label: 'Square' }, { value: 'landscape', label: 'Landscape (4:3)' }, { value: 'wide', label: 'Wide (16:9)' }, { value: 'tall', label: 'Tall (3:4)' }] },
    },
    { key: 'zoom', label: 'Zoom (%)', group: 'style', optional: true, control: { kind: 'number', min: 100, max: 300, step: 10 }, default: 100 },
    { key: 'focusX', label: 'What stays in view', group: 'style', optional: true, control: { kind: 'focus' }, default: 50, hint: 'Click the most important point. It stays in view wherever the picture is cut. The original picture is not changed.' },
    {
      key: 'effect', label: 'Color effect', group: 'style', optional: true, default: '',
      control: { kind: 'select', options: [{ value: '', label: 'None' }, { value: 'duotone', label: 'Two colors (duotone)' }, { value: 'gradient', label: 'Color fade over the picture' }] },
    },
    { key: 'effectColor', label: 'Color of the dark parts', group: 'style', optional: true, control: { kind: 'color' }, default: DUOTONE[0], visibleWhen: { key: 'effect', equals: 'duotone' } },
    { key: 'effectColorEnd', label: 'Color of the light parts', group: 'style', optional: true, control: { kind: 'color' }, default: DUOTONE[1], visibleWhen: { key: 'effect', equals: 'duotone' } },
    { key: 'effectColor', label: 'Color at the bottom', group: 'style', optional: true, control: { kind: 'color' }, default: '#000000', visibleWhen: { key: 'effect', equals: 'gradient' } },
    { key: 'effectColorEnd', label: 'Color at the top', group: 'style', optional: true, control: { kind: 'color' }, default: undefined, visibleWhen: { key: 'effect', equals: 'gradient' }, hint: 'Without one, the color fades out.' },
    { key: 'effectStrength', label: 'Strength (%)', group: 'style', optional: true, control: { kind: 'number', min: 10, max: 100, step: 5 }, default: 60, visibleWhen: { key: 'effect', equals: 'gradient' } },
    { key: 'fill', label: 'Fill its side of the pop-up', group: 'layout', optional: true, control: { kind: 'toggle' }, default: false, notInCarousel: true },
    { key: 'height', label: 'Height (px)', group: 'layout', optional: true, control: { kind: 'number', min: 40, max: 600 }, default: 200, notInCarousel: true },
    { key: 'borderRadius', label: 'Corner radius (px)', group: 'style', optional: true, control: { kind: 'number', min: 0, max: 64 }, default: 0 },
  ],
  button: [
    { key: 'label', label: 'Label', group: 'content', optional: false, control: { kind: 'text', maxLength: 100 }, default: 'Button' },
    { key: 'action', label: 'When clicked', group: 'content', optional: false, control: { kind: 'action' }, default: { type: 'close' } },
    {
      key: 'style', label: 'Style', group: 'style', optional: true, default: 'primary',
      control: { kind: 'segmented', options: [{ value: 'primary', label: 'Primary' }, { value: 'secondary', label: 'Secondary' }, { value: 'link', label: 'Link' }] },
    },
    { key: 'background', label: 'Button color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    { key: 'color', label: 'Text color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    { key: 'borderRadius', label: 'Corner radius (px)', group: 'style', optional: true, control: { kind: 'number', min: 0, max: 64 }, default: 8 },
    { key: 'size', label: 'Size', group: 'style', optional: true, default: 'normal', control: { kind: 'segmented', options: [{ value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }] } },
    { key: 'fullWidth', label: 'Full width', group: 'layout', optional: true, control: { kind: 'toggle' }, default: false },
  ],
  spacer: [
    { key: 'height', label: 'Height (px)', group: 'layout', optional: false, control: { kind: 'number', min: 0, max: 400 }, default: 16 },
  ],
  container: [
    { key: 'background', label: 'Background color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    { key: 'backgroundEnd', label: 'Second background color (gradient)', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    { key: 'color', label: 'Text color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    {
      key: 'font', label: 'Font', group: 'style', optional: true, default: 'modern',
      control: { kind: 'select', options: [{ value: 'modern', label: 'Modern' }, { value: 'elegant', label: 'Elegant' }, { value: 'friendly', label: 'Friendly' }, { value: 'condensed', label: 'Condensed' }] },
    },
    { key: 'mediaPicture', label: 'Picture behind the pop-up', group: 'style', optional: true, control: { kind: 'image' }, default: '', rootOnly: true, hint: 'Not shown in an announcement bar.' },
    {
      key: 'mediaVideo', label: 'Video or GIF behind the pop-up', group: 'style', optional: true, control: { kind: 'video' }, default: '', rootOnly: true,
      hint: 'The address of an MP4, WebM or GIF file on your website, up to 5 MB. It plays without sound, and visitors can stop it. Also choose a picture: it is shown to visitors who want less motion or save data. Use Preview to see it play.',
    },
    {
      key: 'mediaVeil', label: 'Background color over it (%)', group: 'style', optional: true, control: { kind: 'number', min: 0, max: 90, step: 5 }, default: DEFAULT_VEIL, rootOnly: true,
      visibleIf: (p) => Boolean(p.mediaPicture || p.mediaVideo), hint: 'More of it makes the words easier to read.',
    },
    { key: 'align', label: 'Alignment', group: 'style', optional: true, control: { kind: 'segmented', options: ALIGN_OPTIONS }, default: 'left' },
    { key: 'borderRadius', label: 'Corner radius (px)', group: 'style', optional: true, control: { kind: 'number', min: 0, max: 64 }, default: 0 },
    {
      key: 'width', label: 'Pop-up width', group: 'layout', optional: true, default: 'normal', rootOnly: true,
      control: { kind: 'segmented', options: [{ value: 'narrow', label: 'Narrow' }, { value: 'normal', label: 'Normal' }, { value: 'wide', label: 'Wide' }] },
    },
    { key: 'edgeToEdge', label: 'Content reaches the edge', group: 'layout', optional: true, control: { kind: 'toggle' }, default: false, rootOnly: true },
    {
      key: 'vertical', label: 'Vertical position', group: 'layout', optional: true, default: 'start',
      control: { kind: 'segmented', options: [{ value: 'start', label: 'Top' }, { value: 'center', label: 'Middle' }, { value: 'end', label: 'Bottom' }] },
    },
    { key: 'padding', label: 'Padding (px)', group: 'layout', optional: true, control: { kind: 'number', min: 0, max: 200 }, default: 0 },
  ],

  // --- Phase 8D.3F: the remaining 12 component types -----------------------------------------------

  input_field: textFieldEntries(),
  email_field: textFieldEntries(),
  phone_field: textFieldEntries(),
  checkbox: [
    { key: 'name', label: 'Field name', group: 'content', optional: false, default: 'opt_in', control: { kind: 'text', maxLength: 64, required: true, pattern: FIELD_NAME_PATTERN, patternHint: FIELD_NAME_HINT } },
    { key: 'label', label: 'Label', group: 'content', optional: false, default: 'Checkbox', control: { kind: 'text', maxLength: 150 } },
    { key: 'required', label: 'Required field', group: 'content', optional: true, default: false, control: { kind: 'toggle' } },
  ],
  divider: [],
  countdown: [
    { key: 'endsAt', label: 'Ends at', group: 'content', optional: false, default: '', control: { kind: 'datetime' } },
    {
      key: 'expiredBehavior', label: 'When it ends', group: 'content', optional: false, default: 'hide',
      control: { kind: 'select', options: [{ value: 'hide', label: 'Hide the countdown' }, { value: 'show_message', label: 'Show a message' }] },
    },
    {
      key: 'expiredMessage', label: 'Expired message', group: 'content', optional: true, default: 'Offer expired',
      control: { kind: 'text', maxLength: 200 }, visibleWhen: { key: 'expiredBehavior', equals: 'show_message' },
    },
  ],
  coupon_code: [
    { key: 'code', label: 'Coupon code', group: 'content', optional: false, default: 'CODE10', control: { kind: 'text', maxLength: 64, required: true, pattern: /^[A-Za-z0-9_-]{1,64}$/, patternHint: 'Letters, numbers, underscores and hyphens only.' } },
    { key: 'revealLabel', label: 'Reveal button label', group: 'content', optional: true, default: '', control: { kind: 'text', maxLength: 100 } },
  ],
  close_button: [
    { key: 'ariaLabel', label: 'Accessible label', group: 'content', optional: true, default: 'Close', control: { kind: 'text', maxLength: 100, placeholder: 'Close' } },
  ],
  // The only box that lets the shop email someone (ADR-050). No "required" and no "ticked" here, on purpose.
  email_permission: [
    {
      key: 'label', label: 'What the visitor agrees to', group: 'content', optional: false, default: 'I want to receive marketing emails',
      hint: 'These words are kept with each permission. The box is never ticked for the visitor, and the form can be sent without it.',
      control: { kind: 'multiline', maxLength: 300, required: true },
    },
  ],
  // `category` options mirror CONSENT_CATEGORIES in server/src/engage/website/popupSchema.ts by hand,
  // same convention as every other constraint in this file.
  consent_checkbox: [
    {
      key: 'category', label: 'Consent category', group: 'content', optional: false, default: 'website_marketing',
      hint: 'Kept with the answer only. To be allowed to email someone, use an Email Permission box.',
      control: {
        kind: 'select',
        options: [
          { value: 'essential', label: 'Essential' }, { value: 'analytics', label: 'Analytics' },
          { value: 'personalization', label: 'Personalization' }, { value: 'website_marketing', label: 'Marketing' },
        ],
      },
    },
    { key: 'label', label: 'Label', group: 'content', optional: false, default: 'I agree', control: { kind: 'text', maxLength: 300 } },
    { key: 'required', label: 'Required field', group: 'content', optional: true, default: false, control: { kind: 'toggle' } },
  ],
  columns: [
    {
      key: 'count', label: 'Columns', group: 'layout', optional: false, default: 2,
      control: { kind: 'select', numeric: true, options: [{ value: '2', label: '2 columns' }, { value: '3', label: '3 columns' }] },
    },
    {
      key: 'ratio', label: 'Sizes', group: 'layout', optional: true, default: 'equal', visibleWhen: { key: 'count', equals: 2 },
      control: { kind: 'select', options: [{ value: 'equal', label: 'Equal' }, { value: 'narrow_first', label: 'First narrow, second wide' }, { value: 'wide_first', label: 'First wide, second narrow' }] },
    },
    { key: 'gap', label: 'Space between (px)', group: 'layout', optional: true, control: { kind: 'number', min: 0, max: 64 }, default: 12 },
    { key: 'stackOnPhone', label: 'Below each other on a phone', group: 'layout', optional: true, control: { kind: 'toggle' }, default: false },
  ],
  form: [
    { key: 'submitAction', label: 'On submit', group: 'content', optional: false, control: { kind: 'action' }, default: { type: 'submit_form' } },
    // Shown in place of the form once the answers are saved. Left empty, the pop-up shows its own short thank-you.
    { key: 'successMessage', label: 'Thank-you message', group: 'content', optional: true, default: '', control: { kind: 'multiline', maxLength: 300 } },
    {
      key: 'successWithoutPermission', label: 'Thank-you without email permission', group: 'content', optional: true, default: '',
      hint: 'Shown when the Email Permission box was left empty: no code is on its way then.', control: { kind: 'multiline', maxLength: 300 },
    },
  ],
  // --- PX-16 (ADR-061) --------------------------------------------------------------------------------
  carousel: [
    { key: 'height', label: 'Height (px)', group: 'layout', optional: true, control: { kind: 'number', min: 80, max: 600 }, default: 220, hint: 'With the carousel selected, click Image to add a picture. Visitors move through them; it never moves by itself.' },
    { key: 'borderRadius', label: 'Corner radius (px)', group: 'style', optional: true, control: { kind: 'number', min: 0, max: 64 }, default: 0 },
  ],
  testimonial: [
    { key: 'stars', label: 'Stars, up to 5', group: 'content', optional: true, control: { kind: 'stars' }, default: undefined, hint: 'Use only real ratings and real words of your customers, and only with their permission for a name. Messign does not check them.' },
    { key: 'quote', label: 'What the customer said', group: 'content', optional: true, control: { kind: 'multiline', maxLength: 500 }, default: '' },
    { key: 'author', label: 'Who said it', group: 'content', optional: true, control: { kind: 'text', maxLength: 100 }, default: '' },
    { key: 'source', label: 'Where it comes from', group: 'content', optional: true, control: { kind: 'text', maxLength: 100, placeholder: 'For example the name of the review site' }, default: '' },
    { key: 'starColor', label: 'Star color', group: 'style', optional: true, control: { kind: 'color' }, default: '#f5a623' },
    { key: 'align', label: 'Alignment', group: 'style', optional: true, control: { kind: 'segmented', options: ALIGN_OPTIONS }, default: 'left' },
  ],
  icon: [
    { key: 'icon', label: 'Icon', group: 'content', optional: false, control: { kind: 'icon' }, default: 'check' },
    { key: 'text', label: 'Words next to it', group: 'content', optional: true, control: { kind: 'text', maxLength: 150 }, default: '' },
    { key: 'alt', label: 'Meaning, for screen readers', group: 'content', optional: true, control: { kind: 'text', maxLength: 150, placeholder: 'Only if the icon alone says something' }, default: '', visibleIf: (p) => !p.text },
    { key: 'size', label: 'Size (px)', group: 'style', optional: true, control: { kind: 'number', min: 16, max: 96 }, default: 24 },
    { key: 'iconColor', label: 'Icon color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
    { key: 'align', label: 'Alignment', group: 'style', optional: true, control: { kind: 'segmented', options: ALIGN_OPTIONS }, default: 'left' },
  ],
  step_progress: [
    { key: 'look', label: 'Look', group: 'style', optional: true, default: 'bar', control: { kind: 'segmented', options: [{ value: 'bar', label: 'Bar' }, { value: 'dots', label: 'Dots' }] }, hint: 'It stands above every step and replaces “Step 1 of 3”.' },
    { key: 'barColor', label: 'Color', group: 'style', optional: true, control: { kind: 'color' }, default: undefined },
  ],
  corner_badge: [
    { key: 'text', label: 'Text', group: 'content', optional: false, control: { kind: 'text', maxLength: 24, placeholder: 'For example 50% off' }, default: 'Badge' },
    { key: 'corner', label: 'Corner', group: 'layout', optional: true, default: 'left', control: { kind: 'segmented', options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }] } },
    { key: 'background', label: 'Badge color', group: 'style', optional: true, control: { kind: 'color' }, default: '#b00020' },
    { key: 'color', label: 'Text color', group: 'style', optional: true, control: { kind: 'color' }, default: '#ffffff' },
  ],
  step: [
    { key: 'title', label: 'Step title', group: 'content', optional: true, default: '', control: { kind: 'text', maxLength: 150 } },
  ],
};

/** The setting with the words of a component, which a double click in the design opens. */
export const wordsKey = (type: string): string | undefined =>
  ['text', 'label', 'code', 'quote'].find((key) => PROPERTY_REGISTRY[type]?.some((f) => f.key === key));

export const PROPERTY_GROUP_LABELS: Record<PropertyGroupName, string> = { content: 'Content', style: 'Style', layout: 'Layout' };
