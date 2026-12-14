import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../engage/middleware/auth.js', () => ({
  requireEngageUser: (req: Request, _res: Response, next: NextFunction) => {
    req.engageUser = {
      organizationId: '11111111-1111-1111-1111-111111111111',
      userId: '22222222-2222-2222-2222-222222222222',
      authUserId: '22222222-2222-2222-2222-222222222222',
      role: 'admin',
      orgSlug: 'demo',
      product: 'engage',
    };
    next();
  },
  requireEngageAdmin: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock('../../engage/email-studio/aiEmailRepository.js', () => ({
  AiEmailRepository: {
    listProjects: vi.fn(),
    createProject: vi.fn(),
    getProjectWithVersions: vi.fn(),
    updateProjectStatus: vi.fn(),
  },
}));

vi.mock('../../engage/email-studio/queue/emailStudioQueue.js', () => ({
  enqueueEmailStudioJob: vi.fn(),
}));

import { AiEmailRepository } from '../../engage/email-studio/aiEmailRepository.js';
import { enqueueEmailStudioJob } from '../../engage/email-studio/queue/emailStudioQueue.js';
import { emailStudioRouter } from '../../engage/email-studio/emailStudioRoutes.js';

function findRoute(method: 'get' | 'post', path: string) {
  const layer = emailStudioRouter.stack.find((entry) => {
    const route = entry.route as { path?: string; methods?: Record<string, boolean>; stack?: Array<{ handle: (req: Request, res: Response, next: NextFunction) => unknown }> } | undefined;
    return route?.path === path && Boolean(route.methods?.[method]);
  });
  const route = layer?.route as { stack: Array<{ handle: (req: Request, res: Response, next: NextFunction) => unknown }> } | undefined;
  if (!route) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);
  return route.stack.map((item) => item.handle);
}

async function invoke(handlers: Array<(req: Request, res: Response, next: NextFunction) => unknown>, req: Partial<Request>) {
  let statusCode = 200;
  let body: unknown;
  const res = {
    setHeader: vi.fn(),
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  for (const handler of handlers) {
    let nextCalled = false;
    await handler(req as Request, res, ((err?: unknown) => {
      nextCalled = true;
      if (err) throw err;
    }) as NextFunction);
    if (!nextCalled && body !== undefined) break;
  }
  return { statusCode, body };
}

describe('emailStudioRouter', () => {
  beforeEach(() => {
    vi.mocked(AiEmailRepository.listProjects).mockReset();
    vi.mocked(AiEmailRepository.createProject).mockReset();
    vi.mocked(enqueueEmailStudioJob).mockReset();
  });

  it('lists projects for the tenant', async () => {
    vi.mocked(AiEmailRepository.listProjects).mockResolvedValue([
      {
        id: '33333333-3333-3333-3333-333333333333',
        organization_id: '11111111-1111-1111-1111-111111111111',
        created_by: '22222222-2222-2222-2222-222222222222',
        title: 'Spring',
        brand_context: {},
        current_version: 0,
        latest_status: 'queued',
        last_error: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ]);

    const result = await invoke(findRoute('get', '/projects'), { method: 'GET' });
    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({
      projects: [expect.objectContaining({ title: 'Spring' })],
    });
  });

  it('creates a project and enqueues full generation', async () => {
    vi.mocked(AiEmailRepository.createProject).mockResolvedValue({
      id: '33333333-3333-3333-3333-333333333333',
      organization_id: '11111111-1111-1111-1111-111111111111',
      created_by: '22222222-2222-2222-2222-222222222222',
      title: 'Spring linen campaign',
      brand_context: { brandName: 'Maison' },
      current_version: 0,
      latest_status: 'queued',
      last_error: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    });
    vi.mocked(enqueueEmailStudioJob).mockResolvedValue('job-1');

    const result = await invoke(findRoute('post', '/projects/generate'), {
      method: 'POST',
      body: {
        prompt: 'Design a quiet spring linen campaign email for our fashion house.',
        brandContext: { brandName: 'Maison', primaryColor: '#1C1917' },
      },
    });

    expect(result.statusCode).toBe(202);
    expect(result.body).toEqual(expect.objectContaining({ jobId: 'job-1' }));
    expect(enqueueEmailStudioJob).toHaveBeenCalledWith(expect.objectContaining({
      jobType: 'full_generation',
      projectId: '33333333-3333-3333-3333-333333333333',
    }));
  });
});
