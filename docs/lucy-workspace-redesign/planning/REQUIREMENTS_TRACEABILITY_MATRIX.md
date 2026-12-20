# Requirements traceability matrix

**Sprint:** 00E
**Status:** Traceability for the accepted 91-capability baseline. Every capability has a future verification mechanism.

Owner decision references: founder capability groups in [OWNER_DECISIONS.md](../OWNER_DECISIONS.md), plus OD-020 through OD-028 where the capability is directly constrained.

| Capability | Owner decision | Requirement | Journey | Mode | Technical dependency | Sprint | Release | Acceptance | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| FOUNDATION-001 | Founder tenant isolation / ADR-017 | Tenant isolation | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-001 | Future test plus evidence; current E3 tenant 403 on marketing and Dora; status verified |
| FOUNDATION-002 | Founder vision | Authentication | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-002 | Future test plus evidence; current E3 tenant login; status verified |
| FOUNDATION-003 | Founder vision | Surface routing | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-003 | Future test plus evidence; current E3 tenant landing; status verified |
| FOUNDATION-004 | Founder vision | Send gate | Cross-journey | Campaign Workspace | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-004 | Future test plus evidence; current E1; fixture trail E3; no live send; status implemented-unverified |
| FOUNDATION-005 | Founder vision | Audit history | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-005 | Future test plus evidence; current E3 customer trail; status verified |
| FOUNDATION-006 | Founder vision | AI budget | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-006 | Future test plus evidence; current E1; 402 path in source; status implemented-unverified |
| FOUNDATION-007 | Founder vision | Dev seed reproducibility | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-007 | Future test plus evidence; current E1; 00B runtime failure; status partial |
| FOUNDATION-008 | Founder vision | Durable recovery | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-008 | Future test plus evidence; current E1 gap; status proposed |
| FOUNDATION-009 | Founder vision | Workspace isolation | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for FOUNDATION-009 | Future test plus evidence; current E1 singleton store; status proposed |
| FOUNDATION-010 | Founder vision | Adaptive workspace shell | Cross-journey | Conversation | T1 / S1 | 08-09 | core | Contract acceptance for FOUNDATION-010 | Future test plus evidence; current E1 feasibility; status proposed |
| LUCY-001 | OD-022 | One Lucy identity | Cross-journey | Conversation | T0 / S1 | 07-08 | core | Contract acceptance for LUCY-001 | Future test plus evidence; current E1, E3; status partial |
| LUCY-002 | Founder vision | Platform Lucy Studio | Cross-journey | Conversation | T1 / S2 | 07-08 | integration | Contract acceptance for LUCY-002 | Future test plus evidence; current E3 empty composer; no generation; status implemented-unverified |
| LUCY-003 | Founder vision | Tenant message composer | Cross-journey | Conversation | T1 / S2 | 07-08 | integration | Contract acceptance for LUCY-003 | Future test plus evidence; current E3 empty admin tab; employee 403; status verified |
| LUCY-004 | Founder vision | Dora marketing agent | Cross-journey | Operational Management | T3 / SX | 07-08 | preserve | Contract acceptance for LUCY-004 | Future test plus evidence; current E1; status partial |
| LUCY-005 | Founder vision | Persistent conversations | Cross-journey | Conversation | T0 / S0 | 07-08 | foundation | Contract acceptance for LUCY-005 | Future test plus evidence; current E1; status missing |
| LUCY-006 | Founder vision | Intelligent composer | Cross-journey | Conversation | T1 / S1 | 07-08 | core | Contract acceptance for LUCY-006 | Future test plus evidence; current E1; status proposed |
| LUCY-007 | Founder vision | Lucy homepage | Cross-journey | Conversation | T1 / S1 | 07-08 | core | Contract acceptance for LUCY-007 | Future test plus evidence; current E3; status proposed |
| LUCY-008 | Founder vision | Clarification and dictation | Cross-journey | Conversation | T1 / S1 | 07-08 | core | Contract acceptance for LUCY-008 | Future test plus evidence; current E1; empty UI E3; status implemented-unverified |
| LUCY-009 | Founder vision | Lucy tool orchestration | Cross-journey | Conversation | T0 / S0 | 07-08 | foundation | Contract acceptance for LUCY-009 | Future test plus evidence; current E1; status proposed |
| CREATE-001 | Founder vision | Image generation | J2 | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | integration | Contract acceptance for CREATE-001 | Future test plus evidence; current E1; not invoked; status implemented-unverified |
| CREATE-002 | Founder vision | Image editing | J2 | Content Editor / Creative Canvas / Video | T1 / S3 | 10 | expansion | Contract acceptance for CREATE-002 | Future test plus evidence; current E1; status missing |
| CREATE-003 | Founder vision | Reel generation | J3 | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | integration | Contract acceptance for CREATE-003 | Future test plus evidence; current E1; flag `ENGAGE_REELS_ENABLED`; status implemented-unverified |
| CREATE-004 | Founder vision | Video editing | J3 | Content Editor / Creative Canvas / Video | T1 / S3 | 10 | expansion | Contract acceptance for CREATE-004 | Future test plus evidence; current E1; status missing |
| CREATE-005 | OD-024 | AI Email Studio | J4 | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | blocked | Contract acceptance for CREATE-005 | Future test plus evidence; current E3 empty studio and project list; status verified |
| CREATE-006 | Founder vision | Unlayer editing | Cross-journey | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | blocked | Contract acceptance for CREATE-006 | Future test plus evidence; current E3 platform builder; tenant route shows hub; status partial |
| CREATE-007 | Founder vision | Instagram posts | J1 | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | integration | Contract acceptance for CREATE-007 | Future test plus evidence; current E1; empty hub E3; status implemented-unverified |
| CREATE-008 | Founder vision | Instagram Stories | Cross-journey | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | integration | Contract acceptance for CREATE-008 | Future test plus evidence; current E1; status implemented-unverified |
| CREATE-009 | Founder vision | Instagram Reels | J3 | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | integration | Contract acceptance for CREATE-009 | Future test plus evidence; current E1; status partial |
| CREATE-010 | Founder vision | Marketing copy | Cross-journey | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | integration | Contract acceptance for CREATE-010 | Future test plus evidence; current E1; status implemented-unverified |
| CREATE-011 | Founder vision | Multichannel production | J5 | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | core | Contract acceptance for CREATE-011 | Future test plus evidence; current E1; status partial |
| CREATE-012 | OD-020 | Saved reel library | Cross-journey | Content Editor / Creative Canvas / Video | T1 / S2 | 10 | integration | Contract acceptance for CREATE-012 | Future test plus evidence; current E1 Git only; not opened; status implemented-unverified |
| ENGAGE-001 | Founder vision | Email campaigns | J4 | Campaign Workspace | T1 / S2 | 11 | blocked | Contract acceptance for ENGAGE-001 | Future test plus evidence; current E3 empty tab; send not clicked; status partial |
| ENGAGE-002 | Founder vision | SMS campaigns | Cross-journey | Campaign Workspace | T1 / S3 | 11 | expansion | Contract acceptance for ENGAGE-002 | Future test plus evidence; current E1; status partial |
| ENGAGE-003 | Founder vision | WhatsApp campaigns | Cross-journey | Campaign Workspace | T1 / S2 | 11 | blocked | Contract acceptance for ENGAGE-003 | Future test plus evidence; current E1; live provider not called; status implemented-unverified |
| ENGAGE-004 | OD-023 | Web push | Cross-journey | Campaign Workspace | T0 / S2 | 11 | blocked | Contract acceptance for ENGAGE-004 | Future test plus evidence; current E1; empty tenant website E3; status implemented-unverified |
| ENGAGE-005 | Founder vision | Pop-ups | Cross-journey | Campaign Workspace | T1 / S3 | 11 | expansion | Contract acceptance for ENGAGE-005 | Future test plus evidence; current E1; tenant builder URL shows hub; status partial |
| ENGAGE-006 | Founder vision | Transactional messages | Cross-journey | Campaign Workspace | T1 / S2 | 11 | integration | Contract acceptance for ENGAGE-006 | Future test plus evidence; current E1; fixture messages E3 from seed, not from this UI session; status partial |
| ENGAGE-007 | Founder vision | Consent and unsubscribe | Cross-journey | Campaign Workspace | T0 / S0 | 11 | foundation | Contract acceptance for ENGAGE-007 | Future test plus evidence; current E3 customer consent history; status verified |
| ENGAGE-008 | Founder vision | Sending settings | Cross-journey | Campaign Workspace | T0 / S0 | 11 | foundation | Contract acceptance for ENGAGE-008 | Future test plus evidence; current E3 settings screen; status verified |
| ENGAGE-009 | OD-026 | Legacy marketing email send | Cross-journey | Campaign Workspace | T0 / S0 | 11 | blocked | Contract acceptance for ENGAGE-009 | Future test plus evidence; current E1; status partial |
| MANAGE-001 | Founder vision | Customers | Cross-journey | Operational Management | T1 / S2 | 11 | integration | Contract acceptance for MANAGE-001 | Future test plus evidence; current E3 list, search, trail; status verified |
| MANAGE-002 | Founder vision | Content library | Cross-journey | Operational Management | T1 / S2 | 11 | blocked | Contract acceptance for MANAGE-002 | Future test plus evidence; current E3 platform empty hub; absent for tenants; status partial |
| MANAGE-003 | Founder vision | Content calendar | J9 | Operational Management | T1 / S2 | 11 | blocked | Contract acceptance for MANAGE-003 | Future test plus evidence; current E3 platform screen; tenant URL shows hub; status partial |
| MANAGE-004 | OD-025 | Instagram publishing | Cross-journey | Operational Management | T0 / S2 | 11 | blocked | Contract acceptance for MANAGE-004 | Future test plus evidence; current E1; not invoked; status implemented-unverified |
| MANAGE-005 | Founder vision | Social connections | Cross-journey | Operational Management | T1 / S2 | 11 | integration | Contract acceptance for MANAGE-005 | Future test plus evidence; current E1; shop screen E3 platform; status partial |
| MANAGE-006 | Founder vision | Unified inbox | J10 | Operational Management | T1 / S3 | 11 | expansion | Contract acceptance for MANAGE-006 | Future test plus evidence; current E1; status missing |
| MANAGE-007 | Founder vision | Direct messages | Cross-journey | Operational Management | T1 / S3 | 11 | expansion | Contract acceptance for MANAGE-007 | Future test plus evidence; current E1; status missing |
| MANAGE-008 | Founder vision | Comment management | Cross-journey | Operational Management | T1 / S3 | 11 | expansion | Contract acceptance for MANAGE-008 | Future test plus evidence; current E1; status missing |
| MANAGE-009 | Founder vision | Templates | Cross-journey | Operational Management | T1 / S2 | 11 | integration | Contract acceptance for MANAGE-009 | Future test plus evidence; current E3 two fixture templates; status verified |
| MANAGE-010 | Founder vision | Website installations | Cross-journey | Operational Management | T1 / S2 | 11 | integration | Contract acceptance for MANAGE-010 | Future test plus evidence; current E3 empty installations; status partial |
| MANAGE-011 | Founder vision | Facebook publishing | Cross-journey | Operational Management | T2 / S3 | 11 | expansion | Contract acceptance for MANAGE-011 | Future test plus evidence; current E1; status missing |
| MANAGE-012 | Founder vision | Copy-draft approval | Cross-journey | Automation Builder | T1 / S2 | 11 | integration | Contract acceptance for MANAGE-012 | Future test plus evidence; current E3 empty queue; status implemented-unverified |
| AUTOMATE-001 | Founder vision | Journeys | J6 | Automation Builder | T1 / S2 | 11 | integration | Contract acceptance for AUTOMATE-001 | Future test plus evidence; current E3 fixture journey opened; status verified |
| AUTOMATE-002 | Founder vision | Segments | J7 | Operational Management | T1 / S2 | 11 | integration | Contract acceptance for AUTOMATE-002 | Future test plus evidence; current E3 empty state; status partial |
| AUTOMATE-003 | Founder vision | Behavioral triggers | Cross-journey | Automation Builder | T1 / S2 | 11 | integration | Contract acceptance for AUTOMATE-003 | Future test plus evidence; current E1; status implemented-unverified |
| AUTOMATE-004 | Founder vision | Automated replies | Cross-journey | Automation Builder | T2 / S4 | 11 | intelligence | Contract acceptance for AUTOMATE-004 | Future test plus evidence; current E1; status missing |
| AUTOMATE-005 | Founder vision | Campaign automation | Cross-journey | Automation Builder | T1 / S2 | 11 | integration | Contract acceptance for AUTOMATE-005 | Future test plus evidence; current E1; status partial |
| AUTOMATE-006 | Founder vision | Controlled autonomy | Cross-journey | Automation Builder | T0 / S4 | 11 | blocked | Contract acceptance for AUTOMATE-006 | Future test plus evidence; current E1; status partial |
| AUTOMATE-007 | Founder vision | Journey approval | J8 | Automation Builder | T0 / S0 | 11 | foundation | Contract acceptance for AUTOMATE-007 | Future test plus evidence; current E1; buttons seen, not clicked; status implemented-unverified |
| UNDERSTAND-001 | Founder vision | Customer intelligence | Cross-journey | Operational Management | T1 / S2 | 12 | integration | Contract acceptance for UNDERSTAND-001 | Future test plus evidence; current E3 trail; status verified |
| UNDERSTAND-002 | Founder vision | Campaign analytics | J11 | Intelligence Workspace | T1 / S2 | 12 | integration | Contract acceptance for UNDERSTAND-002 | Future test plus evidence; current E1; fixture said not enough data; status partial |
| UNDERSTAND-003 | Founder vision | Revenue attribution | Cross-journey | Intelligence Workspace | T2 / S4 | 12 | intelligence | Contract acceptance for UNDERSTAND-003 | Future test plus evidence; current E1; status missing |
| UNDERSTAND-004 | Founder vision | Social analytics | Cross-journey | Operational Management | T1 / S3 | 12 | expansion | Contract acceptance for UNDERSTAND-004 | Future test plus evidence; current E1; not verified; status partial |
| UNDERSTAND-005 | Founder vision | Engage performance | Cross-journey | Intelligence Workspace | T2 / S4 | 12 | intelligence | Contract acceptance for UNDERSTAND-005 | Future test plus evidence; current E3 empty Company-OS widgets; status partial |
| UNDERSTAND-006 | Founder vision | Growth opportunities | J12 | Intelligence Workspace | T2 / S4 | 12 | intelligence | Contract acceptance for UNDERSTAND-006 | Future test plus evidence; current E1; status missing |
| UNDERSTAND-007 | Founder vision | Proactive recommendations | Cross-journey | Intelligence Workspace | T2 / S4 | 12 | intelligence | Contract acceptance for UNDERSTAND-007 | Future test plus evidence; current E3 briefing toast in 00B; status partial |
| UNDERSTAND-008 | Founder vision | Website analytics | Cross-journey | Intelligence Workspace | T1 / S2 | 12 | integration | Contract acceptance for UNDERSTAND-008 | Future test plus evidence; current E3 empty website tab; status partial |
| BRAND-001 | Founder vision | Brand and product truth | J17 | Operational Management | T1 / S2 | 12 | blocked | Contract acceptance for BRAND-001 | Future test plus evidence; current E3 platform shop; tenant shop URL shows hub; status partial |
| BRAND-002 | Founder vision | Lucy brand memory | Cross-journey | Operational Management | T1 / S1 | 12 | core | Contract acceptance for BRAND-002 | Future test plus evidence; current E1; status proposed |
| PROJECT-001 | Founder vision | Lucy projects | J13 | Operational Management | T1 / S1 | 09 | core | Contract acceptance for PROJECT-001 | Future test plus evidence; current E1; status missing |
| PROJECT-002 | Founder vision | Parallel tasks | J14 | Conversation | T0 / S0 | 09 | foundation | Contract acceptance for PROJECT-002 | Future test plus evidence; current E1; status missing |
| PROJECT-003 | Founder vision | Artifact versions | Cross-journey | Content Editor / Creative Canvas / Video | T0 / S0 | 09 | foundation | Contract acceptance for PROJECT-003 | Future test plus evidence; current E1; status partial |
| SECURITY-001 | Founder vision | Roles | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for SECURITY-001 | Future test plus evidence; current E3 employee 403 on writes; UI still shows editors; status partial |
| SECURITY-002 | Founder vision | Approvals | J18 | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for SECURITY-002 | Future test plus evidence; current E1; status partial |
| SECURITY-003 | Founder vision | Connected accounts | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for SECURITY-003 | Future test plus evidence; current E1; settings screen E3; status implemented-unverified |
| SECURITY-004 | Founder vision | Lucy permissions | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for SECURITY-004 | Future test plus evidence; current E1; status proposed |
| SECURITY-005 | Founder vision | Prompt privacy | Cross-journey | Operational Management | T0 / S0 | 08-09 | foundation | Contract acceptance for SECURITY-005 | Future test plus evidence; current E1; no model call; status implemented-unverified |
| PLATFORM-001 | Founder vision | Login | Cross-journey | Operational Management | T0 / S0 | 11-12 | foundation | Contract acceptance for PLATFORM-001 | Future test plus evidence; current E3; status verified |
| PLATFORM-002 | Founder vision | Settings | Cross-journey | Operational Management | T1 / S2 | 11-12 | integration | Contract acceptance for PLATFORM-002 | Future test plus evidence; current E3 both screens; status partial |
| PLATFORM-003 | Founder vision | Admin | Cross-journey | Operational Management | T3 / SX | 11-12 | preserve | Contract acceptance for PLATFORM-003 | Future test plus evidence; current E3 tenant `/admin` redirects to `/marketing`; status partial |
| PLATFORM-004 | Founder vision | Connections | J15 | Operational Management | T1 / S2 | 11-12 | integration | Contract acceptance for PLATFORM-004 | Future test plus evidence; current E1; mock account in fixture API; status implemented-unverified |
| PLATFORM-005 | Founder vision | Billing | Cross-journey | Operational Management | T2 / S3 | 11-12 | commercial | Contract acceptance for PLATFORM-005 | Future test plus evidence; current E1; status missing |
| PLATFORM-006 | Founder vision | Public website | Cross-journey | Operational Management | T3 / SX | 11-12 | out-of-scope | Contract acceptance for PLATFORM-006 | Future test plus evidence; current E3 00B homepage; status verified |
| PLATFORM-007 | Founder vision | Company-OS modules | Cross-journey | Operational Management | T3 / SX | 11-12 | preserve | Contract acceptance for PLATFORM-007 | Future test plus evidence; current E3 00B dashboard; status verified |
| PLATFORM-008 | Founder vision | Guided onboarding | J16 | Operational Management | T2 / S1 | 11-12 | core | Contract acceptance for PLATFORM-008 | Future test plus evidence; current E3 platform overlay in 00B; absent on tenant fixture; status partial |
| ENGAGE-010 | Founder vision | Campaign scheduling | Cross-journey | Campaign Workspace | T1 / S2 | 11 | blocked | Contract acceptance for ENGAGE-010 | Future test plus evidence; current E1 from 00C channel matrix; status missing |
| ENGAGE-011 | Founder vision | Delivery tracking | Cross-journey | Campaign Workspace | T1 / S2 | 11 | integration | Contract acceptance for ENGAGE-011 | Future test plus evidence; current E3 fixture trail; live delivery unverified; status partial |
| AUTOMATE-008 | Founder vision | Automation monitoring | Cross-journey | Conversation | T1 / S1 | 11 | core | Contract acceptance for AUTOMATE-008 | Future test plus evidence; current E1; status partial |
| UNDERSTAND-009 | Founder vision | Predictive insights | Cross-journey | Intelligence Workspace | T2 / S4 | 12 | intelligence | Contract acceptance for UNDERSTAND-009 | Future test plus evidence; current E1; status missing |
| BRAND-003 | Founder vision | Brand review and learning control | Cross-journey | Operational Management | T1 / S2 | 12 | integration | Contract acceptance for BRAND-003 | Future test plus evidence; current E1; status partial |
| PLATFORM-009 | Founder vision | Team management | Cross-journey | Operational Management | T1 / S2 | 11-12 | commercial | Contract acceptance for PLATFORM-009 | Future test plus evidence; current E1 limited search of engage routes; status missing |

## Coverage

- Capabilities traced: 91
- Missing from contracts: none
- Missing from priority matrix: none
- Missing from pillar map: none
- Journeys represented: 18, in [CORE_USER_JOURNEYS.md](./CORE_USER_JOURNEYS.md).
- Personas represented: 9, in [PRODUCT_PERSONAS.md](./PRODUCT_PERSONAS.md).

## Orphans, conflicts, and missing acceptance

- No capability lacks a contract acceptance pointer.
- No capability lacks a pillar, priority row, or release eligibility.
- Conflict retained, not removed: strategic P1 with later or blocked release for CREATE-002, CREATE-004, MANAGE-006, ENGAGE-002, ENGAGE-005, MANAGE-004, ENGAGE-004, and PLATFORM-005.
- PLATFORM-006 and PLATFORM-007 are traced as out-of-scope or preserve-only.
- LUCY-004 is traced as preserve and isolated.
- Journey column uses Cross-journey where a capability supports many journeys rather than one.

## Verification mechanism

Each capability is verified later by its contract acceptance criterion, the quality strategy, and the visual evidence standard where a screen is involved. Current evidence levels are not upgraded by this matrix.
