# Cutting over to controlled production releases (operator runbook)

This is for the human operator (Hamza). It names exactly what to click, in what order, on GitHub,
Vercel and Railway. **No step here is executed by a coding agent** — a coding agent must never change
production platform settings, per CLAUDE.md; this document exists so the operator can do it safely
without a coding agent in the loop.

## Why order matters here specifically

`deploy.yml` (on the `feat/controlled-production-release` branch) removes the `push: branches: [main]`
trigger and replaces it with a manual, confirmed, per-commit-gated `workflow_dispatch`. But **merging
that branch into `main` is itself a push to `main`** — if Railway's native auto-deploy-on-push
integration is still connected when that merge happens, the merge itself will trigger an uncontrolled
deploy of the merge commit, which is exactly the problem this change exists to fix. The steps below are
ordered specifically to avoid that: disconnect the uncontrolled trigger *before* merging the PR that
removes the controlled workflow's own old trigger.

## Step 1 — before merging the governance PR: disconnect Railway's native auto-deploy

Railway's GitHub integration auto-deploys on every push to the connected branch unless this is turned
off — `deploy.yml`'s own comment already documents this is the project's current primary deploy path,
with `RAILWAY_DEPLOY_HOOK` as only an optional alternative.

1. Railway dashboard → the `server` service → **Settings** → **Source** (or **Deploys**, naming varies
   by Railway's current UI).
2. Find the GitHub connection / "Deploy on push" toggle for the `main` branch.
3. Turn it **off**. Do not disconnect the repo entirely if Railway uses the same connection for anything
   else (build cache, etc.) — just the auto-deploy-on-push behavior.
4. Confirm by pushing a trivial, unrelated commit to a scratch branch (not `main`) and checking Railway's
   deployment list does **not** show a new deploy. (A push to a non-`main` branch should never have
   triggered one anyway if the project already behaves as documented — this just re-confirms the toggle
   took effect before relying on it.)

## Step 2 — confirm Vercel's native GitHub integration isn't also auto-deploying

Vercel's GitHub integration is not what this project uses for production deploys any more (see the next
section) — but if it's *also* separately connected to auto-deploy on push (check Vercel dashboard →
project → **Settings** → **Git**), that needs disconnecting the same way, for the same reason as Step 1.
If it was never connected, skip this step — nothing to change.

## Fixed: the old deploy hooks could silently deploy the wrong commit — this is why they're gone

`deploy.yml` used to call a Vercel/Railway "Deploy Hook" URL with a bare `POST`. Neither platform's
Deploy Hook takes a commit parameter — firing one tells the platform to build whatever is HEAD of the
branch the hook is configured for at that moment, not the SHA this workflow had just verified. In the
normal case those coincide; the mechanism never enforced it, so a commit landing on `main` between
approval and dispatch would have been silently deployed instead of the approved one. See ADR-027
(`docs/architecture/decisions/ADR-027-exact-commit-production-deploys.md`) for the full writeup.

That path is removed, not kept as a fallback. `deploy.yml` now runs `vercel build` + `vercel deploy
--prebuilt` and `railway up` directly against the commit it already checked out and verified — both
CLIs operate on the local filesystem, with no branch lookup of their own, so what gets shipped is
exactly what was checked out, structurally, not by operator discipline. **This needs new repo secrets
that don't exist yet; the workflow fails loudly (not silently) until they're added:**

- `VERCEL_TOKEN` — a Vercel Personal Access Token or team token, scoped to this project. Create at
  Vercel dashboard → **Account Settings** → **Tokens**.
- `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` — from `.vercel/project.json` after running `vercel link`
  locally once against the real project, or from the project's **Settings** → **General** page.
- `RAILWAY_TOKEN` — a Railway **Project Token** (not a personal account token) for the production
  project. Create at Railway dashboard → project → **Settings** → **Tokens**.
- `RAILWAY_SERVICE_ID` — the API service's id, from its Railway dashboard URL or `railway status
  --json` run locally with the project linked.

Add all five as repository (or, better, `production`-environment) secrets before the first real run —
see Step 4.

**Residual, honestly unresolved item for Railway specifically** (not closed by this change): Railway's
own API/CLI docs don't say whether `railway up` works unmodified against a service whose source is
currently set to "GitHub Repo" in the dashboard, and don't expose a commit SHA on a completed
deployment for after-the-fact verification. Before relying on this for a real release:
1. Create or use a disposable, non-production Railway service.
2. Set its source however the real API service is currently configured.
3. Run `railway up --service <that service's id>` from a local checkout and confirm it deploys
   correctly (not just that the command exits 0).
4. If it fails or behaves unexpectedly, the service's source likely needs changing to accept
   CLI-triggered deploys — an account-owner dashboard change, not something this workflow can do.
Report back what you find; the workflow's error message points back here if the secrets are missing,
but it cannot detect this specific platform-behavior question on its own.

## Step 3 — add the `production` GitHub Environment with required reviewers

1. GitHub repo → **Settings** → **Environments** → **New environment** → name it exactly `production`
   (must match `environment: production` in `deploy.yml`).
2. Under **Deployment protection rules**, add **Required reviewers** and add yourself (and anyone else
   who should be able to approve a release). This is what turns `workflow_dispatch` into "someone must
   click Approve," not just "someone with write access can type a SHA."
   **This step does not happen automatically just by adding `environment: production` to the workflow
   file** — the environment exists the moment the workflow references it, but it has no protection rules
   until configured here explicitly.
3. Optional, recommended: under **Deployment branches and tags**, restrict to `main` only, so the
   workflow cannot be dispatched against an arbitrary branch even if someone tries (the workflow's own
   SHA-confirmation step adds defense in depth here, but the environment rule is the platform-level one).

## Step 4 — add the five deploy secrets listed above

Add `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `RAILWAY_TOKEN`, `RAILWAY_SERVICE_ID` as repo
secrets, or — recommended, since it's stricter — as environment secrets scoped to the new `production`
environment from Step 3, so a non-approved run literally cannot read them.

## Step 5 — merge the governance PR

Once Steps 1–4 are done (no more uncontrolled auto-deploy path exists, and the manual path is gated by a
required reviewer), merging `feat/controlled-production-release` into `main` is safe: the merge commit
itself will not deploy anything, because nothing auto-deploys any more.

## Step 6 — first controlled release

1. GitHub repo → **Actions** → **Deploy production** → **Run workflow**.
2. Pick `main` as the branch to run the workflow from (the workflow file itself must come from `main`
   for this to be available at all).
3. Fill in `commit_sha` with the exact 40-character SHA you want released (usually `main`'s current
   HEAD — get it with `git rev-parse main` locally, or from the GitHub UI).
4. Fill in `confirm` with exactly `DEPLOY PRODUCTION`.
5. Run it. If a required reviewer was configured in Step 3, the run pauses for approval before the job
   actually starts — approve it there.
6. Watch the run: it will refuse (with a clear error, not a silent skip) if the confirmation phrase is
   wrong, if `commit_sha` isn't a full SHA, if that commit's own CI run did not succeed, if the five
   deploy secrets from Step 4 aren't all present, or — new — if this commit's code includes a migration
   that production hasn't applied yet. That last check asks the currently-live `/api/health` what it
   has applied and compares it against `server/src/migrations/` at this commit; if your release depends
   on a new migration, run `npm run db:migrate:production` for it first, then re-run this workflow. It
   does not fall back to anything else in any of these cases.
7. Download the `release-manifest-<sha>` artifact (pre-deploy: approved SHA, migration files on disk,
   SDK runtime file) and the `release-manifest-<sha>-post-deploy` artifact (the same file with the
   Vercel deployment URL and Railway service id appended) if you want a full record of what shipped.
8. `post-deploy-smoke.yml` still reacts automatically to Railway's own posted deployment status, same as
   before — no change needed there.

## What this does not change

- Migrations are still never run by any deploy (this was already true before this change — see
  `docs/runbooks/release-and-rollback.md`). Apply migrations with `npm run db:migrate:production`
  yourself, separately, before triggering a release that depends on them, exactly as before.
- CodeQL and the marketing Playwright smoke test are still informational-only on this path; they must
  still pass to *merge* a PR (via `ci.yml` / branch protection, unchanged), but `deploy.yml` itself only
  re-checks the three jobs named in its "Require that commit's own CI run to have succeeded" step.
- Rollback is still the procedure in `docs/runbooks/release-and-rollback.md` ("Rollback" section) —
  Railway dashboard → redeploy the last good deployment; Vercel dashboard → promote the last good one to
  production. Nothing here replaces that. One practical improvement this change does give you: each
  release's `release-manifest-<sha>-post-deploy` artifact records the exact Vercel deployment URL that
  shipped, so instead of guessing which dashboard entry was "the last good one," you can look it up —
  `vercel rollback <that URL> --token=$VERCEL_TOKEN` or the dashboard's **Promote to Production** both
  work against it directly.
