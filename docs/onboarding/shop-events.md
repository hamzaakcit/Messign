# Part 9: cart and order events from the shop

The cart reminder starts from an event the shop sends and stops when an order arrives. CSV files cannot start a journey: imported orders are history.
Without this part, email campaigns and the unsubscribe link still work; cart reminders do not.

## 1. The key (Messign operator)

In a terminal in the `server/` folder, with `ENGAGE_DATABASE_URL` set (see section C of `onboarding-checklist.md`):

```bash
npm run engage:api-key -- create --org <org uuid> --name "Shop backend"
```

The key is printed **once**; it cannot be shown again. Hand it to the shop through a password manager, never by email or chat, and clear the terminal.
It may send customers and events (`ingest`). Only add `--scope ingest --scope journeys:trigger` if the shop's server also starts journeys itself.

```bash
npm run engage:api-key -- list --org <org uuid>
```

The list shows name, prefix, scopes, dates and whether a key is revoked, never the key.

```bash
npm run engage:api-key -- revoke --org <org uuid> --id <key uuid>
```

A revoked key is refused from its next request on, and there is no way back. **To change a key:** create a new one, let the shop put it in, check in the
list that the new one has a "last used" date, then revoke the old one. If a key was seen by someone who should not have it, revoke it first.

A tenant admin cannot create a key. There is no Settings screen for this.

## 2. The calls (the shop's developer, from the shop's server)

The key belongs on the shop's server, never in a web page. All calls go to `https://<api host>/api/engage/v1`, with the header `x-api-key`.

| Call | Use |
|---|---|
| `GET /api/engage/key/me` | Check that the key works |
| `POST /api/engage/v1/profiles:upsert` | Create or update one customer, with consents |
| `POST /api/engage/v1/events:track` | Up to 500 events in one call |
| `GET /api/engage/v1/openapi.json` | The full description of every field |

```json
{ "events": [ {
  "client_event_id": "cart-10045-1",
  "external_id": "C-0001",
  "name": "cart_updated",
  "occurred_at": "2026-12-25T21:59:46+03:00",
  "properties": {
    "cart_id": "10045",
    "items": [ { "product_id": "P-1", "name": "Keten nevresim", "quantity": 1, "price": 899.90 } ],
    "total": 899.90, "currency": "TRY", "cart_url": "https://www.example-shop.com/sepet"
  }
} ] }
```

- `external_id` is the same customer id as in the CSV files.
- `name` for the cart journey: `cart_updated` starts it, `order_completed` ends it. Send both, or a buyer still gets the reminder.
- Required inside `properties`: `cart_id` (text) and `items` (a list, up to 200) for `cart_updated`; `order_id` (text) for `order_completed`. Without them the call still answers 200, but the event is counted under `rejected` with the reason: **read the answer, not only the status code**.
- `client_event_id` must be the same when the same event is sent again. The answer then counts it under `duplicates` and nothing happens twice, so a failed call can always be repeated.
- An unknown field next to `name` or `external_id` refuses the whole call with 400 and a list of what is wrong. Inside `properties` other fields are allowed.

## 3. The check (both)

1. Send one `cart_updated` for a staff customer on the sandbox allow-list who has email consent. The answer says `accepted: 1`.
2. Send the same event again. The answer says `duplicates: 1`.
3. The customer's page shows the journey. The first reminder comes after **one hour** and cannot be hurried; plan the check around it.
4. Send `order_completed` for a second staff customer within the hour. That customer gets no reminder.
