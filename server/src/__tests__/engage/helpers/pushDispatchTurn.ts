import pg from 'pg';
import { afterAll, beforeAll } from 'vitest';
import { adminUrl } from './tenancyFixture.js';

/**
 * `runPushDispatch` serves every shop in the database, and test files run side by side on one database. So a file could
 * send another file's notifications: into its own fake push service, or into nothing, because its master key is another.
 * Every file that calls it takes a turn. Call this first in the describe block: the turn then ends after the file's own
 * afterAll has removed its shops.
 */
export function takePushDispatchTurn(): void {
  let holder: pg.Client | undefined;
  beforeAll(async () => {
    holder = new pg.Client({ connectionString: adminUrl });
    await holder.connect();
    await holder.query('SELECT pg_advisory_lock(7040502)');
  }, 300_000);
  afterAll(async () => { await holder?.end(); });
}
