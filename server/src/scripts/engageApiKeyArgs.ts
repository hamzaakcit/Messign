/** Argument parsing for `npm run engage:api-key` (kept apart from the script so it can be tested without a database). */
import { API_KEY_SCOPES, parseScopes, type ApiKeyScope } from '../engage/apiKeys.js';

export type ApiKeyCommand =
  | { action: 'create'; org: string; name: string; scopes: ApiKeyScope[] }
  | { action: 'list'; org: string }
  | { action: 'revoke'; org: string; id: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPTIONS = { create: ['org', 'name', 'scope'], list: ['org'], revoke: ['org', 'id'] } as const;

export const API_KEY_USAGE = `Usage:
  npm run engage:api-key -- create --org <uuid> --name "Shop backend" [--scope ${API_KEY_SCOPES.join('|')}] [--scope ...]   (default scope: ingest)
  npm run engage:api-key -- list   --org <uuid>
  npm run engage:api-key -- revoke --org <uuid> --id <key uuid>`;

export function parseApiKeyArgs(argv: string[]): ApiKeyCommand {
  const [action, ...rest] = argv;
  if (action !== 'create' && action !== 'list' && action !== 'revoke') throw new Error(`The first argument must be create, list or revoke.\n${API_KEY_USAGE}`);
  const single = new Map<string, string>();
  const scopeArgs: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    // The value is not repeated: someone may paste a key here by mistake, and terminals and logs keep what they show.
    if (!a.startsWith('--')) throw new Error(`Unexpected argument in position ${i + 2}.\n${API_KEY_USAGE}`);
    const name = a.slice(2);
    if (!(OPTIONS[action] as readonly string[]).includes(name)) throw new Error(`Unknown option ${a} for ${action}.\n${API_KEY_USAGE}`);
    const v = rest[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
    i++;
    if (name === 'scope') scopeArgs.push(v);
    else if (single.has(name)) throw new Error(`${a} given twice`);
    else single.set(name, v);
  }
  const org = single.get('org');
  if (!org || !UUID_RE.test(org)) throw new Error('--org must be an organization UUID');
  if (action === 'list') return { action, org };
  if (action === 'revoke') {
    const id = single.get('id');
    if (!id || !UUID_RE.test(id)) throw new Error('--id must be the UUID of the key (see list), not the key itself');
    return { action, org, id };
  }
  const name = single.get('name')?.trim() ?? '';
  if (name.length < 1 || name.length > 100) throw new Error('--name must be 1-100 characters, for example "Shop backend"');
  const scopes = parseScopes(scopeArgs.length > 0 ? scopeArgs : ['ingest']);
  if (!scopes) throw new Error(`--scope must be one of: ${API_KEY_SCOPES.join(', ')}`);
  return { action, org, name, scopes };
}
