# Sprint 00B.1 visual evidence

Tenant-facing screenshots from an isolated local engage stack.

| Item | Value |
|---|---|
| Environment | Loopback throwaway database `messign_tenant_audit`, API `127.0.0.1:3201`, client `127.0.0.1:3200` |
| Surface | `PRODUCT_SURFACE=engage`, `VITE_PRODUCT_SURFACE=engage` |
| Send mode during browsing | `SEND_MODE=off` |
| Fixture | Established `engageE2eSeed` tenant plus one local employee user |
| Accounts | Tenant admin and tenant employee. Credentials are not stored here. |
| Data | Synthetic e2e customers (`sim-…@example.com`). No production customer data. |

Login screenshots in this folder are the clean forms (`tenant-login-clean-*.png`). A development auto-login failure can later show a credential hint on the login page. Those banner screenshots were not kept.

Findings: [../../audit/TENANT_EXPERIENCE_AUDIT.md](../../audit/TENANT_EXPERIENCE_AUDIT.md).

Sprint 00B platform-user screenshots remain in [../sprint-00b/](../sprint-00b/).
