# Public site coverage inventory

Scope: the public website. Each row is one surface that the English site renders. The **English** column is the source and is
complete. **Turkish and Arabic** are translated on this branch and await native-language review; they are not released.
Spanish, French, German and Brazilian Portuguese are **not started**. A language is complete only when every row is complete and the
checklist in [README §7](./README.md) has passed. Nothing here is a claim that a translation exists or has been reviewed.

| Surface | Catalog (English source) | Covers | English | tr | ar | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|---|
| Navigation: header, mobile dialog, menus, skip link, language control | `messages/en/chrome.ts`, `localeUi.ts` | Menu labels and details, Login, Workspace, Explore Engage, Open and Close menu, the skip link, the mobile dialog name | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Footer | `chrome.ts` | Tagline, menu groups, closing links | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Homepage | `home.ts` | Hero, the seven workflow steps, principles, developers and controls sections, closing band | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Homepage approval preview | `approval.ts` | Three stages, facts, approval details, the decision outcome (blocked and not reached), stage announcements, previous, next, restart | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Engage page: hero and hero illustration | `engage.ts` (`hero`, `heroStage`) | Headline, lede, actions, the three example cards and caption | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Engage: profiles and consent story | `engage.ts` (`profiles`, `consent`) | Profile and consent tabs, example facts, consent ledger, sources | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Engage: segments and templates | `engage.ts` (`segments`, `templates`) | Copy and example labels. The template sample is code and is not translated. | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Engage: journey story | `engage.ts` (`journeys`) | Four steps with examples and behaviour lists | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Engage: approval and send decision | `engage.ts` (`approval`, `decisions`) | Timeline, three outcomes with reasons and trails, checks, hold note | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Engage: email and closing | `engage.ts` (`email`, `closing`) | Four-step flow, note, next steps | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Developers page: hero, API overview, errors | `developers.ts` (`hero`, `api`) | Operation names, purposes, response labels, notes, error descriptions. The JSON is code and is not translated. | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Developers: request explorer and clipboard feedback | `developers.ts` (`explorer`) | Operation buttons, request and endpoint labels, copy button, copy status (copied, failed, unavailable), response labels | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Developers: request path | `developers.ts` (`path`) | Four steps and caption | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Developers: tenants, integrations, documentation, closing | `developers.ts` (`tenant`, `integrations`, `docs`, `closing`) | Tenant steps and rules, key note, integrations, documentation statement, next steps | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Company | `company.ts` | Title, lede, two paragraphs, links | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Contact and access | `contact.ts` | Title, two cards. No contact form exists, so none is described. | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Messaging infrastructure | `infrastructure.ts` | Title, lede, three blocks | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Solutions (four pages) | `solutions.ts` | Titles, descriptions, leads, sections, related links | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Not found | `notFound.ts` | Title, lede, actions, sign-in note | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Unavailable language page | `localeUi.ts` (`unavailable`) | Title, lede, English link | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Metadata: titles and descriptions | `meta` in each file | Per page; written for each language, not translated from English | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Accessibility labels and live announcements | Labelled in each file (`aria`-type keys) | Region names, group names, status announcements, the skip link, the language control | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Error and empty states | `notFound.ts`, `developers.ts` (`api.errors`), `localeUi.ts` | Not-found, unavailable language, error descriptions, copy failures | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Example data and code labels | `developers.ts`, `engage.ts`, `approval.ts` | Example labels and captions. Code and JSON are not translated. | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |
| Language controls: selector and notice | `localeUi.ts` (`selector`, `notice`) | Visible only when a second locale is published | Complete | Translated, awaiting native review | Translated, awaiting native review | Not started | Not started | Not started | Not started |

## Not translated, in any language

- Request and response JSON, the placeholder host `https://api.example.com`, the placeholder key, and every route path.
- Product names and code identifiers listed in [the glossary](./glossary.md).
- User-generated content: none is shown on the public site.
- Legal text: none is published on the public site. Legal text for Türkiye is a separate owner and legal decision (architecture L-1, O-3).

## Checks that every locale must pass

See [README §7](./README.md). The automated checks are `missingKeys`, `extraKeys`, `emptyValues` and `placeholderMismatches`
in `client/src/site/i18n/catalogCheck.ts`, and the route tests in `client/src/__tests__/site/localizedRoutes.test.tsx`.
