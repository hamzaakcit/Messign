# UX audit

**Sprint:** 00B
**Evidence:** E3 for the screens listed below. Screenshots were captured from the local app and reviewed.

Evidence directory: [../evidence/sprint-00b/](../evidence/sprint-00b/)

## Runtime conditions

- Local client `http://127.0.0.1:3000` and API `http://127.0.0.1:3001`
- Signed in as the local audit admin
- Organization product `workspace`
- Empty marketing content
- No paid generation, send, or publish

Engage campaign, journey, customer, and settings screens were not visually verified. The audit organization is not an engage tenant, and `/api/engage/me` returned 403.

## Captured screens

| File | Viewport | Observation |
|---|---|---|
| `public-home-1440.png` | 1440×900 | Public marketing homepage. Out of scope for redesign, captured only as the public boundary. |
| `login-1440.png`, `login-390.png` | 1440 and 390 | Dark login with Dora and Lucy paper-plane mascots. |
| `dashboard-1440.png`, `dashboard-390.png` | 1440 and 390 | Authenticated homepage is the Company-OS dashboard, dense and mostly empty. |
| `lucy-hub-1440.png` | 1440×900 | Offer hub: shop selector, More, Ask Lucy, “No offers for Messign.” |
| `lucy-hub-1280.png` | 1280×800 | Same hub. Icon rail is clipped at the bottom. |
| `lucy-hub-768.png` | 768×1024 | Hub remains sparse. |
| `lucy-hub-390.png` | 390×844 | Hub usable. Bottom bar shows Company-OS Home, Dora, Chat, Search, Menu. |
| `lucy-hub-320.png` | 320 wide | Ask Lucy wraps below the shop selector. |
| `lucy-studio-empty-1440.png`, `lucy-studio-composer-1440.png` | 1440×900 | “Create with Lucy”, channel chips, empty brief panel, composer. |
| `email-studio-1440.png` | 1440×900 | Dark Email Studio empty state. |
| `builder-1440.png` | 1440×900 | Empty email design list and a Dora tip. |
| `calendar-1440.png` | 1440×900 | December 2026 month grid, nothing approved. |
| `shop-1440.png` | 1440×900 | Shop settings for Messign, Lilyana, and Kitapyurdu fixtures. |
| `settings-1440.png` | 1440×900 | Theme and sidebar only. Page says it is a placeholder. |
| `nav-1440.png` | 1440×900 | Collapsed icon rail without labels. |
| `onboarding-overlay-*.png`, `briefing-toast-*.png` | mixed | First-load tour and briefing toast cover primary actions. |

## Evaluation

**Visual hierarchy.** The Lucy hub has one clear action, Ask Lucy, and almost no other content. The dashboard has the opposite problem: many equal-weight widgets.

**Typography and spacing.** Marketing screens use a light shop-window theme. Dashboard, settings, and Email Studio use the dark Company-OS theme. The two authenticated areas do not feel like one product.

**Information density.** Dashboard density is high. Lucy hub density is very low. Neither matches an intelligent workspace home.

**Navigation.** The collapsed rail hides labels. Marketing subpages add a second tab bar. The hub itself hides Calendar, Builder, and Shop under More. Mobile bottom navigation still offers Company-OS Home, Dora, and Chat.

**Cognitive load.** First load can stack an onboarding tour and a briefing toast over the page. The toast covered Ask Lucy at 390 and 320.

**Consistency.** Search placeholder says “Search or ask Lucy” on marketing and “Search or ask Dora” on the dashboard. Login uses mascot illustration. Public site uses a separate light system.

**Accessibility.** Icon-only navigation depends on hover or memory. This audit did not run an axe pass. Contrast of the light hub was not measured.

**Responsive behavior.** No horizontal overflow was observed at the captured widths. The 1280 rail clips. The 320 hub wraps the primary action.

**Loading and errors.** Empty states were visible. Email Studio rendered even though its project request returned 403. Browser console also showed 404s for reimbursement and approval counts.

**Persistence.** Empty library persisted across navigation because there was no content. Conversation persistence was not tested, because no Lucy turn was submitted.

**Discoverability.** Engage management is not discoverable for a workspace organization. That is consistent with the API refusal, and it means this runtime did not show the tenant product.

**Design system.** Authenticated UI uses `globals.css` app tokens, marketing hardcoded shop colors, Lucy purple tokens, and Email Studio dark panels. Public site tokens in `client/src/site/site.css` are a separate system. Reuse should take brand discipline, type, and accessibility habits, not the public hero layout.

## Public website reuse notes

Reusable later: Inter-based operational type, restrained motion, WCAG-minded text pairs, localization architecture as a future option. Not reusable as workspace layout: cinematic homepage, paper-plane login art, marketing navigation.

The public website was not modified.
