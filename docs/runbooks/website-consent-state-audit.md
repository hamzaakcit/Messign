# Runbook: website consent state audit

## What this is for

`npm run engage:consent-audit` (server package; script at
`server/src/scripts/engageConsentStateAudit.ts`) finds rows in
`engage.website_consent_state` that disagree with the latest event in
`engage.website_consent_events` for the same (organization, installation,
subject, policy version, category) key. Before migration 162
(`server/src/migrations/162_engage_website_consent_ordering_fix.sql`), a
race between two concurrent consent submissions for the same installation
could leave the cached state row pointing at an event that was not actually
the last one committed — see
[ADR-031](../architecture/decisions/ADR-031-website-consent-ordering-invariant.md)
for the exact mechanism and why it is scoped to a single installation. This
script is how an operator checks whether that ever actually happened, on a
given database, without changing anything.

## What it is not for

- It does **not** fix anything. It only prints what it finds.
- It is **not** a general consent report. It only flags a *disagreement*
  between the cache and the ledger — not every granted/denied/withdrawn
  decision, which is expected and not a defect.
- It does **not** bypass tenant isolation: it runs each organization through
  `withEngageTenant`, the same RLS-scoped connection path the app itself
  uses.

## Running it

Local/staging, exactly as any other server script:

```bash
ENGAGE_DATABASE_URL=postgresql://... npm --prefix server run engage:consent-audit
```

Options:
- `--org <organization uuid>` — check one tenant instead of every
  organization that has any consent-state rows.
- `--json` — machine-readable output (`{ organizationsChecked, mismatches }`).

**Production**: this script connects to whatever `ENGAGE_DATABASE_URL`
resolves to. Running it against the production database is production
database access and needs the user's own separate, explicit authorization
in-session before a coding agent runs it there, per `CLAUDE.md`. A coding
agent must not run this, or any other script, against production on its own
judgment, and must not set any environment variable to make a script "allow"
a production connection.

## Reading the output

- `No mismatches found.` — the cache and the ledger agree everywhere checked.
  This is the expected, healthy result.
- One or more mismatch blocks: each names the organization, installation,
  subject (`client_consent_id` — a pseudonymous UUID, not personal data),
  policy version and category, then the state row's `decision`/`event_seq`
  next to the ledger's actual latest `decision`/`event_seq`. The ledger's
  value (`latest event`) is the one that should have won; the `state` value
  is what a visitor-facing check (`categoryGranted()`) is currently acting
  on.

## If it finds something

Do not re-run `apply_website_consent()`'s logic by hand against the flagged
rows, write a one-off UPDATE, or re-derive `website_consent_state` from the
event ledger, as a next step on your own. Any correction to already-stored
`website_consent_state` rows is a data change with real consequences (it can
change what a visitor's browser is currently told is granted or withdrawn),
so it needs its own explicit authorization, impact analysis, and plan — see
`docs/compliance/tr-messaging-obligations.md` for the obligations such a
correction has to respect — before anything is changed. Report exactly what
the script printed (organization/installation/subject counts and the
decision/seq pairs) to the person who can authorize that next step; do not
summarize it as "N visitors were affected" without also saying which
direction each mismatch pointed, since a stale `granted` row is a very
different risk from a stale `withdrawn` row.

## Expected result on a database that already has the fix

A database whose `apply_website_consent()` trigger reflects migration 162 can
still show a *pre-existing* mismatch for a row written before the migration
was applied (the fix only changes how *future* conflicts are resolved; it
does not rewrite history). A fresh mismatch appearing *after* the fix is
applied would indicate either a new, different bug, or a writer that bypassed
the installation lock described in ADR-031 — either way, treat that
differently (and more urgently) than a historical one, and say so explicitly
when reporting it.
