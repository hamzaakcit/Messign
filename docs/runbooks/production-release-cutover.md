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

## Step 2 — confirm `VERCEL_DEPLOY_HOOK` behavior

Unlike Railway, Vercel's GitHub integration is not what this project uses for production deploys — it's
the `VERCEL_DEPLOY_HOOK` secret, called explicitly by `deploy.yml`. If Vercel's own GitHub integration is
*also* separately connected to auto-deploy on push (check Vercel dashboard → project → **Settings** →
**Git**), that needs disconnecting the same way, for the same reason as Step 1. If it was never connected
(only the deploy hook is used), skip this step — nothing to change.

## Known gap, not fixed by this workflow: the deploy hook itself does not carry a commit SHA

`deploy.yml`'s own SHA verification (checkout at the input SHA, confirm `HEAD` matches it, re-check that
exact SHA's CI results) only governs what GitHub Actions *checks* — it has no effect on what Vercel or
Railway actually build. A Deploy Hook URL (Vercel's and, if used, Railway's) takes no commit parameter;
a bare `POST` to it is documented, for both platforms, to trigger a build of the **latest commit on the
branch the hook is configured for** at the moment the hook fires — not the commit this workflow verified.
In the normal case these are the same commit, because nothing should be pushed to `main` between the PR
merging and the operator running this workflow. But the mechanism does not *enforce* that: if a commit
lands on `main` after the one that was approved and verified, and before the hook fires, Vercel/Railway
will silently deploy that newer, unverified commit instead of the approved one. This workflow's own
`release-manifests/<sha>.json` artifact records which SHA was *approved*; it does not and cannot record
which SHA was actually *built*, since neither platform's generic hook reports that back.

Operational mitigation (no code change, applies today): run this workflow immediately once `main` is at
the approved commit, and avoid merging anything else to `main` in between approval and dispatch. Treat
any push to `main` between those two moments as cause to re-verify before relying on the deploy.

Closing this gap for real — making the hosting platform build the exact SHA, not just "whatever is on
the branch right now" — needs a different deploy mechanism entirely (e.g. Vercel's API/CLI deploy with an
explicit git commit reference, or Railway's API deploying a specific service build from a named commit,
each requiring its own authentication setup and probably its own failure-mode design). That is new
implementation work with real operational consequences of its own, not a small fix to this file, so it is
flagged here rather than attempted as part of this change.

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

## Step 4 — add the deploy secrets' access, if not already scoped

Confirm `VERCEL_DEPLOY_HOOK` and (if used) `RAILWAY_DEPLOY_HOOK` are repo secrets, not environment
secrets scoped elsewhere, or if you want them gated by the same required-reviewer rule, move them to
environment-level secrets under the new `production` environment instead. Either works; environment
secrets are the stricter option since then a non-approved run literally cannot read them.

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
   wrong, if `commit_sha` isn't a full SHA, or if that commit's own CI run did not succeed. Only after
   all of that does it call the Vercel/Railway hooks.
7. Download the `release-manifest-<sha>` artifact from the completed run if you want a record of exactly
   what shipped (migration files on disk, SDK runtime file, at that commit).
8. `post-deploy-smoke.yml` still reacts automatically to Railway's own posted deployment status, same as
   before — no change needed there.

## What this does not change

- Migrations are still never run by any deploy (this was already true before this change — see
  `docs/runbooks/release-and-rollback.md`). Apply migrations with `npm run db:migrate:production`
  yourself, separately, before triggering a release that depends on them, exactly as before.
- CodeQL and the marketing Playwright smoke test are still informational-only on this path; they must
  still pass to *merge* a PR (via `ci.yml` / branch protection, unchanged), but `deploy.yml` itself only
  re-checks the three jobs named in its "Require that commit's own CI run to have succeeded" step.
