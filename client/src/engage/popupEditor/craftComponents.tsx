import React from 'react';
import { ROOT_NODE, useEditor, useNode, type UserComponent } from '@craftjs/core';
import { panelMedia, pictureParts, popupNodeStyle } from '../../../../sdk/src/popupLook.js';
import { renderCornerBadge, renderIcon, renderStepProgress, renderTestimonial } from '../../../../sdk/src/popupParts.js';
import { formatCountdown, stepCount } from '../../../../sdk/src/popupRender.js';
import { UNKNOWN_RESOLVED_NAME } from './craftSchema.js';
import { rulesForComponentType } from './structuralRules.js';
import { useCanvas, useSteps } from './FormatCanvas.js';
import { resolveResponsiveProps, type ResponsiveOverrides } from './responsiveOverrides.js';
import { useStepIsolation } from './stepIsolation.js';

/**
 * Craft.js "user components" (Phase 8D.1): what the editor's canvas draws, selects and drags. Each one gives the same
 * elements with the same classes as `sdk/src/popupRender.ts`, and the canvas has the website's style sheet
 * (canvasCss.ts), so a pop-up looks here as it does on the website. When an element there changes, change it here too.
 * What a visitor sees is always the output of `popupRender.ts`, never of this file.
 */

interface Drawn { ref: (el: HTMLElement | null) => void; className: string; style: React.CSSProperties }

/**
 * What every component on the canvas has: the connection to Craft, the class and style of the website, the settings for
 * the phone or tablet that the canvas shows, and the marks for "selected" and "under the mouse".
 */
function useDrawn(type: string, props: object, extraClass = ''): Drawn {
  const { connectors: { connect, drag }, selected, hovered } = useNode((node) => ({ selected: node.events.selected, hovered: node.events.hovered }));
  const { viewport } = useCanvas();
  const own = props as Record<string, unknown>;
  const style: Record<string, string | number> = { ...popupNodeStyle(type, own) };
  const responsive = own.responsive as ResponsiveOverrides | undefined;
  const here = responsive && viewport !== 'desktop' ? resolveResponsiveProps(own, responsive, viewport) : {};
  if (here.align) style.textAlign = here.align;
  if (here.fontSize !== undefined) style.fontSize = here.fontSize;
  if (here.padding !== undefined) style.padding = here.padding;
  if (here.widthPercent !== undefined) style.width = `${here.widthPercent}%`;
  return {
    ref: (el) => { if (el) connect(drag(el)); },
    className: `ms-c-${type}${extraClass ? ` ${extraClass}` : ''}`,
    style: style as React.CSSProperties,
    ...(selected ? { 'data-ms-selected': '' } : hovered ? { 'data-ms-hovered': '' } : {}),
    // Not on the page at this width. It stays faintly in sight, or nobody could select it to show it again.
    ...(here.hidden ? { 'data-ms-hidden': '' } : {}),
  };
}
/** A field on the canvas is there to be selected, not to be filled in. */
const inert = { readOnly: true, tabIndex: -1 } as const;
const stay = (e: React.SyntheticEvent): void => e.preventDefault();

const Empty = ({ children = 'Drag or click a component to add it here' }: { children?: string }): JSX.Element => <div className="ms-empty">{children}</div>;

const Heading: UserComponent<{ text?: string; level?: number; align?: string; color?: string }> = (props) => {
  const { text = 'Heading', level = 2 } = props;
  const Tag = (`h${Math.min(6, Math.max(1, level))}` as unknown) as 'h1';
  return <Tag {...useDrawn('heading', props)}>{text}</Tag>;
};
Heading.craft = { displayName: 'Heading', props: { text: 'Heading', level: 2 }, rules: rulesForComponentType() };

const Text: UserComponent<{ text?: string; align?: string; color?: string }> = (props) => <p {...useDrawn('text', props)}>{props.text ?? 'Text'}</p>;
Text.craft = { displayName: 'Text', props: { text: 'Text' }, rules: rulesForComponentType() };

const ImageComponent: UserComponent<{ src?: string; alt?: string; objectFit?: string; fill?: boolean }> = (props) => {
  const { src, alt = '', objectFit } = props;
  const { ref, style, ...drawn } = useDrawn('image', props, props.fill ? 'ms-fill' : '');
  const fit = objectFit === 'cover' || objectFit === 'contain' ? objectFit : undefined;
  const parts = src ? pictureParts(props as Record<string, unknown>) : null;
  if (parts) {
    return (
      <span ref={ref} {...drawn} className={`${drawn.className} ms-pic${parts.sized ? ' ms-sized' : ''}`} style={style}>
        <img src={src} alt={alt} draggable={false} style={{ maxWidth: '100%', objectFit: fit, ...parts.img } as React.CSSProperties} />
        {parts.over && <span style={parts.over as React.CSSProperties} />}
      </span>
    );
  }
  return src
    ? <img ref={ref} {...drawn} src={src} alt={alt} style={{ maxWidth: '100%', objectFit: fit, ...style }} />
    : <div ref={ref} {...drawn} style={{ padding: 24, textAlign: 'center', border: '1px dashed currentColor', opacity: 0.65 }}>Image</div>;
};
ImageComponent.craft = { displayName: 'Image', props: { src: '', alt: '' }, rules: rulesForComponentType() };

const ButtonComponent: UserComponent<{ label?: string; action?: unknown; style?: string; background?: string; color?: string; borderRadius?: number }> = (props) => {
  const { label = 'Button', style } = props;
  return <button type="button" tabIndex={-1} {...useDrawn('button', props, style === 'secondary' || style === 'link' ? `ms-style-${style}` : '')}>{label}</button>;
};
ButtonComponent.craft = { displayName: 'Button', props: { label: 'Button', action: { type: 'close' } }, rules: rulesForComponentType() };

function fieldComponent(displayName: string, type: string, inputType: string): UserComponent<{ label?: string; name?: string; placeholder?: string }> {
  const Field: UserComponent<{ label?: string; name?: string; placeholder?: string }> = (props) => (
    <label {...useDrawn(type, props)} onClick={stay}><span>{props.label ?? displayName}</span><input type={inputType} placeholder={props.placeholder} {...inert} /></label>
  );
  Field.craft = { displayName, props: { label: displayName, name: displayName.toLowerCase().replace(/\s+/g, '_') }, rules: rulesForComponentType() };
  return Field;
}
const InputField = fieldComponent('Input Field', 'input_field', 'text');
const EmailField = fieldComponent('Email Field', 'email_field', 'email');
const PhoneField = fieldComponent('Phone Field', 'phone_field', 'tel');

const Checkbox: UserComponent<{ label?: string; name?: string }> = (props) => (
  <label {...useDrawn('checkbox', props, 'ms-checkbox-row')} onClick={stay}><input type="checkbox" {...inert} /><span>{props.label ?? 'Checkbox'}</span></label>
);
Checkbox.craft = { displayName: 'Checkbox', props: { label: 'Checkbox', name: 'opt_in' }, rules: rulesForComponentType() };

const Divider: UserComponent = (props) => <hr {...useDrawn('divider', props)} />;
Divider.craft = { displayName: 'Divider', props: {}, rules: rulesForComponentType() };

const Spacer: UserComponent<{ height?: number }> = (props) => {
  const { style, ...drawn } = useDrawn('spacer', props, 'ms-spacer');
  return <div {...drawn} style={{ height: Math.max(0, Math.min(400, props.height ?? 16)), ...style }} />;
};
Spacer.craft = { displayName: 'Spacer', props: { height: 16 }, rules: rulesForComponentType() };

const Countdown: UserComponent<{ endsAt?: string; expiredBehavior?: string; expiredMessage?: string }> = (props) => {
  const drawn = useDrawn('countdown', props);
  const { language } = useCanvas();
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = Date.parse(props.endsAt ?? '') - now;
  // Once it is over the website shows the message or nothing. Here the component has to stay in sight.
  const over = props.expiredBehavior === 'show_message' ? props.expiredMessage || 'Offer expired' : '00:00:00';
  return <div {...drawn} role="timer" aria-live="off">{left > 0 ? formatCountdown(left, language) : over}</div>;
};
Countdown.craft = { displayName: 'Countdown', props: { endsAt: new Date(Date.now() + 3600_000).toISOString(), expiredBehavior: 'hide' }, rules: rulesForComponentType() };

const CouponCode: UserComponent<{ code?: string; revealLabel?: string }> = (props) => (
  <div {...useDrawn('coupon_code', props, 'ms-coupon')}>{props.revealLabel && <span className="ms-coupon-label">{props.revealLabel}</span>}<code>{props.code ?? 'CODE10'}</code></div>
);
CouponCode.craft = { displayName: 'Coupon Code', props: { code: 'CODE10' }, rules: rulesForComponentType() };

const CloseButton: UserComponent = (props) => <button type="button" tabIndex={-1} aria-label="Close" {...useDrawn('close_button', props, 'ms-close')}>×</button>;
CloseButton.craft = { displayName: 'Close Button', props: {}, rules: rulesForComponentType() };

const ConsentCheckbox: UserComponent<{ label?: string; category?: string }> = (props) => (
  <label {...useDrawn('consent_checkbox', props, 'ms-checkbox-row')} onClick={stay}><input type="checkbox" {...inert} /><span>{props.label ?? 'I agree to receive marketing messages'}</span></label>
);
ConsentCheckbox.craft = { displayName: 'Consent Checkbox', props: { category: 'website_marketing', label: 'I agree to receive marketing messages' }, rules: rulesForComponentType() };

const EmailPermission: UserComponent<{ label?: string }> = (props) => (
  <label {...useDrawn('email_permission', props, 'ms-checkbox-row')} onClick={stay}><input type="checkbox" {...inert} /><span>{props.label ?? 'I want to receive marketing emails'}</span></label>
);
EmailPermission.craft = { displayName: 'Email Permission', props: { label: 'I want to receive marketing emails' }, rules: rulesForComponentType() };

const BARS = new Set<string>(['top_announcement_bar', 'bottom_announcement_bar']);
const Container: UserComponent<{ children?: React.ReactNode; background?: string; color?: string; borderRadius?: number; padding?: number }> = (props) => {
  const { id } = useNode();
  const { format } = useCanvas();
  const { style, ...drawn } = useDrawn('container', props);
  const root = id === ROOT_NODE;
  // The panel around the root has the gradient (popupPlacement.ts). With steps the website shows only the step, without
  // the root around it, so the root's own padding is not there either.
  const own = root && format === 'multi_step' ? {} : { ...style, ...(root && ((props as { backgroundEnd?: string }).backgroundEnd || panelMedia(props as Record<string, unknown>, BARS.has(format ?? '') ? 'ms-bar' : '')) ? { background: 'transparent' } : {}) };
  return (
    <div {...drawn} style={own} {...(root ? { 'data-ms-body': '1' } : {})}>
      {React.Children.count(props.children) === 0 ? <Empty /> : props.children}
    </div>
  );
};
Container.craft = { displayName: 'Container', isCanvas: true, props: {}, rules: rulesForComponentType() };

const Columns: UserComponent<{ count?: number; stackOnPhone?: boolean; children?: React.ReactNode }> = (props) => (
  <div {...useDrawn('columns', { count: 2, ...props }, props.stackOnPhone === true ? 'ms-stack' : '')}>{props.children}</div>
);
Columns.craft = { displayName: 'Columns', isCanvas: true, props: { count: 2 }, rules: rulesForComponentType() };

const FormComponent: UserComponent<{ children?: React.ReactNode; submitAction?: unknown }> = (props) => (
  <form {...useDrawn('form', props)} onSubmit={stay}>{React.Children.count(props.children) === 0 ? <Empty /> : props.children}</form>
);
FormComponent.craft = { displayName: 'Form', isCanvas: true, props: { submitAction: { type: 'submit_form' } }, rules: rulesForComponentType() };

const Step: UserComponent<{ title?: string; children?: React.ReactNode }> = (props) => {
  const { id } = useNode();
  const { activeStepId } = useStepIsolation();
  const { style, ...drawn } = useDrawn('step', props);
  // `activeStepId === null` means no isolation is in effect (every non-multi_step surface, or a
  // multi_step campaign before StepStrip has picked a default) - every step then renders normally. Once
  // isolation is active, a step that isn't the active one stays mounted and Craft-connected (so selection,
  // drag/drop and the Layers panel keep tracking it exactly as before) but visually hidden - the editor-side
  // analogue of `popupPlacement.ts`'s `renderStepBody()` showing one step's markup at a time in production.
  const isolated = activeStepId !== null && activeStepId !== id;
  // The title is a name for the marketer (StepStrip.tsx shows it): the website does not print it.
  return (
    <div {...drawn} data-testid={`step-body-${id}`} data-isolated={isolated} style={{ ...style, ...(isolated ? { display: 'none' } : {}) }}>
      {React.Children.count(props.children) === 0 ? <Empty /> : props.children}
    </div>
  );
};
Step.craft = { displayName: 'Step', isCanvas: true, props: { title: 'Step' }, rules: rulesForComponentType() };

/** The pictures as the website shows them, one at a time. The one selected in Layers comes into view, so that it can be edited. */
const Carousel: UserComponent<{ children?: React.ReactNode }> = (props) => {
  const { pictures } = useNode((node) => ({ pictures: node.data.nodes }));
  const { at } = useEditor((state) => ({ at: pictures.findIndex((id) => state.events.selected.has(id)) }));
  const track = React.useRef<HTMLDivElement>(null);
  const drawn = useDrawn('carousel', props);
  const turnTo = (n: number): void => { if (track.current) track.current.scrollLeft = n * track.current.clientWidth; };
  const turn = (by: number) => (): void => { if (track.current) turnTo(Math.round(track.current.scrollLeft / Math.max(1, track.current.clientWidth)) + by); };
  React.useEffect(() => { if (at >= 0) turnTo(at); }, [at, pictures.length]);
  if (pictures.length === 0) return <div {...drawn} style={{ ...drawn.style, height: 'auto' }}><Empty>Click Image to add the first picture</Empty></div>;
  return (
    <div {...drawn}>
      <div ref={track} className="ms-slides">{props.children}</div>
      {pictures.length > 1 && <><button type="button" tabIndex={-1} aria-label="Previous picture" className="ms-turn ms-back" onClick={turn(-1)}>‹</button><button type="button" tabIndex={-1} aria-label="Next picture" className="ms-turn ms-next" onClick={turn(1)}>›</button></>}
    </div>
  );
};
Carousel.craft = { displayName: 'Carousel', isCanvas: true, props: {}, rules: rulesForComponentType() };

/**
 * A component that the website's own code draws, so there is no second version of it here. React keeps the outer element,
 * which Craft selects and drags, and never looks inside. With nothing to show, visitors see nothing and the shop sees `hint`.
 */
function drawnByWebsite(type: string, displayName: string, tag: 'div' | 'figure' | 'p', defaults: Record<string, unknown>, hint: string, draw: (props: Record<string, unknown>, language: string, step: { at: number; of: number }) => HTMLElement | null): UserComponent {
  const Part: UserComponent = (props) => {
    const { language } = useCanvas();
    const made = draw(props as Record<string, unknown>, language, useSteps());
    const { ref, ...drawn } = useDrawn(type, props, made?.className ?? '');
    const box = React.useRef<HTMLElement | null>(null);
    React.useLayoutEffect(() => { if (made) box.current?.replaceChildren(...Array.from(made.childNodes)); });
    if (!made) return <div key="empty" ref={ref} {...drawn}><Empty>{hint}</Empty></div>;
    return React.createElement(tag, { key: 'made', ref: (el: HTMLElement | null): void => { box.current = el; ref(el); }, ...drawn });
  };
  Part.craft = { displayName, props: defaults, rules: rulesForComponentType() };
  return Part;
}
const Testimonial = drawnByWebsite('testimonial', 'Customer Rating', 'figure', {}, 'Add a real rating or a real quote', (p, language) => renderTestimonial(p, language));
const Icon = drawnByWebsite('icon', 'Icon', 'div', { icon: 'check' }, 'Choose an icon', (p) => renderIcon(p));
const StepProgress = drawnByWebsite('step_progress', 'Step Progress', 'div', {}, 'The progress appears with the second step', (p, language, step) => renderStepProgress(p, step, stepCount(step.at, step.of, language), language));
const CornerBadge = drawnByWebsite('corner_badge', 'Corner Badge', 'p', { text: 'Badge' }, 'Badge without text', (p) => renderCornerBadge(p));

/** What a node whose type isn't in this resolver map (a future schema version's component, same
 * forward-compatibility case `popupRender.ts`'s own placeholder handles) shows in the editor — visible
 * here, unlike the silent SDK placeholder, since an editor should tell a marketer something exists that
 * this version of the tool cannot yet edit, rather than hiding it. */
const Unknown: UserComponent = () => {
  const { connectors: { connect, drag }, data } = useNode((node) => ({ data: node.data }));
  return (
    <div ref={(el) => { if (el) connect(drag(el)); }} style={{ padding: 12, border: '1px dashed #c00', color: '#c00', fontSize: 12 }}>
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
  email_permission: EmailPermission,
  container: Container,
  columns: Columns,
  form: FormComponent,
  step: Step,
  carousel: Carousel,
  testimonial: Testimonial,
  icon: Icon,
  step_progress: StepProgress,
  corner_badge: CornerBadge,
  [UNKNOWN_RESOLVED_NAME]: Unknown,
};
