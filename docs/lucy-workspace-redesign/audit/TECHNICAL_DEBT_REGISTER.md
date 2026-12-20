# Technical debt register

**Sprint:** 00B
**Evidence:** E1. No refactor was performed.

| ID | Finding | User | Security | Data | Architecture | Redesign dependency | Complexity |
|---|---|---|---|---|---|---|---|
| TD-01 | Lucy conversation is not persisted | High | Low | High | High | Blocks Lucy home | High |
| TD-02 | Three Lucy backends | High | Medium | Medium | High | Blocks one composer | High |
| TD-03 | Marketing API bound to `messign` | High for tenants | High | High | High | Blocks tenant Lucy Studio | High |
| TD-04 | ADR-016 chat tab not present in current UI | Medium | Low | Low | Medium | IA work | Medium |
| TD-05 | `DoraRail` unmounted but still tested | Low | Low | Low | Medium | Cleanup later | Low |
| TD-06 | Unlayer and Email Studio both remain | Medium | Low | Medium | Medium | Editor strategy | Medium |
| TD-07 | Engage drafts are tab-local | High | Low | High | Medium | Persistence | Medium |
| TD-08 | Dora history writes without tenant context | Low for Lucy today | High | High | High | Any conversation reuse | Medium |
| TD-09 | Four job mechanisms | Low | Low | Medium | High | Parallel tasks | High |
| TD-10 | Web push outside `SEND_MODE` | Medium | High | Medium | Medium | ENGAGE safety | Medium |
| TD-11 | SMS adapter missing | High for SMS promise | Medium | Low | Medium | ENGAGE | High, externally blocked |
| TD-12 | No inbox, image editor, or video editor | High for vision | Low | Low | Medium | CREATE / MANAGE | High |
| TD-13 | Shop switcher is session storage | Medium | Medium | Medium | Medium | Brand intelligence | Medium |
| TD-14 | Authenticated UI tokens differ from public site | Medium | Low | Low | Low | Sprint 05 | Medium |
| TD-15 | Login uses paper-plane marketing visuals | Low | Low | Low | Low | Visual identity | Low |
| TD-16 | Stale architecture and maturity docs | Low | Medium if trusted | Low | High | All later sprints | Low |
| TD-17 | `xlsx`, Puppeteer, Zod advisories remain on the backlog | Low | Medium | Low | Low | Not a redesign blocker | Medium |
| TD-18 | Profile erasure API unfinished | Medium | High | High | Medium | Data lifecycle | Medium |
| TD-19 | Authenticated app is not localized | Medium | Low | Low | Low | Later product decision | High |
| TD-20 | Runtime DDL in `initNewTables` | Low | Medium | High | High | Persistence safety | Medium |

Priority for redesign: TD-01, TD-02, TD-03, TD-07, TD-10, TD-12.
