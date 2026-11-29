/**
 * The four consent categories are defined independently in three places (sdk/src/cache.ts,
 * sdk/src/schema.ts, sdk/src/banner.ts) plus here (server/src/engage/website/consent.ts), because the
 * SDK bundle and the Node server are genuinely separate build/deploy artifacts with no shared package
 * between them (server/tsconfig.json's rootDir would reject a cross-package import at build time, and
 * a new shared workspace is more ceremony than four strings justify — see
 * docs/engagement-platform/website-events-architecture.md §11.4). This test is the guard against that
 * duplication silently drifting: it reads the SDK sources as plain text (no cross-rootDir import) and
 * checks every copy lists the exact same four categories in the exact same order as the server's own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONSENT_CATEGORIES } from '../../engage/website/consent.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const sdkSrc = path.join(repo, 'sdk', 'src');

function quotedList(source: string, declaration: RegExp): string[] {
  const match = declaration.exec(source);
  if (!match) throw new Error(`declaration not found: ${declaration}`);
  const body = match[1]!;
  return [...body.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]!);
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
});
