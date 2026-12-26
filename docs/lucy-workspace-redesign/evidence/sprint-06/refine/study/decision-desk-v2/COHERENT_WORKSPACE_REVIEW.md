# Sprint 06 · One workspace, two work objects · 2026-12-27

**Status:** Artifact Desk / Paper remains selected. This is one integrated pass through two isolated synthetic work objects, not final visual baseline approval. Sprint 07, production UI, merge and deployment remain paused.

## Product problem addressed

The email and journey studies looked related, but reaching one from the other depended on low-page links. Navigation labeled `Home` differently on each page; the email header showed a Journey inspector rather than the actual journey work, and the journey header used inert words for other records. After saving an email draft, its Home primary action reopened the edit view even though the next meaningful action was version review. This weakened Lucy's promise of continuity across work.

## Integrated change

- A shared, localized work navigation names the two real prototype destinations: **Email work / Journey work** and **E-posta işi / Yolculuk işi**. The active work is marked with `aria-current="page"`. Both remain accessible in the 320 px header. On desktop the customer source record is separately reachable; on mobile the journey's source section provides a direct customer-record link.
- The journey customer link opens the same synthetic source inspector used by the email work, with the language and work context preserved. It does not imply a production customer route.
- The saved email Home primary action goes to Review instead of opening a fresh editor. The unsaved Home still resumes editing. The journey already had the corresponding saved-to-review boundary.
- Existing Lucy evidence limits, selected artifact content, edit fields, draft state, review comparison, and blocked external actions remain intact.

## Source-matched review sequence

| Stage | Email, EN desktop | Journey, EN desktop | Turkish 320 px |
| --- | --- | --- | --- |
| Home | [Email](captures/coherent/spread-en-home-desktop.png) | [Journey](captures/coherent/journey-en-home-desktop.png) | [Email](captures/coherent/spread-tr-home-narrow.png) · [Journey](captures/coherent/journey-tr-home-narrow.png) |
| Edit | [Email](captures/coherent/spread-en-edit-desktop.png) | [Journey](captures/coherent/journey-en-edit-desktop.png) | [Email](captures/coherent/spread-tr-edit-narrow.png) · [Journey](captures/coherent/journey-tr-edit-narrow.png) |
| Review | [Email](captures/coherent/spread-en-review-desktop.png) | [Journey](captures/coherent/journey-en-review-desktop.png) | [Email](captures/coherent/spread-tr-review-narrow.png) · [Journey](captures/coherent/journey-tr-review-narrow.png) |

The [return captures](captures/coherent/) show each locale and viewport after the full loop. [Flow observations](captures/coherent/flow-results.json) record 28 states across EN/TR desktop and 320 px mobile. The script traversed Email Home → Journey Home → Customer source → Email Edit → Email Review → saved Email Home → Journey Edit → Journey Review → Email Home, checking language, URL, visible inspector, saved-state action, and horizontal overflow. Email's existing 24-state and journey's 32-state capture walkthroughs passed. Their 12+12 automated axe samples reported no WCAG A/AA violations. These do not prove human comprehension or native accessibility behavior.

At 1440 × 900 the journey Home support strip ends at pixel 867, still within the first screen. In the Turkish 320 × 844 first frame the primary action ends at 326 px, the selected wait at 578 px, and Lucy's question at 730 px; the customer source follows in natural scroll. Direct work links are visible in the mobile header.

Source blobs: `app.js` `f9be489a92d54926e645799e585096dc407a8c67`, `style.css` `8bf21fc232dc4c1c4d5699e72a6ae06110f641b0`, `journey.js` `c9ed8d72c21f534284918e3672a397021f3ee7ae`, `journey.css` `aa5cf68e9845887996f5fca492d1b62ee354c5`, and `workspace-flow.cjs` `8c330fc59ea232954bdf45af36eac59c3fb41d02`.

## Critical assessment and gate

The two screens now behave more like one workspace. The strongest improvement is continuity: a saved email resumes at comparison, work switching is named and visible, and the customer evidence can be opened from the journey without a chat detour. This is a product-structure improvement, not a claim that the visual identity is fully resolved. The email artifact remains visually stronger than the route map. The header work switch is intentionally compact on mobile and does not substitute for the final Sprint 04 navigation design.

This study still uses fictional Still Objects content and browser session fixtures. It has no tenant-safe Lucy persistence, editor isolation across real workspaces, permissioned review, provider verification, send, or activation. Native browser zoom, physical device, real screen reader and unprompted first-view comprehension remain open. Those gates need evidence before final Sprint 06 visual baseline approval. Do not infer commercial readiness from this prototype.
