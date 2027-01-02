# Store connections: plan

Decided 2026-12-31 (D-20): there is no first customer yet, so Messign connects to every common platform, not to one shop's. Today orders, carts and customers arrive only when the shop's own developer sends them to our API (`/v1/profiles:upsert`, `/v1/events:track`) or as a file.

## What each platform offers

Read on 2026-12-31. Only what the platform's own documents say, unless marked.

| | How the shop lets us in | Orders | Customers and email permission | Carts left behind | Signed messages (webhooks) |
|---|---|---|---|---|---|
| **IdeaSoft** | OAuth 2, an admin agrees in the shop's panel. Token 24 h, renewal key 2 months and usable once | yes | `allowedToCampaigns` with the date it changed; also a separate mail list | `abandoned_carts` | order, member, mail list; HMAC-SHA256. No cart |
| **T-Soft** | OAuth 2, installed app; token 60 min | yes | `acceptsEmail` with date and IP address | `customer/carts` | order created and changed, customer, permission changed; HMAC-SHA256, tried again for about 5 h. No cart. 120 requests a minute |
| **ikas** | private app: the shop makes an ID and a secret | yes (GraphQL) | `subscriptionStatus` with the date it changed | fields on the order; not clear yet | yes, tried 3 times; signature and order topics not found |
| **Shopify** | custom app; access to customer data has to be turned on | yes (GraphQL) | state, opt-in level and the date it changed | `AbandonedCheckout`, and a message when a checkout starts or changes | HMAC |
| **WooCommerce** | key and secret from the shop's panel | yes | **no permission field** | **none** | order and customer; HMAC-SHA256. Switched off after 5 failed tries |
| **Ticimax** | a code made in the shop's panel (SOAP) | `SelectSiparis` by date | `SelectUyeler` with a mail permission; a date was not found | **none found** | **none found**, we have to ask regularly |

Sources: [IdeaSoft](https://ideasoft.dev/tr/admin-api/member) · [T-Soft](https://developer.tsoft.com.tr/api/musteriler) and its [webhooks](https://developer.tsoft.com.tr/uygulama-gelistirme/webhooks) · [ikas](https://ikas.dev/docs/api/admin-api/customers) (version 1; version 2 still to be read) · [Shopify](https://shopify.dev/docs/api/admin-graphql/latest/objects/CustomerEmailAddress) · [WooCommerce](https://woocommerce.github.io/woocommerce-rest-api-docs/) · [Ticimax](https://static.ticimax.com/dokumanlar/webservis.pdf) (an old document, v1.4; where the code is made is from a [guide by Paraşüt](https://www.parasut.com/kullanim-kilavuzu/e-ticaret-ticimax-entegrasyonu)).

Not known: what a shop has to pay its platform for this access. Paraşüt's guide names a yearly price for its own Ticimax connection.

## Design

1. **One inside, small outsides.** One connection job (first load, regular check, what changed, trying again, errors in plain words). Each platform is a small adapter that translates into our existing customers, permissions and events. No second way to write a customer.
2. **Ask regularly first, webhooks second.** Every platform can be asked; not every one can tell us. A webhook only makes it faster, and a lost one is found by the next check.
3. **Read only.** We ask for the smallest access. Messign never changes a shop's orders or customers.
4. **Keys are the shop's own**, encrypted per tenant like the sending accounts.
5. **Permission is never guessed.** A person gets the permission only when the platform says yes *and* gives a date. Without a date (Ticimax) or a field (WooCommerce) the person is loaded without permission, and the shop can add it with a file that carries date and source (LW-03). A withdrawal is always taken over at once. A "yes" from the shop never undoes an unsubscribe made with us.
6. **Carts where there is no cart API:** the shop's page tells our script (`cart_add`, `order_completed`). Today this starts a reminder by browser notification only (ADR-059). By email it needs a known customer, which is a decision of its own (D-19).
7. **Nothing is sent because of the first load.** Old orders and carts start no automatic message.

## Pieces

| WP | Piece | Size |
|---|---|---|
| SC-01 | The shared part: connection record **DB**, keys, first load and regular check, a made-up shop for tests, state and "try again" in Settings. The store's customer number takes over a person who came from a list or a pop-up with the same address (ADR-063) | L |
| SC-02 | IdeaSoft | M |
| SC-03 | T-Soft | M |
| SC-04 | ikas (read version 2 first) | M |
| SC-05 | Shopify | M |
| SC-06 | Ticimax | M |
| SC-07 | WooCommerce, with the cart through the page | M |
| SC-08 | "Connect your store" in Settings and in the first ten minutes: choose the platform, three steps with pictures | M |

**When:** after LW-14 (a shop can load a list and send itself an email), before LW-21, which needs "Connect your store". The order of the platforms changes the day a first shop signs: its platform comes first.

**Why this order:** IdeaSoft and T-Soft have everything we need, including carts and the date of the permission.

## Owner steps, when their piece starts

- A developer or partner account with IdeaSoft, T-Soft and Shopify, in Messign's name. Claude cannot open accounts.
- A test shop on each platform. Without one a connection is tested against a made-up shop only, and we say so.
