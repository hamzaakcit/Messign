import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BROWSER_ID_PATTERN,
  BROWSER_ID_RE,
  CREATION_ID_PATTERN,
  CREATION_ID_RE,
  SITE_KEY_PATTERN,
  SITE_KEY_RE,
  VISITOR_TOKEN_PATTERN,
  VISITOR_TOKEN_RE,
  siteKeyPrefix,
} from './ids.js';

const tokens = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../server/src/engage/website/tokens.ts'),
  'utf8',
);

describe('identifier contract', () => {
  it('copies the server site-key and browser-id patterns', () => {
    expect(tokens).toContain(`const SITE_KEY_RE = /${SITE_KEY_PATTERN}/`);
    expect(tokens).toContain(`const BROWSER_ID_RE = /${BROWSER_ID_PATTERN}/`);
    expect(tokens).toContain(`const VISITOR_TOKEN_RE = /${VISITOR_TOKEN_PATTERN}/`);
    expect(tokens).toContain(`export const CREATION_ID_RE = /${CREATION_ID_PATTERN}/`);
  });

  it('accepts an mvi_ token and a version-4 creation id, and rejects an enrollment id as either', () => {
    const token = `mvi_${'a'.repeat(43)}`;
    expect(VISITOR_TOKEN_RE.test(token)).toBe(true);
    expect(VISITOR_TOKEN_RE.test(`mbt_${'a'.repeat(43)}`)).toBe(false);
    expect(CREATION_ID_RE.test('6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f')).toBe(true);
    expect(CREATION_ID_RE.test('6f1c2c2e-7b1a-1e3a-9c2d-1a2b3c4d5e6f')).toBe(false);
    expect(BROWSER_ID_RE.test(token)).toBe(false);
  });

  it('treats a browser id as mbt_ plus the 43-character base64url payload of 32 bytes', () => {
    const payload = randomBytes(32).toString('base64url');
    expect(payload).toHaveLength(43);
    expect(BROWSER_ID_RE.test(`mbt_${payload}`)).toBe(true);
    expect(BROWSER_ID_RE.test(`mbt_${payload.slice(0, 42)}`)).toBe(false);
    expect(BROWSER_ID_RE.test(`mbt_${payload}x`)).toBe(false);
    expect(BROWSER_ID_RE.test(payload)).toBe(false);
  });

  it('accepts a site key with a 32-character secret and rejects a shorter one', () => {
    const secret = 'a'.repeat(32);
    expect(SITE_KEY_RE.test(`msk_abcdefgh_${secret}`)).toBe(true);
    expect(SITE_KEY_RE.test(`msk_abcdefgh_${'a'.repeat(31)}`)).toBe(false);
    expect(siteKeyPrefix(`msk_abcdefgh_${secret}`)).toBe('msk_abcdefgh');
    expect(siteKeyPrefix('msk_abcdefgh')).toBeNull();
  });
});
