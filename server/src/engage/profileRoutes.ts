import { Router, type Request, type Response } from 'express';
import { requireEngageAdmin, requireEngageUser } from './middleware/auth.js';
import { CustomerErasureError, eraseCustomer, exportCustomer } from './customerData.js';
import { CustomerExistsError, createCustomer, createCustomerSchema } from './customerEntry.js';
import { describeIssues } from './ingest.js';
import { IdentifierConflictError, ProfileInputError } from './profiles.js';
import { ProfileNotFoundError, getProfile } from './profiles.js';
import { ProfileListInputError, countPeople, listProfiles, stopEmails } from './people.js';
import { ruleOfGroup } from './segments/groups.js';
import { SegmentNotFoundError } from './segments/segments.js';
import type { SegmentDefinition } from './segments/definition.js';
import { getProfileTrail } from './profileTrail.js';
import { errorFields, logError } from './log.js';
import './types.js';

/**
 * Read access for tenant users. Writes arrive through the ingestion API (WP-08) and CSV import (WP-09);
 * the tenant always comes from the verified token, never from the request.
 */
export const profileRouter = Router();

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** Add one customer by hand (admins only). The same writes as the ingestion API; the email consent needs a note (customerEntry.ts). */
profileRouter.post('/', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const parsed = createCustomerSchema.safeParse(req.body ?? {});
  if (!parsed.success) return void res.status(400).json({ error: 'Check the customer details', issues: describeIssues(parsed.error) });
  try {
    res.setHeader('Cache-Control', 'no-store');
    const profile = await createCustomer(req.engageUser!.organizationId, req.engageUser!.userId, parsed.data);
    res.status(201).json(profile);
  } catch (err) {
    if (err instanceof ProfileInputError) return void res.status(400).json({ error: err.message });
    if (err instanceof CustomerExistsError || err instanceof IdentifierConflictError) return void res.status(409).json({ error: err.message });
    logError('manual customer add failed', errorFields(err));
    res.status(500).json({ error: 'Request failed' });
  }
});

const dataRequestFailed = (res: Response, what: string, err: unknown): void => {
  if (err instanceof ProfileNotFoundError) return void res.status(404).json({ error: 'Profile not found' });
  if (err instanceof CustomerErasureError) return void res.status(err.status).json({ error: err.message, code: err.code });
  logError(`customer ${what} failed`, errorFields(err));
  res.status(500).json({ error: 'Request failed' });
};

/** Everything stored about one customer, as one JSON document (WP-35). A POST because it writes an audit entry. */
profileRouter.post('/:id/export', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await exportCustomer(req.engageUser!.organizationId, req.params.id ?? ''));
  } catch (err) {
    dataRequestFailed(res, 'export', err);
  }
});

/** Delete one customer's personal data (WP-35). It cannot be undone, so the request repeats the customer ID. */
profileRouter.post('/:id/erase', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await eraseCustomer(req.engageUser!.organizationId, req.params.id ?? '', str((req.body as { confirm?: unknown } | undefined)?.confirm) ?? ''));
  } catch (err) {
    dataRequestFailed(res, 'erasure', err);
  }
});

/** ?group= the id of a group, or the key of one that every shop has: only the people in it (LW-05). */
const groupOf = async (req: Request): Promise<SegmentDefinition | undefined> => {
  const ref = str(req.query.group);
  return ref ? ruleOfGroup(req.engageUser!.organizationId, ref) : undefined;
};

/** Customer list (WP-19, LW-04): newest first, ?q= parts of a name, address or number, ?who= one part of it, ?group=, ?cursor=, ?limit= (1-100). */
profileRouter.get('/', requireEngageUser, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const limit = str(req.query.limit) ? Number(req.query.limit) : undefined;
    res.json(await listProfiles(req.engageUser!.organizationId, { q: str(req.query.q), who: str(req.query.who), rule: await groupOf(req), cursor: str(req.query.cursor), limit: Number.isFinite(limit) ? limit : undefined }));
  } catch (err) {
    if (err instanceof ProfileListInputError) return void res.status(400).json({ error: err.message });
    if (err instanceof SegmentNotFoundError) return void res.status(404).json({ error: err.message });
    logError('profile list failed', errorFields(err));
    res.status(500).json({ error: 'Request failed' });
  }
});

/** How many people get emails, have not said yes, get none, and have no address (LW-04); of one group with ?group=. */
profileRouter.get('/counts', requireEngageUser, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await countPeople(req.engageUser!.organizationId, await groupOf(req)));
  } catch (err) {
    if (err instanceof SegmentNotFoundError) return void res.status(404).json({ error: err.message });
    logError('people count failed', errorFields(err));
    res.status(500).json({ error: 'Request failed' });
  }
});

/** Stops emails to one person for good (admins only, LW-04). */
profileRouter.post('/:id/stop-emails', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    await stopEmails(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id ?? '');
    res.json({ stopped: true });
  } catch (err) {
    if (err instanceof ProfileNotFoundError) return void res.status(404).json({ error: 'Profile not found' });
    if (err instanceof ProfileInputError) return void res.status(409).json({ error: err.message });
    logError('stopping emails failed', errorFields(err));
    res.status(500).json({ error: 'Request failed' });
  }
});

/** Audit trail (WP-19): messages with delivery events and gate decisions (with the consent in force), journeys, consents, suppressions, events. */
profileRouter.get('/:id/trail', requireEngageUser, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getProfileTrail(req.engageUser!.organizationId, req.params.id ?? ''));
  } catch (err) {
    if (err instanceof ProfileNotFoundError) return void res.status(404).json({ error: 'Profile not found' });
    logError('profile trail failed', errorFields(err));
    res.status(500).json({ error: 'Request failed' });
  }
});

profileRouter.get('/:id', requireEngageUser, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getProfile(req.engageUser!.organizationId, req.params.id ?? ''));
  } catch (err) {
    if (err instanceof ProfileNotFoundError) return void res.status(404).json({ error: 'Profile not found' });
    logError('profile request failed', errorFields(err));
    res.status(500).json({ error: 'Request failed' });
  }
});
