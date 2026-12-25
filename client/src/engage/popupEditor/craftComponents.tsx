import React from 'react';
import { useNode, type UserComponent } from '@craftjs/core';
import { UNKNOWN_RESOLVED_NAME } from './craftSchema.js';
import { rulesForComponentType } from './structuralRules.js';
import { useStepIsolation } from './stepIsolation.js';

/**
 * Craft.js "user components" (Phase 8D.1) — the editor-only, React-based drag/drop/selection adapter
 * `popupPlacement.ts`'s docs anticipated. These are intentionally simple today: enough for Craft.js to
 * mount, select and serialize every node type the schema defines, which is what 8D.1 needs to prove.
 * Pixel-accurate parity with `popupRender.ts`'s actual DOM output is 8D.7's job (visual-parity tests
 * against the real SDK renderer) — these are not, and must never become, a second rendering engine for
 * published campaigns; the published artifact a visitor sees is always `popupRender.ts`'s output, never
 * this file's.
 */

function connectRef<T extends HTMLElement>(connect: (el: T) => T, drag: (el: T) => T) {
  return (el: T | null) => { if (el) connect(drag(el)); };
}

/** The same align/color/background/borderRadius/padding map `popupRender.ts`'s `applyBaseStyle` applies in
 * production — kept here as an approximation for canvas feedback (spec §15), never as a second rendering
 * engine: pixel-accurate parity against the real renderer is 8D.7's job, not this file's. */
function baseStyle(props: { align?: unknown; color?: unknown; background?: unknown; borderRadius?: unknown; padding?: unknown }): React.CSSProperties {
  const style: React.CSSProperties = {};
  if (typeof props.align === 'string' && ['left', 'center', 'right'].includes(props.align)) style.textAlign = props.align as 'left' | 'center' | 'right';
  if (typeof props.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(props.color)) style.color = props.color;
  if (typeof props.background === 'string' && /^#[0-9a-fA-F]{6}$/.test(props.background)) style.backgroundColor = props.background;
  if (typeof props.borderRadius === 'number') style.borderRadius = `${Math.max(0, Math.min(64, props.borderRadius))}px`;
  if (typeof props.padding === 'number') style.padding = `${Math.max(0, Math.min(200, props.padding))}px`;
  return style;
}

const Heading: UserComponent<{ text?: string; level?: number; align?: string; color?: string }> = (props) => {
  const { text = 'Heading', level = 2 } = props;
  const { connectors: { connect, drag } } = useNode();
  const Tag = (`h${Math.min(6, Math.max(1, level))}` as unknown) as 'h1';
  return <Tag ref={connectRef(connect, drag)} style={baseStyle(props)}>{text}</Tag>;
};
Heading.craft = { displayName: 'Heading', props: { text: 'Heading', level: 2 }, rules: rulesForComponentType() };

const Text: UserComponent<{ text?: string; align?: string; color?: string }> = (props) => {
  const { text = 'Text' } = props;
  const { connectors: { connect, drag } } = useNode();
  return <p ref={connectRef(connect, drag)} style={baseStyle(props)}>{text}</p>;
};
Text.craft = { displayName: 'Text', props: { text: 'Text' }, rules: rulesForComponentType() };

const ImageComponent: UserComponent<{ src?: string; alt?: string; objectFit?: string }> = ({ src, alt = '', objectFit }) => {
  const { connectors: { connect, drag } } = useNode();
  const fit = objectFit === 'cover' || objectFit === 'contain' ? objectFit : undefined;
  return src
    ? <img ref={connectRef(connect, drag)} src={src} alt={alt} style={{ maxWidth: '100%', objectFit: fit }} />
    : <div ref={connectRef(connect, drag)} style={{ padding: 24, textAlign: 'center', border: '1px dashed #ccc', color: '#888' }}>Image</div>;
};
ImageComponent.craft = { displayName: 'Image', props: { src: '', alt: '' }, rules: rulesForComponentType() };

const BUTTON_STYLE: Record<string, React.CSSProperties> = {
  primary: { background: 'var(--popup-button-bg, #111)', color: 'var(--popup-button-text, #fff)', border: 'none', borderRadius: 8, padding: '10px 18px' },
  secondary: { background: '#fff', color: '#111', border: '1px solid #111', borderRadius: 8, padding: '10px 18px' },
  link: { background: 'transparent', color: 'var(--popup-link-text, #111)', border: 'none', padding: '10px 0', textDecoration: 'underline' },
};
const ButtonComponent: UserComponent<{ label?: string; action?: unknown; style?: string; background?: string; color?: string; borderRadius?: number }> = (props) => {
  const { label = 'Button', style } = props;
  const { connectors: { connect, drag } } = useNode();
  return <button type="button" ref={connectRef(connect, drag)} style={{ ...(BUTTON_STYLE[style ?? 'primary'] ?? BUTTON_STYLE.primary), ...baseStyle(props) }}>{label}</button>;
};
ButtonComponent.craft = { displayName: 'Button', props: { label: 'Button', action: { type: 'close' } }, rules: rulesForComponentType() };

function fieldComponent(displayName: string, inputType: string): UserComponent<{ label?: string; name?: string }> {
  const Field: UserComponent<{ label?: string; name?: string }> = ({ label = displayName }) => {
    const { connectors: { connect, drag } } = useNode();
    return <label ref={connectRef(connect, drag)}><span>{label}</span><input type={inputType} readOnly /></label>;
  };
  Field.craft = { displayName, props: { label: displayName, name: displayName.toLowerCase().replace(/\s+/g, '_') }, rules: rulesForComponentType() };
  return Field;
}
const InputField = fieldComponent('Input Field', 'text');
const EmailField = fieldComponent('Email Field', 'email');
const PhoneField = fieldComponent('Phone Field', 'tel');

const Checkbox: UserComponent<{ label?: string; name?: string }> = ({ label = 'Checkbox' }) => {
  const { connectors: { connect, drag } } = useNode();
  return <label ref={connectRef(connect, drag)}><input type="checkbox" readOnly /><span>{label}</span></label>;
};
Checkbox.craft = { displayName: 'Checkbox', props: { label: 'Checkbox', name: 'opt_in' }, rules: rulesForComponentType() };

const Divider: UserComponent = () => {
  const { connectors: { connect, drag } } = useNode();
  return <hr ref={connectRef(connect, drag)} />;
};
Divider.craft = { displayName: 'Divider', props: {}, rules: rulesForComponentType() };

const Spacer: UserComponent<{ height?: number }> = ({ height = 16 }) => {
  const { connectors: { connect, drag } } = useNode();
  return <div ref={connectRef(connect, drag)} style={{ height, background: 'repeating-linear-gradient(45deg,#eee,#eee 4px,#fff 4px,#fff 8px)' }} />;
};
Spacer.craft = { displayName: 'Spacer', props: { height: 16 }, rules: rulesForComponentType() };

const Countdown: UserComponent<{ endsAt?: string; expiredBehavior?: string }> = () => {
  const { connectors: { connect, drag } } = useNode();
  return <div ref={connectRef(connect, drag)} role="timer">00:00:00</div>;
};
Countdown.craft = { displayName: 'Countdown', props: { endsAt: new Date(Date.now() + 3600_000).toISOString(), expiredBehavior: 'hide' }, rules: rulesForComponentType() };

const CouponCode: UserComponent<{ code?: string }> = ({ code = 'CODE10' }) => {
  const { connectors: { connect, drag } } = useNode();
  return <div ref={connectRef(connect, drag)}><code>{code}</code></div>;
};
CouponCode.craft = { displayName: 'Coupon Code', props: { code: 'CODE10' }, rules: rulesForComponentType() };

const CloseButton: UserComponent = () => {
  const { connectors: { connect, drag } } = useNode();
  return <button type="button" ref={connectRef(connect, drag)} aria-label="Close">×</button>;
};
CloseButton.craft = { displayName: 'Close Button', props: {}, rules: rulesForComponentType() };

const ConsentCheckbox: UserComponent<{ label?: string; category?: string }> = ({ label = 'I agree to receive marketing messages' }) => {
  const { connectors: { connect, drag } } = useNode();
  return <label ref={connectRef(connect, drag)}><input type="checkbox" readOnly /><span>{label}</span></label>;
};
ConsentCheckbox.craft = { displayName: 'Consent Checkbox', props: { category: 'website_marketing', label: 'I agree to receive marketing messages' }, rules: rulesForComponentType() };

const Container: UserComponent<{ children?: React.ReactNode; background?: string; color?: string; borderRadius?: number; padding?: number }> = (props) => {
  const { children } = props;
  const { connectors: { connect, drag } } = useNode();
  const empty = React.Children.count(children) === 0;
  return (
    <div ref={connectRef(connect, drag)} style={{ minHeight: 24, ...baseStyle(props) }}>
      {empty
        ? <div style={{ padding: 16, textAlign: 'center', color: '#999', fontSize: 13, border: '1px dashed #ddd', borderRadius: 6 }}>Drag or click a component to add it here</div>
        : children}
    </div>
  );
};
Container.craft = { displayName: 'Container', isCanvas: true, props: {}, rules: rulesForComponentType() };

const Columns: UserComponent<{ count?: number; children?: React.ReactNode }> = ({ count = 2, children }) => {
  const { connectors: { connect, drag } } = useNode();
  return <div ref={connectRef(connect, drag)} style={{ display: 'grid', gridTemplateColumns: `repeat(${count}, 1fr)`, gap: 12 }}>{children}</div>;
};
Columns.craft = { displayName: 'Columns', isCanvas: true, props: { count: 2 }, rules: rulesForComponentType() };

const FormComponent: UserComponent<{ children?: React.ReactNode; submitAction?: unknown }> = ({ children }) => {
  const { connectors: { connect, drag } } = useNode();
  return <div ref={connectRef(connect, drag)} style={{ minHeight: 24, border: '1px dashed #ccc', padding: 8 }}>{children}</div>;
};
FormComponent.craft = { displayName: 'Form', isCanvas: true, props: { submitAction: { type: 'submit_form' } }, rules: rulesForComponentType() };

const Step: UserComponent<{ title?: string; children?: React.ReactNode }> = ({ title = 'Step', children }) => {
  const { id, connectors: { connect, drag } } = useNode();
  const { activeStepId } = useStepIsolation();
  // `activeStepId === null` means no isolation is in effect (every non-multi_step surface, or a
  // multi_step campaign before StepStrip has picked a default) - every step then renders normally. Once
  // isolation is active, a step that isn't the active one stays mounted and Craft-connected (so selection,
  // drag/drop and the Layers panel keep tracking it exactly as before) but visually hidden - the editor-side
  // analogue of `popupPlacement.ts`'s `renderStepBody()` showing one step's markup at a time in production.
  const isolated = activeStepId !== null && activeStepId !== id;
  return (
    <div
      ref={connectRef(connect, drag)}
      data-testid={`step-body-${id}`}
      data-isolated={isolated}
      style={{ minHeight: 24, ...(isolated ? { display: 'none' } : {}) }}
    >
      <strong>{title}</strong>{children}
    </div>
  );
};
Step.craft = { displayName: 'Step', isCanvas: true, props: { title: 'Step' }, rules: rulesForComponentType() };

/** What a node whose type isn't in this resolver map (a future schema version's component, same
 * forward-compatibility case `popupRender.ts`'s own placeholder handles) shows in the editor — visible
 * here, unlike the silent SDK placeholder, since an editor should tell a marketer something exists that
 * this version of the tool cannot yet edit, rather than hiding it. */
const Unknown: UserComponent = () => {
  const { connectors: { connect, drag }, data } = useNode((node) => ({ data: node.data }));
  return (
    <div ref={connectRef(connect, drag)} style={{ padding: 12, border: '1px dashed #c00', color: '#c00', fontSize: 12 }}>
      Unsupported component ({String(data.custom?.msType ?? 'unknown')}) — upgrade the editor to edit this.
    </div>
  );
};
Unknown.craft = { displayName: 'Unsupported' };

export const CRAFT_RESOLVER: Record<string, UserComponent> = {
  heading: Heading,
  text: Text,
  image: ImageComponent,
  button: ButtonComponent,
  input_field: InputField,
  email_field: EmailField,
  phone_field: PhoneField,
  checkbox: Checkbox,
  divider: Divider,
  spacer: Spacer,
  countdown: Countdown,
  coupon_code: CouponCode,
  close_button: CloseButton,
  consent_checkbox: ConsentCheckbox,
  container: Container,
  columns: Columns,
  form: FormComponent,
  step: Step,
  [UNKNOWN_RESOLVED_NAME]: Unknown,
};
