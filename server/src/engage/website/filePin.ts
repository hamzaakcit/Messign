import { BlockList, isIP } from 'node:net';
import http from 'node:http';
import https from 'node:https';
import { Resolver } from 'node:dns/promises';
import { FILE_BODY_MAX, FILE_TIMEOUT_MS } from './tokens.js';

/**
 * Resolve-then-pin for the verification file.
 * The URL is always `<stored origin>/.well-known/messign-site.txt`. The caller cannot choose it.
 * Node's http/https request is used directly so HTTP_PROXY, HTTPS_PROXY and a global fetch proxy are not consulted.
 * The socket is opened to an address that was classified safe and was still present on a second lookup.
 */

/** Where a site hosts its verification file. The admin screen shows this exact address. */
export const VERIFICATION_FILE_PATH = '/.well-known/messign-site.txt';

const BLOCK = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) BLOCK.addSubnet(net, bits, 'ipv4');
BLOCK.addAddress('255.255.255.255', 'ipv4');
BLOCK.addAddress('::', 'ipv6');
BLOCK.addAddress('::1', 'ipv6');
BLOCK.addSubnet('fc00::', 7, 'ipv6');
BLOCK.addSubnet('fe80::', 10, 'ipv6');
BLOCK.addSubnet('ff00::', 8, 'ipv6');
BLOCK.addSubnet('2001:db8::', 32, 'ipv6');

export interface AddressResolver {
  resolve4(host: string): Promise<string[]>;
  resolve6(host: string): Promise<string[]>;
}

export function systemAddressResolver(): AddressResolver {
  const r = new Resolver({ timeout: 3000, tries: 1 });
  return { resolve4: (h) => r.resolve4(h), resolve6: (h) => r.resolve6(h) };
}

/** True for loopback, private, link-local, CGNAT, documentation, multicast, reserved, and cloud metadata. */
export function isBlockedAddress(ip: string): boolean {
  const lower = ip.toLowerCase();
  const mapped = lower.startsWith('::ffff:') ? lower.slice('::ffff:'.length) : lower;
  const kind = isIP(mapped);
  if (kind === 4) return BLOCK.check(mapped, 'ipv4');
  if (isIP(lower) === 6) return BLOCK.check(lower, 'ipv6');
  return true;
}

const BENIGN = new Set(['ENOTFOUND', 'ENODATA', 'ENOENT']);

async function lookupFamily(fn: () => Promise<string[]>): Promise<{ ips: string[] } | { failed: true } | { empty: true }> {
  try {
    return { ips: await fn() };
  } catch (err) {
    const code = (err as { code?: string }).code;
    return code && BENIGN.has(code) ? { empty: true } : { failed: true };
  }
}

export type PinResult = { ip: string; family: 4 | 6 } | { error: 'lookup_failed' | 'no_address' | 'blocked_address' | 'rebinding' };

/** Two lookups. Any blocked address, on either lookup, refuses the connection. */
export async function planPinnedAddress(host: string, resolver: AddressResolver): Promise<PinResult> {
  const first = await collect(resolver, host);
  if ('error' in first) return first;
  const pin = first.ips.find((ip) => isIP(ip) === 4) ?? first.ips[0]!;
  const second = await collect(resolver, host);
  if ('error' in second) return second.error === 'blocked_address' ? { error: 'rebinding' } : second;
  if (!second.ips.includes(pin)) return { error: 'rebinding' };
  const family = isIP(pin) === 6 ? 6 : 4;
  return { ip: pin, family };
}

async function collect(resolver: AddressResolver, host: string): Promise<{ ips: string[] } | { error: 'lookup_failed' | 'no_address' | 'blocked_address' }> {
  const v4 = await lookupFamily(() => resolver.resolve4(host));
  const v6 = await lookupFamily(() => resolver.resolve6(host));
  if ('failed' in v4 || 'failed' in v6) return { error: 'lookup_failed' };
  const ips = [...('ips' in v4 ? v4.ips : []), ...('ips' in v6 ? v6.ips : [])];
  if (ips.length === 0) return { error: 'no_address' };
  if (ips.some((ip) => isBlockedAddress(ip))) return { error: 'blocked_address' };
  return { ips };
}

export type FileFetchResult = { body: Buffer } | { error: string };

/**
 * GET the verification file. Development may pin 127.0.0.1 for a localhost origin.
 * Every other origin is resolved and pinned. Redirects are not followed. TLS hostname checks stay on.
 */
export async function fetchVerificationBody(origin: string, opts: { timeoutMs?: number; resolver?: AddressResolver; allowLoopback?: boolean } = {}): Promise<FileFetchResult> {
  const timeoutMs = opts.timeoutMs ?? FILE_TIMEOUT_MS;
  let url: URL;
  try { url = new URL(origin); } catch { return { error: 'origin_invalid' }; }
  const path = VERIFICATION_FILE_PATH;
  const port = url.port === '' ? (url.protocol === 'https:' ? 443 : 80) : Number(url.port);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (local) {
    if (!opts.allowLoopback || url.protocol !== 'http:') return { error: 'blocked_address' };
    return requestOnce({ hostname: url.hostname, ip: '127.0.0.1', family: 4, port, path, tls: false, timeoutMs });
  }
  if (url.protocol !== 'https:') return { error: 'origin_invalid' };
  const pin = await planPinnedAddress(url.hostname, opts.resolver ?? systemAddressResolver());
  if ('error' in pin) return { error: pin.error };
  return requestOnce({ hostname: url.hostname, ip: pin.ip, family: pin.family, port, path, tls: true, timeoutMs });
}

function requestOnce(o: { hostname: string; ip: string; family: 4 | 6; port: number; path: string; tls: boolean; timeoutMs: number }): Promise<FileFetchResult> {
  const lib = o.tls ? https : http;
  const agent = new lib.Agent({ keepAlive: false, maxSockets: 1 });
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: FileFetchResult): void => {
      if (settled) return;
      settled = true;
      agent.destroy();
      resolve(result);
    };
    const req = (o.tls ? https : http).request({
      hostname: o.hostname,
      port: o.port,
      path: o.path,
      method: 'GET',
      agent,
      timeout: o.timeoutMs,
      servername: o.tls ? o.hostname : undefined,
      minVersion: o.tls ? 'TLSv1.2' : undefined,
      rejectUnauthorized: true,
      headers: { Host: o.port === (o.tls ? 443 : 80) ? o.hostname : `${o.hostname}:${o.port}`, Connection: 'close', Accept: 'text/plain' },
      lookup: (_hostname, options, callback) => {
        const cb = (typeof options === 'function' ? options : callback) as (err: NodeJS.ErrnoException | null, address: string, family: number) => void;
        cb(null, o.ip, o.family);
      },
    } as https.RequestOptions, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        req.destroy();
        finish({ error: 'redirect' });
        return;
      }
      if (status !== 200) {
        res.resume();
        req.destroy();
        finish({ error: `http_${status}` });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > FILE_BODY_MAX) {
          req.destroy();
          finish({ error: 'too_large' });
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => finish({ body: Buffer.concat(chunks) }));
      res.on('error', () => finish({ error: 'lookup_failed' }));
    });
    req.on('timeout', () => { req.destroy(); finish({ error: 'timeout' }); });
    req.on('error', () => finish({ error: 'lookup_failed' }));
    req.end();
  });
}
