import { afterEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.fn();

vi.mock('../../../middleware/tenantContext.js', () => ({
  withTenantQuery: async (_tenantId: string, fn: (client: { query: typeof queryMock }) => Promise<unknown>) =>
    fn({ query: queryMock }),
}));

import {
  decryptInstagramToken,
  encryptInstagramToken,
  getInstagramConnection,
  parseInstagramAccountId,
} from '../../../services/marketing/publishing/instagramConnection.js';
import { localMarketingFilePath } from '../../../services/marketing/publishing/instagramPublicImage.js';

describe('instagram connection', () => {
  const previousJwt = process.env.JWT_SECRET;
  const previousSession = process.env.SESSION_SECRET;

  afterEach(() => {
    if (previousJwt == null) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousJwt;
    if (previousSession == null) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previousSession;
    queryMock.mockReset();
  });

  it('accepts a numeric business account id', () => {
    expect(parseInstagramAccountId(' 17841400000000000 ')).toBe('17841400000000000');
    expect(parseInstagramAccountId('not-an-id')).toBeNull();
    expect(parseInstagramAccountId('123')).toBeNull();
  });

  it('round-trips the token without storing it in the clear', () => {
    process.env.JWT_SECRET = 'test-secret-for-instagram-connection';
    delete process.env.SESSION_SECRET;
    const token = 'EAA-test-token-value-that-is-long-enough';
    const stored = encryptInstagramToken(token);
    expect(stored).not.toContain(token);
    expect(decryptInstagramToken(stored)).toBe(token);
  });

  it('still decrypts a token sealed under SESSION_SECRET after JWT_SECRET is introduced', () => {
    delete process.env.JWT_SECRET;
    process.env.SESSION_SECRET = 'session-secret-used-at-save-time';
    const token = 'EAA-test-token-value-that-is-long-enough';
    const stored = encryptInstagramToken(token);
    process.env.JWT_SECRET = 'newer-jwt-secret-that-is-different';
    expect(decryptInstagramToken(stored)).toBe(token);
  });

  it('asks the operator to reconnect when no server secret can open the token', () => {
    process.env.JWT_SECRET = 'secret-a';
    delete process.env.SESSION_SECRET;
    const stored = encryptInstagramToken('EAA-test-token-value-that-is-long-enough');
    process.env.JWT_SECRET = 'secret-b-rotated';
    expect(() => decryptInstagramToken(stored)).toThrow(/reconnect Instagram/i);
    expect(() => decryptInstagramToken(stored)).not.toThrow(/authenticate data/i);
  });

  it('flags needsReconnect when GET finds a sealed token that current secrets cannot open', async () => {
    process.env.JWT_SECRET = 'secret-a';
    delete process.env.SESSION_SECRET;
    const stored = encryptInstagramToken('EAA-test-token-value-that-is-long-enough');
    process.env.JWT_SECRET = 'secret-b-rotated';
    queryMock.mockResolvedValue({
      rows: [{ account_id: '17841400000000000', username: 'messign', access_token_enc: stored }],
    });

    await expect(getInstagramConnection('org-1')).resolves.toEqual({
      connected: false,
      accountId: '17841400000000000',
      username: 'messign',
      needsReconnect: true,
    });
  });

  it('rejects a local upload path that leaves the marketing folder', () => {
    expect(localMarketingFilePath('/uploads/marketing/org/instagram/photo.jpg')).toMatch(/marketing\/org\/instagram\/photo\.jpg$/);
    expect(localMarketingFilePath('/uploads/marketing/../secret.jpg')).toBeNull();
    expect(localMarketingFilePath('https://cdn.example.com/a.jpg')).toBeNull();
  });
});
