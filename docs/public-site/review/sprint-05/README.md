# Sprint 05: Engage Bento and homepage layout

Branch `codex/public-sprint-05`, started from `codex/public-growth-route` at `4832e38e`. Preview page: `/growth` (`/en/growth`,
`/tr/growth`). The homepage at `/` and `main` are unchanged. Nothing was deployed to production.

## Changes

| Commit | What changed |
| --- | --- |
| `52d25de5` | Links and the language switcher on `/growth`. The accepted preview had six links and the switcher leading to the not-found page. |
| `5a61fb15` | Four Engage cards with a lifecycle step, one destination each and a short reveal. New Solutions and final call-to-action block, so the page has the six core blocks of the master plan. |
| `df6ea97d` | Step labels use the shared accent. The brand name keeps English capitals on the Turkish page. |
| `30c4090e` | Dark glass theme below the hero. Revert this commit alone to restore the cream sections. |

## Card destinations

| Card | Destination |
| --- | --- |
| Connect everywhere | Engage page, `#email` |
| Convert visitors | Pop-up example in the Experience section of the same page. On-site pages are reserved in the route registry, so none is linked. |
| Automate everything | Engage page, `#journeys` |
| Know your customers | Engage page, `#profiles` |

## Link behaviour outside the release build

The default build does not serve the release-profile pages (`/en/products/`, `/en/lucy-studio/` and others).
`client/src/site/growth/previewLinks.ts` sends header and section links to the pages that build does serve. Lucy and Experience
point to their sections on the homepage, and a section's "Explore" link is hidden when it would only point at itself. With the
release build the registry addresses apply unchanged.

## Verification

- Client tests: 159 files, 1237 tests passed, including 8 new ones in `client/src/__tests__/site/growthHomepage.test.tsx`
  (six blocks, card destinations, every link on the page, language addresses, pop-up link).
- Type check passed. No server files changed, so server tests were not run.
- axe (WCAG 2.2 A and AA rules): no violations in the default view in EN and TR at 1440 and 390, and none in any alternate
  Engage or Experience view (EN at 1440, TR at 390).
- Chromium, Firefox and WebKit interaction checks: none failed, EN and TR.
- 1440, 768, 390 and 320 widths: no horizontal overflow.

## Owner decision

2026-12-22: keep the dark theme below the hero. This settles the theme only; it is not a production deploy authorisation.

## Open items

- Turkish copy added in this sprint needs native editorial review: card links, step names and the Solutions block.
- Industry shortcuts and trust signals from the master plan are left out. Industry pages are reserved until their content gate,
  and there is no verified trust signal to show.
- The goal pages and the Engage page are in the site's existing cream style, not the new dark theme.
- On phones the Experience email fields are narrow and clip long values. This predates the sprint and belongs to Sprint 08.
- Screen-reader, real-device and Safari checks, and field performance, are still open from 04R.3.
