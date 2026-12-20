# Baseline branch assessment

**Sprint:** 00B.1
**Date:** 2026-12-20
**Method:** Read-only Git inspection. No checkout, merge, rebase, reset, or stash.
**Remote refresh:** `git fetch origin` completed in this sprint, including `main` and `feat/email-studio-persist-send`. Remote-tracking refs used below are current as of that fetch (about 03:06 Europe/Istanbul).

## Current checkout

| Item | Value |
|---|---|
| Branch | `feat/email-studio-persist-send` |
| Commit | `5b91116727a5870d5730b14d1579eeecbbed5e13` |
| Subject | `feat(email-studio): persist Lucy drafts and wire Engage send` |
| Matches `origin/feat/email-studio-persist-send` | Yes, left-right count `0 0` |
| Working tree | No application-code diff. Untracked audit docs, the scoped Cursor rule, and a transient Redis `dump.rdb` that is not part of the product. |

This is the checkout Sprint 00B audited. Sprint 00B.1 stayed on it.

## Local and remote main

| Ref | Commit | Subject | Time |
|---|---|---|---|
| Local `main` | `a14b8875e2430d9202f316fe4420dd220b4ee39f` | Add a persistent library for saved Reels (#159) | 2026-12-15 00:13 Europe/Istanbul |
| `origin/main` | same as local `main` | same | same |

Merge-base of `HEAD` and `main`: `cc19f604`.

Divergence `main...HEAD`: 2 commits on `main` that are not on `HEAD`, and 1 commit on `HEAD` that is not on `main`.

Commits on `main` and not on `HEAD`:

- `6aef6bdc` `feat(email-studio): persist Lucy drafts and wire Engage send (#155)`
- `a14b8875` `Add a persistent library for saved Reels (#159)`

Commit on `HEAD` and not on `main`:

- `5b911167` the unmerged feature-branch commit

## Equivalence of the persist-send work

`git diff 5b911167 6aef6bdc` is empty. The two commits have the same stable patch id (`246c750ce901b8a955a20ededab5c4e434abbe2a`). The feature-branch commit is the unmerged form of the change that landed on `main` as #155.

`git diff HEAD main` is only the reel-library change from #159:

| Area | Difference versus `main` |
|---|---|
| Lucy | `LucyMarketingPage.tsx`, `LucyStudioPage.tsx`, `MarketingLayout.tsx` gain the saved-reel library entry on `main` |
| Engage | `ReelLibraryPage.tsx`, `reelVideoApi.ts`, reel routes and jobs |
| Authenticated routing | `client/src/lib/routes.ts` adds the reels route. `App.tsx`, `MarketingEntry.tsx`, and `productSurface.ts` are unchanged between `HEAD` and `main`. |
| Public website | No diff under `client/src/site` or `client/public` |
| Email Studio persist/send | No remaining diff. Already equivalent. |

`main` also mounts `/marketing/reels` in `MarketingLayout.tsx`. This checkout does not contain that page.

## Other Lucy-related remotes

These were inspected after the fetch. None of them is the current checkout.

| Branch | Tip | Relation to `HEAD` | Note |
|---|---|---|---|
| `origin/engage/unified-lucy` | `d67bfe2b` 2026-11-10 | Ancestor of `HEAD` | Historical WP-37 / ADR-016 work, already in this history |
| `origin/engage/lucy-hub` | `d7a49963` 2026-11-10 | Not an ancestor | Older engage-in-Lucy refactor |
| `origin/codex/lucy-conversational-studio` | `d1e71925` 2026-12-05 | Diverged (`6` / `37`) | Unmerged Studio conversation work |
| `origin/feat/lucy-chat-gpt-6-luna` | `46ca917e` 2026-12-05 | Diverged (`2` / `17`) | Unmerged chat-model branch |
| `origin/codex/saved-reel-library` | `b7fe3b12` 2026-12-14 | Diverged (`2` / `1`) | Source of the reel library that later landed on `main` as #159 |

Unmerged Lucy branches are not a safe redesign baseline. They need a separate owner decision if any of their unmerged work should be recovered.

## Is this checkout the right future baseline?

No. It was the correct checkout for continuing the 00B audit, because that audit was recorded against `5b911167`. It is not the best starting point for later implementation.

Reasons:

1. The unique commit on this branch is already on `main` as #155, with an identical patch.
2. `main` additionally contains the saved reel library, which is Lucy/Engage product surface.
3. Public website files and the authenticated shell routing files inspected here do not differ between this checkout and `main`.
4. Staying on the feature branch would start redesign work one merged product change behind `main`.

## Recommendation

Use `main` at `a14b8875` as the future Lucy Workspace Redesign development baseline, after the owner accepts this assessment.

Keep this audit package identified as describing `feat/email-studio-persist-send` @ `5b911167`, plus the documented `main`-only reel-library delta.

Do not treat unmerged Lucy feature branches as the baseline.

Limitation: reel-library screens on `main` were not opened in a browser during 00B.1, because this sprint did not switch branches. Their existence is a Git fact. Their runtime behavior on `main` is unverified here.

## What this assessment does not do

It does not change the working tree, the current branch, or any remote branch.
