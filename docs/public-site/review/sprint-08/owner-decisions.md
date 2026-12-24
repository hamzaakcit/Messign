# Sprint 08: decisions before anything real is generated

The Experience Center works on prepared samples in the visitor's browser. The spec (section 7) also describes four things that
need server work, spending and an owner decision. **None of them is built** beyond the browser-only brand form named below. This note says what each one asks, what exists, what
can go wrong, and the default I recommend. Code facts were read on `origin/main` at `49b69b34`; nothing was run against a live
account or a provider.

## Decided on 2026-12-24

The owner accepted all four recommended defaults for launch:

1. **Real generation:** no paid AI call for anonymous visitors. They get prepared samples.
2. **Guest drafts:** no visitor draft is stored on the server before the visitor has an account.
3. **Usage limits:** the budget for public trials is zero.
4. **Brand DNA:** a manual brand form that works in the browser alone. Messign does not read the visitor's website.

Of the work packages below, only number 1, the manual form, was needed before launch. It is on this branch since `d4e5087e`, and the
owner chose to keep it there on 2026-12-24. **Work packages 2 to 6 are not approved** and need a new decision. The analysis below is kept as it
was written before the decision.

## In short

| | Recommended default | Question for the owner | Decided 2026-12-24 |
| --- | --- | --- | --- |
| 1. Real generation | Visitors keep the prepared samples. Real text and images start after sign-in, inside a workspace. No public video | **May an anonymous visitor trigger a paid AI call at all? If yes: text only, or images too?** | No paid AI call |
| 2. Guest drafts | Keep the draft in the browser tab. Add a "send this with my access request" step later, only for text and choices | **Should a visitor's draft be stored on our server before they have an account? If yes, for how many days?** | Not stored |
| 3. Usage limits | Build the limits before the first public paid call, with a hard monthly ceiling that stops everything | **What is the most Messign may spend per month on public trials, in total?** | Zero |
| 4. Brand DNA | Start with a manual brand form (name, logo, colours, tone). Reading a visitor's website comes later, as its own project | **Is a manual brand form enough for launch, or must Messign read the visitor's website?** | The manual form; no website reading |

## 1. Real generation

**Decided 2026-12-24:** no paid AI call by anonymous visitors.

**The spec asks:** a limited, server-authorized trial for AI text and images with clear quotas; prepared samples while budget or
risk is unresolved. Video only for a signed-in, verified account with explicit credit approval. Never a paid call on page load,
route change or retry.

**What exists**
- One metered way to the AI providers, with cost per call and an optional monthly cap per organization
  (`server/src/services/ai/gateway.ts`, `metering.ts`).
- Lucy's messages: drafts for email, SMS and WhatsApp from one brief, for workspace admins, with a check that refuses personal data
  (`server/src/engage/copy/lucyMessages.ts`, `lucyMessageRoutes.ts`).
- AI Email Studio with a job queue (`server/src/engage/email-studio/`), and Reel video jobs with a reserved cost
  (`server/src/engage/reels/jobs.ts`).
- Every one of these needs a signed-in user. There is no public route to any of them.

**Main risks**
- Cost: bots can call a public endpoint all day. A Reel costs $0.60 to $7.05 by the prices in `reels/profiles.ts`, so video must
  stay out of reach of the public.
- The monthly cap is not a hard stop today: simultaneous calls can pass it, it lets calls through if the database cannot be read,
  and an organization without a budget row has no cap at all (`metering.ts`).
- Prompt injection, harmful or trademarked output shown under Messign's name, and personal data typed into a brief.

**Recommended default:** no anonymous paid call at launch. If the owner wants one, begin with short text only, from a fixed set of
briefs with a small free field. Images after a month of measured cost.

## 2. Guest drafts

**Decided 2026-12-24:** no visitor draft on the server before there is an account.

**The spec asks:** a visitor can take a sample they edited into their own workspace after sign-in. If the account needs approval,
the draft waits behind a secure, expiring link. Nothing is published or sent automatically.

**What exists**
- The visitor's words live in the open tab only, never in storage or the address.
- Accounts are set up by the Messign team. There is no self-service sign-up to carry a draft through, and no guest session or
  guest draft in the server code.
- Email projects and pop-up drafts exist per workspace, and could receive an imported draft.

**Main risks**
- A draft link is a key: guessable or long-lived links would show one visitor's draft to another.
- Free text and uploaded pictures can hold personal data. Storing them brings retention, deletion and notice duties (KVKK/GDPR)
  before the person is a customer.
- Imported HTML could carry scripts into a workspace. Only named fields should be accepted, never markup.

**Recommended default:** store nothing on the server at launch. Next step, if wanted: an explicit "send this with my access
request" button, text and choices only, kept 14 days, one-time link, imported as a draft by the approved account.

## 3. Usage limits

**Decided 2026-12-24:** the public trial budget is zero, so nothing here is needed for launch.

**The spec asks:** limits per session, account and IP address, a global limit on parallel work, a budget cap, credits reserved
before the call, and protection against double charges on refresh or retry.

**What exists**
- A small limiter by address, user or API key (`server/src/engage/rateLimit.ts`). It counts inside one server process, so it
  resets on restart and doubles with a second server.
- Reel jobs already do the careful part: they lock the workspace's budget, reserve the price before calling, and recognise a
  repeated request (`reels/jobs.ts`). This is the pattern to copy.
- No bot check, no guest identity, and no budget for work that belongs to no organization.

**Main risks**
- IP limits alone fail both ways: shared office networks are blocked, rotating addresses are not.
- If the limit store is unavailable, public calls must be refused. Today's monthly cap does the opposite.
- One public budget can be emptied by one attacker, which switches the trial off for everyone. It needs a daily part and an alert.

**Recommended default:** counters in the database, refuse when in doubt, one trial budget separate from customers' budgets, a daily
share of the monthly ceiling, and one switch that turns the trial off. Starting point to discuss, not a measured value: three text
tries per visitor per day.

## 4. Brand DNA

**Decided 2026-12-24:** a manual form in the browser, with no reading of the visitor's website.

**The spec asks:** a visitor gives a website address or uploads brand assets; Messign proposes logo, colours, type and products; the
visitor edits them and sees every sample in their brand. The spec calls it a separate workstream and accepts a good manual form
as an alternative. It must not be described as existing.

**What exists**
- Brand profiles with name, description, logo address, tone words, forbidden words and a colour palette, filled in by hand, in the
  internal Lucy pages (`server/src/routes/marketing/brandProfileRoutes.ts`, `BrandProfileManager.tsx`). They are not part of an
  Engage account.
- One safe way to fetch a file from a customer's site: it refuses private addresses, checks the address twice and follows no
  redirects (`server/src/engage/website/filePin.ts`). It only reads one fixed file.
- An older page fetcher for competitor pages without those protections (`server/src/services/marketing/competitorScraper.ts`). **It
  must not be reused for addresses typed by visitors.**

**Main risks**
- A server that opens any address a stranger types can be turned against our own network (SSRF).
- A website's text can contain instructions for the AI; it has to be treated as data only.
- Rights: anyone can type someone else's address and get material in that brand's look.

**Recommended default:** a manual form in the browser first: name, two colours, tone and a logo that never leaves the tab. It gives
most of the effect with no server risk. Website reading only after a threat review, as its own project.

## Suggested order of work

Each is one work package. Only number 1 is approved in principle by the decisions above; 2 to 6 are not approved.

1. **Manual brand form**, browser only: the visitor's name, colours and tone in the existing samples. No server, no cost.
2. **Limits first:** trial budget, counters, off switch, alert, idempotency. Tested with a pretend provider; no paid call.
3. **Text trial** behind the limits, off by default. A small paid test run only with a recorded budget and the owner's word.
4. **Draft with the access request**, with expiry and deletion.
5. **Image trial**, once the text trial's real cost and abuse are known.
6. **Website reading** for Brand DNA: threat review, then build.

Video stays signed-in only throughout. Work packages 2 to 6 touch server code and, for 2 and 4, need new migrations, which the
owner runs in production.
