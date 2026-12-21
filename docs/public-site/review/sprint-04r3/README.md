# Sprint 04R.3 · Growth Canvas homepage quality gate · owner review package

**Status:** Ready for owner review. Not an approval. No deployment, no push, no production change.
**Base:** `origin/feat/growth-canvas-gallery` at `4dd2c901` (frozen 04R.2 line in this repository).
**Working branch:** `codex/public-site-04r3` (local only). Scope: the isolated Growth Canvas gallery under `client/src/site/design-gallery/` plus one unit test file.

## 1. What changed in this pass

| Change | Why | Effect |
| --- | --- | --- |
| Restored `living-edit/assets/fonts/Manrope.woff` and its OFL licence | `growth.html` preloads and `growth.css` declares this font, but the file was missing in this branch. Every load returned 404. The file is byte-identical to the 04R.2 reference (sha256 `a495abaf…`). | Owner-reviewed Manrope typography is back. Console errors 2/1/1/2/1/1 → 0. First-window transfer rises by about 66 KB gzip (see §5). |
| Added `client/src/__tests__/site/growthCanvasState.test.ts` (7 tests) | The gallery had no tests. The 04R.2 notes promise goal switching, reset, branching and completion rules. | Pins those rules in the reducer. |

No copy, layout, colour, route, navigation or content was changed. The brief's creative and compaction items are **not implemented** (see §7, decisions).

## 2. Frozen baseline

- Source: `origin/feat/growth-canvas-gallery` at `4dd2c901`. The pre-restoration state (font missing) is the baseline.
- Transfer reference: the 19 Dec 04R.2 excerpt in the transfer package. It **differs** from this branch: about 40–90 changed lines per file, and branch-only `ArtworkImage.tsx`. The branch is what runs here, so it is the working baseline. **Owner to confirm** which source is the reviewed 04R.2 candidate (§7, item 1).
- Measurements: `evidence/baseline-measurements/measurements.json`. Full-page screenshots for the candidate are in `evidence/candidate/`.

## 3. Page height and first view (dev gallery, local Chromium, 390 / 320 / 1440 px)

| View | Baseline height (font missing) | Candidate height | Primary CTA visible on first load |
| --- | ---: | ---: | --- |
| EN 1440 | 4423 px | 4423 px | yes |
| EN 390 | 5406 px | 5386 px | yes |
| EN 320 | 5544 px | 5544 px | yes |
| TR 1440 | 4486 px | 4486 px | yes |
| TR 390 | 5382 px | 5362 px | yes |
| TR 320 | 5598 px | 5564 px | yes |

- No horizontal overflow at any width.
- The 04R.2 notes give an English mobile height of 5608→6033 CSS px. This branch measures 5406 px before the change, so the figures are not comparable: the notes come from a different build and environment. Do not compare them directly.
- Mobile section heights (EN 390, baseline): hero 943 px · Engage 1458 px · Lucy 862 px · Experience 659 px · Global 612 px · closing 183 px. **Engage is the longest block (about 27% of the page).** Section padding on mobile is already 32 px, so compaction would need content or layout decisions, not just tighter padding.
- Turkish hero CTA "Kendiniz deneyin" is visible on first load at every tested width. An earlier check missed it because the label did not match; corrected.

## 4. Verification run (actual results)

| Check | Result |
| --- | --- |
| Type-check (`tsc --noEmit`, client) | exit 0 |
| New state tests | 7 / 7 pass |
| Existing site suite (`src/__tests__/site`) | 18 files, 423 tests, all pass |
| Accessibility, axe-core 4.11.1, WCAG 2.0/2.1/2.2 A and AA rules | EN and TR, desktop and mobile: 0 violations in the default views. Colour contrast was "incomplete" for 20 nodes (gradient and image backgrounds); sampling the real background pixels gave a worst-5% ratio of 8.39:1 to 17.58:1, all passing 4.5:1 (large text 3:1). |
| Interaction smoke (goals, channels, simulate and reset, goal change, arrow keys, console, non-local requests) | Chromium, Firefox and WebKit, EN and TR: all checks pass, 0 console errors, 0 non-local requests. Firefox and WebKit launched on this machine; the 04R.2 notes recorded them as unavailable. |
| Cold-load measurement | See §5. |

Not run in this pass: a full cross-browser matrix (Safari on iOS and real devices), screen-reader walkthroughs, zoom and reflow at 200–400%, reduced-motion review of the animated outcome, and the whole client suite. Each is listed in §7.

## 5. Performance (lab, production-equivalent build, unthrottled, 5 cold runs, median)

The gallery config refuses production builds by design. The measurement build used the same config loaded with the `serve` command, output to scratchpad only, and was served with Playwright request routing. Byte counts are gzip sizes computed with zlib. These are lab numbers on one machine, not field p75 and not the 04R.2 throttled profile.

| Profile | Font missing (baseline) | Font served (candidate) | Δ |
| --- | ---: | ---: | ---: |
| Desktop EN, first-window gzip | 229.6 KB | 295.5 KB | +65.9 KB |
| Mobile EN, first-window gzip | 156.1 KB | 221.9 KB | +65.8 KB |
| Mobile TR, first-window gzip | 166.7 KB | 232.6 KB | +65.9 KB |
| LCP, desktop EN | 96 ms | 80 ms | −16 ms |
| LCP, mobile EN | 88 ms | 76 ms | −12 ms |
| LCP, mobile TR | 96 ms | 80 ms | −16 ms |

- JavaScript (gzip): EN 106.9 KB, TR 117.6 KB; CSS 21 KB. The 04R.2 notes give script transfer of 110–122 KB, which is consistent.
- The font adds about 66 KB, the price of restoring owner-reviewed typography. It also reduces LCP in this lab run. This is an owner decision (§7).

Raw data: `evidence/perf-static-results.json`.

## 6. Evidence index

- `evidence/candidate/` · first-view (`first-*`) and full-page (`*`) PNGs for EN/TR at 1440, 390 and 320, plus `measurements.json`.
- `evidence/baseline-measurements/measurements.json` · pre-restoration measurements.
- `evidence/axe-candidate-final.json` · accessibility scan.
- `evidence/interaction-results.txt` · interaction smoke output.
- `evidence/perf-static-results.json` · cold-load measurements.
- `evidence/scripts/` · the scripts used. Run them against a local gallery: `node capture.mjs <outDir> http://127.0.0.1:4221` with `npm exec --workspace=client -- vite --config src/site/design-gallery/growth.config.ts` running in `client/`.

Editorial and critique notes: the 04R.2 notes already record Lucy as the strongest composition and the Turkish mobile email editor's long-value behaviour as a concern. This pass tested that editor at maximum field lengths (subject 58, headline 48, body 120 characters) at 390 px. The fields wrap without clipping and the page does not overflow, so that concern is resolved in this branch.

## 7. Open items and owner decisions

**Decisions the owner must make (nothing below was changed):**

1. **Which source is the reviewed 04R.2 candidate?** The branch and the transfer reference differ in copy (for example "Try it yourself" here, "Try a demo" in the reference) and in files. Confirm the source of truth before 04R.3 creative work starts.
2. **Font trade-off:** keep Manrope (+66 KB first window, owner-reviewed typography) or revert to the system stack and remove the preload. The branch currently keeps Manrope.
3. **Global Messaging Engage API example:** keep as a developer reference, relocate, or remove. Brief §6 asks for the evaluation. Preferred developer destinations would need verified URLs, which are not available in this repository.
4. **Mobile length:** the Engage block is 1458 px at 390 px. Options such as fewer preview rows, a collapsed group on mobile, or shorter copy need a design decision.
5. **Creative craft (brief §2):** no visual transformation was implemented in this pass. The owner should set the direction before anyone works on it.

**Not done (needs people, devices or accounts):**

- Independent first-view comprehension tests with real participants. No feedback was fabricated.
- Native Turkish editorial sign-off. No independent native review of the Turkish copy has been recorded.
- Screen-reader walkthroughs (VoiceOver, NVDA, TalkBack), physical devices, Safari on iOS, zoom and reflow at 200–400%, and field performance.
- Minor: the studio bar's "Illustrative demo" label and some gallery microcopy are 10–11 px. This is a readability point, not a contrast failure.
- Gallery component tests. Only the state reducer is covered; rendering and interaction tests belong to the next gate.

**Gate:** owner final acceptance of the 04R.3 homepage. Production deployment, merge and the next original sprint stay blocked until the owner decides. Nothing here is pushed or deployed.

## 8. Reproduce

```bash
cd client
npm exec --workspace=client -- vite --config src/site/design-gallery/growth.config.ts   # serves http://127.0.0.1:4221
../node_modules/.bin/vitest run src/__tests__/site/growthCanvasState.test.ts
../node_modules/.bin/tsc --noEmit -p .
```
