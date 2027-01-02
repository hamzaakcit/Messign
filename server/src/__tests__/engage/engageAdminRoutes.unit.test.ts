/**
 * Every engage route that is not a GET asks for a tenant admin, a platform admin, or a shop's API key. The exceptions are
 * listed here by name with the reason, so a new route without a check fails this test instead of going unnoticed: the AI
 * Email Studio let every member spend the AI budget and publish templates.
 */
import { describe, expect, it } from 'vitest';
import { engageRouter } from '../../engage/routes.js';
import { requireApiKey, requireEngageAdmin, requireEngageUser, requirePlatformAdmin } from '../../engage/middleware/auth.js';

interface Layer {
  handle: unknown;
  regexp: RegExp;
  route?: { path: string | RegExp; methods: Record<string, boolean>; stack: Array<{ handle: unknown; method?: string }> };
}

/** Reads for every signed-in user of the organization that need a body, so they are not a GET. Nothing is written or spent. */
const READS_WITH_A_BODY = [
  'POST /campaigns/preview',
  'POST /email-studio/projects/:projectId/export-to-campaign',
  'POST /journeys/validate',
  'POST /segments/preview',
  'POST /segments/size',
  'POST /templates/:id/preview',
];
/** Asks the video service how an ordered video is doing. Nothing is ordered. */
const STATUS_CHECKS = ['POST /reel-videos/:contentId/:jobId/refresh'];
/** What everybody may choose for themselves. The route itself refuses a member who names somebody else (engageRecords.integration.test.ts). */
const FOR_ONESELF = ['PUT /settings/people/:id/alerts'];
/** Called by visitors' browsers, mail programs, providers and people who join: each has its own proof (site key, link token, signature, invitation). */
const PUBLIC = [/^POST \/website\/v1\//, /^POST \/unsubscribe\//, /^POST \/webhooks\//, /^POST \/join\/(look)?$/];

const mountOf = (layer: Layer): string => {
  const m = /^\^((?:\\\/[\w-]+)+)\\\/\?/.exec(layer.regexp.source);
  return m ? m[1]!.replace(/\\\//g, '/') : '';
};

function routesOf(stack: Layer[], prefix = '', before: unknown[] = []): Array<{ name: string; handlers: unknown[] }> {
  const out: Array<{ name: string; handlers: unknown[] }> = [];
  const inherited = [...before];
  for (const layer of stack) {
    if (layer.route) {
      const path = layer.route.path instanceof RegExp ? layer.route.path.source : layer.route.path;
      for (const method of Object.keys(layer.route.methods)) {
        const handlers = layer.route.stack.filter((s) => !s.method || s.method === method).map((s) => s.handle);
        out.push({ name: `${method.toUpperCase()} ${prefix}${path}`, handlers: [...inherited, ...handlers] });
      }
      continue;
    }
    const nested = (layer.handle as { stack?: Layer[] }).stack;
    if (nested) out.push(...routesOf(nested, prefix + mountOf(layer), inherited));
    else inherited.push(layer.handle);
  }
  return out;
}

const all = routesOf(engageRouter.stack as unknown as Layer[]);
const writes = all.filter((r) => !r.name.startsWith('GET '));
const isPublic = (name: string) => PUBLIC.some((p) => p.test(name));

describe('who may change something in engage', () => {
  it('finds the routes of every engage router', () => {
    expect(writes.length).toBeGreaterThan(80);
    for (const name of ['POST /campaigns/', 'PUT /settings/send-enabled', 'POST /website/installations/:id/popup-campaigns', 'POST /email-studio/projects/generate']) {
      expect(writes.map((r) => r.name)).toContain(name);
    }
  });

  it('asks for an admin or an API key on every route that is not a read', () => {
    const open = writes
      .filter((r) => !r.handlers.some((h) => h === requireEngageAdmin || h === requirePlatformAdmin || h === requireApiKey))
      .map((r) => r.name)
      .filter((name) => !isPublic(name));
    expect(open.sort()).toEqual([...READS_WITH_A_BODY, ...STATUS_CHECKS, ...FOR_ONESELF].sort());
  });

  it('knows who is asking before it asks for an admin', () => {
    const wrong = writes.filter((r) => {
      const admin = r.handlers.indexOf(requireEngageAdmin);
      const user = r.handlers.indexOf(requireEngageUser);
      return admin !== -1 && (user === -1 || user > admin);
    });
    expect(wrong.map((r) => r.name)).toEqual([]);
  });

  it('lets a signed-in user of the organization read, and nobody else, wherever the exception list applies', () => {
    for (const name of [...READS_WITH_A_BODY, ...STATUS_CHECKS, ...FOR_ONESELF]) {
      expect(writes.find((r) => r.name === name)?.handlers, name).toContain(requireEngageUser);
    }
  });
});
