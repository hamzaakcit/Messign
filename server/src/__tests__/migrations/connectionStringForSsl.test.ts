import { describe, expect, it } from 'vitest';
import { connectionStringForSsl } from '../../migrations/runner.js';

/**
 * Regression test (final review, 2026-12-02). The pre-remediation CLI resolver stripped `sslmode` from the
 * URL before calling runMigrations whenever ssl was true — Railway's self-signed cert makes pg reject
 * `sslmode=require/prefer` as verify-full otherwise. The first rewrite of db:migrate:production (this
 * remediation) silently dropped this step in three places (runMigrations itself, the production identity
 * check, and the pending-migrations lookup), which would have made db:migrate:production fail to connect to
 * the real database in practice. Centralizing the strip in one exported function, used everywhere a
 * connection is opened with ssl:true, is what makes this not regress a second time.
 */
describe('connectionStringForSsl', () => {
  it('strips sslmode when ssl is requested', () => {
    expect(connectionStringForSsl('postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway?sslmode=require', true))
      .toBe('postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway');
  });
  it('strips sslmode wherever it appears among other query params', () => {
    expect(connectionStringForSsl('postgresql://u@h:1/db?foo=bar&sslmode=require&baz=qux', true))
      .toBe('postgresql://u@h:1/db?foo=bar&baz=qux');
  });
  it('leaves the connection string untouched when ssl is false', () => {
    const raw = 'postgresql://hamzaakcit@127.0.0.1:5432/engage_scratch';
    expect(connectionStringForSsl(raw, false)).toBe(raw);
  });
  it('is a no-op when there is no sslmode to strip', () => {
    const raw = 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway';
    expect(connectionStringForSsl(raw, true)).toBe(raw);
  });
});
