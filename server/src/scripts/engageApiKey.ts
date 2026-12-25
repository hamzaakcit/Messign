/**
 * A shop's API keys from an operator's terminal (WP-41): the key the shop's server uses to send cart and order events. Same code as
 * POST /api/engage/admin/organizations/:orgId/api-keys, without a platform-admin login. Needs ENGAGE_DATABASE_URL.
 *
 *   npm run engage:api-key -- create --org <uuid> --name "Shop backend" [--scope ingest] [--scope journeys:trigger]
 *   npm run engage:api-key -- list   --org <uuid>
 *   npm run engage:api-key -- revoke --org <uuid> --id <key uuid>
 *
 * `create` prints the key once, in YOUR terminal only: it is not stored anywhere and cannot be shown again. `list` never shows a key.
 * `revoke` works from the key's next request on and cannot be undone. The audit log names this script for both changes.
 */
import 'dotenv/config';
import { setOperatorActor } from '../engage/actor.js';
import { createApiKey, listApiKeys, revokeApiKey } from '../engage/apiKeyStore.js';
import { closeEngagePool } from '../engage/db.js';
import { describeError } from '../engage/log.js';
import { parseApiKeyArgs, type ApiKeyCommand } from './engageApiKeyArgs.js';

const when = (d: Date): string => `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

/** Returns the exit code. */
async function run(cmd: ApiKeyCommand): Promise<number> {
  const unknownOrg = (): number => { console.error('[engage] no engage organization with that id'); return 1; };
  if (cmd.action === 'create') {
    const key = await createApiKey(cmd.org, { name: cmd.name, scopes: cmd.scopes, createdBy: null });
    if (!key) return unknownOrg();
    console.log(`[engage] created API key "${key.name}" (${key.scopes.join(', ')})`);
    console.log(`  id:  ${key.id}`);
    console.log(`  key (shown once, hand it over through a password manager): ${key.plaintext}`);
    return 0;
  }
  if (cmd.action === 'list') {
    const keys = await listApiKeys(cmd.org);
    if (!keys) return unknownOrg();
    console.log(`[engage] ${keys.length} API key${keys.length === 1 ? '' : 's'}`);
    for (const k of keys) {
      console.log(`  ${k.id}  ${k.prefix}  ${k.revokedAt ? 'REVOKED' : 'active '}  ${k.name}  (${k.scopes.join(', ')})`);
      console.log(`      created ${when(k.createdAt)}, last used ${k.lastUsedAt ? when(k.lastUsedAt) : 'never'}${k.revokedAt ? `, revoked ${when(k.revokedAt)}` : ''}`);
    }
    return 0;
  }
  const result = await revokeApiKey(cmd.org, cmd.id);
  if (!result) return unknownOrg();
  if (result === 'not_found') { console.error('[engage] no API key with that id for this organization'); return 1; }
  console.log(result === 'revoked' ? '[engage] revoked: the key is refused from now on' : '[engage] this key was already revoked');
  return 0;
}

async function main(): Promise<void> {
  let cmd: ApiKeyCommand;
  try { cmd = parseApiKeyArgs(process.argv.slice(2)); } catch (err) { console.error(err instanceof Error ? err.message : err); process.exitCode = 2; return; }
  setOperatorActor('engage-api-key');
  // exitCode, not process.exit(): the key is printed only once, so the output must be written out before the process ends.
  try { process.exitCode = await run(cmd); } finally { await closeEngagePool(); }
}

main().catch((err) => { console.error('[engage] api-key failed:', describeError(err)); process.exitCode = 1; });
