import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { WebsiteError } from './errors.js';
import { CONSENT_CATEGORIES } from './consent.js';

export interface ConsentPolicyVersion {
  id: string;
  status: 'draft' | 'published' | 'retired';
  version: number | null;
  policyText: string;
  textHash: string | null;
  categories: string[];
  publishedAt: string | null;
  retiredAt: string | null;
}

export interface ConsentPolicyAdminView {
  draft: ConsentPolicyVersion | null;
  published: ConsentPolicyVersion | null;
  versions: ConsentPolicyVersion[];
}

interface PolicyRow {
  id: string;
  status: 'draft' | 'published' | 'retired';
  version_number: number | null;
  policy_text: string;
  text_hash: string | null;
  categories: string[];
  published_at: Date | null;
  retired_at: Date | null;
}

/**
 * The working draft, the published version, and every numbered version.
 * Subject identifiers and visitor tokens are not selected.
 */
export async function getConsentPolicy(orgId: string, installationId: string): Promise<ConsentPolicyAdminView> {
  return withEngageTenant(orgId, async (c) => {
    await assertInstallation(c, orgId, installationId);
    return viewOf(await listPolicies(c, orgId, installationId));
  });
}

/**
 * Creates the working draft, or replaces the text and categories of the newest draft.
 * Published and retired rows are not updated.
 */
export async function saveConsentDraft(
  orgId: string,
  installationId: string,
  policyText: string,
  categories: readonly string[],
): Promise<ConsentPolicyAdminView> {
  if (![...categories].every((category) => (CONSENT_CATEGORIES as readonly string[]).includes(category))) {
    throw new WebsiteError(400, 'Category is invalid', 'invalid');
  }
  if (new Set(categories).size !== categories.length) throw new WebsiteError(400, 'Category is duplicated', 'invalid');
  return withEngageTenant(orgId, async (c) => {
    await assertInstallation(c, orgId, installationId);
    const current = await c.query<{ id: string }>(
      `SELECT id FROM engage.website_consent_policies
        WHERE organization_id = $1 AND installation_id = $2 AND status = 'draft'
        ORDER BY created_at DESC LIMIT 1
        FOR UPDATE`,
      [orgId, installationId],
    );
    const draftId = current.rows[0]?.id;
    if (draftId) {
      await c.query(
        `UPDATE engage.website_consent_policies
            SET policy_text = $3, categories = $4::text[]
          WHERE organization_id = $1 AND id = $2 AND status = 'draft'`,
        [orgId, draftId, policyText, categories],
      );
    } else {
      await c.query(
        `INSERT INTO engage.website_consent_policies (organization_id, installation_id, policy_text, categories)
         VALUES ($1, $2, $3, $4::text[])`,
        [orgId, installationId, policyText, categories],
      );
    }
    return viewOf(await listPolicies(c, orgId, installationId));
  });
}

/** Publishes the newest draft through the database function. A direct status update is not used. */
export async function publishConsentDraft(orgId: string, installationId: string): Promise<ConsentPolicyAdminView> {
  return withEngageTenant(orgId, async (c) => {
    await assertInstallation(c, orgId, installationId);
    const current = await c.query<{ id: string }>(
      `SELECT id FROM engage.website_consent_policies
        WHERE organization_id = $1 AND installation_id = $2 AND status = 'draft'
        ORDER BY created_at DESC LIMIT 1`,
      [orgId, installationId],
    );
    const draftId = current.rows[0]?.id;
    if (!draftId) throw new WebsiteError(404, 'Draft policy not found', 'not_found');
    try {
      await c.query(`SELECT engage.publish_website_consent_policy($1::uuid)`, [draftId]);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('draft consent policy not found')) throw new WebsiteError(404, 'Draft policy not found', 'not_found');
      if (message.includes('published policy is incomplete')) throw new WebsiteError(409, 'Draft policy is incomplete', 'incomplete');
      throw err;
    }
    return viewOf(await listPolicies(c, orgId, installationId));
  });
}

export async function assertInstallation(c: PoolClient, orgId: string, installationId: string): Promise<void> {
  const found = await c.query(
    `SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2`,
    [orgId, installationId],
  );
  if ((found.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Installation not found', 'not_found');
}

async function listPolicies(c: PoolClient, orgId: string, installationId: string): Promise<PolicyRow[]> {
  const rows = await c.query<PolicyRow>(
    `SELECT id, status, version_number, policy_text, text_hash, categories, published_at, retired_at
       FROM engage.website_consent_policies
      WHERE organization_id = $1 AND installation_id = $2
      ORDER BY version_number DESC NULLS LAST, created_at DESC`,
    [orgId, installationId],
  );
  return rows.rows;
}

function viewOf(rows: PolicyRow[]): ConsentPolicyAdminView {
  const versions = rows.filter((row) => row.version_number !== null).map(toVersion);
  const draftRow = rows.find((row) => row.status === 'draft') ?? null;
  const publishedRow = rows.find((row) => row.status === 'published') ?? null;
  return {
    draft: draftRow ? toVersion(draftRow) : null,
    published: publishedRow ? toVersion(publishedRow) : null,
    versions,
  };
}

function toVersion(row: PolicyRow): ConsentPolicyVersion {
  return {
    id: row.id,
    status: row.status,
    version: row.version_number,
    policyText: row.policy_text,
    textHash: row.text_hash,
    categories: row.categories,
    publishedAt: row.published_at ? row.published_at.toISOString() : null,
    retiredAt: row.retired_at ? row.retired_at.toISOString() : null,
  };
}
