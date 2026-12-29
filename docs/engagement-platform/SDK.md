# Website SDK installation

The SDK loads Messign on a customer site and resolves one website installation. It does not record visitors, send events, ask for notification permission, or register a service worker.

The snippet below is the stable install. Minor releases change the hashed runtime behind this URL. They do not change the snippet.

```html
<script
  async
  src="https://www.messign.com/sdk/v1/loader.js"
  data-site-key="msk_..."
></script>
```

That tag alone connects the site and shows nothing. To show pop-ups, use the code that **Website → Setup** gives out:

```html
<script>
  window.Messign = window.Messign || function () {
    (Messign.q = Messign.q || []).push(arguments);
  };
  Messign('init', { siteKey: 'msk_...' });
  Messign('popups');
  Messign('page');
</script>
<script async src="https://www.messign.com/sdk/v1/loader.js"></script>
```

The same screen has a **Consent bar** choice: not shown (the default), English or Turkish. With a language chosen, the code also has `Messign('consentBanner', { locale: 'en' });` or `Messign('consentBanner', { locale: 'tr' });` between `init` and `popups`. See [Consent banner](#consent-banner).

`Messign('page')` reports the visit, once the visitor has accepted analytics. Rules such as "has viewed a page" need it. A site that changes pages without reloading calls it again for each page.

**Carts and orders (ADR-059).** The shop's own code reports them, once the visitor has accepted analytics:

| Call | When |
| --- | --- |
| `Messign('track', { name: 'cart_add' });` | Something was put in the cart |
| `Messign('track', { name: 'checkout_started' });` | The payment page opened (optional) |
| `Messign('track', { name: 'order_completed' });` | The order is complete, on the page that says thank you |
| `Messign('track', { name: 'cart_cleared' });` | The visitor emptied the cart (optional) |

The cart reminder needs `cart_add` and `order_completed`: without the second one, buyers would be reminded of what they already bought, so the server refuses to switch it on. Do not put names, addresses or order numbers in these calls.

**Who becomes a visitor (ADR-057).** With the first event after a saved yes to analytics, the script asks the server for an anonymous visitor token and keeps it in the browser. It lets the results count different people and lets a pop-up know a returning visitor. Without that yes there is no token, unless the visitor turns on notifications. Withdrawing Essential deletes it. It ends after 180 days.

The order matters. The runtime ignores `popups` and `consentBanner` until a site key is active, and the loader adds its own `init` after everything already queued, so a queued `popups` with the key only in `data-site-key` does nothing. This form is an inline script, so a strict Content Security Policy needs a nonce or hash for it. Pop-up form answers are saved with or without a visitor token (see **Pop-up forms**).

A tenant admin adds a website, proves the domain, creates the key, turns the site on and takes it live in **Website → Setup**.

## Test mode and live

A website starts in test mode, and again each time it is turned off and on. The server decides on every request (`audience.ts`); what the SDK sends or has cached never grants anything.

| | Test mode | Live |
| --- | --- | --- |
| Active pop-ups | Enrolled test browsers only. Everyone else gets an empty list. | Every visitor |
| Pop-up form answers | From a test browser only, and saved like any other answer (a customer record included). Others get `403 test_mode`. | Every visitor |
| `pushSubscribe` | Test browsers only. Others get `test_mode`, before the browser's permission prompt. | Every visitor |
| Push campaigns | Held: a new one is refused, and one already queued waits. A test send to one chosen subscriber works. | Sent |
| "Preview on site" link | Works in any browser | Works in any browser |
| Consent, visitors, events, `pushStatus`, `pushUnsubscribe` | Everyone | Everyone |

A website that is off, or whose domain proof has lapsed, serves nothing in either mode, and its push campaigns wait. A live website is live again as soon as the domain is proven again.

For the plain tag, put the publishable site key in `data-site-key`. The loader reads it from its own script element while that script is running. The page does not need an inline script. A strict Content Security Policy needs `script-src` to allow `https://www.messign.com` and `connect-src` to allow `https://server-production-7283.up.railway.app`. It does not need `script-src 'unsafe-inline'`.

The files are live on `www.messign.com` (checked 2026-12-24): a real SDK file is served as JavaScript and a missing `/sdk/` path returns 404.

## Push notifications

A shop needs three things, all in **Website → Setup** (ADR-035):

1. The worker file at `https://<shop>/messign-push-sw.js`. It is the same file as `/sdk/v1/push-sw.js`, and it must come from the shop's own address. Since ADR-040 (2026-12-25) it also reports that the browser received a push and that it was closed. Since ADR-045 (2026-12-26) a button of a notification can open a page of its own. Since ADR-048 (2026-12-26) it also renews a subscription that the browser replaced. An older copy keeps working without the figures, opens the page of the notification for every button, and leaves renewing to the next visit; replace it to get all three.
2. The consent bar, with a published policy that includes Essential and Website marketing.
3. A pop-up with a "Turn on notifications" button, for example from the template "Push opt-in prompt". It shows only to visitors who accepted website marketing, in a browser that supports push, has not refused it and is not subscribed yet. A site can also call `Messign('pushSubscribe', { onResult })` from a button of its own.

   Whoever closes such an offer is left alone by every pop-up for 14 days; the Push screen can change that. In Safari on an iPhone or iPad the pop-up shows the steps to add the site to the Home Screen, because Apple allows notifications only there. From iOS 26 that needs nothing from the site. For iOS 16.4 to 18 the page must link a manifest with `"display": "standalone"`, or have `<meta name="apple-mobile-web-app-capable" content="yes">`; without either the pop-up does not show there.

The script reports how each attempt ended as the event `push_opt_in` (`step`, and `campaignId` for a pop-up), only for visitors who accepted analytics. It also checks a subscription once a week, and renews one that the browser or its push service has ended (ADR-048). Nothing is asked of the visitor.

The server needs `WEBSITE_VISITOR_ISSUANCE=on` (a subscription belongs to a visitor), `ENGAGE_VAPID_SUBJECT` (to send) and `ENGAGE_WEBSITE_PUBLIC_API_ORIGIN` (to count clicks, and what browsers received).

messign.com runs the same code on its public pages (`client/src/site/MessignOnSite.tsx`) when the build has `VITE_MESSIGN_SITE_KEY`. It never loads in the signed-in app.

## Pop-up forms

A form's answers go to `POST /website/v1/popup-campaigns/:id/leads` as `{ submissionId, versionId, fields }`, plus `visitorToken` when the page has one. `submissionId` is a random id for one shown pop-up. It is not stored in the browser, and it does not follow the visitor.

- **Without a visitor token**, or with one the server does not know, the answers are saved once per submission id. The same answers from a known visitor are also saved once. Other answers from the same browser (somebody else at the same computer, or a corrected address) are saved as a lead of their own, without the visitor (ADR-057).
- The visitor is thanked only after the server has saved the answers. When it has not, the form stays as filled in, with a message, and can be sent again. "Hide after conversion" also counts from that moment.
- Required fields and the format of email addresses are checked before anything is sent. In a multi-step pop-up each step is checked on Next, and the last step sends the answers of every step.
- The thank-you text is the form's own. Without one, and for the error messages, the SDK uses Turkish when the page's `<html lang>` is Turkish and English otherwise.
- A lead without a visitor counts as a lead. It cannot be part of "assisted" results, which follow a visitor across pop-ups.

## What the loader does

1. It validates the site key. A key that does not match `msk_` plus an 8-character prefix, an underscore, and at least 32 more characters is ignored. No request is made.
2. It reads a stored test-browser id for this origin and this site-key prefix, if one exists and matches the server’s format.
3. It sends `POST /api/engage/website/v1/resolve` with `Content-Type: application/json`, `X-Site-Key`, and `credentials: "omit"`. The body is `{}`, or `{ "browserId": "mbt_..." }` when a valid enrollment is stored. The browser sets `Origin`. The page cannot choose a different API host.
4. It keeps `installationId`, `environment`, `mode`, and `audience` in memory and stops. `audience: "none"` is a successful stop.

A second `init`, and a second copy of the script tag, do not send another request or load the runtime twice.

## Commands

These two commands start the SDK. The consent banner has its own section below. A command the SDK does not know is ignored.

| Command | What it does |
| --- | --- |
| `Messign('init', { siteKey })` | Validates the key and starts resolve. A caller-supplied audience or organization id is ignored. |
| `Messign('enroll', { browserId })` | Stores a valid test enrollment for the next resolve. It does not create an id and it does not call the API. |

The external script already calls `init` from `data-site-key`. Call `enroll` from the browser console after the script has loaded, then reload the page. That path still needs no inline script.

If a page must enroll before the loader runs, it can define the queue first. This is optional, and like the pop-up and consent banner snippets it uses inline JavaScript:

```html
<script>
  window.Messign = window.Messign || function () {
    (Messign.q = Messign.q || []).push(arguments);
  };
  Messign('enroll', { browserId: 'mbt_...' });
</script>
<script
  async
  src="https://www.messign.com/sdk/v1/loader.js"
  data-site-key="msk_..."
></script>
```

The loader leaves an existing `Messign` function in place and appends its own `init`. The runtime runs the queued calls in order, so an `enroll` before `init` is included in that resolve. An `enroll` after resolve has started is stored for the following one.

## Consent banner

`Messign('consentBanner', options)` shows the consent bar and the preferences center for the installation's published policy. Nothing is shown when no policy is published. The page has to ask for it: the loader and `init` never do. A call before `init` is ignored. A second call never adds a second bar; with a `locale` it changes the language of the bar that is there, for a site that switches language without reloading the page. When the policy was refused for now (429, a server error) or not reached, the bar asks again after about 2, 15 and 60 seconds.

This snippet shows the bar in Turkish. The queue comes first, so the order of `init` and `consentBanner` does not depend on when the loader arrives. It replaces the plain install snippet, and it uses inline JavaScript.

A tenant admin gets this line from **Website → Setup**, step 2, with the **Consent bar** choice. While new code is on screen, the choice adds the line to it. For a site that already has the code, the screen gives the one line to add after `init`. Neither creates a new site key. The screen offers the language only; the other options below are added by hand.

Once a policy is published, the bar shows to every visitor while the website is on, in test mode too.

```html
<script>
  window.Messign = window.Messign || function () {
    (Messign.q = Messign.q || []).push(arguments);
  };
  Messign('init', { siteKey: 'msk_...' });
  Messign('consentBanner', { locale: 'tr' });
</script>
<script async src="https://www.messign.com/sdk/v1/loader.js"></script>
```

Every option can be left out. A value that is not listed is ignored and the default is used.

| Option | Values | Default |
| --- | --- | --- |
| `locale` | `'en'`, `'tr'` | `'en'` |
| `placement` | `'bottom'`, `'bottom-left'`, `'bottom-right'`, `'top'` | `'bottom'` |
| `theme` | `'light'`, `'dark'` | `'light'` |
| `accent` | A hex color: `#rgb`, `#rrggbb`, or `#rrggbbaa` | `'#1d4ed8'` |
| `compact` | `true`, `false` | `false` |
| `persistentControl` | `true`, `false`. Keeps a small button on the page after a choice, so a visitor can change it. | `true` |

`locale` sets the language of the bar's own words: the buttons, the category names and purposes, the messages, and the names a screen reader announces. It also picks the policy text in that language when the tenant wrote one per language (below). It translates nothing, and it does not change what is sent or stored. The match is exact, so `'TR'` and `'tr-TR'` show English.

The bar does not follow `<html lang>`. A site that is marked as Turkish and does not pass `locale` keeps the English bar. A shop with pages in both languages can pass its own page language, for example `locale: document.documentElement.lang` where that is exactly `tr` or `en`.

### A policy text per language

In **Website → Consent policies**, "Write a Turkish and an English text" gives one box per language. Both are saved, published and hashed as one policy text with one version, each part under a line with only `[tr]` or `[en]` (ADR-036):

```
[tr]
Seçiminizi bu tarayıcıda saklarız.

[en]
We keep your choice in this browser.
```

The bar and the preferences center show the part in the language of the bar, or the other part when that one is missing. A text without these lines is shown in every language, as before. The bar shows the first 300 characters; the preferences center shows all of it. Publishing a new version asks every visitor to choose again.

The bar's words are in `sdk/src/bannerCopy.ts`. The Turkish text was reviewed by a native speaker on 2026-12-24.

## Test-browser enrollment

The usual way is the link that **Website → Setup → Test browsers** creates: `https://<the site>/#messign_test_browser=mbt_...`. Open it once in the browser you want to test with. The runtime stores the id for that site and removes it from the address. The id is after the `#`, so it is not sent to the shop's server. Any browser that opens the link becomes a test browser, until an admin removes it on the same screen.

From then on that browser sends the id with resolve and, in an `X-Test-Browser` header, with the pop-up, form and push-subscribe calls.

The SDK never generates a browser id. A tenant admin can also create one on the API:

`POST /api/engage/website/installations/:installationId/enrollments`

The body is `{}` or `{ "label": "..." }`. The response includes `browserId` once. It looks like `mbt_` plus 43 base64url characters, which is 32 random bytes. A shorter value is rejected and is not stored.

The installation has to be in test mode, active, and inside its verification window before resolve can return `audience: "test"`. The SDK only sends the id. The server decides the audience.

## Development build

From the repository root:

```bash
npm run build:dev --workspace=sdk
```

This writes `client/public/sdk/v1-dev/`. The client dev server is `http://127.0.0.1:3000` (`client/vite.config.ts` uses port 3000). The development runtime calls `http://127.0.0.1:3001`, which is the local API. The production build deletes `v1-dev`, so those files are not published.

```html
<script
  async
  src="http://127.0.0.1:3000/sdk/v1-dev/loader.js"
  data-site-key="msk_..."
></script>
```

The installation’s registered origin must be exactly the page origin. `http://localhost:3000` and `http://127.0.0.1:3000` are not the same origin. The API process needs `ENGAGE_WEBSITE_ENVIRONMENT=development` for a development installation.

Set `localStorage.messign_debug = '1'` to print status logs. Logs include the site-key prefix, never the full site key.

## Cache

A successful resolve can be reused for 30 seconds. A 403 can be reused for 5 seconds. A 401 is not cached. The cache is keyed by the page origin, the site-key prefix, and SDK major version. It is not proof that a later campaign may run. A stored test enrollment skips the cache and is sent on the next resolve. If `localStorage` is blocked, the SDK still calls resolve.

## Request limits

Every website has its own request limits, so another shop's traffic does not use them up (ADR-058). A refused request gets status 429 with `{ "code": "rate_limited" }` and a `Retry-After` header in seconds. The script shows nothing and needs nothing from the shop: it does not try again while the server asks it to wait more than 5 seconds, keeps refused events (up to 100) and sends them when the wait is over. `{ "code": "quota_exceeded" }` means the website's numbers for the day are used up; the page then sends no more events. A form that was refused asks the visitor to try again.

