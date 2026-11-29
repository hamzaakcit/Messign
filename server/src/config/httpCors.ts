import type { Express, RequestHandler } from 'express';
import { handleWebsitePreflight, isWebsitePublicPath } from '../engage/website/publicCors.js';

/**
 * Global CORS stays credentials-capable and origin-allowlisted.
 * The public website paths answer their own preflight, without credentials.
 */
export function mountHttpCors(app: Express, globalCors: RequestHandler): void {
  app.use((req, res, next) => {
    if (!isWebsitePublicPath(req.originalUrl ?? req.url) || req.method !== 'OPTIONS') return next();
    void handleWebsitePreflight(req, res);
  });
  const skipResolve: RequestHandler = (req, res, next) => {
    if (isWebsitePublicPath(req.originalUrl ?? req.url)) return next();
    return globalCors(req, res, next);
  };
  app.use(skipResolve);
  app.options('*', skipResolve);
}
