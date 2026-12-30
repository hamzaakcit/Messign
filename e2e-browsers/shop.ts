import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { consentTransition } from '../server/src/engage/website/consent.js';

/**
 * A small shop for the browser tests (PX-14): real pages, the real SDK files and the real notification file, served from
 * this computer, so that a service worker runs as it does on a shop's own site. Only the Messign API is played here; the
 * API itself has its own tests. The shop is on `localhost` and the API on `127.0.0.1`, so every call crosses an origin.
 */

const PUBLIC = path.resolve(__dirname, '..', 'client', 'public');
/** `SHOP_SDK=<folder>` serves another build of the script, for example the one of the release before this one. */
const SDK = process.env.SHOP_SDK ? path.resolve(process.env.SHOP_SDK) : path.join(PUBLIC, 'sdk', 'v1');
const MEDIA = path.join(__dirname, 'media');
const MEDIA_TYPES: Record<string, string> = { '.webp': 'image/webp', '.gif': 'image/gif', '.webm': 'video/webm' };
const API_IN_FILES = 'https://server-production-7283.up.railway.app';
const API = '/api/engage/website/v1';
export const SITE_KEY = `msk_abcdefgh_Qz7_${'0'.repeat(28)}`;
const FAR = '2099-01-01T00:00:00.000Z';

export interface ShopCampaign { format: string; document: unknown; trigger?: Record<string, unknown> }
export interface ApiCall { path: string; body: Record<string, unknown> }

export interface Shop {
  origin: string;
  api: string;
  /** What the browsers sent to the API, oldest first. */
  calls: ApiCall[];
  /** The pop-up of the next page view. */
  campaign: ShopCampaign | null;
  /** The key a browser subscribes with. */
  publicKey: string;
  /** What each browser's consent subject has decided, kept by the server's own rule. */
  decisions: Map<string, Map<string, 'granted' | 'denied' | 'withdrawn'>>;
  /** The pictures and videos that browsers asked for, oldest first. */
  media: string[];
  /** More for the `<head>` of every page. */
  head: string;
  close(): Promise<void>;
}

/** A service worker of the shop's own, as an app or another tool would bring: it answers one address by itself. */
const SHOP_WORKER = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => { if (new URL(e.request.url).pathname === '/from-the-worker') e.respondWith(new Response('shop worker')); });`;

const page = (shop: Shop, pathname: string): string => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Shop ${pathname}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">${shop.head}
<script>window.Messign=window.Messign||function(){(Messign.q=Messign.q||[]).push(arguments)};Messign('init',{siteKey:'${SITE_KEY}'});Messign('popups');</script>
<script async src="${shop.origin}/sdk/v1/loader.js"></script></head>
<body style="margin:0;font-family:sans-serif"><h1>Shop</h1><button id="push" onclick="Messign('pushSubscribe',{onResult:(r)=>{document.title='push: '+r}})">Bildirim al</button>
${'<p style="padding:0 16px">Ürün açıklaması. Yeni sezon ürünleri mağazada.</p>'.repeat(60)}</body></html>`;

/** All or nothing, as the real API: one choice that is not allowed refuses the whole save. */
function saveConsent(shop: Shop, body: Record<string, unknown>): [number, unknown] {
  const next = new Map(shop.decisions.get(String(body.clientConsentId)) ?? []);
  for (const { category, decision } of body.choices as Array<{ category: string; decision: 'granted' | 'denied' | 'withdrawn' }>) {
    if (consentTransition(next.get(category) ?? 'unset', decision) === 'reject') return [409, { error: 'Decision is not allowed', code: 'invalid_transition' }];
    next.set(category, decision);
  }
  shop.decisions.set(String(body.clientConsentId), next);
  return [200, { receiptId: randomUUID(), recordedAt: new Date().toISOString() }];
}

function answer(shop: Shop, name: string, body: Record<string, unknown>): [number, unknown] {
  if (name === '/resolve') return [200, { installationId: '11111111-1111-4111-8111-111111111111', environment: 'production', mode: 'live', audience: 'live' }];
  if (name === '/consent/policy') return [200, { version: 1, categories: ['essential', 'analytics', 'website_marketing'], textHash: 'ab'.repeat(32), policyText: 'Test policy.' }];
  if (name === '/consent') return saveConsent(shop, body);
  if (name === '/visitors') return [201, { visitorToken: `mvi_${'a'.repeat(43)}`, expiresAt: FAR, creationId: body.creationId }];
  if (name === '/visitors/validate') return [200, { status: 'active', expiresAt: FAR }];
  if (name === '/events') return [200, { results: ((body.events ?? []) as Array<{ clientEventId: string }>).map((e) => ({ clientEventId: e.clientEventId, accepted: true })) }];
  if (name === '/push/config') return [200, { publicKey: shop.publicKey, timeZone: true }];
  if (name === '/push/subscribe') return [200, { subscriptionId: randomUUID(), status: 'active', renewToken: 'renew-token' }];
  if (name === '/push/unsubscribe') return [200, { status: 'revoked' }];
  if (name === '/push/status') return [200, { eligible: true, subscribed: true, renewToken: 'renew-token' }];
  if (name === '/push/renew') return [200, { status: 'active' }];
  if (name === '/push/click') return [200, {}];
  if (name.endsWith('/leads')) return [201, { status: 'saved' }];
  if (name === '/popup-campaigns') {
    const c = shop.campaign;
    return [200, { pushAskAgainDays: 14, campaigns: c ? [{
      campaignId: '22222222-2222-4222-8222-222222222222', trigger: c.trigger ?? { type: 'page_load' }, frequencyCaps: {}, priority: 0,
      variants: [{ variantId: '33333333-3333-4333-8333-333333333333', trafficWeight: 100, versionId: '44444444-4444-4444-8444-444444444444', format: c.format, designDocument: c.document }],
    }] : [] }];
  }
  return [404, { error: name }];
}

async function serve(shop: Shop, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { pathname } = new URL(req.url ?? '/', shop.origin);
  const send = (status: number, type: string, body: string | Buffer, headers: Record<string, string> = {}): void => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
    res.end(body);
  };
  if (pathname.startsWith(API)) {
    const cors = { 'Access-Control-Allow-Origin': req.headers.origin ?? '*', 'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] ?? '*', 'Access-Control-Allow-Methods': 'GET, POST' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
    let text = '';
    for await (const chunk of req) text += String(chunk);
    const body = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
    const name = pathname.slice(API.length);
    shop.calls.push({ path: name, body });
    const [status, json] = answer(shop, name, body);
    send(status, 'application/json', JSON.stringify(json), cors);
    return;
  }
  const js = (body: string): void => send(200, 'application/javascript', body.split(API_IN_FILES).join(shop.api), { 'Access-Control-Allow-Origin': '*' });
  if (pathname === '/messign-push-sw.js') return js(readFileSync(path.join(PUBLIC, 'messign-push-sw.js'), 'utf8'));
  if (pathname === '/shop-worker.js') return js(SHOP_WORKER);
  if (pathname.startsWith('/sdk/v1/')) {
    const file = path.join(SDK, path.basename(pathname));
    return existsSync(file) ? js(readFileSync(file, 'utf8')) : send(404, 'text/plain', 'no such file');
  }
  if (pathname.startsWith('/media/')) {
    const file = path.join(MEDIA, path.basename(pathname));
    shop.media.push(path.basename(pathname));
    if (!existsSync(file)) return send(404, 'text/plain', 'no such file');
    const body = readFileSync(file);
    // Safari asks for a video piece by piece, and does not play one from a server that cannot answer so.
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const from = range ? Number(range[1]) : 0;
    const to = range?.[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    return send(range ? 206 : 200, MEDIA_TYPES[path.extname(file)] ?? 'application/octet-stream', body.subarray(from, to + 1),
      { 'Accept-Ranges': 'bytes', ...(range ? { 'Content-Range': `bytes ${from}-${to}/${body.length}` } : {}) });
  }
  if (pathname === '/favicon.ico' || pathname === '/from-the-worker') return send(404, 'text/plain', 'from the server');
  send(200, 'text/html; charset=utf-8', page(shop, pathname));
}

export async function openShop(): Promise<Shop> {
  if (!existsSync(SDK) || !readdirSync(SDK).includes('loader.js')) throw new Error('Build the SDK first: node client/scripts/build-sdk.mjs');
  const shop: Shop = { origin: '', api: '', calls: [], media: [], campaign: null, publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa40HI0DLLuxxTx4ywHEzOazZVutdQAXAmLnGiyMk5Y9iuQT3zaCGI2P_yO8Yc', decisions: new Map(), head: '', close: async () => undefined };
  const server: Server = createServer((req, res) => { serve(shop, req, res).catch((err: unknown) => { res.writeHead(500); res.end(String(err)); }); });
  await new Promise<void>((ready) => { server.listen(0, '127.0.0.1', ready); });
  const { port } = server.address() as AddressInfo;
  shop.origin = `http://localhost:${port}`;
  shop.api = `http://127.0.0.1:${port}`;
  shop.close = () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); });
  return shop;
}

/** The visitor has accepted everything in the consent bar. */
export const accepted = (shop: Shop): { key: string; value: string } => ({
  key: `msdk:v1:consent:${encodeURIComponent(shop.origin)}:msk_abcdefgh`,
  value: JSON.stringify({ v: 1, clientConsentId: '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f', policyVersion: 1, decisions: { essential: 'granted', analytics: 'granted', website_marketing: 'granted' },
    pending: null, receiptId: '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f', recordedAt: '2026-12-27T00:00:00.000Z', previous: null }),
});
