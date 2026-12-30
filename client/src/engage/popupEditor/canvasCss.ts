import { POPUP_CSS } from '../../../../sdk/src/popupPlacement.js';

/**
 * The website's own style sheet for pop-ups, limited to the editor's canvas, so that both draw the same thing.
 *
 * On the website the pop-up sits in a shadow root, where no style of the page reaches it. The canvas is an ordinary part
 * of the app (Craft.js and the drag marks need that), so the app's styles are taken back first: `all: revert` leaves what
 * a browser does by itself. The canvas is not a window either: the rules for a phone follow its own phone view, and what
 * the website fixes to the window sits in the simulated page, which grows with the pop-up so that every part can be reached.
 *
 * A drawing is left alone: for a browser its lines (`d`) are a style as well, and would be gone.
 *
 * `revert` also takes back what the browser makes of the `draggable` attribute, so dragging is switched on again below.
 */
const CANVAS = '.ms-canvas';
const PHONE_MAX_PX = 520;

/** Puts `scope` in front of every selector. Rules for a phone get `phoneScope`; other conditions and animations are left out. */
export function scopeCss(css: string, scope: string, phoneScope: string): string {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let out = '';
  let at = 0;
  while (at < source.length) {
    const open = source.indexOf('{', at);
    if (open < 0) break;
    let close = open + 1;
    for (let depth = 1; depth > 0 && close < source.length; close += 1) depth += source[close] === '{' ? 1 : source[close] === '}' ? -1 : 0;
    const selector = source.slice(at, open).trim();
    const body = source.slice(open + 1, close - 1);
    at = close;
    if (selector.startsWith('@')) {
      const width = /^@media\s*\(max-width:\s*(\d+)px\)$/.exec(selector);
      if (width && Number(width[1]) <= PHONE_MAX_PX) out += scopeCss(body, phoneScope, phoneScope);
    } else if (!selector.startsWith(':host')) {
      out += `${selector.split(/,(?![^(]*\))/).map((s) => `${scope} ${s.trim()}`).join(', ')} {${body}}\n`;
    }
  }
  return out;
}

const BEFORE = `
${CANVAS} { display: grid; grid-template-columns: minmax(0, 1fr); color-scheme: light; }
${CANVAS} :where(.ms-doc *:not(svg):not(svg *), .ms-doc) { all: revert; }
${CANVAS} .ms-doc { font-size: 16px; font-weight: 400; line-height: normal; letter-spacing: normal; text-align: start; }
`;

const AFTER = `
${CANVAS} .ms-overlay { position: relative; z-index: auto; padding: 16px 0; border-radius: 6px; }
${CANVAS} .ms-panel { max-height: none; }
${CANVAS} .ms-panel.ms-fullscreen { height: auto; align-self: stretch; margin: -16px 0; }
${CANVAS} .ms-anchored, ${CANVAS} .ms-bar { position: relative; inset: auto !important; z-index: auto; }
${CANVAS} .ms-anchored { align-self: end; justify-self: end; margin: 16px; }
${CANVAS} .ms-anchored.ms-floating-notification { justify-self: start; margin-bottom: 72px; }
${CANVAS}.ms-phone .ms-anchored.ms-slide-in { justify-self: stretch; margin: 12px 16px 72px 12px; }
${CANVAS}.ms-phone .ms-anchored.ms-floating-notification { justify-self: stretch; margin: 12px 12px 72px 16px; }
${CANVAS} .ms-bar.ms-top { align-self: start; }
${CANVAS} .ms-bar.ms-bottom { align-self: end; }
${CANVAS} .ms-embedded { align-self: start; margin: 120px 24px 24px; }
${CANVAS} .ms-doc [draggable="true"] { -webkit-user-drag: element; user-select: none; }
${CANVAS} .ms-doc button, ${CANVAS} .ms-doc input, ${CANVAS} .ms-doc label { cursor: default; }
${CANVAS} .ms-doc [data-ms-hovered] { outline: 1px dashed #2563eb; outline-offset: 1px; }
${CANVAS} .ms-doc [data-ms-selected] { outline: 2px solid #2563eb; outline-offset: 0; box-shadow: 0 0 0 4px rgba(255,255,255,0.85); }
${CANVAS} .ms-doc[data-ms-selected], ${CANVAS} .ms-doc > [data-ms-body][data-ms-selected], ${CANVAS} .ms-edge [data-ms-selected] { outline-offset: -2px; box-shadow: none; }
${CANVAS} .ms-doc [data-ms-hidden] { opacity: 0.3; }
${CANVAS} .ms-doc .ms-empty { padding: 16px; text-align: center; font-size: 13px; opacity: 0.65; border: 1px dashed currentColor; border-radius: 6px; }
${CANVAS} .ms-doc .ms-spacer { outline: 1px dashed rgba(128,128,128,0.5); outline-offset: -1px; }
`;

// `:where`: like `@media` on the website, being on a phone gives a rule no extra weight.
export const CANVAS_CSS = BEFORE + scopeCss(POPUP_CSS, CANVAS, `${CANVAS}:where(.ms-phone)`) + AFTER;
