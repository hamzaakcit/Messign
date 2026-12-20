# Product release slicing

**Sprint:** 00C layers, reconciled by Sprint 00D
**Status:** Historical 00C slicing. The current proposed release architecture is [RELEASE_ARCHITECTURE.md](./RELEASE_ARCHITECTURE.md). These layers do not replace the Sprint 00–14 roadmap. OD-028 keeps missing approved capabilities in the final product even when their release is later.

## Layers

### Layer 1 — Safe workspace foundation

Tenant-safe access, persistence, task identity, artifact ownership, authorization, approval boundaries, send-mode decisions, editor isolation.

Maps to: Sprint 00D–00F decisions, then the foundation parts of Sprint 08 and Sprint 09.

Must exist before dependent frontend release: FOUNDATION-001, LUCY-005, PROJECT-003, FOUNDATION-009, SECURITY-004.

### Layer 2 — Lucy core experience

Homepage, composer, conversations, contextual interaction, adaptive shell.

Maps to: Sprint 07 and Sprint 08, after Layer 1 contracts exist.

A homepage that cannot recover a conversation is not releasable.

### Layer 3 — Existing capability integration

Integrate verified or source-confirmed existing functions: customers, templates, journeys, Email Studio, brand, library, calendar, campaigns, WhatsApp, Instagram, reels.

Maps to: Sprint 10, Sprint 11, and the integration parts of Sprint 12.

Blocked items stay blocked: Instagram publish until approval is consistent; push until send-mode decision; reel library until baseline includes `main`.

### Layer 4 — Expanded creative and engagement

Image editing, video editing, inbox, live SMS, and pop-ups are strategically P1 and remain in the final product. Their implementation sequence is later because the capabilities are missing or lack adapters. Facebook is a P2 candidate. Billing is a commercial-readiness requirement.

Maps to: later parts of Sprint 10 and Sprint 11. Later sequence does not remove them from scope.

### Layer 5 — Advanced intelligence and autonomy

Proactive recommendations, advanced personalization, controlled autonomous execution.

Maps to: Sprint 12 and Sprint 13, after SECURITY-004 and audit.

## Roadmap map

| Roadmap | Layer |
|---|---|
| Sprint 00C | This inventory |
| Sprint 00D | Final scope, using this registry |
| Sprint 00E–00F | IA and design, still not implementation |
| Sprint 07 | Layer 2 shell and home, after Layer 1 |
| Sprint 08 | Layer 1 persistence and Layer 2 composer |
| Sprint 09 | Layer 1 isolation and Layer 2 adaptive workspace |
| Sprint 10 | Layer 3 editors, Layer 4 missing editors |
| Sprint 11 | Layer 3 engagement, Layer 4 missing channels |
| Sprint 12 | Layer 3 brand and projects, Layer 5 intelligence |
| Sprint 13 | Layer 5 autonomy |
| Sprint 14 | Release hardening |

## Release rule

A frontend feature cannot be released before its technical prerequisite. Layer numbers are delivery order, not a replacement for the sprint list.
