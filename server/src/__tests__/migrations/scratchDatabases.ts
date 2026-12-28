/**
 * Throwaway databases for tests. The name carries the pid of the process that made it, so a later run can tell a
 * database left behind by a killed run from one that a concurrent run is still using.
 */
import { randomUUID } from 'crypto';
import type pg from 'pg';

const NAME = /^mig_p(\d+)_[0-9a-f]{12}$/;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

export function scratchName(pid: number = process.pid): string {
  return `mig_p${pid}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM means the process exists and belongs to someone else.
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/**
 * Drops the databases whose owning process is gone and returns their names. A pid only means something on the machine
 * that runs the server, so anything but a loopback server is left alone. Names without a pid are never touched.
 */
export async function dropAbandonedScratch(
  admin: pg.Pool,
  adminUrl: string,
  isAlive: (pid: number) => boolean = processIsAlive,
): Promise<string[]> {
  if (!LOOPBACK.has(new URL(adminUrl).hostname)) return [];
  const { rows } = await admin.query<{ datname: string }>('SELECT datname FROM pg_database');
  const dropped: string[] = [];
  for (const { datname } of rows) {
    const owner = NAME.exec(datname)?.[1];
    if (!owner || isAlive(Number(owner))) continue;
    try {
      // No FORCE: a database that somebody is connected to stays.
      await admin.query(`DROP DATABASE IF EXISTS ${datname}`);
      dropped.push(datname);
    } catch {
      // In use, or another run is dropping it right now. The next run tries again.
    }
  }
  return dropped;
}
