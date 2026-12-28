import pg from 'pg';
import { runMigrations, type RunOptions, type RunResult } from '../../../migrations/runner.js';

/**
 * One at a time for everything that changes the role `messign_engage`: migration 111, and the test login of
 * tenancyFixture.ts. A role belongs to the whole Postgres server, not to one database. Two test files that change it at the
 * same moment, each in its own database, fail with "tuple concurrently updated". The migration runner's own lock does not
 * help: an advisory lock counts only in the database it is taken in. So this one is taken in `postgres`, for every test file.
 */
export async function withRoleLock<T>(connectionString: string, work: () => Promise<T>): Promise<T> {
  const url = new URL(connectionString);
  url.pathname = '/postgres';
  const lock = new pg.Client({ connectionString: url.toString() });
  await lock.connect();
  try {
    await lock.query('SELECT pg_advisory_lock(7040501)');
    return await work();
  } finally {
    await lock.end(); // lets go of the lock too
  }
}

/** The real runner, for test files: they run side by side. */
export const migrateInTurn = (opts: RunOptions): Promise<RunResult> => withRoleLock(opts.connectionString, () => runMigrations(opts));
