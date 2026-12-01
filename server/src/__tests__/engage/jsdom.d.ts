/**
 * Minimal typings so engageWebsitePushE2E.integration.test.ts can typecheck without pulling the DOM lib
 * into the whole server compilation — this package has no jsdom types dependency and no "DOM" lib (unlike
 * sdk/, which has its own fuller jsdom.d.ts built on "DOM" lib types). The jsdom-emulated window only ever
 * needs to be `any` here.
 */
declare module 'jsdom' {
  export type DOMWindow = any;
  export class JSDOM {
    window: DOMWindow;
    constructor(html?: string, options?: {
      url?: string;
      runScripts?: 'dangerously' | 'outside-only';
      beforeParse?: (window: DOMWindow) => void;
    });
  }
}
