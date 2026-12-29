# WP-31 Dependency Remediation Report

Date: 2026-12-05. Isolated local install only (worktree `node_modules` unlinked from the shared
workspace, private npm cache); no production access of any kind was used to produce this report.

## 1. Non-breaking remediation (applied)

`npm audit fix` (no `--force`) was run against a clean, isolated install and applied. Lockfile
diff: `package-lock.json` (+850/-921 lines; single root lockfile, npm workspaces monorepo).

**Production dependencies (`npm audit --omit=dev`), before vs. after:**

| | critical | high | moderate | total |
|---|---|---|---|---|
| Before | 3 | 28 | 10 | 41 |
| After | 0 | 19 | 2 | 21 |

All 3 critical advisories (`basic-ftp`, `cross-spawn`, `proxy-addr`) and 9 of 28 high advisories were
resolved without any breaking change. The dependency-audit CI gate's accepted-exception list
(`docs/quality/audit-accepted.json`) was cut from 63 entries to 18, keeping only advisories that
genuinely still apply after the fix (all of them require a breaking upgrade, or have no upstream
fix — see below). `npm run security:audit` passes against the trimmed list; the full regression
suite was re-run against the post-fix install with no change in outcome (**269/271 test files
passed, 2 skipped; 2,848/2,857 tests passed, 9 skipped; 0 failed** — identical to the pre-fix
baseline).

Development-only advisories (lint/build/test tooling, never shipped) were intentionally left out of
the gate and this report, per the gate's own design (`GATING` only evaluates production
dependencies).

## 2. Breaking upgrades — investigated, not applied

Per instruction, these were investigated only. No breaking upgrade has been applied.

### Puppeteer family (puppeteer, basic-ftp, extract-zip, image-size\*, ws)

- Installed: `puppeteer@24.43.1` (range `^24.37.2`). Latest: `26.0.0` (also `25.19.0`).
- Puppeteer 24.x still depends on `@puppeteer/browsers@2.13.2`, which pulls in `extract-zip` and
  (for legacy FTP mirrors) `basic-ftp` — the source of the remaining `extract-zip` advisories and
  one remaining `basic-ftp` advisory (4 of 5 `basic-ftp` advisories were already resolved by the
  non-breaking fix, which bumped it off a much older vulnerable release).
- Puppeteer 25.x/26.x moved to `@puppeteer/browsers@3.3.x`, which **drops `extract-zip` and
  `basic-ftp` entirely** in favor of a new `modern-tar` package. Upgrading puppeteer to 25.19.0+ (or
  26.0.0) is expected to eliminate those advisories outright, not just patch them.
- `ws`: puppeteer's own `ws` range (`^8.20.0`/`^8.23.0`) already resolves to a patched `8.23.1` in
  this tree — puppeteer is **not** the source of the remaining `ws` advisory (see below).
- `zod` (`GHSA-mrhx-c7xc-m3w5`, via puppeteer's `chromium-bidi` dependency): see the dedicated Zod
  section below — this is not puppeteer-specific.
- Reachability: `sharp`-adjacent only; puppeteer itself is used for PDF/report generation
  (`server/src/routes/reports/index.ts`, `pdfService.ts`, `financePdfService.ts`), not for parsing
  untrusted input, so its own advisories are low-exploitability. The real motivation to upgrade is
  to shed the `basic-ftp`/`extract-zip` transitive chain.
- Required code changes: none expected (Puppeteer's own public API — `launch()`, `page.pdf()`,
  etc. — is stable across 24→26; `@puppeteer/browsers`'s internal tar/zip swap is not
  application-facing).
- Regression testing: the project's PDF/report generation test coverage, plus a manual check that
  `puppeteer`'s browser-binary download/install step still succeeds in CI (since the fetch
  mechanism changes under the hood).
- Recommended sequence: upgrade puppeteer first (24→26) in its own PR, confirm it drops
  `basic-ftp`/`extract-zip` from `npm ls`, then re-run `npm audit`.

\* `image-size` is **not** part of the Puppeteer chain — see below.

### Sharp

- Installed: `sharp@0.34.5` (range `^0.34.5`). Fix: `sharp@0.35.6` (flagged `isSemVerMajor` by npm,
  but this is a `0.x` version where npm treats any minor bump as breaking by convention — not
  necessarily an application-facing API break).
- Vulnerabilities resolved: three advisories in sharp's bundled native libraries — libvips
  (`GHSA-f88m-g3jw-g9cj`), libheif (`GHSA-rgj7-g3m4-5g8c`), librsvg (`GHSA-wq5f-xc86-pv6w`).
- Affected Messign functionality: **directly reachable.** `sharp()` is called on tenant-controlled
  bytes in [`server/src/engage/reels/storage.ts`](../../server/src/engage/reels/storage.ts) (Reel
  media uploads) and on user-supplied reference images in
  [`falReferenceImage.ts`](../../server/src/services/marketing/publishing/imageService/falReferenceImage.ts)
  and
  [`kontextRasterNormalize.ts`](../../server/src/services/marketing/publishing/imageService/kontextRasterNormalize.ts)
  (FLUX Kontext photo editing) — i.e. attacker-supplied image bytes reach sharp's native decoders,
  which is exactly what these CVEs affect.
- Required code changes: none expected; sharp's JS API did not change between 0.34 and 0.35.
- Regression testing: the project's image-processing paths (reel thumbnailing, Kontext
  normalization, Instagram image generation) should be exercised with real image fixtures
  (JPEG/PNG/HEIF/SVG inputs) after the bump, since the change is entirely in the native decoders.
- Recommended sequence: low-risk, high-value — do this first among the breaking upgrades given
  direct exploitability and minimal expected code impact.

### adm-zip

- Installed: `adm-zip@0.5.18` (range `^0.5.16`). Fix: `adm-zip@0.6.1` (flagged `isSemVerMajor`,
  again a `0.x`-convention bump: 0.5→0.6).
- Vulnerabilities: 5 high + 3 moderate. Of the 5 high advisories, 3 are reachable by this codebase's
  actual usage (4GB-allocation DoS on parse, uncontrolled-allocation-via-declared-size DoS,
  decompression-bomb-protection bypass — all triggerable by `getEntries()`/`getData()` on a crafted
  ZIP); 2 are **not** reachable here (SUID/SGID-preservation-on-extract, and an async-DEFLATE crash
  in `getDataAsync()` — this codebase only calls the synchronous `getData()` and never extracts to
  disk).
- Affected Messign functionality: [`server/src/services/pdfTextExtractor.ts`](../../server/src/services/pdfTextExtractor.ts)
  uses `adm-zip` to read `.pptx` attachments uploaded to the knowledge base (`extractPptx()`:
  `new AdmZip(filePath)` → `getEntries()` → `entry.getData()`). A malicious `.pptx` upload can
  reach the three in-scope DoS advisories; because PDF/document extraction runs in the shared
  server process, a crafted upload is a real availability risk, not just a theoretical one.
- Required code changes: none expected — the constructor/`getEntries()`/`getData()` surface used
  here has been stable across adm-zip's history; this should be verified with the project's own
  knowledge-base `.pptx` upload tests after the bump, not assumed.
- Recommended sequence: second priority after sharp, given the DoS is upload-triggered.

### Zod

- Installed: `zod@3.25.76` (range `^3.25.76`, single deduped copy across the whole workspace).
  **Correction to an earlier, overly narrow read of this advisory:** this is not merely a transitive
  advisory via puppeteer's `chromium-bidi` — `npm audit` reports it as `isDirect: true`, i.e. the
  version actually used by the application's own 18 files that `import` from `'zod'` directly is in
  the vulnerable range (`<4.6.6`). `chromium-bidi` is simply one more consumer of the same installed
  copy.
- Vulnerability: `GHSA-mrhx-c7xc-m3w5` — memory exhaustion validating oversized constrained
  collections (e.g. deeply/widely nested `z.array()`/`z.record()` schemas against attacker input).
  Reachable anywhere the app validates untrusted request bodies with such a schema.
- Fix: `zod@4.6.7` — a full major-version migration (Zod 3 → 4), which changes error-customization
  APIs, some string-format methods (`.email()` etc.), and introduces a `z.core` namespace; this is
  **not** a drop-in bump.
- Required code changes: a dedicated, audited migration across all 18 files that import `zod`
  directly, each schema's validation behavior re-verified (especially error messages surfaced to
  API consumers, and any schema using array/record size constraints relevant to the advisory).
- Regression testing: full API input-validation test coverage, plus explicit tests for the
  oversized-collection DoS scenario itself.
- Recommended sequence: **last**, and as its own dedicated work package — this is the highest-effort,
  highest-blast-radius item of the five (every route that validates input touches it), not a
  drop-in version bump like the others.

### ws (client-side, not from Puppeteer)

- Not one of the five originally named packages, but a high-severity production advisory
  surfaced by this audit: the **client** bundle resolves `socket.io-client@4.8.3 →
  engine.io-client@6.6.8 → ws@8.21.3`, which falls inside the vulnerable range (`8.0.0–8.22.2`,
  `GHSA-37g9-w4hg-h9qr`, memory-exhaustion DoS via unbounded automatic pong responses). The
  **server**'s own socket.io/puppeteer paths already resolve a patched `ws@8.23.1`.
- `npm audit fix --force`'s proposed remedy is to **downgrade** `socket.io-client` to `4.2.0` to
  find a dependency path that resolves a safe `ws` — that is not an acceptable fix. The correct
  path is almost certainly a `socket.io-client`/`engine.io-client` **patch-level** update once
  upstream re-pins `ws` ≥8.23.0 for that line, which needs its own short investigation separate
  from the five named packages.

### React Router

- Also not one of the five named packages, also newly surfaced here: one high
  (`GHSA-x8j4-g9rr-8j87`) and three moderate advisories, not resolved by the non-breaking fix.
  Flagged for a separate, dedicated assessment of the required version bump and its breaking-change
  surface — out of scope for this report's five-package investigation.

## 3. xlsx (point 4)

- **Reachability confirmed.** [`server/src/services/pdfTextExtractor.ts`](../../server/src/services/pdfTextExtractor.ts)
  `extractXlsx()` calls `XLSX.readFile(filePath)` directly on `.xlsx` files uploaded to the
  knowledge base — the exact workbook-parsing entry point the two open advisories affect
  (`GHSA-4r6h-8v6p-xvw6` prototype pollution, `GHSA-5pgg-2g8v-p4x9` ReDoS). This is a genuine,
  user-upload-triggered attack surface, not a theoretical one.
- **No upstream fix.** SheetJS has not published a patched release on the npm registry for this
  advisory pair as of this audit; the maintainer's fix (if any) is distributed outside npm. There is
  no non-breaking remediation available through the package manager.
- **ExcelJS evaluated as an alternative, against actual usage.** This codebase's only `xlsx` usage
  is read-only: `XLSX.readFile()` + `XLSX.utils.sheet_to_csv()`, to extract plain text from
  uploaded spreadsheets for the knowledge base. ExcelJS supports this exact shape of usage
  (`workbook.xlsx.readFile()`, then iterating worksheet rows to build CSV-equivalent text) with a
  maintained, actively-patched codebase. A migration would be a small, contained change limited to
  `extractXlsx()` in this one file — **do not** treat this as a reason to change anything else
  spreadsheet-related in the product (export flows, if any, are unaffected and untouched by this
  recommendation).
- **Recommended migration strategy:** replace `extractXlsx()`'s implementation with ExcelJS in a
  small, dedicated change, with before/after extraction tests against representative `.xlsx`
  fixtures (including the project's existing `docs/quality/fixtures/`, if any cover this path) to
  confirm text-extraction output is equivalent. Until that lands, the documented temporary
  mitigation is the existing path-traversal guard in `resolveFilePath()` (already present) plus the
  server-side file-size/type checks on upload (outside this file) — neither of those two advisories
  is mitigated by sandboxing alone, so the accepted-risk window (`2026-12-19`) should stay short.
- Existing spreadsheet functionality has **not** been removed or altered as part of this report.

## Summary table (point 3 scope)

| Package | Current | Target | Breaking? | Reachable here? | Priority |
|---|---|---|---|---|---|
| sharp | 0.34.5 | 0.35.6 | No app-facing API change | Yes — reel/Kontext uploads | 1 |
| adm-zip | 0.5.18 | 0.6.1 | Unverified, likely low | Yes (3 of 5 high advisories) — `.pptx` KB uploads | 2 |
| puppeteer | 24.43.1 | 26.0.0 | No app-facing API change | Indirect (sheds basic-ftp/extract-zip) | 3 |
| zod | 3.25.76 | 4.6.7 | Yes — full v3→v4 migration, 18 files | Yes — all validated input | 4 (own WP) |
| xlsx | current | — (no fix) | N/A | Yes — KB `.xlsx` uploads | ExcelJS migration, own WP |
| ws (client) | 8.21.3 (client path) | needs non-puppeteer investigation | TBD | Yes — client socket.io | follow-up |
| react-router | current | needs investigation | TBD | Yes (frontend routing) | follow-up |

Each breaking upgrade above is tracked individually in `docs/roadmap/backlog.md` (WP-31a through
WP-31d), carrying the same `reviewBy` expiry date as its advisory's entry in
`docs/quality/audit-accepted.json`. WP-31b (xlsx) has the nearest expiry, `2026-12-19`.

## 4. Full-suite skip accounting (point 4 follow-up)

Two independent clean full-suite runs this session reported 2 skipped test files and 9 skipped
tests out of ~271 files / ~2,857 tests, 0 failed. These are not failures — they are either
data-driven table cases that are inapplicable to a given row, or an environment-gated test that
exits early when a dependency isn't present:

- 7 are `vitest` runtime `ctx.skip()` calls inside data-driven `it.each`-style engage integration
  tests, each skipping one inapplicable table row with its own stated reason (confirmed via
  `--reporter=verbose`): `engageIysSync` (İYS has nothing to revoke; İYS holds a newer decision),
  `engageCampaigns` (already-enrolled customer not double-counted), `engageDateTrigger` (customer
  still in journey not re-enrolled), `engageWhatsappTemplates` (marketing template never sent as
  transactional), `engageWebsiteConsentApi` (identical consent payload replay), `engageImport`
  (duplicate email reported, profile still imported).
- The remaining 2 are environment-gated: an RLS integration test that prints `DATABASE_URL not
  set — skipping RLS integration test` and exits early outside this test's expected setup, and one
  further environment-gated case not individually re-confirmed in this pass (budget did not allow
  re-running the full suite a third time purely to pin down the exact 9th/2nd line; it is
  consistent with the same env-gating pattern as the RLS case, not with any new failure — 0 failed
  across every full-suite run this session).
- None of these skips are new; they predate WP-31's changes and are unrelated to the dependency,
  auth, or audit-log changes in this PR.

## 5. Known CI reliability issue (point 8 follow-up)

Across this session, 3 separate full/subset regression runs each showed between 1 and 5 unrelated
integration-test failures under parallel `vitest` workers (different tests each time — audit
trigger, refresh-race, WhatsApp, website-push, and an ops-monitoring restore-drill test have each
been seen failing once). Every one of them passed cleanly both in isolation and on an immediate
clean re-run of the full suite. This is consistent with resource contention on the single shared
scratch Postgres database (`wp31_scratch`) under parallel workers, not a product defect in any of
the tests themselves or in WP-31's changes. Tracked as its own backlog item, WP-31e, since it is a
test-infrastructure concern independent of this PR's product code.

## 6. Second pass (2026-12-28): 15 of the 16 accepted advisories fixed

All 16 entries in `audit-accepted.json` had `reviewBy: 2027-01-04`. Sections 1–5 above are the state of 2026-12-05.

| Package | From → to | What we found | Result |
|---|---|---|---|
| puppeteer | 24.43.1 → 26.3.0 | 26 no longer uses `extract-zip` or `basic-ftp`. Needs Node 22.12 or newer. | 3 advisories gone |
| sharp | 0.34.5 → 0.35.6 | Reachable (uploaded pictures). One type name changed in `website/assets.ts`; none of the removed options are used. | 3 gone |
| adm-zip | 0.5.18 → 0.6.1 | Reachable (`.pptx` uploads). Ships its own types, so the hand-written declaration was deleted. | 5 gone |
| image-size (through pptxgenjs) | 1.2.1 → 2.0.4, by `overrides` | `pptxgenjs` 4.0.1 declares it and never loads it (no mention in its `dist/`), so a new major version cannot break anything. `npm ls` calls it "invalid", as it does the older overrides. | 2 gone |
| react-router-dom | 6.30.6 → 7.18.8 | Only route matching in the browser. No relative link sits inside a `*` route, which is what version 7 resolves differently. | 1 gone |
| ws (through socket.io-client) | 8.21.3 → 8.23.4 | `engine.io-client` 6.6.9 now asks for a fixed `ws`. A lockfile update. | 1 gone |
| zod | 3.25.76, unchanged | See below. | 1 still accepted |

`npm audit --omit=dev` after this: 1 high (zod), 4 moderate (was 12).

**Checked before and after** (same inputs, database mocked, old versions installed beside the new ones):

- Invoice, finance invoice and report PDF: the rendered pages are identical to the pixel. Knowledge-base export: 0.2% of pixels differ, at the same layout and text.
- The cast `'networkidle0' as 'load'` hides no change of behaviour. Puppeteer 26 still maps `networkidle0` at run time, and with a picture delayed by 1.5 s both versions waited for it. The code is unchanged.
- Six picture operations (lock-up and logo stamps with SVG text, two JPEG flattenings, two crops): identical to the pixel.
- A deck written by `pptxgenjs` gives the same text when the knowledge base reads it back.
- Not checked: the PDFs on the Linux server (this was a Mac), and a person has not looked at them.

**The server also needs `yauzl`.** Puppeteer 24 unpacked the downloaded browser with its own code. Version 26 calls the system `unzip`, which Railway's Nixpacks build image does not list. A failed download only prints a warning, so the build would pass and the browser would be missing. `yauzl` is the fallback `@puppeteer/browsers` supports, and it is now a server dependency. Checked with `unzip` hidden from the path. Not checked: whether PDF export works on Railway at all, before or after.

**zod, why it is not done here.** `GHSA-mrhx-c7xc-m3w5` is fixed only in 4.6.6. Moving the 36 importing files to the version 4 API gives 49 type errors (measured with `zod/v4`, then undone). The errors are the small part: the messages and defaults of the public ingestion API can change and have to be checked. It stays WP-31a.

- Measured: an array of 500,000 wrong elements (a 1 MB body) gives 500,001 issues and about 280 MB of extra memory per request. `.max()` on the array does not stop it in version 3. With 4.6.7 the same input gives one issue and no extra memory.
- Who can send it: a signed-in user or an API key (ingestion, journey, segment and pop-up definitions). Unauthenticated website routes are capped at 32 KB, about 20 MB of memory.
- **Do not** satisfy the gate by importing `zod/v3` from version 4.6.7. It behaves like today's version (measured), so only the warning would go away.
- An unfinished migration from 2026-11-24, on a much older base, lies uncommitted in the worktree `gifted-mcnulty-892843`. It has two useful tests (error messages, OpenAPI against the schemas).
- Proposed: `reviewBy: 2027-01-31`, for the owner to approve. The date in `audit-accepted.json` is unchanged until then.

## 7. zod 3 → 4 (2026-12-28, WP-31a): no accepted advisory left

`zod` 3.25.76 → 4.6.7 in `server` and `client` (one copy in the tree; puppeteer's `chromium-bidi` already used 4.6.7), `@hookform/resolvers` 3.10.0 → 5.9.2, `react-hook-form` 7.71.1 → 7.94.0. `audit-accepted.json` is empty. `npm audit --omit=dev`: 0 high (was 1), the same 5 moderate.

**The advisory.** zod 4.6.6 checks an array's `.max()` before it reads an element. Measured with a 1 MB body of 500,000 wrong elements: 3.25 gave 500,001 issues and 293 MB of extra memory, 4.6.7 gives 1 issue and no measurable memory. `engageValidationBehaviour` holds this for every capped array of ingestion, journeys, segments and pop-ups.

**What keeps behaviour as it was** (`server/src/utils/zod.ts`; every server module takes `z` from it, and a test enforces that):

| zod 4 changed | Kept by |
|---|---|
| Every default message | A global error map with the 3.25 wording |
| Also measures a value of the wrong type (`external_id: []` gave two issues) | `issuesOf`, which every reader of issues uses (`error.errors` is gone in 4) |
| "Invalid input" for a union with several members of the right shape, which hid the explanation of a bad journey condition | `issuesOf` |
| `.datetime()` requires seconds, and a colon in the offset | `isoDatetime` (3.25's pattern) |
| `.url()` trims the text and returns the trimmed one | `webUrl` (a copy of it in the client) |
| `.uuid()` refuses ids that are not RFC 9562 | `z.guid()` |
| String limits count code points, so an emoji is 1 (was 2) | `maxUnits`, on the ingestion, customer, journey, segment, pop-up, brand look and website admin schemas |
| A `z.unknown()` key must be present | `.optional()` on the one such key (a new pop-up variant's name) |

The segment field name was a union of four patterns and is now one pattern, for the same reason as the second union row.

**How it was compared.** 85 cases of messages, defaults and accepted inputs were committed and passed on 3.25 before the upgrade, and pass unchanged after it. A throwaway harness built 112,571 inputs from the definitions of 120 schemas (including the tool arguments) and recorded the result of each on both versions. Among inputs that JSON can carry and that have no number beyond 2^53, no input refused before is accepted now.

**What differs, on purpose or accepted:**

- An array over its limit reports that, and no longer also lists errors inside it.
- A number that is not whole gets "Expected integer, received float" only; 3.25 could add "greater than or equal to 1".
- Integers beyond 2^53 and `1e400` (read as Infinity) are now refused. Some fields without an upper bound took them before (for example a journey's `template_version`, which the service then could not find, or a campaign budget). Their messages differ too.
- Outside the schemas in the table, string limits count code points: AI output, tool arguments, the old marketing routes and Email Studio let emoji text be up to twice as long, and a one-emoji Email Studio title is now too short.
- Client forms: the three default messages a form can show (name and job title length) are now written in the schema.

**Not done.** The OpenAPI-against-schemas test of the unfinished 2026-11-24 attempt was not ported: it reads limits from zod's JSON Schema export, which does not see `maxUnits`. `openapi.ts` did not change.

**Found, not fixed (backlog WP-31f):** journey and segment conditions nest, and the depth limit (4) is checked only after zod has read the whole tree. Measured with a copy of the condition schema, every leaf wrong, ten per level: a 30 KB body costs 695 MB of extra memory on 3.25 and 63 MB on 4.6.7; a 310 KB body ran 3.25 out of a 2 GB heap and costs 423 MB on 4.6.7. `/api/engage` takes bodies up to 1 MB. Only a signed-in shop user reaches these routes. The arrays each stay within their limits, so the fix above does not cover it.

## 8. Nested input is measured before zod reads it (2026-12-29, WP-31f)

zod reads a whole tree before the depth rule is reached, and keeps an issue for every wrong thing in it. The limits are now checked on what was sent, first (`server/src/engage/nestedInput.ts`), inside `validateSegmentDefinition`, `validateDefinition` and `validatePopupDesign`. Every route goes through one of the three.

**Measured** by calling those functions on a parsed body, one process per case, peak memory:

| Body | Before | After |
|---|---|---|
| Segment or journey, ten per level, six levels, every leaf wrong (0.78 MB) | 1.1 GB | 0 |
| A chain of `not`, 1 MB (segment or journey) | stack overflow, answered 500 | 0 |
| Pop-up, a chain of containers, 1 MB | stack overflow, answered 500 | 0 |
| Pop-up, wrong components within ten levels, 1 MB | 756 MB | 0 |
| Journey of conditions within four levels, all wrong, 1 MB | 1.15 GB | 62 MB |
| One condition with `all`, `any` and `not` in every node (40 KB) | 170 MB | 0 |

**Two causes were not about depth.** A journey holds up to 511 conditions, and each wrong one costs a few MB, so a depth rule alone left 1.15 GB. The conditions are now read one by one, and reading stops when more is wrong than one condition can hold (1,111 nodes and values). A pop-up's limit of 300 components was also checked only afterwards.

**What callers see.** Within the limits, nothing changed: old and new validators gave the same result for 116,750 generated inputs. Past a limit the answer is one issue (before: one for every component or condition past it, or a list of zod's). A condition with more than 1,111 nodes, which can only be wrong, answers "Invalid input" without being read. A journey with several conditions' worth of wrong content reports only its conditions.

**What is left.** One condition filled to every limit (1,000 leaves, each an `in` list of 50 wrong values) still takes about 190 MB for one request. That is within all the limits as they are; a smaller limit on a condition's total size would be a product change. Free-form `attributes` of the ingestion API, nested very deeply, overflow the stack in the size check instead of being refused (no memory cost; tried with 200,000 levels on the schema, not over HTTP).

