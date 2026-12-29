# Starting a campaign to a large shop (WP-44)

Measured on 2026-12-29 (ADR-055). Invented data, a local PostgreSQL 16, the mock email provider in sandbox mode; nothing was sent to anyone. MacBook (Apple M2, 8 GB) **on battery, with the server test suite running beside it**, so read the times as upper values.

| | Before (WP-32, 82,900 customers) | After (150,000 customers) |
|---|---|---|
| The request behind **Send now** | 8 s; 12 s with a network delay | **69 ms** |
| All customers added | with the request; never more than 100,000 | during the first 45-second tick |
| All messages created by the tick | not run | 5 minutes, 7 ticks, no errors |
| Messages; different customers | not run | **150,000; 150,000** |
| Campaign screen, all messages waiting | not measured | 574 ms |

- **Sending** was stopped after 28,523 messages had been handed to the mock provider, all of them successfully (the laptop's battery). It ran at about 60 a second beside the tests. This work does not change sending; see `sending-pace-wp42.md`.
- **Not measured:** a database on another machine, the hosted server, a segment by orders at this size.
- The campaign screen asks again every 3 seconds while a campaign is going out. At 150,000 its numbers take about half a second to count, which is worth watching.
- The test `150,000 customers` in `engageCampaigns.integration.test.ts` repeats the start and the adding on every run (about 30 seconds).
