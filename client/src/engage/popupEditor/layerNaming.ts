/**
 * Automatic layer naming (Phase 8D.4B), content-derived so every layer gets a useful name with no
 * configuration: "Heading — Summer Sale", "Button — Shop Now", falling back to the plain type label
 * ("Spacer", "Container") when the type has no obvious single text prop, or when that prop is empty.
 * This is display-only — it never writes anything back to the document. A user-set custom name
 * (`custom.msName`, round-tripped through `node.name` at the schema boundary) always wins; this
 * function is only consulted when no custom name is set, which is the caller's job to check.
 */

const CONTENT_PROP_BY_TYPE: Record<string, string> = {
  heading: 'text',
  text: 'text',
  button: 'label',
  input_field: 'label',
  email_field: 'label',
  phone_field: 'label',
  checkbox: 'label',
  consent_checkbox: 'label',
  email_permission: 'label',
  coupon_code: 'code',
  image: 'alt',
  step: 'title',
  testimonial: 'quote',
  icon: 'text',
  corner_badge: 'text',
};

const MAX_EXCERPT_LENGTH = 28;

function excerptOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > MAX_EXCERPT_LENGTH ? `${trimmed.slice(0, MAX_EXCERPT_LENGTH - 1)}…` : trimmed;
}

export function autoLayerName(schemaType: string, typeLabel: string, props: Record<string, unknown>): string {
  const contentProp = CONTENT_PROP_BY_TYPE[schemaType];
  const content = contentProp ? excerptOf(props[contentProp]) : null;
  // Several component defaults (heading's text, step's title) are literally the type name itself
  // ("Heading", "Step") until a marketer edits them — showing it twice ("Heading — Heading") would be
  // noise, not information, so an untouched default falls back to the plain type label instead.
  if (!content || content.toLowerCase() === typeLabel.toLowerCase()) return typeLabel;
  return `${typeLabel} — ${content}`;
}
