## Kaya Security Layer (v1.2) — /sec

Added December 2026 by KayaPC. Installed into this app by the owner from **/sec/** (backups of every changed file go to `data/backups/pre-sec-*`). Newer versions re-apply themselves automatically.

### Sign-in
- **Google / Facebook / Apple** sign-in (OAuth 2.0 + OpenID Connect, PKCE, state, nonce, browser binding cookie, server-side ID-token verification with the provider's public keys).
- Provider keys are entered by the Super Admin in **/sec → Sign-in providers** and stored encrypted (AES-256-GCM, key in `data/sec.key`).
- Return addresses: `https://<domain>/sec/oauth/google.php`, `/facebook.php`, `/apple.php`. Meta data-deletion callback: `/sec/api.php?a=fb_delete`.

### Accounts and activation codes
- A new person who signs in with Google sees an **activation** form (business name + code).
- A valid code creates **their own business + their own demo business** (separate data, `k_tenant` role, no access to other businesses).
- Codes: Super Admin → **/sec → Activation codes** (1 day … forever, uses, demo on/off). Only a SHA-256 hash of each code is stored.
- **Customer accounts** list: extend, make permanent, stop (stops the whole team), enable.
- Customers add their own **Admin / Cashier** staff in **/sec → My team**.

### Roles
| id | name | scope |
|---|---|---|
| `owner` | Super Admin | everything, all businesses |
| `k_admin` | Admin | everything in the business except roles and full backup; cannot edit/demote the Super Admin |
| `k_cashier` | Cashier | sell, returns, customers, stock view, cash view; 5 % discount |
| `k_tenant` | Business owner | everything inside their own business(es) only |

### Protection
- Two-step verification (TOTP, Google/Microsoft Authenticator) + 10 one-time backup codes; codes cannot be replayed.
- Device list with remote sign-out; login rate limits; all events in the audit log.
- **Anti-copy guard**: AI crawlers, scrapers, headless browsers and HTTP libraries are refused by the web server and by the API; per-device API throttle (900/min); code files cannot be opened directly as pages; `robots.txt`, `ai.txt`, `llms.txt` and `noai` headers forbid crawling, copying and AI training.
- Security headers: HSTS, frame-ancestors, object-src none, base-uri, COOP, X-Content-Type-Options.
- Public pages: `/privacy.html`, `/terms.html`, `/delete-account.html` (Kurdish + English).

Source: GitHub `kakbawar93-cmd/Kayaaio`, branch `aio-security`, deployed into `/sec`.
