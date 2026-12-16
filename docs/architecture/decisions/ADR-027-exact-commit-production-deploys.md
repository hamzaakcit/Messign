# ADR-027: Production deploys ship the exact approved commit, not a branch-hook redeploy

## Status

Proposed. Implemented in `.github/workflows/deploy.yml` on `feat/controlled-production-release`
(PR #161), not merged. Requires new repo secrets and, for Railway, a possible service-source change
before it is usable end to end — see `docs/runbooks/production-release-cutover.md`.

## Context

`deploy.yml` already requires a human to type the exact 40-character commit SHA to release plus a
confirmation phrase, checks out that exact commit, and re-verifies that commit's own CI results
before doing anything else. That part establishes **approved commit SHA = verified commit SHA**.

The step after that — triggering Vercel and Railway — did not extend the guarantee. Both were a bare
`curl -X POST` to a platform "deploy hook" URL. Neither Vercel's nor Railway's deploy-hook mechanism
accepts a commit parameter: a hook is configured against a branch, and firing it tells the platform
to build whatever that branch's HEAD currently is. In the normal case (nothing else merges to `main`
between approval and running this workflow) that happens to be the same commit. Nothing in the
mechanism enforces it. A commit landing on `main` in that window would be deployed instead of the one
that was actually checked — silently, since the hook call still returns success either way.

This breaks the one invariant the whole workflow exists to provide: **approved commit SHA = verified
commit SHA = built source SHA = deployed application SHA.**

## Research (see PR #161 discussion / session notes for full citations)

**Vercel**, confirmed from `vercel build` / `vercel deploy --prebuilt` documentation: `vercel build`
writes build output to `.vercel/output` (the Build Output API) from whatever is in the current working
directory — it does not separately ask Vercel which commit to build. `vercel deploy --prebuilt`
uploads that already-built output directly, again with no git lookup of its own. Running both against
a directory already `git checkout`-ed to the approved SHA means the artifact's provenance is exactly
that checkout, not "whatever `main` is now." (`vercel promote` / `vercel rollback` additionally let a
verified deployment move to production, or a previous one come back, without rebuilding — useful for
a future build-once-promote-later variant of this workflow, not adopted yet.)

**Railway**, confirmed from `railway up` / CLI documentation: it "compresses and uploads the current
directory" as the build source, again with no separate git-ref lookup. The same checkout-first
argument applies. Not confirmed by Railway's docs: whether this works unmodified against a service
whose source is currently configured as "GitHub Repo" in the dashboard, and whether Railway's API
reports back which commit a given deployment actually used (the `Deployment` type's documented fields
do not include a commit SHA). Both are flagged as open operator-verification items, not assumed.

## Decision

**Option A — exact-commit platform deployment**, using each platform's own CLI directly against the
already-checked-out, already-verified working tree, was selected over:
- **Option B (build once, promote later)** — a reasonable future hardening (using `vercel build` now,
  `vercel promote` at approval time), but adds a second manual step and a second place state can drift,
  for a guarantee Option A already gets in one pass. Left as a documented possible follow-up, not
  implemented now, since the smaller option already satisfies the invariant.
- **Option C — immutable release tags/images** — correct in principle, but introduces container
  infra and a registry for Railway (and a parallel tagging scheme for Vercel) that the project doesn't
  otherwise have, for a guarantee the CLI-based approach already provides without it. Not adopted,
  per the instruction not to introduce infrastructure "solely for architectural appearance."

Vercel and Railway do not use identical mechanisms (CLI-build-and-deploy for Vercel, CLI-upload for
Railway) because their platforms don't offer the same primitives — both satisfy the same contract
(deploy exactly what was checked out, nothing a branch pointer could change out from under it).

The old `VERCEL_DEPLOY_HOOK` / `RAILWAY_DEPLOY_HOOK` webhook steps are removed outright, not kept as a
fallback — an uncontrolled path that can silently deploy the wrong commit must not remain reachable.
If the new secrets (`VERCEL_TOKEN`/`VERCEL_ORG_ID`/`VERCEL_PROJECT_ID`, `RAILWAY_TOKEN`/
`RAILWAY_SERVICE_ID`) are not configured, the workflow now fails loudly instead of falling back.

## Consequences

- Closes the gap for Vercel with a mechanism whose provenance guarantee is structural (the checkout
  step, not anything Vercel reports back), confirmed from official docs.
- Substantially mitigates it for Railway the same way, but leaves one honestly-unresolved item: Railway
  doesn't confirm after the fact which commit a deployment used, and compatibility with a
  dashboard-configured "GitHub Repo" source is unconfirmed by their docs — both need an operator to
  verify empirically against a non-production service before this is fully trusted for Railway. See
  the cutover runbook.
- New required secrets, which do not exist yet — this workflow cannot deploy anything until an operator
  adds them (see `docs/runbooks/production-release-cutover.md`).
- `scripts/test-exact-sha-deploy-regression.sh` is a local, deterministic test of the structural
  property this ADR depends on (checkout pins the SHA; build/deploy steps never re-derive "the current
  commit" from a branch). It does not call GitHub Actions, Vercel, or Railway, and is not a substitute
  for an actual end-to-end run once secrets are configured.
- A related, separate gap this ADR originally left to "operator judgment" — deploying code against a
  database that hasn't had its migrations applied yet — now has an enforceable check of its own: the
  "Verify production has the migrations this release expects" step compares this commit's
  `server/src/migrations/` against what the live `/api/health` reports as applied, and refuses to
  deploy if the release is ahead of the database. This is a one-time release-time CI check, not a
  server-startup gate; it catches "forgot to migrate first," not every possible schema-compatibility
  issue a migration could introduce.
