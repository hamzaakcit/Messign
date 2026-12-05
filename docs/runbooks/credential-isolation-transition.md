# Production credential isolation — manual transition guide (2026-12-02)

For Hamza. This is a plan to follow yourself, in your own time — I have not touched Railway, rotated anything, or
moved a credential. Nothing here works until you do these steps; until then, `prodCredentialGuard.ts`
(`docs/runbooks/db-guard-bypass-review.md`) is the only protection in place, and it is explicitly **not** the
same thing as what this document does. That review's own conclusion: the guard prevents accidents; it cannot
make a credential that sits in this workspace unreachable to a direct connection, an IP literal, or a determined
bypass. The only thing that does that is not having the credential here at all. That is this document.

## The problem in one sentence

`server/.env` currently holds the real Railway database's superuser credentials (`DATABASE_ADMIN_URL`,
`DATABASE_PUBLIC_URL`) and the engage role's credentials (`ENGAGE_DATABASE_URL`) — all pointing at the one
Railway Postgres instance that is also, per the incident, where production data lives. Any process started in
this workspace — your own shell, an editor's integrated terminal, a coding agent session — can read that file.
That is what made the 2026-12-02 incident possible, and it is a standing risk independent of which migration
command anyone runs.

## Target end state

- `server/.env` contains **no** credential that can reach the real Railway database at all — not even behind a
  guard. Only local (or a dedicated, non-admin dev-stage) connection strings.
- The real database's admin/superuser credentials, and the new `DATABASE_MIGRATE_PRODUCTION_URL`, live in **one
  file outside this repository's working tree** (so no process started inside `messign-workspace/` reads it by
  default), loaded into your shell deliberately, for one session, when you mean to use them.
- Railway's own deployed service is untouched: it gets its variables from the Railway dashboard today, not from
  `server/.env` (that file is gitignored and never reaches Railway), so none of this affects what's actually
  running in production.

## Step 1 — decide what "local" means for day-to-day development

Two options; pick one. Either closes the "coding agents can read `.env` and get the superuser credential" gap —
the difference is what your `npm run dev` connects to day to day.

**Option A — a real local Postgres (recommended; simplest, works offline, strongest isolation).** You already
have Postgres running locally (confirmed reachable during this review). Create the restricted roles there once:

```bash
psql -f db/scripts/create_app_role.sql
psql -f db/scripts/create_engage_role.sql
```

Then `server/.env`'s `DATABASE_URL` and `ENGAGE_DATABASE_URL` point at `127.0.0.1`, using those roles — never
`postgres` superuser, never a Railway host. `db:migrate:local` already expects exactly this setup.

**Option B — a second, dedicated Railway Postgres service for shared/persistent dev data** (if you want dev data
to survive your laptop, or to be reachable from somewhere other than your machine). Add a second Postgres plugin
in Railway (a Railway configuration change — you'd do this yourself in the dashboard, not me), create the same
restricted roles on it, and point `server/.env` at *that* instance's non-admin role URLs. The admin/superuser
URL for this second instance would still never go in `server/.env` — treat it with the same care as production's
in Step 2, just for a lower-stakes database.

Either way: after this step, `server/.env` has zero credentials that reach the database the incident happened on.

## Step 2 — move the real database's credentials out of the workspace

Create one file **outside this repository**, for example:

```bash
touch ~/.messign-production.env
chmod 600 ~/.messign-production.env
```

Put exactly these in it (move them out of `server/.env`, don't just copy — delete them from `server/.env` once
this file has them):

```bash
# ~/.messign-production.env — never inside messign-workspace/, never committed, never read by a coding agent
# started inside the project directory.
DATABASE_ADMIN_URL=postgresql://postgres:<password>@caboose.proxy.rlwy.net:<port>/railway?sslmode=require
DATABASE_PUBLIC_URL=postgresql://postgres:<password>@caboose.proxy.rlwy.net:<port>/railway?sslmode=require
ENGAGE_DATABASE_URL=postgresql://messign_engage:<password>@caboose.proxy.rlwy.net:<port>/railway
# New, dedicated to db:migrate:production — never reused elsewhere:
DATABASE_MIGRATE_PRODUCTION_URL=postgresql://postgres:<password>@caboose.proxy.rlwy.net:<port>/railway?sslmode=require
```

(The actual current values are already in your `server/.env` today — this is a move, not new credentials to
obtain. I have not read or copied the password characters themselves anywhere in this review.)

Then edit `server/.env` and remove those four lines entirely (or comment them out with a note pointing at the
new file — either is fine, as long as the real values are gone from the file a coding agent can read).

## Step 3 — use them for exactly one command at a time

Add this to *your own* shell profile (`~/.zshrc` or similar) — not to anything in the repository:

```bash
messign-prod() {
  env $(grep -v '^#' ~/.messign-production.env | xargs) "$@"
}
```

Then, whenever you deliberately need the real database:

```bash
messign-prod npm run db:migrate:production -- --confirm-database railway
messign-prod npm run engage:provision -- --name "..." --slug ... --admin-email ... --admin-name ...
```

This sets the variables only for that one child process's environment — your interactive shell, and this
project's ordinary `npm run dev`, never see them. `prodCredentialGuard.ts` still runs underneath this (belt and
suspenders): `engage:provision`/`engage:platform`/`engage:restore-check` still require
`MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1` on top of this if you use them this way — add it to the function above,
or pass it inline for that one invocation, your choice.

## Step 4 — a safer long-term home (optional, recommended eventually)

A plain chmod 600 file in your home directory is already a large improvement over the current state, but it is
still a plaintext file. When you have time, consider moving these four values into a password manager or a
secrets tool you already use (1Password CLI, `pass`, etc.) and changing `messign-prod` above to pull from it at
invocation time instead of reading a static file. This review does not pick a specific tool for you — it depends
on what you already use day to day — but the shape (load into a child process's env, for one command, never into
your interactive shell or this workspace) stays the same.

## What this does and does not change

- **Railway's deployed service:** nothing. It already gets `DATABASE_URL`, `ENGAGE_DATABASE_URL`, etc. from the
  Railway dashboard's own service variables, not from this repository. You are not touching those.
- **Coding agents working in this repository:** after Step 2, reading `server/.env` (something an agent
  routinely does for legitimate reasons — checking which variables exist, debugging a connection error) no
  longer exposes a credential that can reach the real database, because that credential is not in the file any
  more. This closes the gap `prodCredentialGuard.ts` could only ever mitigate, not close.
- **You, running a command by hand:** one extra step (`messign-prod ...` instead of it already being in your
  environment) when you deliberately mean to reach the real database. Day-to-day work (`npm run dev`, tests,
  `db:migrate:local`) is unaffected once Step 1 is done.

## Order of operations

Do Step 1 before Step 2 — if you remove the production credentials from `server/.env` before `DATABASE_URL` has
a working local alternative, `npm run dev` breaks until you finish Step 1. Step 3 and 4 have no urgency; do them
whenever convenient. None of this needs to happen before this PR can be reviewed or merged — the PR's safeguards
(the explicit commands, the ambient guard, the direct-connection test) stand on their own regardless of when, or
whether, you do this transition. This document exists because the final review asked for it, not because the PR
depends on it.
