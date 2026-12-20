# Operational interface scope

**Sprint:** 00D
**Status:** Independent access requirements. No route removal. No final navigation visuals.

Lucy is primary. Professional operational work still needs direct interfaces.

| Interface | Why independent access | How Lucy uses it | Shared state | Permission | Deep link | Context transfer | Later consolidation |
|---|---|---|---|---|---|---|---|
| Customers | Search and inspect many records quickly | Read a customer or open the record | Customer profiles | Read vs edit | Customer id | Lucy opens the same record | Keep list independent |
| Segments | Rule editing and counts | Prepare or open a segment | Segment versions | Write vs read | Segment id | Lucy draft opens in the form | Keep form independent |
| Journeys | Step editing and approval | Prepare a draft journey | Journey versions | Write, approve, activate | Journey id | Lucy draft opens in the builder | Keep builder independent |
| Campaigns | Audience, preview, approval, send | Prepare a campaign draft | Campaign records | Prepare vs execute | Campaign id | Lucy opens the draft | Keep send controls visible |
| Templates | Versioned reusable content | Draft or open a template | Template versions | Manage vs use | Template id | Lucy opens the template | Keep library of templates |
| Content library | Browse and reuse artifacts | Retrieve an artifact | Artifact ids | Read vs edit | Artifact id | Lucy opens the artifact | Library remains primary browse |
| Calendar | See a week at once | Propose a schedule | Calendar rows | Schedule vs publish | Date or item id | Lucy opens the item | Keep calendar independent |
| Inbox | Handle many threads | Summarize or draft a reply | Thread ids | Read vs reply | Thread id | Lucy opens the thread | Keep inbox independent |
| Brand Hub | Edit confirmed brand facts | Read approved brand context | Brand records | Edit vs read | Brand section | Lucy uses saved facts | Keep Brand Hub independent |
| Connections | Enter secrets safely | See connected or not | Connection state, never secrets | Admin | Channel | Lucy sees status only | Keep Connections independent |
| Analytics | Compare metrics | Explain a result | Metric queries | Read | Object and window | Lucy opens the same result | Keep Insights independent |
| Settings | Sending, team, billing, preferences | Read non-secret status | Settings | Admin | Settings section | Lucy does not hide settings | Keep Settings independent |

## Rules

- Lucy and the independent interface use the same records.
- A deep link opens the same object Lucy referenced.
- Context transfer carries ids, not a second mutable copy.
- Existing routes stay until a verified replacement exists.
- OD-027 navigation is a starting point only.
