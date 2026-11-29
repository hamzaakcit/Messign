import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WebsiteError } from '../../engage/website/errors.js';
import {
  decodeVisitorCursor,
  encodeVisitorCursor,
  parseVisitorListQuery,
  visitorKeysetSql,
  visitorOrderSql,
} from '../../engage/website/visitorAdmin.js';

const source = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../engage/website/visitorAdmin.ts'),
  'utf8',
);

describe('visitor admin contract', () => {
  it('does not select the token, the hash, the prefix, the creation id, or the key id', () => {
    expect(source).not.toContain('SELECT *');
    expect(source).not.toContain('token_prefix');
    expect(source).not.toContain('visitor_hash');
    expect(source).not.toContain('creation_id');
    expect(source).not.toContain('recovery_key_id');
    expect(source).not.toMatch(/recovery_ciphertext(?! IS NOT NULL)/);
  });

  it('orders every sort nulls last, then by id', () => {
    expect(visitorOrderSql('created_at')).toBe('v.created_at DESC NULLS LAST, v.id DESC');
    expect(visitorOrderSql('last_seen')).toBe('v.last_seen_at DESC NULLS LAST, v.id DESC');
    expect(visitorOrderSql('expires_at')).toBe('v.expires_at DESC NULLS LAST, v.id DESC');
    expect(visitorKeysetSql('last_seen', '$1', '$2')).toContain('v.last_seen_at IS NULL');
    expect(visitorKeysetSql('last_seen', '$1', '$2')).toContain('v.id < $2::uuid');
  });

  it('rejects a token, a hash, and a non-uuid search, and accepts only a visitor id', () => {
    expect(() => parseVisitorListQuery({ q: `mvi_${'a'.repeat(43)}` })).toThrow(WebsiteError);
    expect(() => parseVisitorListQuery({ q: 'a'.repeat(64) })).toThrow(WebsiteError);
    expect(() => parseVisitorListQuery({ q: 'not-a-visitor' })).toThrow(WebsiteError);
    expect(() => parseVisitorListQuery({ q: 'msk_abcdefgh_' + 'a'.repeat(32) })).toThrow(WebsiteError);
    const id = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
    expect(parseVisitorListQuery({ q: id }).visitorId).toBe(id);
    expect(parseVisitorListQuery({ organizationId: 'other-org', q: id }).visitorId).toBe(id);
  });

  it('rejects a bad cursor and a cursor for a different sort', () => {
    expect(() => decodeVisitorCursor('not-a-cursor')).toThrow(WebsiteError);
    expect(() => parseVisitorListQuery({ sort: 'last_seen', cursor: encodeVisitorCursor('created_at', new Date('2026-01-01T00:00:00.000Z'), '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f') })).toThrow(WebsiteError);
    const cursor = decodeVisitorCursor(encodeVisitorCursor('last_seen', null, '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f'));
    expect(cursor).toEqual({ sort: 'last_seen', value: null, id: '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f' });
  });
});
