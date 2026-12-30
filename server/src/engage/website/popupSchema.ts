import { z, isoDatetime, issuesOf, maxUnits } from '../../utils/zod.js';
import { isObject, listOf } from '../nestedInput.js';

/**
 * Website pop-up campaign component schema, version 1 (Phase 8B, phase8-popups-plan.md §3.1/§3.3). Pure: no
 * database. Mirrors the house pattern in engage/journeys/definition.ts — zod for shape, a recursive walk before it
 * for depth/count caps (nestedInput.ts) and one after it for cross-field rules zod cannot express cleanly.
 *
 * Deliberately independent of Craft.js (8D) and of any renderer (8C): this module only says what a
 * `PopupNode` tree is allowed to contain. The allow-list is closed by construction — there is no `html` or
 * `script` node type and no prop that can carry executable content, so "no arbitrary executable JavaScript"
 * and "no unsanitized HTML injection" hold without a sanitizer: an unrecognized shape fails validation
 * instead of being cleaned up after the fact. `text`/`heading` content is a plain string the renderer must
 * set via textContent, never innerHTML — that contract lives here as a comment because the renderer doesn't
 * exist yet; 8C must not violate it.
 *
 * AI-generated structured output (8K) validates against this exact schema before it is ever shown in the
 * editor — `created_via = 'ai_draft'` on the version row (migration 154) is only a label; the content still
 * has to pass `validatePopupDesign` like anything else.
 */

export const POPUP_SCHEMA_VERSION = 'popup-v1' as const;

export const POPUP_FORMATS = [
  'centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar',
  'bottom_announcement_bar', 'fullscreen_overlay', 'embedded_form', 'floating_button', 'multi_step',
] as const;
export type PopupFormat = (typeof POPUP_FORMATS)[number];

export const CONSENT_CATEGORIES = ['essential', 'analytics', 'personalization', 'website_marketing'] as const;

const MAX_NODES = 300;
const MAX_NODE_DEPTH = 10;
const MAX_CHILDREN = 30;

const nodeId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'must be 1-64 of a-z, 0-9 or -');
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a #rrggbb hex color');
const fieldName = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, 'must be a lower_snake_case field name');
const safeText = (max: number) => z.string().check(maxUnits(max));

function isSafeHttpUrl(value: string): boolean {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}
const safeUrl = z.string().check(maxUnits(2000)).refine(isSafeHttpUrl, 'must be an http(s) URL');
/** Images may be a site-relative asset path (no scheme to check) or an http(s) URL — never a data:/javascript: URL.
 * Empty is also allowed: the editor's own Image block default has no image chosen yet (a freshly-inserted block,
 * before the asset picker commits one), and the renderer (sdk/popupRender.ts's `renderImage`) already treats that
 * the same as any other unsafe value — no `src` attribute set — so there is nothing unsafe about saving it. */
const imageSrc = z.string().check(maxUnits(2000)).refine((v) => v === '' || v.startsWith('/') || isSafeHttpUrl(v), 'must be an http(s) URL or a site-relative asset path');

const styleOverrides = z.object({
  hidden: z.boolean().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  fontSize: z.number().min(8).max(96).optional(),
  padding: z.number().min(0).max(200).optional(),
  widthPercent: z.number().min(1).max(100).optional(),
}).strict();
/** Per-breakpoint overrides of the same small style vocabulary every node shares — never a per-component
 * escape hatch, so a "responsive" block can never carry something the base schema wouldn't otherwise allow. */
const responsive = z.object({ tablet: styleOverrides.optional(), mobile: styleOverrides.optional() }).strict().optional();

/**
 * Editor-only custom layer name (Phase 8D.4A). Every node type gets this field so a marketer can rename
 * any layer in the editor's Layers panel (8D.4B) — never a separate layer document or a second component-
 * identity system (per the ADR-029/8D.3A property-registry precedent: one schema, extended, not a parallel
 * one). Rendered as plain text only, never markup, and bounded the same way every other free-text field in
 * this schema is (`safeText`). It carries no structural meaning: renaming a node never changes its `id`,
 * its position, or how `nodeProblems`/the renderer treat it — dropping the key entirely is always a no-op,
 * which is what keeps every document saved before this field existed valid with no migration.
 *
 * Stripped before a document is published (see `stripEditorOnlyFields`, called from `publishPopupDraft`):
 * the public SDK/renderer has no use for an editor-only label, so the default is to not carry it into what
 * a visitor's browser ever receives, rather than find an affirmative reason to keep it there.
 */
const editorName = safeText(80).optional();

const buttonAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('open_url'), url: safeUrl, newTab: z.boolean().optional() }).strict(),
  z.object({ type: z.literal('close') }).strict(),
  z.object({ type: z.literal('next_step') }).strict(),
  // Added in Phase 8C for the multi_step format: a step node (below) is the only thing a next_step/
  // previous_step action can target, and the renderer refuses to go past either end rather than wrapping.
  z.object({ type: z.literal('previous_step') }).strict(),
  z.object({ type: z.literal('submit_form') }).strict(),
  // Asks the visitor's browser for push notifications (ADR-035). A pop-up with it is only shown where that can work.
  z.object({ type: z.literal('enable_push') }).strict(),
]);

/** How a design looks (ADR-039). Every one is optional and drawn by sdk/src/popupLook.ts; a browser with older Messign
 * files ignores what it does not know. Names, not CSS: a font is one of four that devices already have. */
export const POPUP_FONT_NAMES = ['modern', 'elegant', 'friendly', 'condensed'] as const;
const typography = { fontSize: z.number().min(8).max(96).optional(), weight: z.enum(['normal', 'medium', 'bold', 'heavy']).optional() };

const percent = (min: number, max: number) => z.number().min(min).max(max).optional();
const align = z.enum(['left', 'center', 'right']).optional();
const headingProps = z.object({
  text: safeText(300), level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  align: z.enum(['left', 'center', 'right']).optional(), color: hexColor.optional(), ...typography,
}).strict();
const textProps = z.object({
  text: safeText(2000), align: z.enum(['left', 'center', 'right']).optional(), color: hexColor.optional(), ...typography,
  variant: z.enum(['normal', 'eyebrow', 'badge', 'small']).optional(), background: hexColor.optional(),
}).strict();
const imageProps = z.object({ src: imageSrc, alt: safeText(300), objectFit: z.enum(['cover', 'contain']).optional(),
  height: z.number().min(40).max(600).optional(), borderRadius: z.number().min(0).max(64).optional(), fill: z.boolean().optional(),
  // Crop and colours (PX-16, ADR-061): numbers and names only. The browser cuts and tints, so the picture itself never changes.
  shape: z.enum(['square', 'landscape', 'wide', 'tall']).optional(), zoom: percent(100, 300), focusX: percent(0, 100), focusY: percent(0, 100),
  effect: z.enum(['duotone', 'gradient']).optional(), effectColor: hexColor.optional(), effectColorEnd: hexColor.optional(), effectStrength: percent(10, 100),
}).strict();
const buttonProps = z.object({
  label: safeText(100), action: buttonAction, style: z.enum(['primary', 'secondary', 'link']).optional(),
  background: hexColor.optional(), color: hexColor.optional(), borderRadius: z.number().min(0).max(64).optional(),
  fullWidth: z.boolean().optional(), size: z.enum(['normal', 'large']).optional(),
}).strict();
const fieldProps = z.object({ name: fieldName, label: safeText(150), placeholder: safeText(150).optional(), required: z.boolean().optional() }).strict();
const dividerProps = z.object({}).strict();
const spacerProps = z.object({ height: z.number().min(0).max(400) }).strict();
/** On the root, background, backgroundEnd, color, borderRadius and font dress the whole pop-up (sdk/src/popupLook.ts), and
 * only there width and edgeToEdge do something. */
const containerProps = z.object({
  background: hexColor.optional(), backgroundEnd: hexColor.optional(), color: hexColor.optional(),
  borderRadius: z.number().min(0).max(64).optional(), padding: z.number().min(0).max(200).optional(),
  align: z.enum(['left', 'center', 'right']).optional(), vertical: z.enum(['start', 'center', 'end']).optional(), font: z.enum(POPUP_FONT_NAMES).optional(),
  width: z.enum(['narrow', 'normal', 'wide']).optional(), edgeToEdge: z.boolean().optional(),
  // Behind the whole pop-up, on the root only (PX-16): a still picture, a video or GIF over it, and how much of the
  // background colour lies over both. A video is a hosted file under the same rule as a picture, never an embed.
  mediaPicture: imageSrc.optional(), mediaVideo: imageSrc.optional(), mediaVeil: percent(0, 90),
}).strict();
/** PX-16 (ADR-061). Pictures the visitor moves through; it holds `image` components only and never moves by itself. */
const carouselProps = z.object({ height: z.number().min(80).max(600).optional(), borderRadius: z.number().min(0).max(64).optional() }).strict();
/** A claim about real customers, typed by the shop. Everything is optional, so that nothing has to be made up to save a draft. */
const testimonialProps = z.object({
  stars: z.number().min(0.5).max(5).optional(), quote: safeText(500).optional(), author: safeText(100).optional(), source: safeText(100).optional(),
  starColor: hexColor.optional(), align,
}).strict();
/** The drawings are in sdk/src/popupIcons.ts. An older website script shows nothing for a name it does not know. */
export const POPUP_ICON_NAMES = [
  'check', 'star', 'heart', 'gift', 'tag', 'percent', 'truck', 'return', 'shield', 'lock', 'card', 'bag', 'clock', 'bell', 'mail', 'phone', 'book', 'flower',
] as const;
const iconProps = z.object({
  icon: z.enum(POPUP_ICON_NAMES), text: safeText(150).optional(), alt: safeText(150).optional(),
  size: z.number().min(16).max(96).optional(), iconColor: hexColor.optional(), align,
}).strict();
const stepProgressProps = z.object({ look: z.enum(['bar', 'dots']).optional(), barColor: hexColor.optional() }).strict();
const cornerBadgeProps = z.object({ text: safeText(24), corner: z.enum(['left', 'right']).optional(), background: hexColor.optional(), color: hexColor.optional() }).strict();
const columnsProps = z.object({
  count: z.union([z.literal(2), z.literal(3)]), gap: z.number().min(0).max(64).optional(),
  ratio: z.enum(['equal', 'narrow_first', 'wide_first']).optional(), stackOnPhone: z.boolean().optional(),
}).strict();
const countdownProps = z.object({ endsAt: isoDatetime(), expiredBehavior: z.enum(['hide', 'show_message']), expiredMessage: safeText(200).optional() }).strict();
const couponProps = z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'must be 1-64 letters, digits, _ or -'), revealLabel: safeText(100).optional() }).strict();
/** `successWithoutPermission`: what is said instead when the email permission box was left empty, for example that no code will come. */
const formProps = z.object({ submitAction: buttonAction, successMessage: safeText(300).optional(), successWithoutPermission: safeText(300).optional() }).strict();
const closeButtonProps = z.object({ ariaLabel: safeText(100).optional() }).strict();
const consentCheckboxProps = z.object({ category: z.enum(CONSENT_CATEGORIES), label: safeText(300), required: z.boolean().optional() }).strict();
/** The shop asks for permission to send marketing emails (PX-11, ADR-050). Its words are the evidence, so they are the shop's own.
 * There is no `required` and no "ticked": permission must be free, and it is never assumed. */
const emailPermissionProps = z.object({ label: safeText(300).refine((s) => s.trim().length > 0, 'say what the visitor agrees to') }).strict();
/** Added in Phase 8C for the multi_step format (documented schema extension, phase8-popups-plan.md §4):
 * one `step` per screen of a multi-step campaign. The renderer shows exactly one step at a time, moved
 * between by `next_step`/`previous_step` button actions; a `step` outside a multi_step campaign's root
 * still validates (nothing here is aware of the version's `format` column), it's just unconventional. */
const stepProps = z.object({ title: safeText(150).optional() }).strict();

export interface PopupNode {
  id: string;
  type: string;
  props: Record<string, unknown>;
  responsive?: { tablet?: Record<string, unknown>; mobile?: Record<string, unknown> };
  children?: PopupNode[];
  /** Editor-only custom layer name (Phase 8D.4A) — see `editorName`'s own comment above. */
  name?: string;
}

/** Leaf types carry no children; container/columns/form do. Every branch is `.strict()`, so an unknown prop
 * (an `html` field slipped onto an otherwise-valid node, say) fails validation rather than being ignored. */
const popupNode: z.ZodType<PopupNode> = z.lazy(() => z.discriminatedUnion('type', [
  z.object({ id: nodeId, type: z.literal('heading'), props: headingProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('text'), props: textProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('image'), props: imageProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('button'), props: buttonProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('input_field'), props: fieldProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('email_field'), props: fieldProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('phone_field'), props: fieldProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('checkbox'), props: fieldProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('divider'), props: dividerProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('spacer'), props: spacerProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('countdown'), props: countdownProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('coupon_code'), props: couponProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('close_button'), props: closeButtonProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('consent_checkbox'), props: consentCheckboxProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('email_permission'), props: emailPermissionProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('testimonial'), props: testimonialProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('icon'), props: iconProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('step_progress'), props: stepProgressProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('corner_badge'), props: cornerBadgeProps, responsive, name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('carousel'), props: carouselProps, responsive, children: z.array(popupNode).max(MAX_CHILDREN).optional(), name: editorName }).strict(),
  // `children` is optional here (an absent key means "none"), matching this file's own `PopupNode` type
  // above and the editor's adapter (`craftSchema.ts`), which never serializes an empty container's
  // children as `[]` — only ever omits the key. A required array here would reject every saved campaign
  // whose root (or any other container) currently has no components in it, which is the state every new
  // campaign starts in.
  z.object({ id: nodeId, type: z.literal('container'), props: containerProps, responsive, children: z.array(popupNode).max(MAX_CHILDREN).optional(), name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('columns'), props: columnsProps, responsive, children: z.array(popupNode).max(MAX_CHILDREN).optional(), name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('form'), props: formProps, responsive, children: z.array(popupNode).max(MAX_CHILDREN).optional(), name: editorName }).strict(),
  z.object({ id: nodeId, type: z.literal('step'), props: stepProps, responsive, children: z.array(popupNode).max(MAX_CHILDREN).optional(), name: editorName }).strict(),
]));

export const popupDesignDocumentSchema = z.object({
  schemaVersion: z.literal(POPUP_SCHEMA_VERSION),
  root: popupNode,
}).strict();

export type PopupDesignDocument = z.infer<typeof popupDesignDocumentSchema>;
export interface PopupDesignIssue { path: string; message: string }
export type PopupDesignResult = { ok: true; document: PopupDesignDocument } | { ok: false; errors: PopupDesignIssue[] };

const FORM_ALLOWED_CHILD_TYPES = new Set(['input_field', 'email_field', 'phone_field', 'checkbox', 'consent_checkbox', 'email_permission', 'button', 'text', 'heading']);

const pathOf = (p: Array<string | number>) => p.map((x) => (typeof x === 'number' ? `[${x}]` : `.${x}`)).join('').replace(/^\./, '') || '(root)';

/** The first component past the depth or number limit, looked for before zod reads the tree (nestedInput.ts). */
function sizeProblem(node: unknown, at: string, depth: number, counts: { n: number }): PopupDesignIssue | null {
  counts.n += 1;
  if (isObject(node) && depth > MAX_NODE_DEPTH) return { path: at, message: `components may nest at most ${MAX_NODE_DEPTH} levels` };
  if (counts.n > MAX_NODES) return { path: at, message: `a campaign may have at most ${MAX_NODES} components` };
  const children = isObject(node) ? listOf(node.children, MAX_CHILDREN) : [];
  for (let i = 0; i < children.length; i++) {
    const found = sizeProblem(children[i], `${at}.children[${i}]`, depth + 1, counts);
    if (found) return found;
  }
  return null;
}

function nodeProblems(node: PopupNode, at: string, out: PopupDesignIssue[]): void {
  if (node.type === 'carousel') {
    (node.children ?? []).forEach((child, i) => {
      if (child.type !== 'image') out.push({ path: `${at}.children[${i}]`, message: `a carousel holds pictures only, not a "${child.type}" component` });
    });
  }
  if (node.type === 'form' && node.children) {
    node.children.forEach((child, i) => {
      if (!FORM_ALLOWED_CHILD_TYPES.has(child.type)) out.push({ path: `${at}.children[${i}]`, message: `a form cannot contain a "${child.type}" component` });
    });
  }
  (node.children ?? []).forEach((child, i) => nodeProblems(child, `${at}.children[${i}]`, out));
}

/** The default skeleton a new draft starts from before anyone has designed anything. Omits `children`
 * rather than writing `children: []` — same "no children" convention as the editor's own adapter — so a
 * freshly created, never-touched campaign already matches what re-serializing its (empty) canvas produces. */
export function emptyPopupDesignDocument(): PopupDesignDocument {
  return { schemaVersion: POPUP_SCHEMA_VERSION, root: { id: 'root', type: 'container', props: {} } };
}

export function validatePopupDesign(input: unknown): PopupDesignResult {
  const tooLarge = isObject(input) && isObject(input.root) ? sizeProblem(input.root, 'root', 1, { n: 0 }) : null;
  if (tooLarge) return { ok: false, errors: [tooLarge] };
  const parsed = popupDesignDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: issuesOf(parsed.error).slice(0, 50).map((i) => ({ path: pathOf(i.path), message: i.message })) };
  }
  const errors: PopupDesignIssue[] = [];
  if (parsed.data.root.type !== 'container') errors.push({ path: 'root', message: 'the root component must be a container' });
  nodeProblems(parsed.data.root, 'root', errors);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, document: parsed.data };
}

/**
 * Recursively drops the editor-only `name` field (Phase 8D.4A) from a document before it is ever written
 * to a *published* version row — called from `publishPopupDraft`, never from `savePopupDraft`, so the open
 * draft a marketer is still editing always keeps whatever custom layer names they set. This is the one
 * place that decision is enforced; `popupPublic.ts`'s public fetch handler also runs a document through
 * this function before sending it to a visitor's browser, as a second, defense-in-depth layer in case a
 * published row ever ends up carrying the field some other way (a restored backup, a future code path).
 * Always returns a new tree — never mutates `node` — the same immutability convention every other
 * transform in this module (zod's own parse output) already follows.
 */
export function stripEditorOnlyFields(node: PopupNode): PopupNode {
  const { name: _name, children, ...rest } = node;
  const stripped: PopupNode = { ...rest } as PopupNode;
  if (children) stripped.children = children.map(stripEditorOnlyFields);
  return stripped;
}
