# Pop-up Studio & Campaign Intelligence — integration sequence

A practical merge plan for the branches currently accumulating work, per the owner's request. This
documents what's actually there, verified against each branch's real migration files (not assumed) —
not a new 40-item governance program. Nothing here merges or deploys anything by itself; it's a map for
whoever does the merging, once authorized.

## Current base: `main`

Tip migration: `161_engage_ai_email_studio.sql`.

## Stack, bottom to top

| # | Branch / PR | What it adds | Migrations added | Base |
|---|---|---|---|---|
| 1 | PR #149 — Visual Studio foundation | Editor shell, component library, canvas, popup schema | None (still at 161) | `main` |
| 2 | PR #158 — consent ordering race fix | Website consent state concurrency fix | `162_engage_website_consent_ordering_fix.sql` | `main` |
| 3 | PR #156 — 8D.3 finalization | Fixes false `draft_conflict` on consecutive saves, viewport toggle | `163_engage_popup_draft_concurrency.sql` | `main` |
| 4 | `phase-8d4-structural-editing-base` (pushed to origin) | A verified local integration of #149 + #158 + #156 together | Inherits 162, 163 | merge of 1–3 |
| 5 | `claude/phase-8d4-structural-editing-6361ca` (unpushed) | Phase 8D.4 (structural editing, custom layer names) + 8D.5 (responsive editing, multi-step) + 8D.6 (autosave, draft recovery, asset management); 8D.7/8D.8 in progress | **None through 8D.6** — confirmed: 8D.5's responsive support reuses the existing 5-field `styleOverrides` vocabulary (no schema change, by design), and 8D.6's asset management stores assets in Supabase Storage, not a new table | #4 |
| 6 | `claude/popup-campaign-intelligence-7111c8` (unpushed) | Phases 8E (templates) through 8H (lead capture) | `164_*.sql` (unconfirmed exact name — branch not pushed, needs checking directly with that session before merge) and `165_engage_popup_leads.sql` | #4 |

## No collision, as far as this can verify today

Branches 5 and 6 both fork from the same base (#4, at migration 163) but only branch 6 has added new
migrations (164, 165) — branch 5 hasn't needed any through 8D.6. That means:

- Schema-wise, 5 and 6 are still compatible with each other today: 5 never touched `popupSchema.ts`'s
  canonical shape (deliberately — 8D.5's own architecture doc chose not to), so 6's templates built
  against that schema aren't working against a stale copy.
- This needs re-checking once 8D.7/8D.8 land on branch 5 — if either adds a migration, it must be
  numbered 166+ (165 is already claimed by branch 6), and the two branches' order of merging then
  matters for which one actually gets 166 first. Re-verify before merging either.
- Branch 6's exact `164_*.sql` migration should be confirmed with that session before merge — this
  document doesn't guess its name.

## Recommended merge order, once the owner approves actually merging

`main` ← #149 ← #158 ← #156 ← (editor branch, rebased onto the resulting tip) ← (Campaign Intelligence
branch, rebased onto that same tip). Rebasing each onto the real merged tip (rather than merging each
branch's own stale base) is what actually catches a migration-numbering collision, if one exists by then
— don't skip that step as a shortcut.

## What this document does not cover

Code-level merge conflicts within `popupSchema.ts` or the SDK renderer between branches 5 and 6 (neither
has been test-merged against the other yet); that can only be checked once both are in a mergeable state
relative to the same base. Production deployment of any of this remains separately gated by PR #161's
exact-commit workflow and the owner's explicit approval, same as always.
