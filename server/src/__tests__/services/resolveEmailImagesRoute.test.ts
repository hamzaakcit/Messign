import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

vi.mock('../../queue/emailBulkResolveQueue.js', () => ({ emailBulkResolveQueue: { add: vi.fn() } }));
vi.mock('../../services/marketing/emailImageResolvePipeline.js', () => ({
  runEmailImageResolvePipeline: vi.fn(async () => ({ responseBody: { sections: [] }, resolveRunId: 'run-1' })),
}));

let server: Server;
let base: string;

beforeAll(async () => {
  const router = (await import('../../routes/marketing/content.js')).default;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { organizationId: 'org-1', reimbursementUser: { id: 'user-1', role: 'admin' } });
    next();
  });
  app.use('/', router);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 60_000);
afterAll(() => { server.close(); });

describe('resolve email images', () => {
  it('sends the result to the caller only, never to an address named in the request', async () => {
    const outbound = vi.spyOn(globalThis, 'fetch');
    const response = await fetch(`${base}/content-1/resolve-email-images`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ manifest: { sections: [] }, webhook_url: 'http://127.0.0.1:9/hook' }),
    });
    expect(response.status).toBe(200);
    expect(outbound.mock.calls.map(([url]) => String(url)).filter((url) => !url.startsWith(base))).toEqual([]);
    outbound.mockRestore();
  });
});
