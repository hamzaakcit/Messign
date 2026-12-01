# Migration checksums — incident 2026-12-02

Recorded as part of the remediation for the 2026-12-02 unauthorized migration incident (migrations 141-154 applied
to the Railway database by `npm run db:migrate` instead of `npm run db:migrate:local`). These are the exact
SHA-256 checksums of the 14 migration files involved, computed from this repository, **not** read from the live
database (the incident restrictions forbid connecting to it). They exist so that:

1. These 14 files can never silently diverge from what is already applied to that database — any future edit to
   one of them would be caught the moment migration 155 (below) is in place and the integrity check in
   `server/src/migrations/runner.ts` (`runMigrations`) runs against a database that has recorded a checksum for
   it.
2. Once migration 155 is authorized and actually applied to that database (a future, separate, Hamza-run
   `db:migrate:production` — not part of this remediation), the existing rows for 141-154 can be backfilled with
   these exact values in one step, below.

Migrations 141-153 were already merged to `main` before this incident and their checksums were computed directly
from this repository's working tree. Migration 154 was **not yet merged to `main`** at the time of this
remediation — it exists only on the suspended `feat/engage-website-popups-8a` branch (commit `61d3fda0` /
`e1ebc95e`) — so its checksum was computed from that branch's copy of the file via `git show`, without checking
that branch out. All 14 files are additive-only; see the incident report for the full per-migration risk
classification.

| Migration | SHA-256 |
|---|---|
| `141_engage_website_installations.sql` | `f2252efe7a462f483fd0a17284208df2c0bcf91a4c30ee98f45d2760e0cb81d9` |
| `142_engage_website_visitors.sql` | `b878c9b6a7ad083ccea3b6613c2c18e4d3bf6270899137917027d029a11e48da` |
| `143_engage_visitor_admin.sql` | `52ce31ab923e7cec35092a59c5237d21a26c7aee14836fa17fc1e759ceca9396` |
| `144_engage_website_consent.sql` | `be08db59cb5bc3036ad1c67db53d6f9b86bd0946038bb1d23e97688004e3c649` |
| `145_engage_website_consent_hardening.sql` | `834441e4da5d6e07bb45c10885936438f40964e75aa24d818eff2ba433d0edc5` |
| `146_engage_website_consent_requests.sql` | `9ac337a65da991a0226e5dd47af5eec67711e9b6244cfbbf5ccf13826ce71d2c` |
| `147_engage_visitor_withdrawal_retention.sql` | `b3768862e5776107232537c7f2baf0ad5d4024de4cd7adf783f22278aacf40d9` |
| `148_engage_website_events.sql` | `76b3b697c7d06afafd53cdf875476313edc7d33d9a8227a0b0c566f70a7aedd1` |
| `149_engage_website_event_stats.sql` | `39f7c1ece3775d032989fbe833786588cc82fe5b911fd9065673757d94771d6a` |
| `150_engage_website_push.sql` | `1c47852146deb883866c6579e680707867d2efa07699fb4f79693bbe550e81ec` |
| `151_engage_website_push_delivery.sql` | `43de7fdba5e87690e658a6d98e105dc4737b01c92d0aab781dd02df68dc820f5` |
| `152_engage_website_push_click.sql` | `707be3a7b0e2408702587b8cb9dec07e127d58ff92f71a05f55c6c093dd3cf66` |
| `153_engage_website_push_dispatch_work.sql` | `6216f1428ecd0fcee941a84f0f7ef905356eb132ba55b6db0254b89be7212d31` |
| `154_engage_website_popup_campaigns.sql` | `ccd8601c7c6cc93a5824107d0b73cb075293f7ef70c0ba8c38043d0a9154e195` |

Recompute and compare at any time with:

```bash
shasum -a 256 server/src/migrations/141_engage_website_installations.sql
```

(for 154, from the feature branch: `git show feat/engage-website-popups-8a:server/src/migrations/154_engage_website_popup_campaigns.sql | shasum -a 256`.)

## Reconciliation, once migration 155 is authorized and applied to this database

This is **not** executed as part of this remediation. It is the exact step for Hamza to run himself, later, once
`npm run db:migrate:production` has applied `155_schema_migrations_checksum.sql` (which only adds the column) to
the database involved in the incident:

```sql
-- Read-only first: confirm every row is still NULL before backfilling, i.e. nothing has
-- already written a (possibly different) checksum for these filenames.
SELECT filename, checksum FROM public.schema_migrations
 WHERE filename IN (
   '141_engage_website_installations.sql','142_engage_website_visitors.sql','143_engage_visitor_admin.sql',
   '144_engage_website_consent.sql','145_engage_website_consent_hardening.sql','146_engage_website_consent_requests.sql',
   '147_engage_visitor_withdrawal_retention.sql','148_engage_website_events.sql','149_engage_website_event_stats.sql',
   '150_engage_website_push.sql','151_engage_website_push_delivery.sql','152_engage_website_push_click.sql',
   '153_engage_website_push_dispatch_work.sql','154_engage_website_popup_campaigns.sql'
 );

-- Then, only if every row above is NULL, backfill from this document's recorded values:
UPDATE public.schema_migrations SET checksum = 'f2252efe7a462f483fd0a17284208df2c0bcf91a4c30ee98f45d2760e0cb81d9' WHERE filename = '141_engage_website_installations.sql';
UPDATE public.schema_migrations SET checksum = 'b878c9b6a7ad083ccea3b6613c2c18e4d3bf6270899137917027d029a11e48da' WHERE filename = '142_engage_website_visitors.sql';
UPDATE public.schema_migrations SET checksum = '52ce31ab923e7cec35092a59c5237d21a26c7aee14836fa17fc1e759ceca9396' WHERE filename = '143_engage_visitor_admin.sql';
UPDATE public.schema_migrations SET checksum = 'be08db59cb5bc3036ad1c67db53d6f9b86bd0946038bb1d23e97688004e3c649' WHERE filename = '144_engage_website_consent.sql';
UPDATE public.schema_migrations SET checksum = '834441e4da5d6e07bb45c10885936438f40964e75aa24d818eff2ba433d0edc5' WHERE filename = '145_engage_website_consent_hardening.sql';
UPDATE public.schema_migrations SET checksum = '9ac337a65da991a0226e5dd47af5eec67711e9b6244cfbbf5ccf13826ce71d2c' WHERE filename = '146_engage_website_consent_requests.sql';
UPDATE public.schema_migrations SET checksum = 'b3768862e5776107232537c7f2baf0ad5d4024de4cd7adf783f22278aacf40d9' WHERE filename = '147_engage_visitor_withdrawal_retention.sql';
UPDATE public.schema_migrations SET checksum = '76b3b697c7d06afafd53cdf875476313edc7d33d9a8227a0b0c566f70a7aedd1' WHERE filename = '148_engage_website_events.sql';
UPDATE public.schema_migrations SET checksum = '39f7c1ece3775d032989fbe833786588cc82fe5b911fd9065673757d94771d6a' WHERE filename = '149_engage_website_event_stats.sql';
UPDATE public.schema_migrations SET checksum = '1c47852146deb883866c6579e680707867d2efa07699fb4f79693bbe550e81ec' WHERE filename = '150_engage_website_push.sql';
UPDATE public.schema_migrations SET checksum = '43de7fdba5e87690e658a6d98e105dc4737b01c92d0aab781dd02df68dc820f5' WHERE filename = '151_engage_website_push_delivery.sql';
UPDATE public.schema_migrations SET checksum = '707be3a7b0e2408702587b8cb9dec07e127d58ff92f71a05f55c6c093dd3cf66' WHERE filename = '152_engage_website_push_click.sql';
UPDATE public.schema_migrations SET checksum = '6216f1428ecd0fcee941a84f0f7ef905356eb132ba55b6db0254b89be7212d31' WHERE filename = '153_engage_website_push_dispatch_work.sql';
UPDATE public.schema_migrations SET checksum = 'ccd8601c7c6cc93a5824107d0b73cb075293f7ef70c0ba8c38043d0a9154e195' WHERE filename = '154_engage_website_popup_campaigns.sql';
```

After this, every migration from 155 onward gets its checksum recorded automatically by `runMigrations` the
moment it is applied (local or production), and the integrity check runs on every invocation from then on — it
compares the file on disk against the recorded checksum for every already-applied migration that has one, and
stops before running anything else if they disagree. This UPDATE is not part of this remediation and must not be
run by a coding agent; it is read-only-verified-first, human-run SQL, exactly like the Step 3 verification
queries in the incident report.
