# Database safety guard — bypass review (2026-12-02, final review)

Reviews `server/src/db/prodCredentialGuard.ts` and the `db:migrate:*` commands against the specific bypass
vectors requested for the final review, plus findings this review turned up on its own. Each item says plainly
whether the control is **accident-prevention** (stops an ordinary workflow from reaching the wrong database by
mistake) or **actual credential isolation** (the credential genuinely is not there to be used, accidentally or
otherwise) — these are different guarantees, and conflating them is exactly the mistake this review is meant to
catch. Nothing below was tested against a remote database; all of it was verified with unit tests against local,
mocked, or synthetic inputs (see `server/src/__tests__/db/`).

## 1. `NODE_ENV=production`

**Finding:** the guard originally treated `NODE_ENV=production` alone as "this is a real deploy, stand down."
That is a real, cheap, accidental bypass: a developer or an agent testing a production build locally
(`NODE_ENV=production node dist/index.js`, or reproducing a prod-only bug) would silently regain ambient access
to whatever remote credentials are sitting in `.env`, with no further action and no warning.

**First attempt, reverted during this same review:** require `NODE_ENV=production` *and* `RAILWAY_ENVIRONMENT`
(a variable Railway's platform is documented to inject into every deployed service automatically). This was
implemented, then taken back out before this PR, because of what it would mean if that assumption were ever
wrong: this review has no way to connect to Railway and confirm that variable is actually present on the real
deployed service (forbidden by the incident restrictions, and Hamza separately asked that Railway's runtime
configuration stay untouched) — and if it is not, the real production server would blank its own `DATABASE_URL`
on every boot and fail to start. An outage caused by the remediation itself is a strictly worse outcome than the
narrower accidental-bypass window the stricter check was meant to close.

**What shipped instead:** `isRealProductionDeploy` is `NODE_ENV=production`, full stop — identical to the
original behavior, so production availability cannot regress from this guard no matter what Railway does or
does not inject. Separately, a non-blocking warning (`looksLikeRailway`, checking several Railway-documented
variables — `RAILWAY_ENVIRONMENT`/`_PROJECT_ID`/`_SERVICE_ID`/`_DEPLOYMENT_ID`) prints when `NODE_ENV=production`
is set without any of them, so a human or an agent watching the log has a chance to notice the situation this
review is worried about — but nothing about correctness or availability depends on that warning firing
correctly. Verified in `prodCredentialGuard.test.ts`.

**Classification:** the warning is accident-*surfacing*, not accident-*prevention* — it tells you about the gap
without closing it. The gap itself (`NODE_ENV=production` in a local shell still fully disables the guard, same
as before this review) is an accepted, documented residual risk, not a fix. Closing it for real would require
either a verified Railway signal (not possible from here) or accepting outage risk (not acceptable) — see §4 for
why the real fix is credential isolation, not a smarter check here.

## 2. `MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1`

This is a deliberate escape hatch, not a flaw — it exists so `engage:provision`, `engage:platform`, and a
restore-check against the live database can still work. Its risk is persistence: if it ends up in a long-lived
shell profile, or — explicitly forbidden, but not technically preventable — inside a `.env` file, it stops being
"one command" and becomes ambient again, defeating the whole point.

**Mitigation added this review:** a test (`prodCredentialGuard.test.ts`, "server/.env.example never contains a
live value...") fails if this variable (or `DATABASE_MIGRATE_PRODUCTION_URL`) is ever assigned a value in
`.env.example` — so it can never become "the normal thing to copy into `.env`" by example. There is no code-level
way to detect "this came from a shell export vs. a `.env` file" once it is in `process.env` — this is an
inherent limitation (see §4), not something this review could close.

**Classification:** accident prevention for the common case (copy-pasting example config); relies on human
discipline for the persistence case.

## 3. `DATABASE_MIGRATE_PRODUCTION_URL`

Deliberately **not** in `prodCredentialGuard`'s guarded list — it is a brand-new variable nothing sets
automatically, so there is no "ambient" story for it the way there is for `DATABASE_ADMIN_URL`. Its real risk is
plaintext exposure if it ever lands in a file: `db:migrate:production` still requires the typed
`--confirm-database`, a real interactive terminal, and a typed confirmation phrase, so having the URL alone is
not enough to run a migration — but having it in a readable file is enough to **read the credential**, which
matters independently of whether anything ever executes. Same `.env.example` test as §2 covers this.

**Classification:** the execution path is protected by several independent factors (§3 of the completion
report); plaintext-in-a-file exposure is a separate risk this review can only prevent by convention and the
example-file test.

## 4. Direct PostgreSQL connections

**This is the one that matters most, and it has no code-level fix.** `prodCredentialGuard` is an
application-level convention: it only protects a process that calls `stripAmbientProductionCredentials()`.
Nothing stops a human, or an agent with shell access, from running `psql "$DATABASE_ADMIN_URL"` directly, or
writing one line of throwaway Node that builds a `pg.Client` from `process.env.DATABASE_ADMIN_URL` without
calling the guard. This is not a bug to fix in this file — it is the reason "physical credential isolation"
(§1 of the completion report, the architecture doc) is a separate, necessary piece of work: the only thing that
actually stops a direct connection is the credential not being reachable from this workspace in the first place.

**Finding this review did close within its own limits:** three scripts constructed a `pg.Pool`/`pg.Client`
directly, from the same ambient variables, with **no safeguard of any kind** — not even the pre-review level of
protection. `server/src/force-db-fix.ts` (explicitly destructive: disables RLS, can grant SUPERUSER, selects
`DATABASE_ADMIN_URL → DATABASE_PUBLIC_URL → DATABASE_URL` with no check at all), `server/src/scripts/applyRlsMigrations.ts`
(same fallback, applies RLS policy changes), and `server/src/scripts/verifyRls.ts` (`RLS_VERIFY_DATABASE_URL`,
lower blast radius since that role cannot bypass RLS, but still unguarded). All three now call
`stripAmbientProductionCredentials()`. A new test, `directConnectionGuard.test.ts`, scans every source file for a
direct `pg.Pool`/`pg.Client` construction and fails if it does not either import the guard or appear in an
explicit, reasoned exemption list — so a fourth one like this gets caught by CI, not by a second incident.

**Classification:** accident prevention, now extended to every known direct-connection script in the repository.
Deliberate misuse (a human or an agent choosing to bypass this on purpose) is out of scope for any code-level
control — that is what credential isolation and the CLAUDE.md rules are for.

## 5. Scripts that load environment variables after the guard executes

**Finding (fixed this review) — this was a real, working bypass, not a theoretical one.** The guard originally
`delete`d a blocked variable. `dotenv.config()`'s default (non-override) behavior skips a key only if it is
already *present* on the target object (`hasOwnProperty`), not if it is merely falsy — so deleting a key means a
**later** `dotenv.config()` call on the same file reintroduces it from disk, silently undoing the guard. This
repo has exactly this shape already: `server/src/services/ai/invoiceExtractor.ts` calls `dotenv.config()` again,
independently, specifically so a late import still picks up `.env` — which would have reintroduced any variable
this guard had just blocked, for any process that imports it after the guard ran.

**Fix:** the guard now sets blocked variables to `''` instead of deleting them. An empty string is (a) falsy, so
existing `X || Y || fallback` resolution chains still fall through to their safe local default exactly as
before, and (b) still *present*, so a later `dotenv.config()` call (without `override: true`) leaves it alone.
Verified directly against the real `dotenv` package (not mocked) in `prodCredentialGuard.test.ts`'s
reintroduction test, which writes a real `.env` fixture, loads it, strips it, loads it again, and asserts it
stays blocked. Confirmed no call site in this codebase passes `override: true`.

**Classification:** was an actual bypass; now closed for every current and future `dotenv.config()` call that
doesn't set `override: true` (if one ever does, it reopens this — worth a lint rule if this becomes a recurring
pattern, not added here as it would be speculative).

## 6. Alternative database clients that bypass the shared connection pools

Same answer as §4: anything that builds its own client from a raw environment variable, in a file the guard
doesn't run in, is unprotected by definition. §4's new test catches every *current* such file in
`server/src/**/*.ts`. It cannot catch a script run with `psql`, a GUI client, `python`/`ruby`/any other
non-Node tool, or Node code executed outside this repository (e.g. a one-off REPL command). This is, again, why
physical credential isolation is the real fix, not a more thorough regex.

## 7. Connection URLs using indirect hosts, DNS aliases, IPv6, or unusual encodings

**Honest limitation, not fixed this review (and not fixable at this layer):** `REMOTE_HOST` is a synchronous,
textual pattern match against the connection string — it looks for `railway`, `rlwy.net`, `neon.tech`,
`supabase.co`, `amazonaws.com`, or `messign.com` appearing in the string. It is deliberately synchronous (it
runs at module load, before anything else, with no I/O) so it can run unconditionally and cheaply everywhere.
The direct, inescapable consequence:

- **A raw IP address** (v4 or v6) pointing at the exact same Railway database would not match `REMOTE_HOST` at
  all — there is no hostname text to find. The guard would wave it through.
- **A DNS alias or CNAME** pointing at the same database under an unrelated-looking name would not match either.
- **Unusual encodings** (percent-encoding, alternate IP notations) are not specifically defended against, though
  none are known to currently apply to this codebase's real URLs.

The migration-runner-specific checks (`verifyLocalMigrateTarget`, `verifyProductionMigrateTarget`) do not have
this gap for the **local** path — they perform a real DNS lookup and check the resolved address is loopback,
which an IP literal or alias cannot evade (a loopback IP is loopback regardless of how it was spelled). They are
not evadable the way the ambient guard is. The ambient guard's weaker, textual check is a deliberate trade-off
for being synchronous and side-effect-free everywhere; it is not pretended to be equivalent to the migration
runner's real verification.

**What actually closes this gap:** not a smarter regex — a raw IP address is only useful to someone who already
has it, and the real fix is the same one as §4: the credential (and therefore the IP or alias it resolves to)
should not be sitting in this workspace to be discovered from in the first place. See the physical
credential-isolation architecture (`docs/runbooks/credential-isolation-transition.md`).

## Summary: what prevents accidents vs. what is actual isolation

| Control | Prevents accidents | Is actual credential isolation |
|---|---|---|
| `db:migrate` refusing / explicit local/check/production commands | Yes | No — the credentials still exist in this workspace |
| `prodCredentialGuard` (ambient strip, now blank-not-delete) | Yes, for every file that calls it | No — a direct client, an IP literal, or NODE_ENV=production in a local shell all get past it |
| `directConnectionGuard.test.ts` | Yes, for future new files | No |
| `db:migrate:production`'s typed confirmation + interactive terminal + phrase | Yes, strongly | Partially — it's a real obstacle, not a credential-isolation guarantee |
| Moving production credentials out of the dev workspace entirely (not done here — see the transition guide) | N/A | **Yes — this is the only item on this list that is** |

This review's conclusion is the same one the completion report already stated: everything above makes an
accident meaningfully harder, and closes three previously-unguarded scripts plus one real, working bypass (§5).
None of it is a substitute for removing the credential from the workspace. That is the subject of the separate
transition guide, which is deliberately a manual, human-executed plan — not something this review implements.
