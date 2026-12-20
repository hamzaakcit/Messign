# Capability priority matrix

**Sprint:** 00D
**Status:** Planning reconciliation. Founder-approved capabilities stay in scope. OD-028 requires strategic priority, technical dependency, implementation sequence, and release eligibility to stay separate.

Sprint 00C used one priority field and placed several missing approved capabilities in P3 because they were not required for the first workspace shell. That sequencing note is preserved as history. It is not the strategic priority.

## Fields

| Field | Meaning |
|---|---|
| Strategic | Product importance in the approved vision. P0 safety, P1 core product, P2 advanced, P3 supporting or outside this redesign |
| Technical | Dependency priority. T0 blocks safe release, T1 blocks a core journey, T2 blocks intelligence, T3 can proceed independently |
| Sequence | S0 foundation, S1 Lucy core, S2 existing integration, S3 creative and engagement expansion, S4 intelligence, SX preserve or out of this project |
| Release | Earliest honest eligibility: foundation, core, integration, expansion, intelligence, commercial, blocked, preserve, out-of-scope |

A capability can be strategically P1 and still release later. Missing implementation does not lower strategic priority.

## Strategic changes from 00C

| ID | 00C | 00D strategic | Why |
|---|---|---|---|
| CREATE-002 | P3 | P1 | Approved image editing |
| CREATE-004 | P3 | P1 | Approved video editing |
| ENGAGE-002 | P3 | P1 | Approved SMS campaigns |
| ENGAGE-005 | P3 | P1 | Approved website pop-ups |
| MANAGE-006 | P3 | P1 | Approved unified inbox |
| MANAGE-007 | P3 | P1 | Approved direct messages |
| MANAGE-008 | P3 | P1 | Approved comment management |
| MANAGE-011 | P3 | P2 | Facebook is approved social scope, after Instagram safeguards |
| AUTOMATE-004 | P3 | P2 | Automated replies need inbox and permissions |
| UNDERSTAND-003 | P3 | P2 | Approved revenue attribution |
| UNDERSTAND-004 | P3 | P1 | Approved social analytics |
| UNDERSTAND-006 | P3 | P2 | Approved growth opportunities |
| PLATFORM-005 | P3 | P1 | Billing is a commercial launch requirement |

Unchanged strategic P3: LUCY-004 Dora isolation, PLATFORM-006 public website, PLATFORM-007 frozen Company-OS. Those are outside the Lucy redesign, not low-value Engage features.

## Four-field matrix

| ID | Strategic | Technical | Sequence | Release | Conflict |
|---|---|---|---|---|---|
| FOUNDATION-001 | P0 | T0 | S0 | foundation | None |
| FOUNDATION-002 | P0 | T0 | S0 | foundation | None |
| FOUNDATION-003 | P0 | T0 | S0 | foundation | None |
| FOUNDATION-004 | P0 | T0 | S0 | foundation | Live send unverified |
| FOUNDATION-005 | P0 | T0 | S0 | foundation | None |
| FOUNDATION-006 | P0 | T0 | S0 | foundation | Provider keys not inspected |
| FOUNDATION-007 | P0 | T0 | S0 | foundation | Dev blocker, not a user feature |
| FOUNDATION-008 | P0 | T0 | S0 | foundation | Proposed |
| FOUNDATION-009 | P0 | T0 | S0 | foundation | Proposed |
| FOUNDATION-010 | P0 | T1 | S1 | core | Strategic P0, shell ships with Lucy core |
| LUCY-001 | P0 | T0 | S1 | core | Identity before one home |
| LUCY-002 | P1 | T1 | S2 | integration | Platform only today |
| LUCY-003 | P1 | T1 | S2 | integration | Composer, not full Lucy |
| LUCY-004 | P3 | T3 | SX | preserve | Keep isolated |
| LUCY-005 | P0 | T0 | S0 | foundation | Missing |
| LUCY-006 | P1 | T1 | S1 | core | Needs persistence |
| LUCY-007 | P1 | T1 | S1 | core | Needs shell and recovery |
| LUCY-008 | P1 | T1 | S1 | core | Voice unverified in one Lucy |
| LUCY-009 | P0 | T0 | S0 | foundation | No external tools yet |
| CREATE-001 | P1 | T1 | S2 | integration | Generation unverified |
| CREATE-002 | P1 | T1 | S3 | expansion | Strategic P1, editor missing |
| CREATE-003 | P1 | T1 | S2 | integration | Paid path unverified |
| CREATE-004 | P1 | T1 | S3 | expansion | Strategic P1, editor missing |
| CREATE-005 | P1 | T1 | S2 | blocked | Singleton and handoff block embedding |
| CREATE-006 | P1 | T1 | S2 | blocked | Tenant access and refactor |
| CREATE-007 | P1 | T1 | S2 | integration | Tenant hub missing |
| CREATE-008 | P1 | T1 | S2 | integration | Tenant hub missing |
| CREATE-009 | P1 | T1 | S2 | integration | No timeline editor |
| CREATE-010 | P1 | T1 | S2 | integration | Three copy stacks |
| CREATE-011 | P1 | T1 | S2 | core | Needs projects |
| CREATE-012 | P1 | T1 | S2 | integration | On main only; runtime unverified |
| ENGAGE-001 | P1 | T1 | S2 | blocked | No saved campaign draft; live SES unverified |
| ENGAGE-002 | P1 | T1 | S3 | expansion | Strategic P1, no live adapter |
| ENGAGE-003 | P1 | T1 | S2 | blocked | Live WhatsApp unverified |
| ENGAGE-004 | P1 | T0 | S2 | blocked | OD-023 controls not implemented |
| ENGAGE-005 | P1 | T1 | S3 | expansion | Strategic P1, no tenant product |
| ENGAGE-006 | P1 | T1 | S2 | integration | Executor not re-run in 00D |
| ENGAGE-007 | P0 | T0 | S0 | foundation | None |
| ENGAGE-008 | P0 | T0 | S0 | foundation | Switch can disagree with server mode |
| ENGAGE-009 | P0 | T0 | S0 | blocked | OD-026; preserve until retirement or gate |
| ENGAGE-010 | P1 | T1 | S2 | blocked | Schedule missing |
| ENGAGE-011 | P1 | T1 | S2 | integration | Live receipts unverified |
| MANAGE-001 | P1 | T1 | S2 | integration | None for current tenant UI |
| MANAGE-002 | P1 | T1 | S2 | blocked | Tenant library missing |
| MANAGE-003 | P1 | T1 | S2 | blocked | Tenant calendar missing |
| MANAGE-004 | P1 | T0 | S2 | blocked | OD-025 approval parity missing |
| MANAGE-005 | P1 | T1 | S2 | integration | Tenant social suite thin |
| MANAGE-006 | P1 | T1 | S3 | expansion | Strategic P1, product missing |
| MANAGE-007 | P1 | T1 | S3 | expansion | Depends on inbox and connections |
| MANAGE-008 | P1 | T1 | S3 | expansion | Depends on social connections |
| MANAGE-009 | P1 | T1 | S2 | integration | Employee UI mismatch |
| MANAGE-010 | P1 | T1 | S2 | integration | Fixture had no installation |
| MANAGE-011 | P2 | T2 | S3 | expansion | No adapter |
| MANAGE-012 | P1 | T1 | S2 | integration | Queue not exercised with a draft |
| AUTOMATE-001 | P1 | T1 | S2 | integration | Activate not clicked |
| AUTOMATE-002 | P1 | T1 | S2 | integration | Empty in fixture |
| AUTOMATE-003 | P1 | T1 | S2 | integration | Runtime unverified |
| AUTOMATE-004 | P2 | T2 | S4 | intelligence | Needs inbox and permissions |
| AUTOMATE-005 | P1 | T1 | S2 | integration | Human start remains |
| AUTOMATE-006 | P2 | T0 | S4 | blocked | Permissions and audit first |
| AUTOMATE-007 | P0 | T0 | S0 | foundation | Not clicked |
| AUTOMATE-008 | P1 | T1 | S1 | core | Partial job status only |
| UNDERSTAND-001 | P1 | T1 | S2 | integration | Prompt privacy remains |
| UNDERSTAND-002 | P1 | T1 | S2 | integration | Thin fixture data |
| UNDERSTAND-003 | P2 | T2 | S4 | intelligence | Commerce data missing |
| UNDERSTAND-004 | P1 | T1 | S3 | expansion | Unverified and not tenant-safe |
| UNDERSTAND-005 | P2 | T2 | S4 | intelligence | No tenant performance home |
| UNDERSTAND-006 | P2 | T2 | S4 | intelligence | Missing |
| UNDERSTAND-007 | P2 | T2 | S4 | intelligence | Not tenant Lucy today |
| UNDERSTAND-008 | P1 | T1 | S2 | integration | Empty website fixture |
| UNDERSTAND-009 | P2 | T2 | S4 | intelligence | Only with sufficient data |
| BRAND-001 | P1 | T1 | S2 | blocked | Tenant Brand Hub missing |
| BRAND-002 | P1 | T1 | S1 | core | Proposed memory |
| BRAND-003 | P1 | T1 | S2 | integration | Learning not implemented |
| PROJECT-001 | P1 | T1 | S1 | core | Missing |
| PROJECT-002 | P1 | T0 | S0 | foundation | Missing task identity |
| PROJECT-003 | P0 | T0 | S0 | foundation | Partial versions |
| SECURITY-001 | P0 | T0 | S0 | foundation | UI and API disagree |
| SECURITY-002 | P0 | T0 | S0 | foundation | Instagram gap |
| SECURITY-003 | P0 | T0 | S0 | foundation | Secrets stay write-only |
| SECURITY-004 | P0 | T0 | S0 | foundation | Proposed |
| SECURITY-005 | P0 | T0 | S0 | foundation | Not retested live |
| PLATFORM-001 | P0 | T0 | S0 | foundation | Dev hint remains |
| PLATFORM-002 | P1 | T1 | S2 | integration | Two settings pages |
| PLATFORM-003 | P1 | T3 | SX | preserve | Platform admin stays |
| PLATFORM-004 | P1 | T1 | S2 | integration | Live credentials not inspected |
| PLATFORM-005 | P1 | T2 | S3 | commercial | Strategic for launch, not preview |
| PLATFORM-006 | P3 | T3 | SX | out-of-scope | Public website stays separate |
| PLATFORM-007 | P3 | T3 | SX | preserve | Frozen modules stay |
| PLATFORM-008 | P2 | T2 | S1 | core | Approved onboarding, after Lucy home |
| PLATFORM-009 | P1 | T1 | S2 | commercial | Team UI missing |

## Counts

Strategic: P0 24, P1 55, P2 9, P3 3. Total 91.

## Conflicts

Strategic P1 with expansion or blocked release is intentional for image editing, video editing, inbox, SMS, pop-ups, Instagram publish, push, and tenant library. Those capabilities stay in the final product. They are not release-eligible until their dependencies and safeguards exist.

Billing is strategically required for commercial production and is not required for a technical preview.
