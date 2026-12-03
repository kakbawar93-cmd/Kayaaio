# Kaya 21 AIO — Feature benchmark (December 2026)

This is a scoped benchmark, not a literal "top 100" survey. It looked at the systems that set the bar worldwide and in Iraq and Kurdistan, then mapped what they do to Kaya 21. A ✅ means the feature is built in this release. ◐ means partly built or set up through configuration. ⏭ means it is on the roadmap.

## Who we benchmarked
**Global POS / ERP:** Odoo (POS + ERP), ERPNext, Lightspeed, Square, Toast, Clover, Shopify POS, Loyverse, Epos Now.
**Iraq and Kurdistan:** Odoo and ERPNext partners in Erbil, Sulaymaniyah and Baghdad (accounting aligned with the Iraqi Unified Accounting System), Hevra ERP/POS (Awrosoft, Erbil), OWL ERP (Baghdad), EDARI Soft, and local accounting-first tools. KayaPC's own live apps were also included: Kaya Exchange Office (exchange.kayapc.org) and Diva Store (store.kayapc.org).
**Vertical specialists:** pharmacy POS (FEFO batch enforcement, expired-lot blocking, prescription capture), jewellery POS (karat rate × weight + making charge + stones, old-gold exchange), restaurant POS (KDS, tables, modifiers, recipes).

## What the market leaders have, and where Kaya 21 stands
| Capability (what leaders offer) | Kaya 21 |
|---|---|
| POS with barcode, touch grid, keyboard shortcuts, holds/park | ✅ |
| Split + **mixed-currency** payments, change in base currency | ✅ (local gap: most global POS don't do IQD + USD in one bill) |
| Wallet/card methods (FIB, ZainCash, FastPay, Qi, AsiaPay) | ◐ as cashboxes for reconciliation, live API ⏭ |
| Offline POS + sync without duplicates | ✅ |
| Shift open/close, expected vs counted, Z-report | ✅ |
| Discount limits per role, price override permission, coupons | ✅ |
| Credit sales, credit limits, installments | ✅ |
| Loyalty points, birthday/segment campaigns | ✅ points + WhatsApp segments |
| Gift cards / store credit (closed-loop) | ✅ 21.2 |
| Notifications centre, calendar | ✅ 21.2 |
| Guided setup wizard + branding + custom fields | ✅ 21.2 |
| Multi-company, multi-branch, multi-warehouse, demo company | ✅ |
| Weighted average costing, landed cost allocation | ✅ |
| Batch / expiry with **FEFO** + expired blocking | ✅ |
| Serial / IMEI tracking, warranty lookup | ✅ |
| Recipes / BOM / kits with component deduction | ✅ (single level) |
| Stock count with barcode scanning | ✅ |
| Barcode label printing | ✅ (Code128 built in) |
| Scale (variable-weight) barcodes | ✅ |
| Double-entry GL, TB, P&L, BS, ledger, aging, statements | ✅ |
| Realized + unrealized FX | ✅ |
| Period lock | ✅ |
| Integrity/reconciliation check | ✅ (rare even in leaders) |
| Restaurant tables, kitchen tickets, KDS, service charge | ✅ |
| Repair/service job board with tickets | ✅ |
| Gold: daily karat rates, weight pricing, buy-back | ✅ |
| Currency exchange desk, rate board TV, positions, hawala log | ✅ |
| Real estate, leases, rentals, events, deliveries, routes | ◐ records + workflows, automated billing schedules ⏭ |
| HR: employees, attendance, leave, payroll posting | ✅ |
| CRM pipeline (Kanban), tickets | ✅ |
| Public catalog API for e-commerce | ✅ (connect Diva Store) |
| One-time / timed demo access with remote kill | ✅ (unique selling point) |
| 4 languages incl. Badini, full RTL | ✅ (unique in market) |
| Role matrix, sessions, forced logout, audit trail | ✅ |
| Backup / restore | ✅ |
| AI assistant | ◐ rule-based insights now, LLM assistant ⏭ |
| Fixed-asset depreciation runs | ✅ 21.2 |
| Multi-level BOM, MRP, QMS | ⏭ |
| Native mobile apps | ◐ installable PWA |

## Positioning vs local competitors
- **Odoo/ERPNext partners:** powerful but costly to implement, generic Arabic/English. Kaya wins on Sorani/Badini, IQD+USD cash reality, instant setup, exchange and gold verticals, and price.
- **Hevra / OWL / EDARI:** strong local POS. Kaya differentiates with 22 ready industry packages, timed demo passes for sales, a reconciliation check, and an offline-safe engine.

## Recommended roadmap (next releases)
1. Live payment APIs (FIB, ZainCash, Qi) plus auto-reconciliation.
2. WhatsApp Business API notifications (invoices, due installments, job ready).
3. Multi-level BOM and production orders.
4. Recurring lease and subscription billing.
5. LLM assistant ("ask in Kurdish") bound to user permissions, read-only by default.
6. Android wrapper (Capacitor).

## Round 3 — Kurdistan / Iraq POS-ERP market scan (Dec 2026) → what 21.4 adds
Local products reviewed: ZeeCore (Erbil, IQD+USD ERP), Serdar Dilshad POS (Badini/Sorani/Arabic/English, offline, local wallets), Talal Tech (dinar+dollar side by side, offline), MASAR (Najaf: dark UI, keyboard shortcuts, credit sales, e-payments, commissions, bookings, debts), Khamsat-style debt apps (customer debts, suppliers, expenses).

Common denominators in the local market and Kaya's answer:
| Market expectation | Kaya 21.4 |
|---|---|
| Products priced in USD, sold in IQD at today's rate | `price_currency` per product, auto-converted on server and client |
| A debt book (قەرز) as the main screen | Debt centre: they owe / we owe, ageing bar, oldest-days, credit-limit flag, WhatsApp reminder (single + bulk), one-tap collect/pay |
| FIB / ZainCash / FastPay / Qi / AsiaPay | Cashboxes of kind `wallet`/`bank`, shown as pay buttons in POS |
| Fast cash handling | Smart quick-cash buttons (next 1,000/5,000/10,000/25,000/50,000) + USD equivalent of the total |
| Demo for prospects | One-click demo logins (username + password + code + link) for 1h/3h/1d/3d/7d/custom, bulk up to 25, WhatsApp share, live countdown, +1h/+1d, reset password, end one / end all |
| Shop security | Idle auto-lock with password unlock, manual lock, session length, password policy, sign out all other devices |
| Own invoice style | Custom document prefixes, WhatsApp invoice/debt templates with {name} {number} {total} {balance}, receipt barcode, A4 signatures |
