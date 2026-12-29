# Sprint 06 · Cross-work quality gate · 2026-12-26

**Decision:** Continue visual refinement. Artifact Desk / Paper is the selected direction, but the final visual baseline is not approved. This is isolated prototype work; Sprint 07, production UI, merge and deployment remain paused.

## What changed in this pass

- The journey editor starts as `DRAFT V2 · NOT ACTIVE` / `TASLAK S2 · AKTİF DEĞİL`. Only an actual 48-hour selection is labeled `UNSAVED LOCAL CHOICE` / `KAYDEDİLMEMİŞ YEREL SEÇİM`. Returning to 24 hours restores the draft label and disables Save. The active v1 stays at 24 hours.
- The desktop journey Home compacts the route sheet and Lucy note. At 1440 × 900, the supporting records end at pixel 840 in both locales. The selected wait, bounded question and primary Resume action remain in the opening frame. The 320 px layout is unchanged by the desktop-only spacing rule.
- The capture script now tests 24 → 48 → 24 → 48, checks the reverted label and disabled Save, and asserts the supporting desktop records fit in the opening viewport.

## Same design grammar across two work objects

| Contract | Email Working Folio | Journey timing |
| --- | --- | --- |
| Durable object represented | EM-204 email draft | JY-014 journey draft v2 |
| Selected content | First email line | Second wait step |
| Lucy's limit | No inventory record attached; journey results cannot prove which wording converts | Results are too immature to compare 24 and 48 hours |
| Human choice | Review suggested copy; using it remains unsaved until Save version | Select 48 hours; save a simulated draft v2 |
| Execution boundary | Draft and review stay separate from send | Active v1 remains unchanged; Approve and Activate are disabled with reasons |
| Direct inspection | Customer and journey fixture source notes | Route, consent and sandbox record context |

The photograph-hidden email and journey still read as one family through paper, ink, cobalt selection, mono record identity, a large artifact, and Lucy attached to a specific part of it. The artifact remains primary. This relationship is more useful than a generic chat panel, but its recognition as *Messign* has not been tested. The email sheet has richer type and composition; the journey map is plainer and more diagrammatic. The shared grammar is credible, not a fully resolved distinctive identity.

## Source-matched visual evidence

- [Email without photograph or wordmark](captures/quality-gate/email-en-plain-desktop.png) and [journey without wordmark](captures/quality-gate/journey-en-plain-desktop.png)
- [Journey desktop before compact pass](captures/quality-gate/before-journey-en-home-desktop.png) and [after](captures/quality-gate/after-journey-en-home-desktop.png); [Turkish after](captures/quality-gate/after-journey-tr-home-desktop.png)
- [Turkish journey at 320 × 844](captures/quality-gate/journey-tr-home-narrow.png)
- [Measured bounds](captures/quality-gate/metrics.json) and [axe results](captures/quality-gate/axe-results.json)

Source blobs for this pass: `journey.js` `3f49c6e0bc5ff5d2a259b206f5c91488837fe3a2`; `journey.css` `f672cd4fbe459134b21cdd5fbeaf101fffd33345`; `capture-journey.cjs` `74ad377a9d2ad139fdefa531b0e6deb30f70c5f6`. The before images are explicitly historical; the after images and measurements were recaptured from those source files. The email image belongs to the existing Working Folio study and was not re-rendered as a new email source in this pass.

## Verification and limits

The capture walkthrough passed 32 EN/TR states at 1440, 768, 390 and 320 px, plus short 720 × 450 reflow, direct-route guards, keyboard radio and dialog behavior, save/return, and cross-work links. Automated axe checks across 12 EN/TR Home, Edit and Review samples at 1440 and 320 reported no WCAG A/AA violations. These checks do not establish screen-reader behavior.

At 320 × 844, the Turkish question ends at pixel 730; the supporting records follow below the first viewport. That prioritizes the task and decision. At desktop, the support strip ends at pixel 840, leaving a small footer continuation below the fold. The journey map still has broad horizontal space around a single highlighted wait step; the email composition remains visually stronger. Both are synthetic. No native 200% zoom, physical device or keyboard, screen reader, cross-browser, or participant comprehension test was performed in this pass. No backend persistence, permission, provider, send or activation behavior is inferred.

**Next visual decision:** Review the two photo-hidden work objects together and decide whether the shared visual language is distinctive enough. If not, refine the artifact treatment and Lucy attachment without adding decorative chrome. Keep the final baseline gate open until native accessibility and user comprehension evidence exists.
