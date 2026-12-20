# Component embeddability matrix

**Sprint:** 00B.1
**Evidence:** E1 component interfaces, E3 tenant runtime for which hosts actually mount. No layout was implemented.
**Prior notes:** [EDITOR_AUDIT.md](./EDITOR_AUDIT.md), [ADAPTIVE_WORKSPACE_FEASIBILITY.md](./ADAPTIVE_WORKSPACE_FEASIBILITY.md)

Classification is about reuse inside a future Lucy workspace. It is not a recommendation to delete the current page.

| Component | Path | Interface | Embed class | Split view | Fullscreen | Inline preview | Tool panel |
|---|---|---|---|---|---|---|---|
| Email Studio page | `client/src/features/email-studio/EmailStudioPage.tsx` | Optional `socket`, `onExportHtmlToCampaign`, `exportLabel`. Uses Zustand store, React Query, auth store, marketing API | Embeddable through an adapter | Possible if the store is scoped | Already close to a full page | Canvas can preview HTML | Context drawer already exists |
| Email Studio route | `EmailStudioRoute.tsx` | Route, search params, navigate, socket connect | Requires moderate refactoring | Route assumptions | Current host | No | No |
| Email live canvas | `components/EmailLiveCanvas.tsx` | Reads the Email Studio store | Embeddable through an adapter | Yes, with store | Yes | Best inline candidate | Yes |
| Unlayer editor | `client/src/pages/marketing/components/UnlayerEditor.tsx` | `displayMode`, design/html, `onApply`, optional user, imperative `exportNow` / `loadDesign` | Requires moderate refactoring | Poor: iframe wants width | Yes | Weak | No |
| Journey editor | `client/src/engage/JourneyEditor.tsx` | `target`, `initialDefinition`, `onSaved`. React Query for templates and segments | Directly embeddable | Yes, already a panel | Yes | Form is the preview | Yes |
| Journey panel | `JourneysView.tsx` `JourneyPanel` | Journey id, new-version callback | Embeddable through an adapter | Yes | Yes | Results summary | Yes |
| Campaign wizard | `CampaignsView.tsx` `NewCampaignPanel` | `onSent`, optional `initialTemplateId` | Embeddable through an adapter | Yes | Yes | Audience check is the preview | Yes, with send warning |
| Campaign panel | `CampaignPanel` | id, `isAdmin` | Directly embeddable | Yes | Yes | Progress poll | Yes |
| Reel panel | `client/src/engage/ReelVideoPanel.tsx` | `contentId` plus job/publish callbacks | Embeddable through an adapter | Yes | Yes | Preview exists | Yes |
| Customers list | `CustomersPage.tsx` `CustomersSection` | `onOpen`, optional `onNew` | Directly embeddable | Yes | Yes | No | Yes |
| Customer detail | `CustomerDetailPage.tsx` | Customer id via panel host | Embeddable through an adapter | Yes, already a slide-over | Full screen on small viewports | Trail is the preview | Yes |
| Templates | `TemplatesView.tsx` | open/new/drafts callbacks | Directly embeddable | Yes | Yes | Sandboxed HTML preview in source | Yes |
| Segments | `SegmentsView.tsx` | open/new | Directly embeddable | Yes | Yes | Rule summary | Yes |
| Website analytics | `WebsiteAnalytics.tsx` | `installation` | Embeddable through an adapter | Possible | Yes | Charts | Yes |
| Settings | `SettingsView.tsx` | No props | Requires moderate refactoring | Cramped | Yes | No | Partial |
| Lucy message studio | `LucyMessagesView.tsx` | No props. Local state. Leave guard | Requires moderate refactoring | Yes | Yes | Draft tabs | Yes |
| Lucy Studio page | `LucyStudioPage.tsx` | Full page, router, marketing context, shop session | Requires major refactoring | Not as a page | Current host is platform-only | Draft preview after approve | Partial |
| Offer content detail | `ContentDetailPanel.tsx` | `contentId`, `onUpdated`, `refreshKey` | Requires moderate refactoring | Yes | Yes | Yes | Yes |
| Engage hub | `EngageHub.tsx` | Full page bento | Unsuitable as an inner widget | It is the shell | It is the shell | No | Contains the tool rail |
| Company-OS dashboard analytics | dashboard widgets | Company-OS APIs | Unsuitable for tenant Lucy | No | Current Company-OS page | No | No |

## Dependency notes

**Email Studio.** Depends on auth store, socket singleton, Zustand, and engage email APIs. `useEmailStudioStore` is a module singleton, so two embedded studios would share project, prompt, and pipeline state. `EmailStudioRoute` also calls marketing API for some handoff paths. Export handoff uses `sessionStorage` key `messign:email-studio-export` in `exportHandoff.ts`. Tenants can open the route. The page is closer to embeddable than the route. Unsaved prompt text lives in the store and is not a server draft until generate succeeds.

**Unlayer.** The component interface is clean: `displayMode`, `onApply`, and imperative export/load. It still needs the Unlayer project id, a wide iframe, and marketing builder hosting. Tenants never mount `/marketing/builder`. That is why this audit keeps it at moderate refactoring for workspace reuse, rather than directly embeddable. Save is parent-driven through `onApply`.

**Journey editor.** Already designed as a panel. Save creates a draft version. It does not approve or activate. It loads templates and segments itself. No router requirement beyond the API client.

**Campaign form.** Creates and starts a send. It is not a draft editor. Embedding it must keep the admin check and the send gate visible. Employee UI currently opens it even though the API returns 403.

**Reel preview.** Requires a content id and reel APIs. Platform Studio hosts it. Tenant hub on this checkout does not. Paid generation must stay behind an explicit action.

**Customers.** List and detail are already panel-based and were runtime-verified on the tenant hub. Detail is read-only trail data.

**Media.** Generated images and reel covers are shown inside content and reel panels. There is no standalone media library component for tenants. Image editing is missing, so there is no editor to embed.

**Analytics.** Engage journey results and website analytics exist as section components. Company-OS dashboard charts are the wrong data and the wrong auth for tenants.

## Responsive constraints

Unlayer and Email Studio both assume a large canvas. Tenant customer tables already clip at 390 and 320. A split view on a phone should become a stacked mode, which the current hub only partly does by wrapping tabs and stacking the right rail.

## Verdict

Journey, campaign, customer, template, and segment panels are the most reusable engage pieces. Email Studio can be adapted. Unlayer needs a host and width. Lucy Studio page and Engage hub are shells, not widgets. No component currently restores a Lucy conversation beside the editor.
