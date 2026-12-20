# Testing report

**Sprint:** 00B
**Date:** 2026-12-20

## What was run

| Check | Result | Evidence |
|---|---|---|
| Client Vitest | 157 files, 1222 tests passed | E2. `cd client && npm test` |
| Local migrations | 51 files applied to loopback database `messign_audit` | E3. `db:migrate:local` refused non-loopback by design; host was `127.0.0.1` |
| API health | ready, database ok, redis ok | E3 |
| Login API | 200 for the local audit user | E3 |
| Marketing content API | 200, empty list | E3 |
| Engage me API | 403, organization is not an engage tenant | E3 |
| Browser capture | 23 PNG files | E3. See UX audit |
| Server Vitest | 283 files passed, 1 skipped; 2878 tests passed, 7 skipped | E2. Loopback `ENGAGE_TEST_ADMIN_URL`. Exit code 0. |

## What was not run

- Production database access
- `db:migrate:production`
- `engage:platform`, `engage:provision`, and other production-capable scripts
- Paid image or video generation
- Campaign send, WhatsApp send, Instagram publish, web push send
- External provider verification (E4)
- Playwright marketing smoke in this session
- Engage Playwright suite
- Full visual audit of engage tenant screens

## Local setup findings

- `npm run db:seed` failed on a fresh migrated database because `reimbursement_users.tenant_id` is `NOT NULL` and the seed insert omits it. The seed transaction rolled back.
- A local audit user was inserted directly into the loopback database so the UI could be opened. That insert is local test data. It is not an application change.
- Server boot ran `initNewTables`, which the log reported as successful.

## Blockers

- Engage tenant UI was not visually verified in this session.
- Generated content persistence after refresh was not verified with real artifacts, because generation was not invoked.
- Server test result is appended when the run finishes.

## Server test result

`cd server && npm test` completed with exit code 0.

- Test files: 283 passed, 1 skipped, 284 total
- Tests: 2878 passed, 7 skipped, 2885 total
- Duration: 204.83s

The suite included engage integration tests against local Postgres, including a 100,000-profile import. Those tests use mock or sandbox paths. This audit did not send live customer messages.
