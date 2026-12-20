# Dependency map

**Sprint:** 00B
**Evidence:** E1.

## Page dependencies

```mermaid
flowchart TD
  Login --> Shell
  Shell --> MarketingEntry
  MarketingEntry --> LucyHub
  MarketingEntry --> EngageHub
  MarketingEntry --> EmailStudio
  LucyHub --> LucyStudio
  LucyHub --> ContentDetail
  LucyHub --> EngageTabs
  LucyStudio --> ContentAPI
  LucyStudio --> EmailStudio
  LucyStudio --> ReelAPI
  ContentDetail --> InstagramPublish
  ContentDetail --> UnlayerOrStudio
  EngageHub --> Profiles
  EngageHub --> Journeys
  EngageHub --> Campaigns
  EngageHub --> Segments
  EngageHub --> Templates
  EngageHub --> Website
  EngageHub --> Settings
  Campaigns --> Templates
  Campaigns --> Segments
  Campaigns --> SendGate
  Journeys --> Templates
  Journeys --> SendGate
  Settings --> ChannelAccounts
  Website --> SiteKeySDK
```

## Critical dependencies

| Feature | Depends on | If removed or hidden |
|---|---|---|
| Lucy Studio draft | `/api/marketing/lucy-studio`, marketing content DAL, product truth | Offer creation from Lucy stops |
| Email from Lucy | Engage DB, Redis, Email Studio worker, storage | Email drafts fail; Studio route reports the missing dependency |
| Engage campaign send | Templates, segments, channel account, send gate, worker tick | Campaigns cannot send |
| Journey execution | Approved version, enrollments, templates, send gate | Journeys stay definitions |
| Instagram publish | Saved connection or platform token, `SEND_MODE=live` | Publish stays mock or blocked |
| Reel MP4 | `ENGAGE_REELS_ENABLED`, Fal key, storage | Cover and storyboard can still exist |
| Website push | Installation, consent, VAPID keys, pg-boss | Push campaigns cannot deliver |
| Tenant login | Auth, organization product, engage role | Tenant cannot use Company-OS APIs by design |
| Platform Lucy page | Marketing API on the `messign` organization | Engage tabs additionally need `/api/engage/me` |

## Cross-surface coupling

- `/marketing` hosts both the offer hub and engage management.
- Email Studio is the one marketing child route tenants can open.
- Content shop selection is browser-local and changes prompts without changing the JWT organization.
- Public website and authenticated app share the SPA bundle and deploy, and they do not share navigation.

## Redesign implication

Hiding a panel is safe only if its API, data, and deep links remain reachable from Lucy or a management surface. Campaign send, journey activation, credential storage, and unsubscribe must keep their current authorization even if the screen moves.
