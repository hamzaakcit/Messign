/** Shared by `engage:load-fill` and `engage:load-bench` (WP-32): the local-only guard and what one script tells the other. */
import { randomBytes } from 'crypto';
import pg from 'pg';
import { stripAmbientProductionCredentials } from '../db/prodCredentialGuard.js';

const PASSWORD = 'engage-bench-only';

export interface LoadVisitor { token: string; visitorId: string; consentId: string }
export interface LoadShop {
  name: string; org: string; userId: string; authUserId: string; account: string; apiKey: string;
  installation: string; origin: string; siteKey: string; policyVersion: number; popup: string; popupVersion: string;
  segmentAll: string; segmentOrders: string; template: string; cartJourney: string; visitors: LoadVisitor[];
}
export interface LoadState { filledAt: string; masterKey: string; shops: LoadShop[] }

/** On this machine by address (a name could resolve to anything), no URL options (`?host=` would win over the address), and named for it. */
export function isLoadDatabase(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  return ['postgres:', 'postgresql:'].includes(u.protocol) && ['127.0.0.1', '[::1]'].includes(u.hostname) && u.search === '' && /^\/[a-z0-9_]*(load|bench)[a-z0-9_]*$/.test(u.pathname);
}

/** The throwaway database of LOAD_ADMIN_URL. Exits for any other. */
export function loadAdminUrl(): string {
  stripAmbientProductionCredentials();
  const raw = process.env.LOAD_ADMIN_URL ?? '';
  if (!isLoadDatabase(raw)) {
    console.error('LOAD_ADMIN_URL must be a throwaway database on 127.0.0.1, without URL options, whose name contains "load" or "bench".');
    process.exit(2);
  }
  return raw;
}

/** Points this process, and only this process, at the throwaway database. Call before importing engage code. */
export function useLoadDatabase(adminUrl: string, masterKey: string): void {
  const u = new URL(adminUrl);
  u.username = 'messign_engage'; u.password = PASSWORD;
  Object.assign(process.env, {
    DATABASE_URL: adminUrl, DATABASE_PUBLIC_URL: '', DATABASE_ADMIN_URL: '', PGBOUNCER_URL: '', ENGAGE_DATABASE_URL: u.toString(), ENGAGE_MASTER_KEY: masterKey, ENGAGE_MASTER_KEY_ID: 'load',
    SEND_MODE: 'sandbox', ENGAGE_WEBSITE_ENVIRONMENT: 'production', WEBSITE_VISITOR_ISSUANCE: 'on',
    ENGAGE_PUBLIC_APP_URL: 'https://app.example.com', ENGAGE_PUBLIC_API_URL: 'https://api.example.com', ACCESS_TOKEN_EXPIRY: '12h',
  });
}

/** The engage role gets a password known only to these scripts, as in the test fixtures. Local databases only. */
export async function allowEngageLogin(admin: pg.Pool): Promise<void> {
  await admin.query(`ALTER ROLE messign_engage LOGIN PASSWORD '${PASSWORD}'`);
}

export const newMasterKey = (): string => randomBytes(32).toString('hex');

export async function saveState(admin: pg.Pool, state: LoadState): Promise<void> {
  await admin.query('CREATE TABLE IF NOT EXISTS public.load_baseline (id int PRIMARY KEY, state jsonb NOT NULL)');
  await admin.query('INSERT INTO public.load_baseline (id, state) VALUES (1, $1::jsonb) ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state', [JSON.stringify(state)]);
}

export async function readState(admin: pg.Pool): Promise<LoadState> {
  const there = await admin.query(`SELECT to_regclass('public.load_baseline') AS t`);
  const row = there.rows[0]?.t ? (await admin.query<{ state: LoadState }>('SELECT state FROM public.load_baseline WHERE id = 1')).rows[0] : undefined;
  if (!row) throw new Error('This database was not filled by npm run engage:load-fill.');
  return row.state;
}
