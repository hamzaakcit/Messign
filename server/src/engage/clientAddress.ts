import { isIP } from 'node:net';
import type { Request } from 'express';

/**
 * The visitor's address, for counting requests.
 *
 * `req.ip` is not it in production. Express reads it from `X-Forwarded-For` with `trust proxy` 1, and Railway may put
 * its own hop last there, so `req.ip` was one of a few Railway addresses: every visitor of every website shared the same
 * counters (found on messign.com on 2026-12-25, ADR-038). Railway's edge writes the address it was called from into
 * `X-Real-IP` and replaces whatever the caller sent there, so a visitor cannot choose their own.
 *
 * Outside production nothing writes that header for us, so it is ignored, as `trust proxy` is off there too.
 */
export function clientAddress(req: Pick<Request, 'ip'> & Partial<Pick<Request, 'headers' | 'socket'>>): string {
  const real = process.env.NODE_ENV === 'production' ? req.headers?.['x-real-ip'] : undefined;
  const address = typeof real === 'string' && isIP(real.trim()) ? real.trim() : req.ip || req.socket?.remoteAddress || 'unknown';
  return address.replace(/^::ffff:/i, '');
}
