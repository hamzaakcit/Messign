/** Leftover test databases are dropped, and only those. The real-Postgres case needs ENGAGE_TEST_ADMIN_URL. */
import { afterAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'child_process';
import pg from 'pg';
import { dropAbandonedScratch, processIsAlive, scratchName } from './scratchDatabases.js';

const adminUrl = process.env.ENGAGE_TEST_ADMIN_URL;

describe('scratch databases', () => {
  it('tells a running process from a finished one', () => {
    const finished = spawnSync(process.execPath, ['-e', '']).pid;
    expect(processIsAlive(process.pid)).toBe(true);
    expect(processIsAlive(finished)).toBe(false);
  });

  it('does not even look at a server that is not on this machine', async () => {
    const untouchable = { query: () => { throw new Error('queried a remote server'); } } as unknown as pg.Pool;
    await expect(dropAbandonedScratch(untouchable, 'postgresql://u@db.example.com:5432/postgres')).resolves.toEqual([]);
  });
});

describe.skipIf(!adminUrl)('dropping abandoned scratch databases (real Postgres)', () => {
  const admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
  // Owned by the parent of this worker: alive to every other sweep, so only the predicate below calls it gone.
  const owner = process.ppid;
  const idle = scratchName(owner);
  const busy = scratchName(owner);
  const running = scratchName(process.pid);
  const names = [idle, busy, running];

  afterAll(async () => {
    for (const db of names) await admin.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
    await admin.end();
  });

  it('drops the idle database of a finished process and keeps the connected and the running ones', async () => {
    for (const db of names) await admin.query(`CREATE DATABASE ${db}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${busy}`;
    const client = new pg.Client({ connectionString: url.toString() });
    await client.connect();
    try {
      const dropped = await dropAbandonedScratch(admin, adminUrl!, (pid) => pid !== owner);
      expect(dropped).toEqual([idle]);
      const left = await admin.query<{ datname: string }>('SELECT datname FROM pg_database WHERE datname = ANY($1)', [names]);
      expect(left.rows.map((r) => r.datname).sort()).toEqual([busy, running].sort());
    } finally {
      await client.end();
    }
    // Creating and dropping databases waits for a checkpoint, which is slow while the whole suite runs.
  }, 60_000);
});
