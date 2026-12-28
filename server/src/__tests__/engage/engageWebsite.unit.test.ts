import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { looksLikeApiKey } from '../../engage/apiKeys.js';
import { audienceFor } from '../../engage/website/audience.js';
import { matchVerificationTxt, verificationDnsName } from '../../engage/website/dnsVerify.js';
import { fetchVerificationBody, isBlockedAddress, planPinnedAddress } from '../../engage/website/filePin.js';
import { canonicalOrigin } from '../../engage/website/origin.js';
import { looksLikeBrowserId, looksLikeSiteKey } from '../../engage/website/tokens.js';
import { WebsiteError } from '../../engage/website/errors.js';

const now = new Date('2026-11-26T12:00:00Z');
const open = new Date(now.getTime() + 60_000);

function audience(over: Partial<Parameters<typeof audienceFor>[0]> = {}) {
  return audienceFor({
    status: 'active', mode: 'test', environment: 'production', processEnvironment: 'production',
    verificationExpiresAt: open, enrolled: true, campaignMode: 'test', now, ...over,
  });
}

describe('website origin', () => {
  it('accepts a canonical https origin and a development localhost origin', () => {
    expect(canonicalOrigin('https://shop.example.com', 'production')).toBe('https://shop.example.com');
    expect(canonicalOrigin('https://shop.example.com:8443', 'staging')).toBe('https://shop.example.com:8443');
    expect(canonicalOrigin('http://localhost:5173', 'development')).toBe('http://localhost:5173');
    expect(canonicalOrigin('http://127.0.0.1', 'development')).toBe('http://127.0.0.1');
  });

  it('rejects non-canonical origins, credentials, paths, queries, fragments and production localhost', () => {
    const bad = [
      'HTTPS://shop.example.com',
      'https://shop.example.com/',
      'https://shop.example.com:443',
      'https://user:pass@shop.example.com',
      'https://shop.example.com/path',
      'https://shop.example.com?q=1',
      'https://shop.example.com#frag',
      ' https://shop.example.com',
      'http://shop.example.com',
      'https://localhost',
      'http://localhost',
      'https://192.0.2.1',
      'https://shop.local',
      'not a url',
    ];
    for (const origin of bad) {
      expect(() => canonicalOrigin(origin, 'production'), origin).toThrow(WebsiteError);
    }
    expect(() => canonicalOrigin('http://127.0.0.1:3000', 'production')).toThrow(WebsiteError);
    expect(() => canonicalOrigin('http://localhost', 'staging')).toThrow(WebsiteError);
  });
});

describe('website audience', () => {
  it('returns test only for an enrolled test installation and live only for live', () => {
    expect(audience()).toBe('test');
    expect(audience({ enrolled: false })).toBe('none');
    expect(audience({ mode: 'live', campaignMode: 'live', enrolled: false })).toBe('live');
    expect(audience({ mode: 'test', campaignMode: 'live' })).toBe('none');
    expect(audience({ mode: 'live', campaignMode: 'test' })).toBe('none');
  });

  it('returns none when verification is closed even if the cached status would say verified', () => {
    expect(audience({ verificationExpiresAt: new Date(now.getTime() - 1) })).toBe('none');
    expect(audience({ verificationExpiresAt: null })).toBe('none');
    expect(audience({ status: 'pending' })).toBe('none');
    expect(audience({ status: 'disabled', mode: 'test' })).toBe('none');
    expect(audience({ environment: 'development' })).toBe('none');
    expect(audience({ processEnvironment: null })).toBe('none');
  });
});

describe('website dns match', () => {
  it('joins split TXT chunks and refuses an ambiguous or unequal record', () => {
    const token = 'msv_abc';
    expect(matchVerificationTxt([['messign-site-ver', 'ify=' + token]], token)).toBe('match');
    expect(matchVerificationTxt([['other'], ['messign-site-verify=' + token, '']], token)).toBe('match');
    expect(matchVerificationTxt([['messign-site-verify=' + token], ['messign-site-verify=other']], token)).toBe('ambiguous');
    expect(matchVerificationTxt([['messign-site-verify=nope']], token)).toBe('mismatch');
    expect(matchVerificationTxt([['v=spf1 -all']], token)).toBe('absent');
    expect(verificationDnsName('www.example.com')).toBe('_messign-site.www.example.com');
  });
});

describe('website address pin', () => {
  it('blocks private, loopback, link-local, metadata and mapped addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.16.0.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00:ec2::254', '::ffff:127.0.0.1', '0.0.0.0', '255.255.255.255']) {
      expect(isBlockedAddress(ip), ip).toBe(true);
    }
    expect(isBlockedAddress('1.1.1.1')).toBe(false);
    expect(isBlockedAddress('not-an-ip')).toBe(true);
  });

  it('refuses mixed public and private answers, and a second lookup that moves the pin', async () => {
    const mixed = { resolve4: async () => ['1.1.1.1', '10.0.0.8'], resolve6: async () => [] };
    expect(await planPinnedAddress('shop.example.com', mixed)).toEqual({ error: 'blocked_address' });
    let pass = 0;
    const rebound = {
      resolve4: async () => {
        pass += 1;
        return pass === 1 ? ['1.1.1.1'] : ['1.0.0.1'];
      },
      resolve6: async () => [],
    };
    expect(await planPinnedAddress('shop.example.com', rebound)).toEqual({ error: 'rebinding' });
    let second = 0;
    const metadataSecond = {
      resolve4: async () => {
        second += 1;
        return second === 1 ? ['1.1.1.1'] : ['1.1.1.1', '169.254.169.254'];
      },
      resolve6: async () => [],
    };
    expect(await planPinnedAddress('shop.example.com', metadataSecond)).toEqual({ error: 'rebinding' });
  });

  it('fails closed when one address family errors after the other returned an address', async () => {
    const resolver = {
      resolve4: async () => ['1.1.1.1'],
      resolve6: async () => { const err = new Error('fail') as NodeJS.ErrnoException; err.code = 'ESERVFAIL'; throw err; },
    };
    expect(await planPinnedAddress('shop.example.com', resolver)).toEqual({ error: 'lookup_failed' });
  });

  it('does not follow HTTP_PROXY or a redirect when fetching a pinned loopback file', async () => {
    let mode: 'ok' | 'redirect' = 'ok';
    const server = createServer((req, res) => {
      if (mode === 'redirect') {
        res.writeHead(302, { Location: 'http://127.0.0.1:1/elsewhere' });
        res.end();
        return;
      }
      res.writeHead(req.url === '/.well-known/messign-site.txt' ? 200 : 404);
      res.end('msv_pinned');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const previous = { HTTP_PROXY: process.env.HTTP_PROXY, HTTPS_PROXY: process.env.HTTPS_PROXY, http_proxy: process.env.http_proxy, https_proxy: process.env.https_proxy };
    process.env.HTTP_PROXY = 'http://127.0.0.1:1';
    process.env.HTTPS_PROXY = 'http://127.0.0.1:1';
    process.env.http_proxy = 'http://127.0.0.1:1';
    process.env.https_proxy = 'http://127.0.0.1:1';
    try {
      const result = await fetchVerificationBody(`http://127.0.0.1:${port}`, { allowLoopback: true, timeoutMs: 1000 });
      expect(result).toEqual({ body: Buffer.from('msv_pinned') });
      // By name, so the connection asks for the address, as it does for every real website.
      expect(await fetchVerificationBody(`http://localhost:${port}`, { allowLoopback: true, timeoutMs: 1000 })).toEqual({ body: Buffer.from('msv_pinned') });
      mode = 'redirect';
      const redirected = await fetchVerificationBody(`http://127.0.0.1:${port}`, { allowLoopback: true, timeoutMs: 1000 });
      expect(redirected).toEqual({ error: 'redirect' });
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('website key shapes', () => {
  it('keeps publishable site keys out of the secret api-key check', () => {
    expect(looksLikeSiteKey('msk_abcd1234_' + 'a'.repeat(32))).toBe(true);
    expect(looksLikeSiteKey('mke_abcd1234_' + 'a'.repeat(32))).toBe(false);
    expect(looksLikeApiKey('msk_abcd1234_' + 'a'.repeat(32))).toBe(false);
    expect(looksLikeApiKey('mke_abcd1234_' + 'a'.repeat(32))).toBe(true);
    expect(looksLikeBrowserId('mbt_' + 'a'.repeat(43))).toBe(true);
    expect(looksLikeBrowserId('mbt_short')).toBe(false);
  });
});
