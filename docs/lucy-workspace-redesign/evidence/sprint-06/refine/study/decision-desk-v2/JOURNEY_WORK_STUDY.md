# Sprint 06 · Journey work as a second Artifact Desk object

**Status:** Artifact Desk / Paper remains founder-selected. The `journey.html` study extends the isolated Working Folio prototype; it does not select or approve the final visual baseline. Sprint 07, production UI, PR merge and deployment remain paused.

## Design question

Can the same record identity, selected artifact, attached Lucy decision, evidence limits, draft boundary and version review work for an operational journey, without relying on the Still Objects photograph or turning Lucy into a chat-only interface?

## Product truth and fixture boundary

The Sprint 00B.1 audit observed an active fixture journey v1, a cart event, wait, email and second reminder path, email consent and two sandbox message records, with immature results. This study uses those facts only as source context. The **24-hour and 48-hour values, fictional Still Objects label and proposed v2 are invented design fixtures**. No comparative timing evidence or performance uplift is claimed. The prototype does not call a tenant API, alter an active journey, approve, activate or send.

## Interaction contract

1. Home shows JY-014 as a paper journey map, the selected second wait and Lucy's bounded question. Resume opens the timing editor. A related email link goes to the existing `craft=spread` work; that work links back to the journey study.
2. The editor starts at 24 hours. Choosing 48 hours updates only the draft map and enables Save. Returning without Save opens an explicit discard decision. Keyboard arrows change the native radio selection; the exit dialog traps focus and Escape closes it.
3. Save stores a synthetic 48-hour v2 in session storage for this browser tab and opens Review. Review compares active v1 24 hours with saved draft v2 48 hours before the journey map. Approve and Activate are distinct disabled controls with adjacent reasons. Active v1 remains unchanged.
4. A bare Review URL without a saved draft returns Home. A direct Edit URL after v2 is saved returns Review, because this bounded study has no v3 editing contract. It does not pretend that a saved v2 is a fresh unsaved edit.

## Source-matched evidence

Source Git blobs: `app.js` `1101ed0a283368c1f19e51826b761aa93ca8c86a`, `style.css` `09a3365351d730936345f8006166ba137317ccca`, `journey.html` `c04e5c261b413a14d05ab059d039ec78a5632a09`, `journey.js` `4cc8083b87a2a2171be54df79a80d897054162d1`, `journey.css` `3211905f8475eaad2273ffacd14117262c71b5ee`. Captures are from this source; earlier email evidence remains historical.

| View | English | Türkçe |
| --- | --- | --- |
| Home · 1440 × 900 | [EN](captures/journey/journey-en-home-desktop.png) | [TR](captures/journey/journey-tr-home-desktop.png) |
| Home · 390 × 844 | [EN](captures/journey/journey-en-home-mobile.png) | [TR](captures/journey/journey-tr-home-mobile.png) |
| Home · 320 × 844 | [EN](captures/journey/journey-en-home-narrow.png) | [TR](captures/journey/journey-tr-home-narrow.png) |
| Edit · 1440 × 900 | [EN](captures/journey/journey-en-edit-desktop.png) | [TR](captures/journey/journey-tr-edit-desktop.png) |
| Edit · 320 × 844 | [EN](captures/journey/journey-en-edit-narrow.png) | [TR](captures/journey/journey-tr-edit-narrow.png) |
| Review · 1440 × 900 | [EN](captures/journey/journey-en-review-desktop.png) | [TR](captures/journey/journey-tr-review-desktop.png) |
| Review · 320 × 844 | [EN](captures/journey/journey-en-review-narrow.png) | [TR](captures/journey/journey-tr-review-narrow.png) |
| Wordmark hidden | [EN](captures/journey/journey-en-plain-desktop.png) | [TR](captures/journey/journey-tr-plain-desktop.png) |

The capture script exercised 32 EN/TR states across 1440 × 900, 768 × 900, 390 × 844 and 320 × 844. It also captured 720 × 450 reflow equivalents and wordmark-hidden states. Assertions covered the first mobile viewport's primary action, selected wait and Lucy question; horizontal overflow; unsaved preview; Save boundary; direct URL guards; disabled approval and activation; saved return; cross-links to email; keyboard radio change and dialog focus. [Raw measurements](captures/journey/metrics.json) accompany the selected originals. The existing email Working Folio capture still passed 24 states after linking the second work object.

[Axe results](captures/journey/axe-results.json) report no automated WCAG 2.0/2.1 A/AA violations across EN/TR Home, Edit and Review at 1440 and 320. This is not screen-reader evidence. Native 200% browser zoom, physical touch/keyboard, cross-browser behavior and participant comprehension were not tested.

## Candid creative assessment

The route itself is the visual anchor. The cobalt selected wait, version identity, Lucy's stated uncertainty, and separate draft/approval/activation states carry the Paper grammar without a photograph. Home makes the next action and the timing question visible in the first mobile frame. The edit and review screens show a meaningful non-email artifact with a different control type and a genuine version difference.

It is still a narrow, synthetic demonstration. The 320 px review is long, and the inactive controls require scrolling after comparison. The paper-and-cobalt language is coherent across both work types, but its distinctiveness as Messign has not been validated with users. The study uses an isolated session fixture, not tenant-safe persistence or permissions. The v3 edit path is intentionally outside this study. These gaps prevent final visual baseline approval.

**Recommendation:** Bring the two work types together for founder critique, then run native zoom, assistive technology, physical-device and comprehension checks before a final Sprint 06 visual decision. Do not start Sprint 07 yet.

## Later review-density refinement · 2026-12-26

The original review above describes the first journey study. [The source-matched follow-up](./JOURNEY_REVIEW_REFINEMENT.md) moves the complete map into an optional mobile disclosure after the version difference and blocked controls. Desktop keeps the map open. The earlier captures remain historical evidence.
