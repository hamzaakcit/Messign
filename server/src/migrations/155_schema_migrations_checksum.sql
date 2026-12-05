-- Migration integrity (incident remediation, 2026-12-02, docs/runbooks/release-and-rollback.md).
-- Adds a column the runner uses, from this migration forward, to detect a migration file that was edited after
-- it was recorded as applied. Additive only, per the established pattern in docs/runbooks/release-and-rollback.md.
--
-- Rows for migrations applied before this column existed (141-154 included, on whichever database this runs
-- against) are left with checksum = NULL. NULL means "applied before verification existed", not "verified clean"
-- and not "mismatch" — the runner never flags a NULL as an integrity failure, it simply has nothing to compare.
-- See docs/runbooks/incident-2026-12-02-migration-checksums.md for the recorded checksums of 141-154 and how they
-- are reconciled once this migration is actually applied to a given database.
ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS checksum CHAR(64);
