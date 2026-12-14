# Release-candidate manifest — 2026-12-14

What was verified, exactly, for PR #149 + PR #156 + PR #158 together. Not yet merged into `main`. The
merged state lives only as a local branch (`integration-candidate-20261214`, not pushed) in case it needs
rechecking; it is reproducible at any time from the commit hashes below.

## Constituent commits

| Component | Ref | Commit |
|---|---|---|
| Base | `origin/main` | `6aef6bdcecd0dda2ad476e7f569e8fa251ea998f` |
| PR #149 (Phase 8D.2, targets `main`) | `feat/wp-8d2-visual-campaign-studio` | `7af074faf22fa5685d7cfda608bb8fb18c22bf0d` |
| PR #156 (Phase 8D.3, targets PR #149's branch) | `feat/wp-8d3-property-inspector` | `9e150749f05eb07d67bda18427b057cdee5009bd` |
| PR #158 (consent ordering fix, targets `main`) | `fix/website-consent-state-concurrency` | `064064bd078f6ed211e33f6d2d6f3eb389bd039b` |
| Integration merge (local only) | `integration-candidate-20261214` | `631ee6d6...` (re-merged once to pick up #158's docs-only follow-up commit above; all test/build results below predate this doc-only commit and are unaffected by it) |
| Phase 8D.4 base (local only, not yet used) | `phase-8d4-structural-editing-base` | same commit as the integration merge above |

All three branches share the exact same merge-base as current `main` (`6aef6bd...`) — none are stale.
Merge order used: PR #149's branch (already includes #156's commits as its head) merged with PR #158's
branch. No conflicts (`git merge --no-edit`, clean both times).

## Migration inventory (160–163)

| File | SHA-256 |
|---|---|
| `160_auth_refresh_reuse.sql` | `bcb21629eb9246af57530fad46f3a6b061c8084b0454fe5c2cd3575813f6d9fc` |
| `161_engage_ai_email_studio.sql` | `3e36236de6a60141894fc3f9e47e5c6cf0f287fe211602920026572dab28338f` |
| `162_engage_website_consent_ordering_fix.sql` | `961107cbd46533f597c58e5d353d89f3f5b6045353c000e2333e81255a566c5b` |
| `163_engage_popup_draft_concurrency.sql` | `5cac4e6a2745a3be948e26566b220aabbcbaff831b0767d9e6e1679c982c221d` |

162 is the consent-ordering fix (privacy-sensitive, kept at its original number). 163 is the popup
draft-concurrency migration from PR #156, renumbered from its original 162 to resolve the collision.
Both are additive-only (new trigger function / new columns — see each file), consistent with this
project's "migration before code" release discipline (`docs/runbooks/release-and-rollback.md`).

## Historical form-action compatibility — verified, not assumed

Re-checked beyond "no UI existed to set a non-default `submitAction`": on `origin/main`, **the entire
website-popup-campaign feature does not exist at all** — server schema included, not just the editor.
`server/src/engage/website/popupSchema.ts` is absent from `main`'s history entirely; `git log --all`
shows its origin commits (`3d73e0a5` "Phase 8B - popup campaign database and lifecycle", `052ba26c`
"Phase 8C - website pop-up rendering runtime and public API") are ancestors of PR #149's branch only,
confirmed via `git merge-base --is-ancestor`, and are not reachable from `main`. The only "popup" on
`main` is an unrelated legacy Company-OS feature (`server/src/routes/marketing/popups.ts`, a flat
`name`/`body_html` record with no relation to `PopupNode`/`submitAction` at all). There is therefore no
earlier API, admin tool, or seed path that could have created a canonical document with a non-default
`submitAction` — not because no UI existed, but because no version of this feature, in any form, has
ever been reachable from `main`.

## Test results (integration-candidate-20261214, fresh scratch DB, 2026-12-14)

| Suite | Result |
|---|---|
| Migration chain 124→163, fresh DB | Applies cleanly, no collisions |
| Server (`npm test --workspace=server`) | 2954 passed, 9 skipped (intentional `skipIf` guards), 0 failed — 287/289 test files |
| Client (`npm test --workspace=client`) | 1284/1284 passed |
| SDK (`npm test --workspace=sdk`) | 159/159 passed (after `npm run build --workspace=client` for bundle fixtures) |
| `tsc --noEmit` | Clean on `server/` and `client/` |
| Playwright (`e2e-engage/popup-editor.spec.ts`) | 5/5 passed, run directly against PR #156's branch with a dedicated scratch DB |

## Known limitations at this commit

- `submit_form` (the popup form action) remains an intentional no-op; disclosed in the inspector UI as
  "not yet functional" (Phase 8H will implement real lead capture).
- No staging environment exists yet (confirmed: `npm run db:migrate:staging` is a hard refusal stub). This
  candidate has been verified locally and in each PR's own CI, not against a staging deploy.
- Historical consent-state mismatches from the pre-fix ordering bug, if any exist in a real database, are
  not corrected by this candidate — see the consent-audit runbook
  (`docs/runbooks/website-consent-state-audit.md`) and the historical-incident assessment in Report B.

## Deployment prerequisites (once a merge is authorized)

1. Suggested merge order: PR #149 → `main` first (GitHub will then re-target PR #156's base to `main`
   automatically once #149's branch is gone); then PR #156 → `main`; PR #158 can merge independently of
   both, before or after, since it touches no files either of the others touch.
2. Apply migrations 162 and 163 to the production database **before or immediately after** the corresponding
   merge reaches production — not after a delay — per this project's existing "migration first, additive
   only" rule. Use `npm run db:migrate:production -- --confirm-database <db>`, run by a human operator, never
   by a coding agent (`docs/runbooks/release-and-rollback.md`, CLAUDE.md).
3. No new environment variables or feature flags are required by any of the three PRs.
4. Per Report A: merging into `main` currently triggers an immediate, ungated production deploy. See Report A
   before merging any of these three.
