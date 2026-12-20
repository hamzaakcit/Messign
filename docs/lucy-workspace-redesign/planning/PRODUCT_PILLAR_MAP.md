# Product pillar map

**Sprint:** 00D
**Status:** Planning map. Each capability has one primary pillar. Supporting pillars are listed only where a capability is used, not owned.

## Pillars

| Pillar | Name | Owns |
|---|---|---|
| 01 | Lucy Workspace | Conversation, composer, homepage, adaptive shell, clarification, voice, task continuity |
| 02 | Creative Intelligence | Generation, editing, social creative, copy, versions of creative work |
| 03 | Customer Engagement | Channels, campaigns, consent, delivery, campaign schedule |
| 04 | Social Intelligence | Social connections, calendar, publishing, inbox, comments, social analytics |
| 05 | Customer Intelligence | Profiles, segments, consent history, customer insight |
| 06 | Automation | Journeys, triggers, automation, monitoring, autonomy |
| 07 | Business Intelligence | Campaign, business, revenue, growth, recommendations, prediction |
| 08 | Brand Intelligence | Brand facts, memory, review, and learning control |
| 09 | Workspace Management | Projects, library, accounts, roles, settings, team, billing, platform boundaries |

## Primary ownership

| Pillar | Capability IDs |
|---|---|
| 01 Lucy Workspace | LUCY-001, LUCY-002, LUCY-003, LUCY-005, LUCY-006, LUCY-007, LUCY-008, LUCY-009, FOUNDATION-010, PROJECT-002, AUTOMATE-008 |
| 02 Creative Intelligence | CREATE-001, CREATE-002, CREATE-003, CREATE-004, CREATE-005, CREATE-006, CREATE-007, CREATE-008, CREATE-009, CREATE-010, CREATE-011, CREATE-012, PROJECT-003 |
| 03 Customer Engagement | ENGAGE-001, ENGAGE-002, ENGAGE-003, ENGAGE-004, ENGAGE-005, ENGAGE-006, ENGAGE-007, ENGAGE-008, ENGAGE-009, ENGAGE-010, ENGAGE-011, FOUNDATION-004 |
| 04 Social Intelligence | MANAGE-003, MANAGE-004, MANAGE-005, MANAGE-006, MANAGE-007, MANAGE-008, MANAGE-011, UNDERSTAND-004 |
| 05 Customer Intelligence | MANAGE-001, AUTOMATE-002, UNDERSTAND-001 |
| 06 Automation | AUTOMATE-001, AUTOMATE-003, AUTOMATE-004, AUTOMATE-005, AUTOMATE-006, AUTOMATE-007, MANAGE-012 |
| 07 Business Intelligence | UNDERSTAND-002, UNDERSTAND-003, UNDERSTAND-005, UNDERSTAND-006, UNDERSTAND-007, UNDERSTAND-008, UNDERSTAND-009 |
| 08 Brand Intelligence | BRAND-001, BRAND-002, BRAND-003 |
| 09 Workspace Management | FOUNDATION-001, FOUNDATION-002, FOUNDATION-003, FOUNDATION-005, FOUNDATION-006, FOUNDATION-007, FOUNDATION-008, FOUNDATION-009, PROJECT-001, MANAGE-002, MANAGE-009, MANAGE-010, SECURITY-001, SECURITY-002, SECURITY-003, SECURITY-004, SECURITY-005, PLATFORM-001, PLATFORM-002, PLATFORM-003, PLATFORM-004, PLATFORM-005, PLATFORM-006, PLATFORM-007, PLATFORM-008, PLATFORM-009, LUCY-004 |

## Coverage check

91 capability IDs are mapped once. Pillar counts: 01 = 11, 02 = 13, 03 = 12, 04 = 8, 05 = 3, 06 = 7, 07 = 7, 08 = 3, 09 = 27. Total 91.

MANAGE-009 templates is owned by Workspace Management because templates are reusable operational records. Engagement uses them.

FOUNDATION-004 send gate is owned by Customer Engagement because it decides whether a customer message may leave. Security still requires it.

LUCY-004 Dora is owned by Workspace Management as a preserved isolated system, not as a second Lucy identity.
