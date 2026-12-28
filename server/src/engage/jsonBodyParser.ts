import express, { type RequestHandler } from 'express';
import type { IncomingMessage } from 'http';
import { isWebsiteEventsPath, isWebsitePopupPath, isWebsitePublicPath } from './website/publicCors.js';

/**
 * The server's JSON body parser, with one exception: provider webhooks. A provider proves itself with a signature over the
 * exact bytes it sent (WP-12), so the webhook route reads the raw body itself, and a parser that runs first would consume
 * it. SES (through SNS) posts text/plain and was never touched; WhatsApp posts application/json (WP-27), so without this
 * every WhatsApp webhook would arrive parsed and be refused as unreadable. The exception is by path, so no other route
 * changes. One function, used by the server and by the test app, so the tests run with what production runs.
 */
export const ENGAGE_WEBHOOK_PATH = '/api/engage/webhooks/';

export function isJsonRequest(req: IncomingMessage): boolean {
  return String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json');
}

export function appJsonParser(): RequestHandler {
  const standard = express.json({
    limit: '1mb',
    type: (req) => isJsonRequest(req) && !isWebhook(req) && !isPublicWebsite(req),
  });
  // resolve/visitors/consent are a single small object; events is a batch, and a pop-up sends a form's answers or two
  // page addresses, so those get their own, still bounded, limits rather than sharing the 4kb meant for the others.
  const resolve = express.json({ limit: '4kb', type: (req) => isJsonRequest(req) && isPublicWebsite(req) && !isWebsiteEventsPath(req.url) && !isWebsitePopupPath(req.url) });
  const events = express.json({ limit: '16kb', type: (req) => isJsonRequest(req) && isWebsiteEventsPath(req.url) });
  const popup = express.json({ limit: '32kb', type: (req) => isJsonRequest(req) && isWebsitePopupPath(req.url) });
  return (req, res, next) => {
    const parser = isWebsitePopupPath(req.url) ? popup : isWebsiteEventsPath(req.url) ? events : isPublicWebsite(req) ? resolve : standard;
    return parser(req, res, (err) => {
      if (err && (err as { status?: number; type?: string }).status === 413) {
        res.status(413).json({ error: 'Payload too large' });
        return;
      }
      next(err);
    });
  };
}

function isWebhook(req: IncomingMessage): boolean {
  return (req.url ?? '').startsWith(ENGAGE_WEBHOOK_PATH);
}

function isPublicWebsite(req: IncomingMessage): boolean {
  return isWebsitePublicPath(req.url);
}
