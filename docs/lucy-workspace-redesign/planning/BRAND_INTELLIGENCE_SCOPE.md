# Brand intelligence scope

**Sprint:** 00D
**Status:** Product scope. Automated learning is not implemented by this sprint.

## Brand Hub

Brand Hub is the independent place to review brand identity, logos, color systems, typography, tone of voice, guidelines, product catalog context, content preferences, and approved creative examples.

Existing platform brand profiles already store logo, tone keywords, color palette, voice examples, and style-guide notes. Tenants cannot open the platform shop page today. That gap remains.

## Information classes

| Class | Meaning | Lucy treatment |
|---|---|---|
| User-provided brand facts | Entered by an authorized user | Confirmed after save |
| Approved brand guidelines | Explicitly confirmed guidelines | Usable as brand truth |
| Website-derived suggestions | Inferred from a site | Suggestion only, labeled as inferred |
| Product catalog information | Product facts from the tenant catalog | Confirmed only when sourced from the catalog record |
| User preferences | Working preferences | Preference, not brand law |
| Creative feedback | User reaction to a draft | Feedback, reviewable |
| Historical campaign information | Past campaign records | History, not a new guideline |
| Performance-derived recommendations | Suggestions from results | Recommendation, not a confirmed brand fact |

Lucy must distinguish confirmed brand information from inferred suggestions.

## User control

Users can review, correct, and remove relevant brand information. Removing a fact stops Lucy from treating it as confirmed. Learning from feedback requires user control. This sprint does not implement automated learning.

## Isolation and sharing

Organization brand context stays tenant-isolated. Creative and engagement workflows read the same approved brand context. They do not keep a private conflicting copy as the source of truth. Email Studio project brand fields may seed a draft, and the Brand Hub remains the organization record.

## Capabilities

BRAND-001, BRAND-002, BRAND-003.
