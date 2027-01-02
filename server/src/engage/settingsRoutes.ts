import { Router, type Response } from 'express';
import { requireEngageAdmin, requireEngageUser } from './middleware/auth.js';
import { errorFields, logError } from './log.js';
import {
  addRate, getTenantSettings, recordReadiness, setSendEnabled, setSenderName, SettingsInputError, SettingsNotFoundError, SettingsNotReadyError,
  updateBudgetCap, updateGate, type GateSettingsPatch,
} from './settings/settings.js';
import { EmailDomainError, getEmailDomain, runEmailDomainCheck } from './settings/emailDomain.js';
import { listAccounts } from './credentials.js';
import { checkConnection } from './iys/connection.js';
import { iysSlaReport } from './iys/report.js';
import { getPeople, setAlerts } from './settings/people.js';
import { listRecords } from './settings/records.js';
import { setCompany, setReplyTo } from './settings/senderDetails.js';
import { getState } from './settings/state.js';
import { changePerson, invite, inviteAgain, removePerson, takeBack, TeamError } from './settings/team.js';
import { createKeyRateLimiter } from './rateLimit.js';
import { attentionWithAlerts, getDeliveryHealth } from './ops/health.js';
import { listAudit, verifyAuditChain } from './audit.js';
import './types.js';

/**
 * Tenant settings (WP-22). Only a tenant admin reads or changes them, except the state (LW-06) and who works here (LW-09),
 * which everybody in the shop may read. The settings show the channel accounts, the readiness and the caps, and every write is one the send gate
 * depends on. Writes answer with the whole settings view, so the screen never shows a stale state. Turning sending on is refused with the reasons while readiness is missing.
 * Channel accounts are managed by /api/engage/channel-accounts (secrets never pass through the browser).
 */
export const settingsRouter = Router();

function fail(res: Response, err: unknown): void {
  if (err instanceof EmailDomainError) return void res.status(err.status).json({ error: err.message, code: err.code, issues: err.issues });
  if (err instanceof TeamError) return void res.status(err.status).json({ error: err.message, code: err.code });
  if (err instanceof SettingsInputError) return void res.status(400).json({ error: err.message, issues: err.issues });
  if (err instanceof SettingsNotReadyError) return void res.status(409).json({ error: err.message, problems: err.problems });
  if (err instanceof SettingsNotFoundError) return void res.status(404).json({ error: err.message });
  logError('settings request failed', errorFields(err));
  res.status(500).json({ error: 'Request failed' });
}

const body = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? b as Record<string, unknown> : {});

settingsRouter.get('/', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(req.engageUser!.organizationId));
  } catch (err) { fail(res, err); }
});

/** Whether emails go out, and how the four connections are doing (LW-06). For everybody in the shop: a member sees that emails are stopped. */
settingsRouter.get('/state', requireEngageUser, async (req, res) => {
  try {
    const u = req.engageUser!;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getState(u.organizationId, u.userId));
  } catch (err) { fail(res, err); }
});

/** Who changed what (WP-31): the tenant's own audit log, newest first, and whether its hash chain still verifies. */
settingsRouter.get('/audit', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const orgId = req.engageUser!.organizationId;
    const limit = req.query.limit === undefined ? undefined : Number(req.query.limit);
    const beforeSeq = req.query.beforeSeq === undefined ? undefined : Number(req.query.beforeSeq);
    if ((limit !== undefined && !Number.isFinite(limit)) || (beforeSeq !== undefined && !Number.isFinite(beforeSeq))) {
      return void res.status(400).json({ error: 'limit and beforeSeq must be numbers' });
    }
    const [entries, chain] = await Promise.all([listAudit(orgId, { limit, beforeSeq }), verifyAuditChain(orgId)]);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ entries, chain });
  } catch (err) { fail(res, err); }
});

/** The same log for the page (LW-09): with the names of people and things, and the sign-ins apart from the changes. */
settingsRouter.get('/records', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const { limit, beforeSeq, kind = 'changes' } = req.query;
  const number = (v: unknown): number | undefined => (v === undefined ? undefined : typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : NaN);
  const [max, before] = [number(limit), number(beforeSeq)];
  if (Number.isNaN(max) || Number.isNaN(before)) return void res.status(400).json({ error: 'limit and beforeSeq must be numbers' });
  if (kind !== 'changes' && kind !== 'signins') return void res.status(400).json({ error: 'kind must be changes or signins' });
  try {
    const u = req.engageUser!;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await listRecords(u.organizationId, u.userId, { kind, limit: max, beforeSeq: before }));
  } catch (err) { fail(res, err); }
});

/** Who works here, and who hears when something breaks (LW-09). For everybody in the shop. */
settingsRouter.get('/people', requireEngageUser, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPeople(req.engageUser!));
  } catch (err) { fail(res, err); }
});

/** An admin chooses for everybody. Anybody may choose for themselves, so nobody gets emails they cannot stop. */
settingsRouter.put('/people/:id/alerts', requireEngageUser, async (req, res) => {
  const u = req.engageUser!;
  if (u.role !== 'admin' && u.userId !== req.params.id) return void res.status(403).json({ error: 'Admin role required' });
  try {
    await setAlerts(u, req.params.id!, body(req.body).on);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPeople(u));
  } catch (err) { fail(res, err); }
});

/** Per shop: an invitation is an email to an address somebody typed in, and its answer says whether the address has an account. */
const invitationLimit = createKeyRateLimiter({
  limit: Number(process.env.ENGAGE_INVITATION_RATE_LIMIT) > 0 ? Number(process.env.ENGAGE_INVITATION_RATE_LIMIT) : 30,
  windowMs: 3_600_000, key: (req) => req.engageUser?.organizationId, message: 'Too many invitations in one hour',
});

/** Adding people, their role, and removing them (LW-10, ADR-069). The link is in the answer once, for an admin to pass on. */
settingsRouter.post('/people/invitations', requireEngageUser, requireEngageAdmin, invitationLimit, async (req, res) => {
  try {
    const u = req.engageUser!;
    const link = await invite(u, body(req.body));
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ link, people: await getPeople(u) });
  } catch (err) { fail(res, err); }
});

settingsRouter.post('/people/invitations/:id/again', requireEngageUser, requireEngageAdmin, invitationLimit, async (req, res) => {
  try {
    const u = req.engageUser!;
    const link = await inviteAgain(u, req.params.id!);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ link, people: await getPeople(u) });
  } catch (err) { fail(res, err); }
});

settingsRouter.delete('/people/invitations/:id', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    await takeBack(u, req.params.id!);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPeople(u));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/people/:id', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    await changePerson(u, req.params.id!, body(req.body));
    res.setHeader('Cache-Control', 'no-store');
    // Whoever gives up their own role is a member in the answer already.
    res.json(await getPeople(u.userId === req.params.id!.toLowerCase() ? { ...u, role: String(body(req.body).role) } : u));
  } catch (err) { fail(res, err); }
});

settingsRouter.delete('/people/:id', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    await removePerson(u, req.params.id!);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getPeople(u));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/send-enabled', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const b = body(req.body);
  if (typeof b.enabled !== 'boolean') return void res.status(400).json({ error: 'enabled must be true or false' });
  try {
    const u = req.engageUser!;
    await setSendEnabled(u.organizationId, u.userId, b.enabled);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/sender', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    await setSenderName(u.organizationId, u.userId, body(req.body).senderName);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/reply', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    await setReplyTo(u.organizationId, u.userId, body(req.body).replyTo);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/company', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    await setCompany(u.organizationId, u.userId, body(req.body).company);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/gate', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const b = body(req.body);
  const patch: GateSettingsPatch = {};
  if (b.timezone !== undefined) patch.timezone = b.timezone as string;
  if (b.quietHours !== undefined) {
    if (b.quietHours === null) patch.quietHours = null;
    else {
      const q = body(b.quietHours);
      patch.quietHours = { start: q.start as string, end: q.end as string };
    }
  }
  if (b.frequencyCap !== undefined) {
    const f = body(b.frequencyCap);
    patch.frequencyCap = { max: f.max as number, windowHours: f.windowHours as number };
  }
  try {
    const u = req.engageUser!;
    await updateGate(u.organizationId, u.userId, patch);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/budget-caps/:channel', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const b = body(req.body);
  try {
    const u = req.engageUser!;
    await updateBudgetCap(u.organizationId, u.userId, req.params.channel, { monthlyCapMinor: b.monthlyCapMinor, currency: b.currency });
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

settingsRouter.post('/rate-cards', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    await addRate(u.organizationId, u.userId, body(req.body));
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

settingsRouter.put('/readiness/:channel/:item', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const b = body(req.body);
  try {
    const u = req.engageUser!;
    await recordReadiness(u.organizationId, u.userId, req.params.channel, req.params.item, { value: b.value, evidenceUrl: b.evidenceUrl });
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getTenantSettings(u.organizationId));
  } catch (err) { fail(res, err); }
});

/** The domain of the active email account and the last DNS check of it (WP-39). */
settingsRouter.get('/email-domain', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getEmailDomain(req.engageUser!.organizationId));
  } catch (err) { fail(res, err); }
});

/** Runs the SPF, DKIM and DMARC lookups for that domain and records the result; a pass sets the readiness item. */
settingsRouter.post('/email-domain/check', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const u = req.engageUser!;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await runEmailDomainCheck(u.organizationId, u.userId, { dkimSelectors: body(req.body).dkimSelectors }));
  } catch (err) { fail(res, err); }
});

/**
 * The tenant's İYS connection and how the sync is doing (WP-26): which İYS account is active (never its credentials), how late
 * the opt-outs owed to İYS are, and how fresh the pull of recipients' changes is.
 */
settingsRouter.get('/iys', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const orgId = req.engageUser!.organizationId;
    const account = (await listAccounts(orgId)).find((a) => a.channel === 'iys' && a.status === 'active') ?? null;
    res.json({
      connection: account ? { accountId: account.id, provider: account.provider, mode: account.mode, iysCode: account.config.iys_code ?? null, brandCode: account.config.brand_code ?? null } : null,
      report: account ? await iysSlaReport(orgId) : null,
    });
  } catch (err) { fail(res, err); }
});

/** "Does the connection work?": a token, the brand list and the configured brand number. It changes nothing in İYS. */
settingsRouter.post('/iys/check', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await checkConnection(req.engageUser!.organizationId));
  } catch (err) { fail(res, err); }
});

/** What needs the admin's attention now (the email domain lost by the scheduled re-check, the İYS sync late or stale). */
settingsRouter.get('/attention', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: await attentionWithAlerts(req.engageUser!.organizationId) });
  } catch (err) { fail(res, err); }
});

/** How each channel account is delivering now (provider calls, bounces, delivery reports) and what is wrong, from the ops rules (WP-29, ADR-024). */
settingsRouter.get('/delivery-health', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getDeliveryHealth(req.engageUser!.organizationId));
  } catch (err) { fail(res, err); }
});
