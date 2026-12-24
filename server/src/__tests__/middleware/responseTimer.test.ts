import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { responseTimer } from '../../middleware/responseTimer.js';

afterEach(() => { vi.restoreAllMocks(); });

describe('responseTimer', () => {
  it('logs a slow request by its path only: a query string can hold tokens', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    const res = { end: vi.fn(), headersSent: true } as unknown as Response;
    responseTimer({ method: 'GET', originalUrl: '/api/x?token=secret' } as Request, res, () => {});
    now.mockReturnValue(60_000);
    res.end();
    expect(warn).toHaveBeenCalledWith('[SLOW] GET /api/x: 60000ms');
  });
});
