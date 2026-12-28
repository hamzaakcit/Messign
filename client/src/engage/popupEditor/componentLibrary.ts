/**
 * Component library metadata (Phase 8D.2) — one entry per canonical schema type, audited directly from
 * `popupSchema.ts`'s `LEAF_TYPES`/`CONTAINER_TYPES` rather than invented. 18 types total (14 leaves + 4
 * containers, `step` included) — the "16/17" figures used loosely in earlier sessions undercounted it.
 */

export type LibraryCategory = 'Layout' | 'Content' | 'Media' | 'Interactive' | 'Forms' | 'Conversion' | 'Multi-step';

export interface LibraryItem {
  type: string;
  label: string;
  category: LibraryCategory;
  icon: string;
  isCanvas: boolean;
  defaultProps: Record<string, unknown>;
}

const inHour = () => new Date(Date.now() + 3600_000).toISOString();

export const LIBRARY_ITEMS: LibraryItem[] = [
  { type: 'container', label: 'Container', category: 'Layout', icon: 'Square', isCanvas: true, defaultProps: {} },
  { type: 'columns', label: 'Columns', category: 'Layout', icon: 'Columns3', isCanvas: true, defaultProps: { count: 2 } },
  { type: 'spacer', label: 'Spacer', category: 'Layout', icon: 'MoveVertical', isCanvas: false, defaultProps: { height: 16 } },
  { type: 'divider', label: 'Divider', category: 'Layout', icon: 'Minus', isCanvas: false, defaultProps: {} },
  { type: 'heading', label: 'Heading', category: 'Content', icon: 'Heading', isCanvas: false, defaultProps: { text: 'Heading', level: 2 } },
  { type: 'text', label: 'Text', category: 'Content', icon: 'Type', isCanvas: false, defaultProps: { text: 'Text' } },
  { type: 'image', label: 'Image', category: 'Media', icon: 'Image', isCanvas: false, defaultProps: { src: '', alt: '' } },
  { type: 'button', label: 'Button', category: 'Interactive', icon: 'MousePointerClick', isCanvas: false, defaultProps: { label: 'Button', action: { type: 'close' } } },
  { type: 'close_button', label: 'Close Button', category: 'Interactive', icon: 'X', isCanvas: false, defaultProps: {} },
  { type: 'countdown', label: 'Countdown', category: 'Conversion', icon: 'Timer', isCanvas: false, defaultProps: { endsAt: inHour(), expiredBehavior: 'hide' } },
  { type: 'coupon_code', label: 'Coupon Code', category: 'Conversion', icon: 'Ticket', isCanvas: false, defaultProps: { code: 'SAVE10' } },
  { type: 'form', label: 'Form', category: 'Forms', icon: 'ClipboardList', isCanvas: true, defaultProps: { submitAction: { type: 'submit_form' } } },
  { type: 'input_field', label: 'Input Field', category: 'Forms', icon: 'TextCursorInput', isCanvas: false, defaultProps: { name: 'field', label: 'Input Field' } },
  { type: 'email_field', label: 'Email Field', category: 'Forms', icon: 'Mail', isCanvas: false, defaultProps: { name: 'email', label: 'Email Field' } },
  { type: 'phone_field', label: 'Phone Field', category: 'Forms', icon: 'Phone', isCanvas: false, defaultProps: { name: 'phone', label: 'Phone Field' } },
  { type: 'checkbox', label: 'Checkbox', category: 'Forms', icon: 'CheckSquare', isCanvas: false, defaultProps: { name: 'opt_in', label: 'Checkbox' } },
  { type: 'email_permission', label: 'Email Permission', category: 'Forms', icon: 'MailCheck', isCanvas: false, defaultProps: { label: 'I want to receive marketing emails' } },
  { type: 'consent_checkbox', label: 'Consent Checkbox', category: 'Forms', icon: 'ShieldCheck', isCanvas: false, defaultProps: { category: 'website_marketing', label: 'I agree to receive marketing messages' } },
  { type: 'step', label: 'Step', category: 'Multi-step', icon: 'Layers', isCanvas: true, defaultProps: { title: 'Step' } },
];

export const LIBRARY_CATEGORIES: LibraryCategory[] = ['Layout', 'Content', 'Media', 'Interactive', 'Forms', 'Conversion', 'Multi-step'];

/** A fresh, schema-valid id (ADR-029: this IS the Craft.js node key too) — hyphens only, never the
 * underscore some type names use, to satisfy the schema's `^[a-z0-9][a-z0-9-]{0,63}$` id pattern. */
export function generateNodeId(type: string): string {
  const prefix = type.replace(/_/g, '-');
  const suffix = (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 8);
  return `${prefix}-${suffix}`;
}
