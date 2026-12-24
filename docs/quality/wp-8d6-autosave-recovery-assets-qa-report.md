# Phase 8D.6 — Autosave, recovery and asset management: QA report

As of 2026-12-16. Scope: Phase 8D.6 (checkpoints 8D.6A–8D.6D), popup/campaign visual editor, following the
`wp-8d5-responsive-and-multistep-qa-report.md` precedent. Branch `claude/phase-8d4-structural-editing-6361ca`.
Implemented directly from the parent session's concrete checkpoint spec, skipping a standalone upfront
architecture doc per that same instruction — design calls are recorded here and in each commit message instead.

## Checkpoints

| Checkpoint | Commit | What it added |
|---|---|---|
| 8D.6A/8D.6B | `2f561755` | Debounced autosave, visible save status, manual save, unsaved-change detection, failed-save safe retry with backoff, optimistic-concurrency conflict detection, navigation warnings, and crash-recovery drafts (localStorage snapshot + restore/discard banner) |
| 8D.6C | `c06e2ae0` | Asset management for the Image control: server-side upload/list against Supabase Storage (reusing the `reels/storage.ts` tenant-path pattern, not `knowledge-hub/upload.ts`'s disk-based one), a compact client asset-picker popover (upload + reuse gallery), no new database table |
| 8D.6D | `53d36d03` | Fix: a freshly-inserted Image block had no `src` key in its default props at all, so the very first autosave after adding one failed validation and retried indefinitely until an asset was picked — found during this phase's own real-browser verification pass, not by any mocked unit test |
| Final verification | *(this doc)* | Full regression, real-browser verification of autosave/recovery/asset-picker together, known-gaps review |

No further production-code changes resulted from this final-verification pass itself — 8D.6D above already
fixed the one thing it surfaced, and everything else it found was a confirmation of designed behavior working
as intended (see "Real-browser verification" below).

## Design calls made without a standalone architecture doc

- **Autosave debounce + retry (8D.6A)**: a monotonic save-sequence counter discards an out-of-order response
  (a second save issued while the first is still in flight), rather than trying to merge or reorder responses —
  the newer save always wins, silently, since from the user's point of view nothing went wrong. Retry backoff is
  cleared by either a fresh edit or an explicit manual save, so it never fires behind the user's back once
  they've moved on from the content that failed.
- **Draft recovery (8D.6B)**: every dirty edit mirrors into localStorage immediately, not on the 2-second
  autosave debounce — that immediacy is the one thing meant to survive a crash that happens before the debounce
  ever fires. A snapshot is only offered back if the server's own draft hasn't moved past it since (`isStillRestorable`
  checks the draft id and revision), so a stale snapshot from another tab or a since-synced session is never
  offered as if it were still relevant.
- **Asset storage (8D.6C)**: no new database table — an asset is just an object in tenant- and
  installation-scoped Supabase Storage (`{organizationId}/{installationId}/{uuid}.{ext}`); "reuse across
  campaigns" is answered by a storage `object/list` prefix query, not a DB row. The installation-ownership check
  uses the plain existence+ownership `getInstallation`, not `pushCampaigns.ts`'s stricter
  `loadInstallationOrigin` (which also requires an active, currently-verified installation) — an admin should be
  able to upload popup images while an installation is still being set up, independent of whether it's actively
  serving traffic. The asset bucket is public (opposite of the reel-video bucket, which is private) since
  end-site visitors must load popup images unauthenticated. Validation: ≤5MB, decodable by `sharp`,
  `png`/`jpeg`/`webp` only, ≤4096px either dimension — deliberately no restriction on animated images (not asked
  for, and an animated popup banner is a legitimate use case, unlike the reel-cover bucket's single-frame rule).
- **8D.6D's fix** widens `imageSrc` to accept an empty string as "no image chosen yet" rather than making the
  field optional — the key still must be present (every other leaf type's default props already satisfy its own
  required fields; only `image`'s did not), which keeps the schema's shape guarantee that a node's `props`
  always lists every field the renderer looks at, while no longer treating "nothing picked yet" as invalid.

## Regression

Run sequentially (server → client → SDK), each suite in full, not in parallel.

- **Server**: `tsc --noEmit` clean. `npx vitest run` — **225 files / 2118 tests passed, 65 files / 869 tests
  skipped** (same pre-existing skip baseline as prior phases — long-running integration tests skipped by
  default), **0 failures**.
- **Client**: `tsc --noEmit` clean. `npx vitest run` — **174 files / 1429 tests, all passed.** (The
  `LucyMarketingPage.test.tsx` Dora-widget flake noted mid-phase — see "Known gaps" — did not reproduce in this
  final run; it is resource-contention-sensitive, not deterministic.)
- **SDK**: `tsc --noEmit` clean. `npx vitest run` — **17/17 files, 182/182 tests passed.**

All throwaway databases used for these runs were dropped immediately after (`engage_8d6c_scratch`, used for
both the `db:migrate:local` dry run and the real-browser verification below, dropped once that pass finished).

## Real-browser verification

Built a dedicated local stack: migrated a fresh throwaway Postgres (`engage_8d6c_scratch`) via
`npm run db:migrate:local`'s loopback-verified path, seeded a tenant/admin/installation with the existing
`engageE2eSeed.ts` script (the same seed the `e2e-engage` Playwright suite uses, run here directly rather than
through Playwright), and started the server and client dev servers against it — isolated from any other
instance, both stopped and the database dropped once the pass finished.

- **Logged in** as the seeded admin, opened Website → Pop-ups, created a new `centered_modal` campaign, and
  added an Image block via the toolbox's "Add Image" button (the exact click-to-insert path, not drag-and-drop).
- **Caught 8D.6D**: the "Unsaved changes" indicator appeared immediately (confirming dirty-detection fires on a
  structural insert, not just a prop edit), then the autosave attempt failed with a visible "Save failed —
  retrying..." banner. Network inspection showed the `PUT .../draft` request returning `400 invalid_design`,
  `"Invalid designDocument: Required"` — traced to the Image block's default props, fixed, and the dev server
  restarted to pick up the fix (see 8D.6D above and its own commit for the full trace).
- **Re-verified post-fix**: reloaded the editor. The crash-recovery banner (8D.6B) correctly offered back the
  unsaved Image block from the previous (never-successfully-saved) session — confirming a save that fails
  outright is treated the same as one lost to a real crash, which is the correct behavior, since the server
  never actually received it either way. Clicked "Restore it", confirmed the replace-current-draft prompt,
  restored — the toolbar showed "Saving..." then **"Saved"**, and the network request for that same draft now
  returned **200 OK**. Selected the Image node via the Layers panel and confirmed its Properties panel rendered
  normally (no image chosen, "No image selected" trigger).
- **Asset picker, real browser**: opened the picker on the Image node. With no real Supabase Storage credentials
  configured in this sandbox (by design — see "Known gaps"), it correctly rendered **"Asset storage is not
  configured."** as an inline error, both on open (the listing call) and after attempting a file upload (a real
  200×100 PNG generated with `sharp` and set on the picker's file input) — no crash, no silent failure, no
  partial UI state left behind either time.
- **Manual save**: clicked the toolbar's "Save draft" button directly (not waiting for the debounce) — showed
  "Saved" with no error, confirming the explicit-save path independent of the autosave timer.

## Known gaps / deliberate scope exclusions

- **No real Supabase Storage credentials in this sandbox.** `server/.env` does not exist in this worktree (only
  `.env.example`, with `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` both commented out), and CLAUDE.md's
  production-credential rules make provisioning real ones out of scope here regardless. The asset picker's
  upload-success and listing-success paths are proven by `engageWebsiteAssets.unit.test.ts` (16 tests, real
  `sharp`-generated image fixtures, mocked `fetch`) and `imagePropertyField.test.tsx` (10 tests, mocked API
  module) — not by an end-to-end real-browser upload. The real-browser pass above instead confirms the
  configured-storage-missing path specifically, which is the one thing only a live server process (not a unit
  test) can show behaving gracefully.
- **8D.6D was found, not designed for** — it is a pre-existing gap in the Image component's default props
  (predating 8D.6, likely since the component/toolbox were introduced in 8D.1–8D.3) that this phase's own
  real-browser verification happened to surface, because the asset-picker feature is the first thing in 8D.6
  that made adding an empty Image block a realistic, common first step rather than an edge case. Fixed in-scope
  since it directly blocks 8D.6C's own feature; the regression test added (every `LIBRARY_ITEMS` leaf type's
  defaultProps checked against the real server schema) guards against a future component repeating it.
- The `LucyMarketingPage.test.tsx` Dora-widget-shop-counter flake (noted mid-phase, confirmed to pass cleanly
  both in isolation and in this final full-suite run) is pre-existing, unrelated to engage or the popup editor,
  and consistent with a resource-contention pattern already documented in prior phases' reports. Not
  investigated further.
- This phase did not re-verify 8D.1–8D.5 (structural editing, responsive overrides, multi-step) beyond what the
  full regression suite already re-confirms incidentally — those phases' own QA reports stand on their own.

## Branch status

Nothing has been pushed to `origin`, and no pull request has been opened for this branch. All work in this
report — code and this document alike — exists only as local commits on
`claude/phase-8d4-structural-editing-6361ca`. Opening a PR remains explicitly deferred pending separate, direct
authorization from the user in chat, per the standing instruction carried through this phase.
