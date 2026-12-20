# Repository baseline

**Sprint:** 00B
**Recorded:** 2026-12-20
**Evidence:** E1 source inspection, plus local environment checks. No secret values are recorded.

## Repository

| Item | Value |
|---|---|
| Location | `/workspace` |
| Remote | `github.com/hamzaakcit/Messign` |
| Branch | `feat/email-studio-persist-send` |
| Commit | `5b91116727a5870d5730b14d1579eeecbbed5e13` |
| Commit subject | `feat(email-studio): persist Lucy drafts and wire Engage send` |
| Commit time | 2026-12-06 02:46 +03 (Europe/Istanbul) |
| Working tree at start | Clean. No uncommitted or untracked files. |
| Relation to `main` | `main` is `a14b8875` (`Add a persistent library for saved Reels (#159)`). This branch is one commit ahead of its recent history and is not `main`. |

The audit describes this checkout. It does not assume `main` and this branch are identical.

## Applications and packages

| Path | Role |
|---|---|
| `client/` | Vite + React 18 + TypeScript SPA. Public website and authenticated workspace share this app. |
| `server/` | Express + TypeScript API, Socket.io, workers, migrations. |
| `sdk/` | Website SDK build consumed by the client production build. |
| `db/` | Shared SQL and RLS scripts. |
| `litellm/` | Optional LiteLLM proxy config. |
| `docs/` | Architecture, roadmap, public site, UX, quality, runbooks. |
| `e2e/`, `e2e-engage/`, `e2e-marketing/`, `e2e-public/` | Playwright suites. |
| `supabase/` | Storage-related configuration. |

There is no separate authenticated frontend repository. Public and authenticated surfaces are route groups inside `client/src/App.tsx`.

## Entry points

| Surface | Entry |
|---|---|
| Client bootstrap | `client/src/main.tsx` → `BrowserRouter` → `client/src/App.tsx` |
| Public site | `SiteShell` routes in `App.tsx` and `client/src/site/PublicLocaleRoutes.tsx` |
| Authenticated shell | `AuthGuard` → `SurfaceGate` → `AppShell` → `MainContent` |
| Lucy / engage host | `/marketing` via `client/src/engage/MarketingEntry.tsx` |
| API bootstrap | `server/src/index.ts` |
| Engage API | `server/src/engage/index.ts`, mounted at `/api/engage` when the surface and role checks pass |
| Migrations | `server/src/migrations/runner.ts` |

## Stack verified from this checkout

| Layer | Evidence |
|---|---|
| Client | React 18.3, Vite 5, TypeScript 5.3, Tailwind 3.4, React Router 6, Zustand 4.5, TanStack Query, Recharts, TipTap, `react-email-editor` 1.7.11. `client/package.json`. |
| Server | Node engines `>=20`, `.nvmrc` `22.12`, local runtime Node `v22.24.0`. Express 4, raw `pg`, Socket.io, BullMQ, pg-boss, node-cron. `server/package.json`. |
| Data | PostgreSQL migrations in `server/src/migrations/`. Latest numbered file: `161_engage_ai_email_studio.sql`. 51 SQL files. |
| AI | `server/src/services/ai/gateway.ts` and `llmGateway.ts`. Image generation under `server/src/services/marketing/publishing/imageService/`. Reel video under `server/src/engage/reels/`. |
| Deploy | Client: `vercel.json`. Server: `railway.json`. CI: `.github/workflows/ci.yml`. Production deploy workflow triggers on push to `main`. |

Historical documents such as `docs/architecture/current-state.md` (2026-11-07) and `docs/quality/feature-maturity-matrix.md` are stale relative to the engage work completed after that date. This audit re-verifies claims against current code.

## Commands

| Purpose | Command |
|---|---|
| Dev | `npm run dev` (client + server) |
| Client dev | `npm run dev:client` |
| Server dev | `npm run dev:server` |
| Client build | `npm run build:client` |
| Server build | `npm run build:server` |
| Type-check | `npm run type-check` |
| Unit tests | `npm test` |
| Marketing smoke | `npm run e2e:marketing` |
| Public e2e | `npm run e2e:public` |
| Local migrate | `npm run db:migrate:local` (loopback only) |

Production migrate (`db:migrate:production`) was not run and must not be run by this audit.

## Environment dependencies

Templates only: `client/.env.example`, `server/.env.example`.

At audit start, `server/.env` and `client/.env.local` were absent. No local Postgres or Redis process was listening. Root, server, and SDK `node_modules` were absent. `client/node_modules` existed but did not contain React or Vite.

Important variable names, values omitted:

- Client: `VITE_API_URL`, `VITE_PRODUCT_SURFACE`, `VITE_DORA_V2`, `VITE_UNLAYER_PROJECT_ID`
- Server: `DATABASE_URL`, `ENGAGE_DATABASE_URL`, `ENGAGE_MASTER_KEY`, `PRODUCT_SURFACE`, `SEND_MODE`, `REDIS_URL`, provider keys named in `server/.env.example`

`SEND_MODE` defaults to off when unset (`server/src/engage/messaging/gate.ts`). `PRODUCT_SURFACE` defaults to `workspace` when unset.

## Architecture boundaries

```mermaid
flowchart LR
  Public[Public site routes] --> SPA[client SPA]
  Auth[Authenticated shell] --> SPA
  SPA --> API[Express API]
  API --> Guard[tenantGuard]
  Guard --> Engage["/api/engage"]
  Guard --> CompanyOS[Company-OS and marketing routes]
  Engage --> EngageDB[(engage schema)]
  CompanyOS --> PublicDB[(public schema)]
```

- `PRODUCT_SURFACE=engage` mounts only auth, engage, and health on the server, and the client keeps `/marketing`, `/settings`, and `/admin`.
- An engage tenant token may reach only `/api/auth`, `/api/engage`, and `/api/health` (`server/src/middleware/tenantGuard.ts`).
- `/api/marketing/*` still uses `reimbursementAuth`, which resolves the organization by slug `messign` (`server/src/middleware/reimbursementAuth.ts`).
- Engage tenant data uses a separate pool, `ENGAGE_DATABASE_URL`, and `withEngageTenant`.

## Public website boundary

Public pages live in `client/src/site/`. Published locales: `en`, `tr`, `ar`, `es`, `fr`, `de`, `pt-BR` (`client/src/site/i18n/locales.ts`). The authenticated workspace is outside that localization release (`docs/public-site/localization/README.md`).

This audit does not modify the public website.

## Existing documentation and rules

Relevant existing docs: `docs/architecture/`, `docs/roadmap/`, `docs/ux/`, `docs/public-site/`, `docs/runbooks/one-lucy-page.md`, ADR-001 through ADR-026.

Existing Cursor rules: `.cursorrules`, `.cursor/rules/project-standards.mdc`, `.cursor/rules/publish-every-time.mdc`, `.cursor/rules/01-engage-ai-email-architecture.mdc`, `.cursor/rules/02-agency-email-design-system.mdc`.

The redesign rule added by this sprint is `.cursor/rules/03-lucy-workspace-redesign.mdc`. It is scoped and does not replace the existing rules.

## Test infrastructure

| Suite | Count on this checkout |
|---|---|
| Client Vitest files | 157 |
| Server Vitest files | 284 |
| Marketing Playwright | `e2e-marketing/marketing.smoke.spec.ts` (API mocked) |
| Engage Playwright | `e2e-engage/` (not in the CI workflow inspected) |
| Public Playwright | `e2e-public/` |

CI on pull requests runs type-check, unit tests with a scratch Postgres service, secret scan, dependency audit, production build, and marketing smoke (`.github/workflows/ci.yml`).

## Investigation limitations

- The checkout is a feature branch, not `main`.
- No production database was contacted.
- No external provider was called.
- Paid generation, sends, and publishes were not performed.
- Runtime and screenshot status is recorded in [TESTING_REPORT.md](./TESTING_REPORT.md) and [UX_AUDIT.md](./UX_AUDIT.md).
- Live tenant credentials and connected provider accounts were not available in this environment at baseline.
