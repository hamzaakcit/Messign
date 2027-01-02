/**
 * Who may change things through the Company-OS marketing API: a manager or an admin. Everybody else in the organization
 * may read. The whole router is mounted with its real auth chain; only the database is a stand-in, so a refused request
 * can be shown to have touched nothing.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

/** Every query that is not part of signing the caller in. A refused request must leave this empty. */
const dataQueries: string[] = [];

vi.mock('../../../db/index.js', async (importOriginal) => {
  const refuse = (sql: string): never => {
    dataQueries.push(sql);
    throw new Error('no database in this test');
  };
  const query = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM organizations WHERE slug')) return { rows: [{ id: '11111111-1111-4111-8111-111111111111' }] };
    if (sql.includes('FROM reimbursement_users')) {
      const authUserId = String(params[1]);
      return {
        rows: [{ id: authUserId, organization_id: params[0], auth_user_id: authUserId, email: `${authUserId}@example.test`,
          full_name: authUserId, role: authUserId.replace('role-', ''), manager_id: null }],
      };
    }
    return refuse(sql);
  };
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    query: vi.fn(query),
    getClient: vi.fn(async () => refuse('getClient')),
    withTenantQuery: vi.fn(async () => refuse('withTenantQuery')),
    pool: { query: vi.fn(async (sql: string) => refuse(sql)), connect: vi.fn(async () => refuse('connect')), on: vi.fn() },
  };
});
vi.mock('../../../queue/connection.js', () => ({ redisConnection: { get: vi.fn(async () => null), setex: vi.fn() } }));
vi.mock('../../../queue/emailBulkResolveQueue.js', () => ({ emailBulkResolveQueue: { add: vi.fn() } }));

const ID = '22222222-2222-4222-8222-222222222222';
const WRITES: Array<[string, string]> = [
  ['POST', '/content'],
  ['PUT', `/content/${ID}`],
  ['POST', `/content/${ID}/publish`],
  ['POST', `/content/${ID}/schedule`],
  ['POST', `/content/${ID}/publish-instagram`],
  ['PUT', '/content/instagram-connection'],
  ['DELETE', '/content/instagram-connection'],
  ['POST', '/emails'],
  ['PUT', `/emails/${ID}`],
  ['POST', `/emails/${ID}/send`],
  ['POST', '/campaigns'],
  ['PUT', `/campaigns/${ID}`],
  ['POST', `/campaigns/${ID}/launch`],
  ['POST', `/campaigns/${ID}/spend`],
  ['PATCH', `/campaigns/${ID}/budget`],
  ['POST', '/leads/capture'],
  ['POST', `/leads/${ID}/convert`],
  ['POST', '/pages'],
  ['POST', '/popups'],
  ['POST', '/documents'],
  ['POST', '/templates'],
  ['DELETE', `/templates/${ID}`],
  ['POST', '/brand-profiles'],
  ['DELETE', `/brand-profiles/${ID}`],
  ['POST', '/competitors'],
  ['POST', '/batch'],
  ['POST', '/lucy-studio/draft'],
  ['POST', '/overlay-assets/generate'],
  ['POST', '/performance/record'],
  ['POST', '/dashboard/executive/refresh'],
  ['POST', '/calendar/schedule'],
  ['POST', `/approvals/${ID}/review`],
  ['POST', '/automations'],
  ['POST', '/instagram/analyze-hashtags'],
  ['POST', '/a-route-added-later'],
];

let server: Server;
let base: string;
let signAccess: (payload: { sub: string; sessionId: string }) => string;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'marketing-write-role-test-secret-0123456789');
  ({ signAccess } = await import('../../../utils/jwt.js'));
  const router = (await import('../../../modules/marketing/routes/index.js')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/marketing', router);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/marketing`;
}, 60_000);
afterAll(() => {
  server.close();
  vi.unstubAllEnvs();
});
beforeEach(() => {
  dataQueries.length = 0;
});

function call(role: string, method: string, path: string, body?: unknown) {
  return fetch(`${base}${path}`, {
    method,
    headers: { authorization: `Bearer ${signAccess({ sub: `role-${role}`, sessionId: `s-${role}` })}`, 'content-type': 'application/json' },
    body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(body ?? {}),
  });
}

describe('marketing API: who may make changes', () => {
  it.each(['employee', 'member', 'dept_head', 'finance', 'finance_admin', 'system_admin'])(
    'refuses every change from the role %s, before anything is read or written',
    async (role) => {
      const answered: string[] = [];
      for (const [method, path] of WRITES) {
        const response = await call(role, method, path);
        if (response.status !== 403) answered.push(`${method} ${path} -> ${response.status}`);
      }
      expect(answered).toEqual([]);
      expect(dataQueries).toEqual([]);
    },
  );

  it.each(['manager', 'admin'])('lets the role %s through', async (role) => {
    const response = await call(role, 'POST', '/instagram/analyze-hashtags', { hashtags: ['books'] });
    expect(response.status).toBe(200);
  });

  it('still lets another role read', async () => {
    const response = await call('employee', 'GET', '/content/image-providers');
    expect(response.status).toBe(200);
  });
});
