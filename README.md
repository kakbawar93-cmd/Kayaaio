# Kaya POS & ERP 21 AIO — v21.3.0

All-in-one POS + ERP for 21+ business types, on one connected database.
Kurdish Sorani, Kurdish Badini, Arabic and English, with full RTL and LTR support. Built by KayaPC (kayapc.org).

---

## 1. Install on Hostinger (about 5 minutes)

1. **hPanel → Websites → your site → PHP configuration:** choose PHP **8.1 or newer**. Make sure `pdo_sqlite` is enabled (it is on by default). Use `pdo_mysql` if you want MySQL.
2. **File Manager:** upload the zip into `public_html` (or a subdomain folder such as `aio.kayapc.org`) and extract it.
3. Open the site. A **6-step setup wizard** runs once: setup key → business details → branding (logo, colour, receipt footer, live preview) → business types → owner account → review. The setup key protects a fresh install from strangers; its hash is in `api/index.php` (override with `'setup_key_hash'` in `config.php`, or `''` to disable).
4. That's it. The database is created automatically at `data/kaya.sqlite`. The `.htaccess` files block web access to it.

### Updating later (no "create the first admin" again)
- The setup screen appears **only while the users table is empty**. Updates never reset data. Migrations are idempotent (`CREATE … IF NOT EXISTS`).
- To update, upload the new files over the old ones, but **never upload a `data/` folder or a `config.php`**. Your database stays in `data/`.
- Safest option: move the database outside `public_html`. Copy `config.sample.php` to `config.php` and set `db_path` to `__DIR__ . '/../kaya-data/kaya.sqlite'`.

### MySQL instead of SQLite (optional, for very large data)
Create the database in hPanel. Copy `config.sample.php` to `config.php` and set:
```php
'db_driver' => 'mysql', 'db_host' => 'localhost', 'db_name' => 'u123_kaya', 'db_user' => 'u123_kaya', 'db_pass' => '…'
```

### Backups
- **Admin → Backup** downloads a full JSON backup and can restore it (owner only).
- Also turn on daily backups in hPanel, or copy `data/kaya.sqlite` with a cron job.

---

## 2. One-time / demo access (what you asked for)

**Admin → One-time access** (`#/admin/passes`)
- Create a code for a person, for **1h / 3h / 6h / 1 day / 3 days / 7 days**, or any number of minutes.
- **The timer starts on first use** (optional). You can also set the number of uses, the role and the company. The default is the **demo company**, so your real data is never touched.
- You get a code (`ABCDE-FGH23`), a link (`…/#/pass/ABCDE-FGH23`) and a **WhatsApp share** button.
- The visitor uses the system fully, according to the role you chose. A copper banner shows a live countdown. When the time ends, they see a "your access has ended — contact KayaPC" screen with your WhatsApp.
- **End now** kills the access immediately, enforced on the server on their next request. **+1h / +1d** extends it.
- Every pass login and action is recorded in the audit trail, under the visitor's label.
- Passes can never use the Owner role. Pass users cannot switch companies, change passwords or open user, role, pass or backup admin.

---

## 3. Architecture

```
index.html                 SPA shell (no build step — upload & run)
assets/js/core.js          state, API client, i18n, formatting, tables, forms, modals, Code128 barcodes, charts
assets/js/i18n.js          4 languages (Sorani · Badini · Arabic · English)
assets/js/main.js          auth, install, shell, navigation, router, command palette (Ctrl+K), pass timer
assets/js/pos.js           POS, payments, holds, tables/kitchen, shifts, receipts, offline queue
assets/js/docs.js          documents: lists, editor, A4 print, void, convert, return
assets/js/masters.js       master data, products, parties, stock, counts, labels, CRM, HR
assets/js/finance.js       cash/banks, FX desk, COA, journal, ledger, P&L, BS, TB, aging, integrity
assets/js/industry.js      21+ industry packages, jobs/repairs board, KDS, gold desk, PC builder, parts finder
assets/js/admin.js         passes, users, roles, sessions, audit, settings, companies, backup
api/index.php              JSON API — every permission enforced server-side
api/lib/core.php           DB (SQLite/MySQL via PDO), auth, sessions, RBAC, settings, records
api/lib/engine.php         posting engine (stock + cash + parties + double-entry ledger in ONE transaction)
api/lib/reports.php        TB, P&L, BS, stock, batches, aging, statements, sales analytics, integrity checks
api/lib/schema.php         migrations + chart of accounts + first-run seeding
sw.js                      service worker (offline app shell)
```

**Design rules followed:**
- **One engine.** Every industry uses the same stock, ledger and party engine. Nothing is stored in a separate database.
- **Every document posts in one DB transaction.** If anything fails (stock, credit limit, permission), nothing is saved.
- **Double-entry always balances.** The engine refuses unbalanced entries. Reports are calculated from the ledger, so they always reconcile.
- **Historical FX is preserved.** Every journal line stores its currency, foreign amount and rate. Foreign cash has positions with an average rate, and realized FX gains and losses are posted automatically.
- **Costing:** weighted average, specific cost for serial and IMEI items, FEFO batch allocation, landed costs (freight and customs) spread by value.
- **Offline:** POS sales get a `client_uuid` and are queued in the browser. On reconnect they sync, and the server ignores duplicates (unique index).
- **Security:** bcrypt passwords, hashed session tokens, login and pass-code rate limits, RBAC per action, cost and salary fields stripped on the server, audit log on every write, `.htaccess` hardening.

---

## 4. Acceptance criteria (spec Part M) — status

| # | Requirement | Status |
|---|---|---|
| 1 | Sale updates stock, customer balance, revenue, COGS, ledger | ✅ engine, tested |
| 2 | Purchase updates inventory + finance (+ landed cost) | ✅ |
| 3 | Payment updates customer balance + correct cashbox | ✅ |
| 4 | Transfer moves stock without double counting (batches and serials kept) | ✅ |
| 5 | Return reverses stock + financial effects | ✅ |
| 6 | Currency + historical rate kept on every transaction | ✅ |
| 7 | Permissions enforced on the server | ✅ cashier tests: price override, discount limit and report access denied |
| 8 | Offline sync without duplicates | ✅ `client_uuid` idempotency, tested |
| 9 | Reports reconcile with the GL | ✅ **Finance → Integrity check** (7 automatic checks) |
| 10 | Profit uses actual inventory cost | ✅ moving average / serial specific cost |
| 11 | Traceable audit for sensitive changes | ✅ |
| 12 | Backups restorable | ✅ JSON export/restore (run a restore test before go-live) |
| 13 | Each industry passes real workflow tests | ⚠️ core flows tested. Test each package with a real shop before you sell it |
| 14 | Sorani correct in UI, PDF, prints | ✅ Vazirmatn, RTL receipts and A4 |
| 15 | No disconnected modules | ✅ one engine |

---

## 5. Default roles
Owner (`*`) · Branch manager · Accountant · Cashier (10% discount limit) · Warehouse · Demo access.
Change them in **Admin → Roles** (permission matrix and max discount %).

## 6. Keyboard (POS)
`F2` search/scan · `F4` customer · `F8` hold · `F9` pay · `Enter` complete · `Ctrl+K` command palette everywhere.

## 7. Before you sell it — honest checklist
- Have a native speaker review the **Badini** text (`assets/js/i18n.js`, 2nd value of each line).
- Payment providers (Qi Card, FIB, ZainCash, FastPay, AsiaPay) are set up as **cashboxes / wallets** for reconciliation. Live API capture needs merchant credentials from each provider.
- WhatsApp sending uses `wa.me` links (free, no API). WhatsApp Business API automation needs a Meta business account.
- Have a local accountant confirm the tax rates (default is 0%, configurable) and the chart of accounts.
- Fonts (Vazirmatn, Plus Jakarta Sans) are self-hosted in `assets/fonts`, so the app makes no outside requests and works offline from the first visit.

## 8. Changelog
**21.3.0 — Kaya family design**
- **Same design system as Kaya Mobile (mobile.kayapc.org) and Kaya Exchange:** Zain font, KayaPC Red & Black identity, Lucide icons.
- **Sidebar:** ink sidebar with glow, icon tiles, grouped navigation, account card with an online dot, and a footer with Settings / Appearance / Logout.
- **Appearance:** 11 identities (KayaPC, Kaya Tech, Classic, Sapphire, Ocean, Emerald, Royal, Sahara, Violet, Midnight, Onyx), each with light and dark mode. The company brand colour still tints the theme.
- **Phones:** compact top bar with the screen title, a bottom tab bar with a raised POS button, and a slide-in menu.
- **Login:** dark tech-grid hero, glass card, icons inside fields, remember-username, Caps Lock warning, secure/online chips.
- **Dashboard:** hero header with today, month and profit figures plus quick actions; KPI cards with icon tiles (large IQD amounts no longer clip).

**21.2.1**
- **Setup wizard:** typing (numbers included) no longer jumps the cursor back to the first field. The live preview and password meter now update without redrawing the form.
- **Navigation:** click and typing handlers from one page no longer leak into the next (payroll, attendance and others).
- **Passwords:** 👁 show/hide button on the login and setup screens.
- **Audited** every page on a phone-sized screen: no field loses focus, and nothing overflows horizontally.

**21.2.0**
- **Setup:** 6-step wizard with setup-key lock, logo upload and live brand preview. A "Getting started" checklist now appears on the dashboard.
- **Customization:** brand colour applied everywhere; logo on the sidebar, login, receipts and A4 invoices; invoice terms; **custom fields** for products, customers, suppliers, employees, jobs and properties.
- **New modules:**
  - 🔔 notifications centre: low or expired stock, overdue installments, customers over their credit limit, late or ready jobs, leases ending, events, demo codes ending, a long-open shift, integrity problems
  - 📅 calendar: installments, rents, leases, events, jobs, deliveries, rentals, birthdays
  - 🎁 gift cards / store credit: sell, top up and print, redeem at the POS, overdraw blocked, restored on void, posted to account 2300
  - 🏷 fixed assets with monthly depreciation (accounts 1650 and 6850, safe to re-run)
- **POS:** scanning an unknown barcode lets you create the product on the spot, with its opening stock.
- **Fixes:**
  - The POS now opens on the main warehouse.
  - The app shell is never stale after an update (no-cache headers plus versioned service worker).
  - Sales analytics now has a by-customer view.

**21.1.1** — self-hosted fonts (no Google requests, fully offline), owner can **reset the demo company** (Admin → Companies) between client demos, exact IQD amount in the pay screen, gold items priced from the daily rate in the invoice editor, expired sessions cleaned on login, a revoked pass now shows the "access ended" screen.

### 21.9.0 — Shova 4.0 upgrades for every edition
- **Print Studio 2** (`kaya-print.js` + `kaya-doc.js`): data-bound documents with 14 themes (invoice, cash / credit invoice, official / government, delivery note, handover, proforma, quotation, payment voucher), letterhead pages, multi-page A4 / A5 / A3 / Letter, thermal 58 / 80 / 100 mm, USD total on every IQD document, reprint and batch print from the stored document.
- **Printer Center** (`#/printers`, `kaya-printers.js` + `kaya-agent.js`): the Windows **Kaya Print Agent** (`kaya-print-agent.zip`) for silent PDF and ESC/POS printing (cut + cash drawer), printers per computer, automatic printer per document type, batch printing, print history and reprint. The agent works for every *.kayapc.org site.
- **Live dollar rate** (`kaya-fx.js` + `api/kaya-fx.php`): Kurdistan market rate for $100 in the top bar, one-tap or automatic update, "≈ $" next to dinar amounts, and a guard against dollar rates typed per $100 or with a digit too many or too few.
- **QA fixes from Shova 4.0**: drawn icons for symbols some fonts lack (⎙ ⤓ ✎ ✕ ☰ …) with names for screen readers, minus signs kept on the left in right-to-left screens, wide tables scroll instead of cutting columns, toasts above the phone bottom bar.
- Shova keeps its own copies of these modules; the AIO ones stay idle there.

### 21.8.1 — shared polish and Print Studio for every edition
Moved here from Kaya Barg so AIO and every edition built from it (Shova, Barg, Gold, Pharmacy …) get them:
- **Arabic / English for Kurdish-only labels** in the Kaya Pro, print and pay screens (`assets/js/kaya-fix.js` + `kaya-i18n-data.js`, about 880 phrases). In English "،" becomes ",". Editions add words with `window.kayaFix.add()` and hide routes they do not use with `window.kayaFix.hide()`.
- **Icons never show as blank boxes or "?"**: emoji / symbol fallback fonts; icon-only buttons get a name and tooltip.
- **Login**: Enter signs in; the "Offline" pill checks the server and shows "Online".
- **Print Studio** (`assets/js/kaya-print.js`, menu Settings → Print & receipt design, `#/printset`): header / footer, logo, colours, contacts, social links, QR, terms, signatures, live preview before printing, A4 / A5 / 80 mm / 58 mm. Saved in the `print_studio` setting. Editions with their own print studio keep theirs; editions can set defaults with `window.kayaPrintDefaults`.

### 21.8.0 — Kaya Pro: every upgrade from the Shova, Kaya Gold and Kaya Plus apps, now in AIO
- **Simple / advanced mode** (switch in the top bar; the owner can lock staff to simple) with an easy home page and a phone bottom bar.
- **Executive dashboard**, **debts & installments centre**, **finance centre**, **full audit trail** (who / when / what changed, with filters), **notification centre**.
- **Customer & supplier centres**, customer health, **price tiers** (retail · wholesale · master · company/project) and **negotiated per-customer prices** — enforced on the server too.
- **Orders & reserved stock**, price lists, **supplier dues**, **purchase forecast**, **materials per job site**, **installed units & service**, **masters & commission**, **team & roles**.
- **Telegram daily backup** (full data + day summary), **product builders** (pipes/fittings by size) and the USD-rate chip.
- New business type **Heating & plumbing** (kW / radiator calculator, master and company prices, warranties, installation jobs) and the full **goldsmith desk** (sell, exchange, old-gold buying, stock by karat, gold weight accounts, workshop, receipts, reports).
- Kaya Plus: FIB / FastPay / ZainCash / QiCard payment links, debt reminders, customer statement links.
- Safety: SQLite writes lock up-front (BEGIN IMMEDIATE), the same sale can never be posted twice even when two retries arrive together, a document can only be voided once, a safety copy is taken before any restore, statements carry account and original currency.

### 21.7.0
- Business type chooser: after login the owner picks one business, several, or Kaya AIO (all); menus, POS categories ("My business"), product fields, POS and dashboard styles adapt. Demo visitors choose their own view per device without changing the shared demo. Change any time from the dashboard, user menu or Settings → Industries.
- Industry hubs redesigned: hero with products and 30-day sales for the business, icon tool grid, translated entity names.
- Fixed: reports (P&L, balance sheet, trial balance, sales) were being written into the sidebar logout button because both used id="out".
- Fixed: offline cache now includes every module; job status in demo data.

### 21.6.0
- Login text: "21+ business types". Stronger security: 10+ character password policy with strength meter and generator, owner password recovery with a new high-entropy setup key, weak-password warning, 12-character demo passwords, audit index for brute-force checks, gzip API responses.
- Styles: 16 theme identities (5 new), 5 POS styles (Modern, Touch, Scan-first, List, Night) with left/right cart, 4 dashboard layouts (Executive, Analytics, Compact, Focus), first-run style wizard, company defaults in Settings → Look.
- Dashboard: comparisons vs yesterday and last month, sales by hour, payment and category mix, clickable KPIs, rolling 30-day profit.
- Demo: realistic Kurdistan store with 45 days of history (≈950 sales, cash/FIB/ZainCash/USD/credit, wholesale, phones with IMEI, purchases, expenses, debts, returns, a voided invoice, quotes, jobs, employees), second branch, demo stays current every day; welcome guide for demo visitors.
- Help centre: searchable guides in Sorani, Arabic and English, shortcuts and FAQ.

### 21.5.0
- Mobile: the login screen no longer overflows on phones; hardened layout for Safari/iOS, Android Chrome, Samsung Internet and Firefox (no zoom-on-focus, safe areas, fallbacks for older Safari colours), PNG app icons for iPhone/Android home screens.
- Offline: the whole app opens without internet (service worker shell + IndexedDB data cache); sales, payments, expenses, purchases and other documents queue offline and sync in batches with back-off; sync centre shows pending/failed items with retry; Background Sync on Android; per-company queue.
- Sync & DB: delta pull (`changes`), idempotent batched `sync`, 12 new indexes, faster migrations (no DDL per request), SQLite WAL + tuned PRAGMAs, daily automatic backups (14 kept), integrity check in System info, MySQL strict mode.
- Print centre: A4, A5, 80 mm, 58 mm, copies, receipt/payment vouchers, signature lines, printable party statements, end-of-day (Z) report on thermal or A4.
- New modules: daily close (Z report + WhatsApp to owner), reorder planner → purchase order, voided-documents log, customer price checker, carton/pack units with their own barcode and price.
- Protection: proprietary licence, copyright notices in every file, domain licence check on the API, minified release build.

### 21.4.0
- Demo access: one-click username/password logins (1h, 3h, 1d, 3d, 7d, custom), bulk generation, WhatsApp/copy cards, live list with countdown, extend, reset password, end now, end all.
- Sessions: device type, demo label, sign out all other devices.
- Settings centre with 12 tabs: business, brand, POS, inventory, currency & finance, printing, numbering, messages, security, industries, custom fields, system info.
- Debt centre with ageing bars and WhatsApp reminders; USD-priced products auto-converted to IQD; smart quick-cash buttons; idle auto-lock; require-customer threshold; custom document prefixes.
