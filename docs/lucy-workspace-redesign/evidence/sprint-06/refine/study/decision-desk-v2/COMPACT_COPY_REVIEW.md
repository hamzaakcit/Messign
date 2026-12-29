# Sprint 06 — less copy, clearer first decision

**Owner direction:** reduce text. Artifact Desk / Paper remains selected. Final visual baseline is open. This is the isolated EN/TR prototype; production UI, permissions, data and execution are untouched.

## What changed

The default Home copy now says what the person needs to decide without repeating the source record in prose. The email retains its selected sentence, the exact proposed sentence and Lucy's two limits: no inventory source and no supported conversion conclusion. The journey names the object **Second reminder / İkinci hatırlatma**, asks **24 or 48 hours? / 24 mü, 48 saat mi?**, and states that active v1 stays at 24 hours while a 48-hour draft is possible. Detailed source records remain reachable. The older wording is preserved at `copy=full`; the default is the concise treatment.

The email edit and review introductions were shortened. The journey edit and review introductions were shortened. Approval, scheduling, send and activation remain separate, disabled prototype actions with their distinct reasons. No suggestion is applied or saved by viewing it. The existing edit, save, review, and unsaved-exit behavior is unchanged.

| 320 × 844 first frame | Prior wording | Concise default |
| --- | ---: | ---: |
| Email decision words / action bottom, EN | 45 / 719 px | 32 / 685 px |
| Email decision words / action bottom, TR | 39 / 722 px | 29 / 688 px |
| Journey decision words / action bottom, EN | 64 / 938 px | 34 / 789 px |
| Journey decision words / action bottom, TR | 58 / 951 px | 32 / 802 px |

The mobile journey action now appears inside the 844 px first viewport in both languages. These are browser-rendered bounding boxes and DOM text counts, not physical-device measurements. The email proposal and review action remained in the first viewport. `capture-copy.cjs` saved 24 comparative first frames at 1440, 390 and 320; raw measurements are in `captures/compact-copy/final/results.json`. Horizontal overflow was absent in those captures.

| Compare at 320 px | Prior | Concise default |
| --- | --- | --- |
| Email EN | [full](captures/compact-copy/final/email-en-full-narrow.png) | [concise](captures/compact-copy/final/email-en-concise-narrow.png) |
| Email TR | [full](captures/compact-copy/final/email-tr-full-narrow.png) | [concise](captures/compact-copy/final/email-tr-concise-narrow.png) |
| Journey EN | [full](captures/compact-copy/final/journey-en-full-narrow.png) | [concise](captures/compact-copy/final/journey-en-concise-narrow.png) |
| Journey TR | [full](captures/compact-copy/final/journey-tr-full-narrow.png) | [concise](captures/compact-copy/final/journey-tr-concise-narrow.png) |

The same filename pattern supplies desktop and 390 px captures in both languages.

## Visual judgement

The simpler English and Turkish email Home places more emphasis on the actual artifact and proposal. The shorter journey heading makes the selected wait and Lucy's timing question the first read, while the explicit active/draft sentence prevents an unsupported performance claim. The desktop Lucy panel now has more breathing room; the paper surface intentionally does not fill it with decorative metrics. Below-fold source material remains comparatively text-heavy but is secondary to the decision. The route's two-column sequence still needs independent comprehension. A short linear alternative was considered and rejected because it made the work look like a generic flow bar.

The state specimens in `STATE_SYSTEM_REVIEW.md` remain a separate static study; this pass does not pretend they are wired to live loading, error, or permission APIs. No real tenant content, native zoom, human screen-reader, or participant test is claimed.

## Verification

- `capture-spread.cjs`: 24 EN/TR Home, Edit and Review states passed. The saved Home check was updated to assert the new concise title. Direct Review cannot invent a saved version; edit and preview, unsaved exit, three distinct review blockers, and mobile disclosure checks passed.
- `capture-journey.cjs`: 32 EN/TR journey states passed. Active v1 stays 24 hours, the 48-hour choice remains unsaved until Save, and approval/activation remain blocked.
- `workspace-flow.cjs`: 28 cross-work observations passed.
- `accessibility-gate.cjs`: 18 short-reflow and accessibility-tree checks passed.
- `audit.cjs` and `audit-journey.cjs`: 24 automated EN/TR desktop and 320 px Home/Edit/Review samples reported no WCAG A/AA violations. This does not prove screen-reader usability.

## Gate

The reduced copy is the default **prototype candidate**, not final visual baseline acceptance. Review the rendered EN/TR first frames, then test the complete two-work flow with representative tenant material and a first-time user. Sprint 07, production UI, PR merge and deployment remain paused.
