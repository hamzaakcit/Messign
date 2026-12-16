# SDK deployment-compatibility policy

Scope: `client/public/sdk/v1/loader.js` and the content-hashed runtime file it loads
(`client/public/sdk/v1/messign.<hash>.js`) — the script a tenant's own website embeds to render
popups, track consent, etc. This is the one artifact in this project that keeps running on a
visitor's page for a while after a deploy, instead of being reloaded fresh on every request the way
the admin app's own JS bundle is, so its cutover behavior needs its own policy.

## Important: this does not exist on `main` yet

As of 2026-12-14, `main` has no `client/public/sdk/` directory at all (`git log --all -- 'client/public/sdk/*'`
returns zero commits reachable from `main`). The loader/runtime mechanism described below exists only
on the unmerged `feat/wp-8d2-visual-campaign-studio` (PR #149) lineage. **Today's production has no SDK
to be stale** — this policy is for the moment one of the three pending PRs first puts it there, not a
description of current live behavior. Re-read this note once PR #149 has actually reached `main`; if it
still says this, something is wrong.

## How the mechanism works (read from the PR branch's checked-in files)

- `loader.js` bakes the current content-hashed runtime filename directly into its own source
  (`var RUNTIME = "messign.<hash>.js";`) and fetches that file relative to its own script URL.
- `vercel.json` (both the root copy and `client/vercel.json` — currently byte-identical, see the
  separate finding below) caches `/sdk/v1/loader.js` with `max-age=300, must-revalidate` and
  `/sdk/v1/messign.(.*).js` with `max-age=31536000, immutable`.
- A tenant's page therefore re-fetches `loader.js` at most every 5 minutes, but once it has a given
  runtime filename it can keep using that exact, immutable file indefinitely (any browser or CDN edge
  that cached it may hold it for up to a year).

## The compatibility risk this creates

A deploy that changes the runtime's behavior also changes its filename (new content hash). The old
`messign.<old-hash>.js` file is only still reachable if it is still being served — if a deploy
**replaces** `client/public/sdk/v1/*` rather than **adding to it**, any visitor whose page has not yet
re-fetched `loader.js` (up to 5 minutes, plus whatever a CDN edge cached beyond that) will request a
runtime file that may no longer exist.

**Unconfirmed, needs an operator check, not assumed either way:** whether Vercel's own deploy process
keeps previous deployments' static files reachable at their old URLs (common CDN/host behavior, since
many platforms keep old deployment outputs addressable), or whether a new deploy's `client/public/sdk/`
directory wholesale replaces what is served at the old paths. This determines whether the 5-minute
window above is a real risk or already a non-issue. Confirm this empirically before relying on either
assumption: deploy once, note a runtime filename from a page load, deploy again with an unrelated change,
and check within the old cache window whether the first filename is still fetchable.

## Policy (what to do regardless of which way the Vercel behavior turns out)

1. **Never delete an old runtime file as part of a deploy.** `client/public/sdk/v1/messign.<hash>.js`
   files should only ever be added, never removed, by the normal build (this matches how the filenames
   already work — a content hash never collides with a previous build's output, so nothing is ever
   overwritten either). If a cleanup is ever wanted, it needs its own deliberate retention policy (e.g.
   "keep the last N deployments' runtime files"), not an assumption that the host keeps them forever.
2. **Treat `loader.js` itself as the only thing that ever needs active cutover care.** It is the one
   file every tenant's page fetches by a fixed, unversioned URL; everything else is content-addressed
   and therefore safe to coexist indefinitely.
3. **A breaking runtime change (different wire protocol, different expected DOM, etc.) needs a version
   bump in the URL path, not just a new hash.** `/sdk/v1/...` already reserves a `v1` segment for
   exactly this; a breaking change ships as `/sdk/v2/...` with its own `loader.js`, so `v1` tenants keep
   working unmodified while a migration is rolled out deliberately, not by racing a 5-minute cache.
4. **A non-breaking runtime change is always safe to ship under the existing `v1` path** — old and new
   runtime files coexist by construction (different hash, same semantics from the loader's perspective).
5. Once the controlled-release workflow (`deploy.yml`) is in use, its release manifest already records
   `sdkRuntimeFile` and `sdkLoaderSha256` for every release (see the workflow and
   `docs/runbooks/production-release-cutover.md`) — this gives an operator a record of which runtime
   file a given release shipped, useful for correlating a visitor-reported issue with a specific release
   without needing to inspect Vercel's dashboard.

## Open item, not resolved by this policy

The duplicated `vercel.json` (root and `client/vercel.json`, currently identical) means it is not
confirmed from the repo alone which one is authoritative for a real Vercel project (depends on that
project's "Root Directory" setting). If they are ever edited to diverge, whichever one is NOT authoritative
would silently stop applying — including the cache headers this policy depends on. Out of scope for this
policy to fix (it is a Vercel project-settings question, not something visible from the repository), but
worth an operator confirming once, and noting here, which file is the one actually in effect.
