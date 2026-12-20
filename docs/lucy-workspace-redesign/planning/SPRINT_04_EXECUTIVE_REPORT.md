# Sprint 04 executive report

**Date:** 2026-12-20
**Status:** READY FOR OWNER REVIEW
**Roadmap title:** Information Architecture & Navigation
**Checkout:** `feat/email-studio-persist-send` @ `5b911167`

## Discrepancy

The request called this sprint “Lucy Workspace Information Architecture.” The approved roadmap and contract call it “Information Architecture & Navigation.” The work follows the approved title and contract. The roadmap was not renamed.

## Recommendation

Use Model A as the research structure: Lucy Home plus Projects, Library, Engagement, Social, and Insights, with Brand Hub, Connections, and Settings secondary. Keep every current tenant record reachable inside Engagement. Model B, which keeps today’s tab strip and puts projects only inside Lucy, matches current habits and has no durable place for resume, library, or review.

This is a proposal. It is not a founder-approved sidebar and not a visual design.

## Current product

Tenants land on Customers. Admin tabs add Lucy Studio, Website, and Settings. Email Studio is a separate route. Calendar, builder, shop, and platform Lucy Studio URLs show the tenant hub. Employee UI still shows some writes the API refuses. Details: [SPRINT_04_NAVIGATION_AUDIT.md](./SPRINT_04_NAVIGATION_AUDIT.md).

## Traceability

Six roles map to the nine earlier personas. Nine priority journeys map onto the 18 target journeys. Destinations map to capability IDs. Missing products stay labeled future or proposed. See [SPRINT_04_INFORMATION_ARCHITECTURE.md](./SPRINT_04_INFORMATION_ARCHITECTURE.md).

## Decisions

Accepting this sprint accepts an IA proposal for later design. It does not approve a sidebar, remove routes, or start Sprint 05.

## Change declaration

Created: `planning/SPRINT_04_NAVIGATION_AUDIT.md`, `planning/SPRINT_04_INFORMATION_ARCHITECTURE.md`, `planning/SPRINT_04_EXECUTIVE_REPORT.md`.

Updated status documents listed in `PROGRESS.md`.

Inspected source: `MarketingEntry.tsx`, `engageWorkspace.tsx`, `MarketingLayout.tsx`, and the existing route inventory. No new browser capture.

Unchanged: application code, schemas, routes, public website, branch, commit. No commit, push, deploy, send, publish, or paid generation. Sprint 05 has not started.
