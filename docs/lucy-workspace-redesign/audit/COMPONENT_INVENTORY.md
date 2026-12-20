# Component inventory

**Sprint:** 00B
**Evidence:** E1. Counts are file counts on this checkout.

## Measured counts

| Area | Count | Method |
|---|---|---|
| `client/src/pages/**/*.tsx` | 176 | File count |
| `client/src/pages/marketing/**/*.tsx` | 50 | File count |
| `client/src/engage/**/*.tsx` | 27 | File count |
| `client/src/features/email-studio` files | 12 | File count |
| `client/src/site/**/*.tsx` | 29 | File count |
| `client/src/admin/**/*.tsx` | 52 | File count |
| Marketing page module LOC (`ts` + `tsx`) | 28,249 | `wc` |
| Engage client LOC | 7,674 | `wc` |
| Engage server LOC | 24,478 | `wc` |

These are inventory counts. They are not a quality score.

## Authenticated shell

| Component | Path | Role |
|---|---|---|
| `App` | `client/src/App.tsx` | Route root, dev auto-login |
| `AppShell` | `client/src/components/layout/AppShell.tsx` | Sidebar, mobile tabs, path-to-view |
| `MainContent` | `client/src/components/layout/MainContent.tsx` | View switch |
| `LeftSidebar` | layout | Company-OS and engage nav |
| `SurfaceGate` | `client/src/engage/SurfaceGate.tsx` | Narrows tenant sessions |
| `CommandSurface` | command palette | Includes Ask Lucy → offer studio |

## Lucy and marketing

| Component | Path | Role |
|---|---|---|
| `MarketingEntry` | `client/src/engage/MarketingEntry.tsx` | Chooses Lucy layout, engage hub, or email studio |
| `MarketingLayout` | `client/src/pages/marketing/MarketingLayout.tsx` | Nested marketing routes |
| `LucyMarketingPage` | `client/src/pages/marketing/LucyMarketingPage.tsx` | Offer hub |
| `LucyStudioPage` | `client/src/pages/marketing/LucyStudioPage.tsx` | Brief conversation |
| `LucyQuestionChoices` | marketing components | Structured answers |
| `LucyDictation` | marketing components | Voice input |
| `ContentDetailPanel` | marketing components | Offer and content editor slide-over |
| `UnlayerEditor` / `UnlayerEmailEditor` | marketing components | Visual email editor |
| `ContentCalendarTab` | marketing sections | Scheduling |
| `BuilderSection` | marketing sections | Email builder host |
| `ShopSettingsRoute` | marketing | Brand and product truth |
| `DoraRail` | marketing components | Unmounted chat rail |
| `WorkspaceTopBar` | marketing | Offers, Calendar, Builder, AI Email Studio, Shop, Ask Lucy |

## Engage

| Component | Path | Role |
|---|---|---|
| `EngageHub` | `client/src/engage/EngageHub.tsx` | Tenant home |
| `engageWorkspace` | `client/src/engage/engageWorkspace.tsx` | Tabs, panels, access |
| `CustomersPage` / `CustomerDetailPage` | engage | Profiles |
| `JourneysView` / `JourneyEditor` / `JourneyResults` | engage | Journeys |
| `CampaignsView` | engage | One-off campaigns |
| `SegmentsView` | engage | Segments |
| `TemplatesView` | engage | Templates |
| `LucyMessagesView` | engage | Admin copy studio |
| `WebsiteView` / `WebsitePush` / `WebsiteAnalytics` | engage | Website install, push, analytics |
| `SettingsView` | engage | Channel accounts, readiness, send switch |
| `CopyDraftsView` | engage | AI copy approval |
| `ReelVideoPanel` | engage | Reel generation and preview |
| `InstagramPublish` / `InstagramConnectionCard` | engage | Social publish and connection |
| `WhatsappSettingsCard` / `WhatsappTemplateForm` | engage | WhatsApp account and templates |
| `UnsubscribePage` | engage | Public opt-out |

## Email Studio

`EmailStudioRoute`, `EmailStudioPage`, `EmailLiveCanvas`, `useEmailStudioApi`, `useEmailStudioStore`.

## Reuse candidates for a later workspace

- Viewport and bento layout primitives
- Engage form primitives in `client/src/engage/ui.tsx`
- `ContentDetailPanel` and Instagram studio
- Email Studio canvas and job progress
- Unlayer editor wrapper
- Journey editor and campaign preview
- Settings cards for channel accounts
- Public-site tokens are a brand reference only. See [UX_AUDIT.md](./UX_AUDIT.md).

## Duplicates and orphans

- Two email creation systems: Unlayer builder and AI Email Studio.
- Two Lucy studios: marketing offer studio and engage message studio.
- `DoraRail` and older offer wizard files remain in the tree after the hub moved to the offer list.
- `docs/ux/marketing-inventory.md` describes an earlier navigation model and is not the current route source of truth.

A full unreachable-file walk was not repeated in this sprint. The November UX inventory recorded unreachable marketing files; those claims need re-verification in Sprint 00C before any deletion proposal.
