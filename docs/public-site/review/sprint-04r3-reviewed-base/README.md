# Sprint 04R.3 · Growth Canvas homepage · review on the reviewed 04R.2 base

**Status:** Ready for owner review. Not an approval. No deployment, no push, no production change.
**Base:** the 04R.2 Growth Canvas source from the transfer package (`reference-04R2`, 19 December evidence). It is not in git history: no commit or branch in this repository contains the reviewed wording.
**Branch:** `codex/public-site-04r2-reference` (local only). Created from `origin/feat/growth-canvas-gallery` at `4dd2c901`, with the gallery files replaced by the reference files.

This replaces the earlier review on `codex/public-site-04r3` (PR #166), which was built on a different copy. The earlier review's measurements do not describe the page the owner reviewed.

## 1. What changed in this branch

| Change | Why |
| --- | --- |
| Primary CTA reads "Try it yourself" (EN) and "Kendiniz deneyin" (TR) | Owner decision 2026-12-22. The copy key `try` drives the hero and closing CTAs. |
| Engage API example moved out of Global into a disclosure under the Engage section | Owner decision 2026-12-22. Uses the existing labels and example, so no new copy. The Global toggle is removed. |
| `growth-canvas/` replaced with the reference files (20 files, including 7 WebP assets) | Matches the reviewed 04R.2 source. `ArtworkImage.tsx`, which exists only in the earlier branch, was removed. |
| `living-edit/` added (Manrope.woff and its OFL licence) | Required by `growth.html` and `growth.css`. Without it, the font returns 404. |
| `client/src/__tests__/site/growthCanvasState.test.ts` (7 tests) | Pins the reducer's goal, channel, completion and reset rules. |

`growth.config.ts` and `growth.html` were already identical to the reference. `vite.config.ts` is unchanged.

**No design, copy, layout or colour change has been made in this pass.** The 04R.3 creative and compaction items are open (§7).

## 2. Verification

| Check | Result |
| --- | --- |
| Type-check (`tsc --noEmit`) | exit 0 |
| New state tests | 7 / 7 pass |
| Site suite (`src/__tests__/site`) | 18 files, 423 tests pass |
| Console errors and failed responses (EN and TR, 1440 / 390 / 320) | 0 / 0 |
| Non-local requests during the smoke test | 0 |
| axe-core 4.11.1, WCAG 2.0/2.1/2.2 A and AA, default views | 0 violations (EN and TR, desktop and mobile) |
| Interaction smoke (Chromium, Firefox, WebKit; EN and TR) | all checks pass: goal exclusivity, simulate and reset toggle, goal change clears completion, arrow keys, 0 console errors |

### Page height against the 04R.2 reference

The reference renders are full-page screenshots from 19 December. Heights are in CSS pixels.

| View | Reference | Reviewed base | Difference |
| --- | ---: | ---: | ---: |
| EN 1440 | 4781 | 4736 | −45 px (−0.9%) |
| EN 390 | 6033 | 5930 | −103 px (−1.7%) |
| TR 1440 | 4788 | 4743 | −45 px (−0.9%) |
| TR 390 | 5983 | 5880 | −103 px (−1.7%) |

The remaining difference is small. Likely causes are font metrics and the browser build, but I haven't confirmed this.

Visual check: the desktop English render matches the reference section by section, including the headlines, the Lucy artwork, the Experience editor and the Global section.

### Contrast

The earlier pixel-sampling method was checked this time and found unreliable here. It flagged 10 small labels (10.5–11 px) below 4.5:1, with a minimum of 1.77:1. Those samples overlapped the dark artwork next to the text. Computing the ratio from each label's own colours against its solid background gives:

| Label | Ratio |
| --- | ---: |
| Envelope lines ("To", "Subject") | 6.11 |
| Channel buttons (Email, SMS, WhatsApp, Web Push) | 8.04–9.54 |
| Preview header "Email" | 14.13 |
| Editor field labels (Subject, Headline, Body text) | 10.92 |

All 10 pass 4.5:1. Five of the channel and label nodes sit on a background that also has an image layer, so their ratio uses the solid colour beneath. A visual check of those five is still advisable.

Evidence: `evidence/contrast.json` contains the sampler output. The computed values are in §2 only.

### Performance (lab, production-equivalent build, unthrottled, 5 cold runs, median)

The gallery config refuses production builds by design. The measurement build used the same config loaded with the `serve` command, output to scratch only. Byte counts are gzip sizes.

| Profile | Font missing | Font served | Δ |
| --- | ---: | ---: | ---: |
| Desktop EN, first window | 347.8 KB | 413.7 KB | +65.9 KB |
| Mobile EN, first window | 274.3 KB | 340.1 KB | +65.8 KB |
| Mobile TR, first window | 284.9 KB | 350.8 KB | +65.9 KB |
| LCP, desktop EN | 100 ms | 84 ms | −16 ms |
| LCP, mobile EN | 92 ms | 80 ms | −12 ms |
| LCP, mobile TR | 100 ms | 84 ms | −16 ms |

- JavaScript (gzip): EN 106.8 KB, TR 117.5 KB. CSS: 20.9 KB.
- These first-window totals are larger than the earlier branch's (desktop EN 295.5 KB). The reference loads more image data on first view. I have not broken that down by file.

Raw data: `evidence/perf.json`.

## 3. Evidence index

- `evidence/candidate/` · first-view (`first-*`) and full-page PNGs for EN and TR at 1440, 390 and 320, plus `measurements.json`.
- `evidence/axe.json` · accessibility scan.
- `evidence/interaction.txt` · interaction smoke output.
- `evidence/contrast.json` · pixel-sampler output (see the caveat in §2).
- `evidence/perf.json` · cold-load measurements.
- `evidence/scripts/` · the scripts used. `measure-build-ref.mjs` builds a measurement copy with the serve-mode config; it does not change the repository.

Note on capture: the full-page capture now scrolls through the page first. Without that, the lazy-loaded Earth image in the Global section renders blank in the screenshot, although it loads and displays in the page.

## 4. Commands

```bash
cd client
npm exec --workspace=client -- vite --config src/site/design-gallery/growth.config.ts   # http://127.0.0.1:4221
../node_modules/.bin/vitest run src/__tests__/site/growthCanvasState.test.ts
../node_modules/.bin/tsc --noEmit -p .
```

## 4b. Changes after the first review (22 December)

| Change | Commit | Result |
| --- | --- | --- |
| Engage API example moved out of Global into a disclosure under Engage, styled as a visible row | `91a408fc`, `eee1e200` | Global toggle removed |
| Mobile Engage cards become a snap carousel (86% width, labelled, focusable) | `afcdcc14` | Mobile Engage section 1710 → 803 px |
| Card visuals sit 35 px below headings in all four cards (was 17–44 px) | `b62a62ce` | Consistent rhythm |
| Connect card shows channel-specific previews: email, SMS, WhatsApp, Web Push | `71b19149` | Uses existing story copy only |
| Contrast fix for the email subject label (#34496e) | `71b19149` | Axe: 0 violations |

Current heights (CSS px, final build, gallery server):

| View | Page | Engage section |
| --- | ---: | ---: |
| EN 1440 | 4818 | 1277 |
| EN 390 | 5105 | 870 |
| TR 1440 | 4825 | 1213 |
| TR 390 | 5040 | 831 |

Against the 04R.2 reference, English mobile is now 5105 px against 6033 px (about 15% shorter). The earlier figures in §2 describe the first review and are kept for the record.

Open decisions raised by these changes:
- The 04R_CREATIVE_RESET notes and the accepted architecture say "no long carousel". The mobile Engage carousel follows the owner's 22 December instruction ("Kaydırmalı şerit") but conflicts with that note; the owner should confirm it.
- Product panels still sit inside card boxes (brief §2 asks for less nesting). Not changed.

## 4a. Reflow, motion and structure (added 22 December)

| Check | Result |
| --- | --- |
| Reflow at 320 CSS px (EN and TR) | No horizontal scroll; no element extends past the viewport |
| Reflow at 1280 CSS px (400% zoom equivalent) | No horizontal scroll; no element extends past the viewport |
| Motion, `prefers-reduced-motion: reduce` vs default | No running animations after 1.2 s in either mode. This does not cover animations that start on scroll. |
| Headings | One H1; H2 per section; H3 for the four Engage cards and the Lucy card set |
| Landmarks | Header, two navs, main#content, sections with ids for Engage, Lucy, Experience and Global, footer |

## 5. Open items and owner decisions

**Decisions for the owner:**

1. **Adopt this base as the 04R.2 reference?** Confirm that this source is what you reviewed on 19 December. If so, it becomes the base for 04R.3 work and PR #166 should be replaced or closed.
2. **"Try a demo" or "Try it yourself"?** Decided: "Try it yourself" (EN) and "Kendiniz deneyin" (TR). The reference wording is "Try a demo".
3. **Global Messaging Engage API example:** Decided: relocated to a disclosure under the Engage section. It is no longer a tab in the Global block.
4. **Mobile length:** the English 390 page is 5930 CSS px. Recommendation: no content cut yet. The page is already 103 px shorter than the reviewed reference, and trimming means changing copy or merging blocks, which is the owner's call after first-view tests.
5. **Creative craft (brief §2):** no visual change has been made. The owner should set the direction.

**Not done (needs people or devices):**

- Scroll-triggered animation under reduced motion (not tested).

- Independent first-view tests with real participants.
- Native Turkish editorial sign-off.
- Screen-reader walkthroughs, zoom and reflow at 200–400%, real devices and Safari on iOS.
- Field performance.

**Owner confirmation (22 December, all four items confirmed):**

- Preview: the growth preview at /growth (dark liquid-glass hero, system typeface, dark header, glass preview cards) is reviewed and confirmed.
- Mobile carousel: kept. The owner instruction of 22 December ("Kaydırmalı şerit") takes precedence over the earlier "no long carousel" note for the Engage section. The note in 04R_CREATIVE_RESET should be read as superseded for this section.
- Branch: the reviewed-base commits are merged through a pull request into feat/growth-canvas-gallery.
- 04R.3 homepage: accepted by the owner.

Production deployment is still not authorised by this record and needs a separate, explicit instruction. The next original sprint may start now that the gate is accepted.
