import { describe, expect, it } from 'vitest';
import { detectPushSupport, homeScreenAppWorks, urlBase64ToUint8Array } from './pushSupport.js';

const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0';
const SAFARI_MACOS_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15';
const SAFARI_IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1';
const CHROME_IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1';

function host(over: Record<string, unknown> = {}) {
  return {
    navigator: { serviceWorker: {}, userAgent: CHROME_UA, maxTouchPoints: 0 },
    PushManager: function PushManager() { /* stub constructor */ },
    Notification: function Notification() { /* stub constructor */ },
    matchMedia: () => ({ matches: false }),
    ...over,
  } as never;
}

describe('detectPushSupport', () => {
  it('supports Chrome, Edge and Firefox desktop directly', () => {
    expect(detectPushSupport(host({ navigator: { serviceWorker: {}, userAgent: CHROME_UA } }))).toBe('supported');
    expect(detectPushSupport(host({ navigator: { serviceWorker: {}, userAgent: FIREFOX_UA } }))).toBe('supported');
  });

  it('supports Safari on macOS directly', () => {
    expect(detectPushSupport(host({ navigator: { serviceWorker: {}, userAgent: SAFARI_MACOS_UA } }))).toBe('supported');
  });

  it('needs a Home Screen install for Safari on iOS, not yet standalone', () => {
    const result = detectPushSupport(host({
      navigator: { userAgent: SAFARI_IOS_UA }, // no serviceWorker/PushManager in real mobile Safari
      PushManager: undefined,
    }));
    expect(result).toBe('needs_home_screen_install');
  });

  it('is supported on iOS Safari once running standalone (added to the Home Screen)', () => {
    const result = detectPushSupport(host({
      navigator: { serviceWorker: {}, userAgent: SAFARI_IOS_UA, standalone: true },
    }));
    expect(result).toBe('supported');
  });

  it('is also supported via the display-mode: standalone media query', () => {
    const result = detectPushSupport(host({
      navigator: { serviceWorker: {}, userAgent: SAFARI_IOS_UA },
      matchMedia: () => ({ matches: true }),
    }));
    expect(result).toBe('supported');
  });

  it('treats Chrome on iOS the same as any other iOS browser shell (no path to push)', () => {
    const result = detectPushSupport(host({
      navigator: { userAgent: CHROME_IOS_UA },
      PushManager: undefined,
    }));
    expect(result).toBe('unsupported');
  });

  it('is unsupported with no serviceWorker/PushManager/Notification at all', () => {
    expect(detectPushSupport(host({ navigator: { userAgent: CHROME_UA }, PushManager: undefined, Notification: undefined }))).toBe('unsupported');
  });
});

describe('urlBase64ToUint8Array', () => {
  it('decodes a base64url VAPID key to the expected byte length', () => {
    const key = 'BEl62iUYgUivxIkv69yViEuiBIa40HI0DLLuxxTx4ywHEzOazZVutdQAXAmLnGiyMk5Y9iuQT3zaCGI2P_yO8Yc';
    const bytes = urlBase64ToUint8Array(key);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(65); // an uncompressed P-256 point
    expect(bytes[0]).toBe(0x04);
  });

  it('round-trips padding for a length not a multiple of 4', () => {
    const bytes = urlBase64ToUint8Array('YQ'); // 'a', needs 2 chars of padding
    expect(Array.from(bytes)).toEqual([97]);
  });
});

describe('homeScreenAppWorks', () => {
  const safari = (version: string) => SAFARI_IOS_UA.replace('Version/17.1', `Version/${version}`);
  const page = (version: string, tags: Record<string, Record<string, string>> = {}, manifest?: unknown) => ({
    navigator: { userAgent: safari(version) },
    document: { baseURI: 'https://shop.example.com/a/b', querySelector: (s: string) => (tags[s] ? { getAttribute: (n: string) => tags[s]![n] ?? null } : null) },
    fetch: async (url: string) => {
      if (url !== 'https://shop.example.com/app.webmanifest') throw new Error(`unexpected ${url}`);
      return { json: async () => { if (manifest === undefined) throw new Error('not JSON'); return manifest; } };
    },
  }) as never;
  const LINK = { 'link[rel~="manifest"]': { href: '/app.webmanifest' } };
  const META = { 'meta[name="apple-mobile-web-app-capable"]': { content: 'Yes' } };

  it('is true from iOS 26 for every site, and never before 16.4', async () => {
    expect(await homeScreenAppWorks(page('26.0'))).toBe(true);
    expect(await homeScreenAppWorks(page('16.3', LINK, { display: 'standalone' }))).toBe(false);
    expect(await homeScreenAppWorks(page('15.6', META))).toBe(false);
  });

  it('in between, only for a site that says it is an app: otherwise the icon opens Safari and nothing is won', async () => {
    expect(await homeScreenAppWorks(page('17.1'))).toBe(false);
    expect(await homeScreenAppWorks(page('16.4', META))).toBe(true);
    expect(await homeScreenAppWorks(page('18.5', LINK, { display: 'standalone' }))).toBe(true);
    expect(await homeScreenAppWorks(page('18.5', LINK, { display: 'fullscreen' }))).toBe(true);
    for (const manifest of [{ display: 'browser' }, {}, null, undefined]) expect(await homeScreenAppWorks(page('18.5', LINK, manifest))).toBe(false);
  });
});
