/**
 * The four consent categories are defined independently in three places (sdk/src/cache.ts,
 * sdk/src/schema.ts, sdk/src/banner.ts) plus here (server/src/engage/website/consent.ts), because the
 * SDK bundle and the Node server are genuinely separate build/deploy artifacts with no shared package
 * between them (server/tsconfig.json's rootDir would reject a cross-package import at build time, and
 * a new shared workspace is more ceremony than four strings justify — see
 * docs/engagement-platform/website-events-architecture.md §11.4). This test is the guard against that
 * duplication silently drifting: it reads the SDK sources as plain text (no cross-rootDir import) and
 * checks every copy lists the exact same four categories in the exact same order as the server's own.
 *
 * Phase 6a/6b added a second pair of independently-declared constants, for the same reason: the event
 * name pattern and the max serialized `properties` size are each declared once in
 * sdk/src/schema.ts (the SDK's own client-side validation) and once in
 * server/src/engage/website/events.ts (the server's authority). Checked here too.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONSENT_CATEGORIES } from '../../engage/website/consent.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const sdkSrc = path.join(repo, 'sdk', 'src');
const serverSrc = path.join(repo, 'server', 'src');

function quotedList(source: string, declaration: RegExp): string[] {
  const match = declaration.exec(source);
  if (!match) throw new Error(`declaration not found: ${declaration}`);
  const body = match[1]!;
  return [...body.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]!);
}

function declared(source: string, declaration: RegExp, file: string): string {
  const match = declaration.exec(source);
  if (!match) throw new Error(`declaration not found in ${file}: ${declaration}`);
  return match[1]!;
}

describe('website consent category lists stay in sync across the SDK and the server', () => {
  it('server/src/engage/website/consent.ts is the four documented categories, in order', () => {
    expect(CONSENT_CATEGORIES).toEqual(['essential', 'analytics', 'personalization', 'website_marketing']);
  });

  it('sdk/src/cache.ts CONSENT_CATEGORIES matches', () => {
    const source = fs.readFileSync(path.join(sdkSrc, 'cache.ts'), 'utf8');
    expect(quotedList(source, /export const CONSENT_CATEGORIES = \[([^\]]+)\]/)).toEqual([...CONSENT_CATEGORIES]);
  });

  it('sdk/src/schema.ts CATEGORIES matches', () => {
    const source = fs.readFileSync(path.join(sdkSrc, 'schema.ts'), 'utf8');
    expect(quotedList(source, /const CATEGORIES = \[([^\]]+)\]/)).toEqual([...CONSENT_CATEGORIES]);
  });

  it('sdk/src/banner.ts display category ids match, in the order they render', () => {
    const source = fs.readFileSync(path.join(sdkSrc, 'banner.ts'), 'utf8');
    const block = /const CATEGORIES: readonly Category\[\] = \[([\s\S]+?)\n\];/.exec(source);
    if (!block) throw new Error('banner.ts CATEGORIES block not found');
    const ids = [...block[1]!.matchAll(/id: '([a-z_]+)'/g)].map((m) => m[1]!);
    expect(ids).toEqual([...CONSENT_CATEGORIES]);
  });

  it('the event name pattern matches between sdk/src/schema.ts and server/src/engage/website/events.ts', () => {
    const sdk = fs.readFileSync(path.join(sdkSrc, 'schema.ts'), 'utf8');
    const server = fs.readFileSync(path.join(serverSrc, 'engage', 'website', 'events.ts'), 'utf8');
    const sdkPattern = declared(sdk, /const EVENT_NAME_RE = (\/.+?\/);/, 'sdk/src/schema.ts');
    const serverPattern = declared(server, /const EVENT_NAME_RE = (\/.+?\/);/, 'server/src/engage/website/events.ts');
    expect(sdkPattern).toBe(serverPattern);
  });

  it('the max properties size matches between sdk/src/schema.ts and server/src/engage/website/events.ts', () => {
    const sdk = fs.readFileSync(path.join(sdkSrc, 'schema.ts'), 'utf8');
    const server = fs.readFileSync(path.join(serverSrc, 'engage', 'website', 'events.ts'), 'utf8');
    const sdkMax = declared(sdk, /const MAX_PROPERTIES_JSON = (\d+);/, 'sdk/src/schema.ts');
    const serverMax = declared(server, /const MAX_PROPERTIES_JSON = (\d+);/, 'server/src/engage/website/events.ts');
    expect(Number(sdkMax)).toBe(Number(serverMax));
  });
});
