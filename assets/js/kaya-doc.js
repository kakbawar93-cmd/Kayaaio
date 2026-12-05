/*! Kaya POS & ERP 21.9 · document engine (from Shova 4.0) — 14 themes, data-bound layouts (invoice · delivery note · proforma · quotation · payment voucher · official/government),
    letterhead pages, thermal receipts. Every number comes from the posted document; templates never recalculate money. KayaPC */
import { S, esc, money, num, base, today } from "./core.js";

/** the same total in US dollars at the shop's dollar rate (IQD documents only) */
export function usdLine(total, cur, c, R = false) {
  const r = +((S.boot && S.boot.rates) || {}).USD || 0;
  if (!r || c.show_usd === false || (cur || base()) !== "IQD" || !(+total)) return "";
  const u = +total / r, a = Math.abs(u), f = (u < 0 ? "−" : "") + "$" + num(a, a >= 100 ? 0 : 2);
  return R ? `<div class="sr-usd"><span>بە دۆلار ≈</span><b dir="ltr">${f}</b></div>` : `<div class="sd-usd"><span>بە دۆلار ≈ <small dir="ltr">($100 = ${num(r * 100)})</small></span><b dir="ltr">${f}</b></div>`;
}

/* ---------------- themes ---------------- */
// head: split | center | banner | sidebar | official | minimal · deco: none | corners | waves | frame | gold | geo | silver
// table: solid | grid | lines | zebra | compact · total: box | line
export const THEMES = [
  { id: "classic", n: "کلاسیکی فەرمی", a: "#1f2937", a2: "#6b7280", head: "official", deco: "frame", table: "grid", total: "line" },
  { id: "corporate", n: "شینی کۆمپانیا", a: "#0b2a5b", a2: "#2f7dd1", head: "split", deco: "corners", table: "solid", total: "box" },
  { id: "minimal", n: "سادەی پیشەیی", a: "#111827", a2: "#9ca3af", head: "minimal", deco: "none", table: "lines", total: "line" },
  { id: "government", n: "فەرمی حکومی", a: "#0f2540", a2: "#64748b", head: "official", deco: "frame", table: "grid", total: "box" },
  { id: "executive", n: "بەڕێوەبەری (شین و زیو)", a: "#13294b", a2: "#9aa5b1", head: "split", deco: "silver", table: "solid", total: "box" },
  { id: "bluewave", n: "شەپۆلی شین", a: "#0a3d91", a2: "#3b9ae1", head: "split", deco: "waves", table: "solid", total: "box" },
  { id: "mono", n: "ڕەش و سپی (کەم مەرەکەب)", a: "#000000", a2: "#555555", head: "center", deco: "none", table: "grid", total: "line", mono: true },
  { id: "grey", n: "خۆڵەمێشی سادە", a: "#374151", a2: "#9ca3af", head: "split", deco: "none", table: "zebra", total: "line" },
  { id: "green", n: "سەوزی کۆمپانیا", a: "#14532d", a2: "#16a34a", head: "banner", deco: "geo", table: "solid", total: "box" },
  { id: "gold", n: "ئاڵتوونی شاهانە", a: "#1f2937", a2: "#c9a227", head: "split", deco: "gold", table: "solid", total: "box" },
  { id: "sidebar", n: "مۆدێرن بە پانێڵی لا", a: "#0b2a5b", a2: "#38bdf8", head: "sidebar", deco: "none", table: "solid", total: "box" },
  { id: "compact", n: "چڕ (لیستی درێژ)", a: "#1e3a8a", a2: "#64748b", head: "minimal", deco: "none", table: "compact", total: "line" },
  { id: "heat", n: "پرتەقاڵی گەرم", a: "#9a3412", a2: "#f97316", head: "split", deco: "waves", table: "solid", total: "box" },
  { id: "rose", n: "گوڵی بوتیک", a: "#7a1f4b", a2: "#b8326a", head: "split", deco: "corners", table: "solid", total: "box" }];
export const themeOf = id => THEMES.find(t => t.id === id) || THEMES[1];

export const KIND_TITLES = { invoice: ["فاتورەی فرۆشتن", "Sales Invoice"], cash: ["وەسڵی فرۆشتنی نەقد", "Cash Sales Receipt"], credit: ["فاتورەی فرۆشتنی قەرز", "Credit Sales Invoice"],
  official: ["فاتورەی فەرمی", "Official Invoice"], proforma: ["فاتورەی پێشوەختە", "Proforma Invoice"], delivery: ["نووسینی گواستنەوەی کاڵا", "Goods Delivery Note"],
  handover: ["بەڵگەی ڕادەستکردنی کاڵا", "Goods Handover"], quote: ["پێشنیاری نرخ", "Quotation"], order: ["پشتڕاستکردنەوەی داواکاری", "Order Confirmation"],
  sale_return: ["فاتورەی گەڕاندنەوە", "Return Invoice"], purchase: ["فاتورەی کڕین", "Purchase Invoice"], purchase_return: ["گەڕاندنەوەی کڕین", "Purchase Return"],
  po: ["داواکاری کڕین", "Purchase Order"], grn: ["وەرگرتنی کاڵا", "Goods Receiving Note"], payment_in: ["وەسڵی وەرگرتنی پارە", "Payment Receipt"],
  payment_out: ["بەڵگەی پارەدان", "Payment Voucher"], expense: ["بەڵگەی خەرجی", "Expense Voucher"], transfer: ["گواستنەوەی کۆگا", "Warehouse Transfer"], adjustment: ["ڕێکخستنی کۆگا", "Stock Adjustment"] };
/** which layouts a document type can be printed as */
export function kindsFor(type) {
  if (type === "sale") return ["invoice", "cash", "credit", "official", "delivery", "handover"];
  if (type === "quote") return ["quote", "proforma", "official"];
  if (type === "order") return ["order", "proforma", "delivery"];
  if (type === "purchase") return ["purchase", "grn"];
  if (type === "po") return ["po"];
  return [type];
}
export const defaultKind = d => d.type === "sale" ? (["unpaid", "partial"].includes(d.status) ? "credit" : "invoice") : d.type;
const NOPRICE = new Set(["delivery", "handover", "grn", "transfer", "adjustment"]);
export const VOUCHER = new Set(["payment_in", "payment_out", "expense", "cash_in", "cash_out"]);

/* ---------------- small helpers ---------------- */
const ph = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
const ic = {
  doc: '<svg viewBox="0 0 24 24"><path d="M6 2h9l5 5v15H6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12h8M9 16h8M9 8h4" stroke="currentColor" stroke-width="2"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="2"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7" fill="currentColor"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z" fill="currentColor"/><circle cx="12" cy="10" r="2.5" fill="#fff"/></svg>',
  web: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m3 7 9 6 9-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  pen: '<svg viewBox="0 0 24 24"><path d="m4 20 4-1 11-11-3-3L5 16z" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  stamp: '<svg viewBox="0 0 24 24"><path d="M9 3h6v6l3 4H6l3-4z M5 15h14v3H5z M4 21h16" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="m8 12 3 3 5-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  coins: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 6v6c0 1.7 3 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3 3 7 3s7-1.3 7-3v-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
};
const I = k => `<i class="sd-i">${ic[k]}</i>`;

/* ---------------- company blocks ---------------- */
function logo(c, cls = "sd-logo") { return c._logo ? `<img class="${cls}${c.logo_round ? " round" : ""}" src="${esc(c._logo)}" alt="" style="--ls:${+c.logo_size || 78}px">` : ""; }
function coName(c) {
  return `<div class="sd-co"><h1>${esc(c._name)}</h1>${c.name2 ? `<div class="sd-n2" dir="auto">${esc(c.name2)}</div>` : ""}${c._slogan ? `<div class="sd-sl">${esc(c._slogan)}</div>` : ""}${c._lines.map(l => `<div class="sd-ln">${esc(l)}</div>`).join("")}${c.reg_no || c.tax_no ? `<div class="sd-ln">${c.reg_no ? `ژمارەی تۆمار: ${ph(c.reg_no)}` : ""}${c.reg_no && c.tax_no ? " · " : ""}${c.tax_no ? `ژمارەی باج: ${ph(c.tax_no)}` : ""}</div>` : ""}</div>`;
}
export function contacts(c, cls = "sd-ct") {
  return [...c._phones.map(p => `<span class="${cls}">${I("phone")}${ph(p)}</span>`), c._address && `<span class="${cls}">${I("pin")}${esc(c._address)}</span>`,
    c.email && `<span class="${cls}">${I("mail")}${ph(c.email)}</span>`, c.website && `<span class="${cls}">${I("web")}${ph(c.website)}</span>`].filter(Boolean).join("");
}
function header(c, th) {
  const ct = c.h_contacts !== false ? `<div class="sd-cts">${contacts(c)}</div>` : "";
  switch (th.head) {
    case "center": return `<header class="sd-h sd-h-center">${logo(c)}${coName(c)}${ct}</header>`;
    case "official": return `<header class="sd-h sd-h-official"><div class="sd-of-a">${coName(c)}</div><div class="sd-of-l">${logo(c)}</div><div class="sd-of-b">${ct}</div></header>`;
    case "banner": return `<header class="sd-h sd-h-banner"><div class="sd-bn">${c._logo ? `<span class="sd-lbox">${logo(c)}</span>` : ""}${coName(c)}</div>${ct}</header>`;
    case "minimal": return `<header class="sd-h sd-h-minimal">${logo(c)}${coName(c)}${ct}</header>`;
    case "sidebar": return "";
    default: return `<header class="sd-h sd-h-split"><div class="sd-brand">${logo(c)}${coName(c)}</div>${ct}</header>`;
  }
}
function deco(th, where) {
  const a = "var(--a)", b = "var(--a2)";
  if (th.deco === "corners" && where === "top") return `<svg class="sd-dc sd-dc-tl" viewBox="0 0 120 120" preserveAspectRatio="none"><path d="M0 0h120L0 120z" fill="${a}"/><path d="M0 0h70L0 70z" fill="${b}" opacity=".85"/></svg><svg class="sd-dc sd-dc-br" viewBox="0 0 120 120" preserveAspectRatio="none"><path d="M120 120H0L120 0z" fill="${a}"/><path d="M120 120H55L120 55z" fill="${b}" opacity=".85"/></svg>`;
  if (th.deco === "gold" && where === "top") return `<svg class="sd-dc sd-dc-tl" viewBox="0 0 120 120" preserveAspectRatio="none"><path d="M0 0h120L0 120z" fill="${a}"/><path d="M0 92 92 0h10L0 102z" fill="${b}"/></svg><svg class="sd-dc sd-dc-br" viewBox="0 0 120 120" preserveAspectRatio="none"><path d="M120 120H0L120 0z" fill="${a}"/><path d="M18 120 120 18v10L28 120z" fill="${b}"/></svg>`;
  if (th.deco === "geo" && where === "top") return `<svg class="sd-dc sd-dc-tl" viewBox="0 0 120 120"><circle cx="0" cy="0" r="90" fill="${b}" opacity=".15"/><circle cx="0" cy="0" r="55" fill="${a}" opacity=".18"/></svg>`;
  if (th.deco === "waves" && where === "top") return `<svg class="sd-dc sd-wv-t" viewBox="0 0 600 60" preserveAspectRatio="none"><path d="M0 0h600v18c-120 30-260 38-380 18S40 10 0 26z" fill="${a}"/><path d="M0 26c40-16 100-10 220 10s260 12 380-18v10c-120 32-260 40-380 20S40 20 0 36z" fill="${b}" opacity=".7"/></svg>`;
  if (th.deco === "waves" && where === "foot") return `<svg class="sd-wv-f" viewBox="0 0 600 40" preserveAspectRatio="none"><path d="M0 40V22c120-26 260-30 380-10s180 10 220-4v32z" fill="${b}" opacity=".7"/><path d="M0 40V30c120-24 260-26 380-8s180 10 220-2v20z" fill="${a}"/></svg>`;
  return "";
}

/* ---------------- data helpers (read only — never recompute money that the server posted) ---------------- */
function productIndex() {
  const out = {};
  for (const [k, v] of Object.entries(S.cache || {})) if (k.startsWith("product") && Array.isArray(v)) v.forEach(p => { out[p.id] = p; });
  return out;
}
export function lineView(d) {
  const P = productIndex(), cur = d.currency || base(), dec = cur === "IQD" ? 0 : 2;
  const lines = (d.data && d.data.lines || []).map((l, i) => {
    const p = P[l.product_id] || {}, gross = (+l.qty || 0) * (+l.price || 0), total = l.total != null ? +l.total : gross * (1 - (+l.discount || 0) / 100);
    return { i: i + 1, name: l.name || p.name || "", code: l.sku || p.sku || p.barcode || "", unit: l.unit || p.unit || "", qty: +l.qty || 0, price: +l.price || 0,
      disc: +l.discount || 0, discAmt: Math.max(0, gross - total), total, note: l.note || "", serials: l.serials || [], batch: l.batch || "", expiry: l.expiry || "" };
  });
  const sum = lines.reduce((a, l) => a + l.total, 0), gross = lines.reduce((a, l) => a + l.qty * l.price, 0), qty = lines.reduce((a, l) => a + l.qty, 0);
  const data = d.data || {}, extra = (+data.service_charge || 0) + (data.landed || []).reduce((a, x) => a + (+x.amount || 0), 0);
  const docDisc = Math.max(0, Math.round((sum + extra - (+d.total || 0)) * 100) / 100);
  const paid = (+d.paid_base || 0) - (+data.change_base || 0), rem = Math.max(0, (+d.total_base || 0) - paid);
  return { lines, sum, gross, qty, extra, disc: gross - sum + docDisc, docDisc, paid, rem, cur, dec, fm: v => num(v, dec) };
}
const timeOf = d => d._fresh ? new Date(d._fresh).toTimeString().slice(0, 5) : (String(d.created_at || "").slice(11, 16));

/* ---------------- A4 / A5 document ---------------- */
export function renderDoc(d, c, ctx = {}, o = {}) {
  const th = themeOf(c.theme), kind = o.kind || defaultKind(d), V = lineView(d), data = d.data || {};
  if (VOUCHER.has(d.type)) return wrap(c, th, o, voucher(d, c, th, o, V));
  const noPrice = NOPRICE.has(kind), official = !!o.official || kind === "official", off = o.off || {};
  if (noPrice) o = { ...o, wm: "" };
  const [t1, t2] = (c.titles && c.titles["k_" + kind]) ? [c.titles["k_" + kind], ""] : (KIND_TITLES[kind] || [c.titles[d.type] || "", ""]);
  const party = ctx.party || {}, isSup = ["purchase", "po", "purchase_return", "grn"].includes(d.type) || kind === "grn";
  const cols = c.cols || {};
  const showCode = cols.code === true || (cols.code !== false && V.lines.some(l => l.code) && cols.code === "auto");
  const showDisc = !noPrice && (cols.disc === true || (cols.disc !== false && V.lines.some(l => l.disc)));
  const showUnit = cols.unit !== false && V.lines.some(l => l.unit);
  const info = [[I("doc") + (kind === "delivery" || kind === "handover" ? "ژمارەی نووسراو" : "ژمارە"), `<b dir="ltr">${esc(d.number)}</b>`], [I("cal") + "بەروار", `<b dir="ltr">${esc(d.date)}</b>`],
    c.show_time !== false && timeOf(d) ? [I("clock") + "کات", `<b dir="ltr">${esc(timeOf(d))}</b>`] : null,
    data.due_date ? [I("cal") + "بەرواری دانەوە", `<b dir="ltr">${esc(data.due_date)}</b>`] : null,
    data.ref || off.letter_no ? [I("doc") + "سەرچاوە / ژ. نووسراو", `<b dir="ltr">${esc(off.letter_no || data.ref)}</b>`] : null,
    c.show_cashier !== false && data.user_name ? [I("user") + "کارمەند", `<b>${esc(data.user_name)}</b>`] : null].filter(Boolean);
  const cust = [[ "ناو", esc(data.party_name || party.name || (isSup ? "—" : "کڕیاری گشتی")) ], party.code || party.ref ? ["کۆد", ph(party.code || party.ref)] : null,
    (data.party_phone || party.phone) && c.show_phone !== false ? ["مۆبایل", ph(data.party_phone || party.phone)] : null,
    party.address || party.city ? ["ناونیشان", esc([party.city, party.address].filter(Boolean).join(" - "))] : null,
    party.tax_no ? ["ژمارەی باج", ph(party.tax_no)] : null, data.site ? ["شوێنی کار", esc(data.site)] : null].filter(Boolean);
  const offRows = official ? [["وەزارەت", off.ministry], ["بەڕێوەبەرایەتی", off.directorate], ["فەرمانگە / بەش", off.department], ["ژمارەی گرێبەست", off.contract_no],
    ["ژمارەی داواکاری کڕین (PO)", off.po_no], ["ژمارەی تەندەر", off.tender_no], ["ژمارەی گەیاندن", off.delivery_ref], ["بەرواری گەیاندن", off.delivery_date],
    ["وەرگر", off.recipient], ["نوێنەری ڕێگەپێدراو", off.representative]].filter(r => r[1]) : [];
  const head = `<tr><th class="c-n">#</th><th>ناوی کاڵا / خزمەتگوزاری</th>${showCode ? "<th>کۆد</th>" : ""}${showUnit ? "<th>یەکە</th>" : ""}<th class="num">بڕ</th>${noPrice ? "<th>تێبینی</th>" : `<th class="num">نرخی یەکە</th>${showDisc ? '<th class="num">داشکاندن</th>' : ""}<th class="num">کۆی گشتی</th>`}</tr>`;
  const rows = V.lines.map(l => `<tr><td class="c-n">${l.i}</td><td class="c-nm"><b>${esc(l.name)}</b>${l.serials.length ? `<small dir="ltr">${esc(l.serials.join(", "))}</small>` : ""}${l.batch ? `<small>${esc(l.batch)}${l.expiry ? " · " + esc(l.expiry) : ""}</small>` : ""}${l.note && !noPrice ? `<small>✎ ${esc(l.note)}</small>` : ""}</td>${showCode ? `<td dir="ltr">${esc(l.code)}</td>` : ""}${showUnit ? `<td>${esc(l.unit)}</td>` : ""}<td class="num">${num(l.qty, l.qty % 1 ? 3 : 0)}</td>${noPrice ? `<td>${esc(l.note)}</td>` : `<td class="num">${V.fm(l.price)}</td>${showDisc ? `<td class="num">${l.discAmt ? V.fm(l.discAmt) : "—"}</td>` : ""}<td class="num"><b>${V.fm(l.total)}</b></td>`}</tr>`).join("");
  const cur = V.cur, fx = cur !== base() ? `<div><span>نرخی گۆڕینەوە</span><b dir="ltr">1 ${esc(cur)} = ${num(d.rate, 2)} ${esc(base())}</b></div>` : "";
  const calc = noPrice ? `<div><span>کۆی دانە</span><b>${num(V.qty, V.qty % 1 ? 3 : 0)}</b></div><div><span>ژمارەی جۆرەکان</span><b>${V.lines.length}</b></div>` :
    `<div><span>کۆی دانە</span><b>${num(V.qty, V.qty % 1 ? 3 : 0)}</b></div><div><span>کۆی سەرەتایی</span><b>${V.fm(V.gross)}</b></div>${V.disc > .004 ? `<div><span>داشکاندن</span><b>− ${V.fm(V.disc)}</b></div>` : ""}${V.extra ? `<div><span>زیادە / خزمەتگوزاری</span><b>${V.fm(V.extra)}</b></div>` : ""}${fx}${usdLine(d.total, cur, c)}
    ${["sale", "purchase"].includes(d.type) && kind !== "proforma" ? `<div><span>پارەی دراو</span><b>${money(V.paid)}</b></div>${V.rem > .5 ? `<div class="sd-rem"><span>ماوە</span><b>${money(V.rem)}</b></div>` : ""}` : ""}`;
  const totalBox = noPrice ? "" : (th.total === "box"
    ? `<div class="sd-tot">${I("coins")}<small>کۆی گشتی</small><b>${money(d.total, cur)}</b></div>`
    : `<div class="sd-totl"><span>کۆی گشتی</span><b>${money(d.total, cur)}</b></div>`);
  const words = !noPrice && c.show_words !== false && +d.total ? `<div class="sd-words"><small>بە پیت:</small> ${esc(o.words ? o.words(d.total, cur) : "")}</div>` : "";
  const bal = !noPrice && o.balance ? o.balance : "";
  const notes = [data.note && `<div class="sd-note"><b>${I("doc")} تێبینی</b><p>${esc(data.note)}</p></div>`, !noPrice && c.f_terms && `<div class="sd-note"><b>مەرجەکان</b><p>${esc(c.f_terms).replace(/\n/g, "<br>")}</p></div>`,
    !noPrice && c.bank && !official ? `<div class="sd-note"><b>${I("coins")} پارەدان</b><p>${esc(c.bank).replace(/\n/g, "<br>")}</p></div>` : ""].filter(Boolean).join("");
  const sl = official || noPrice ? (o.signLabels || ["نێردرا لەلایەن", "وەرگیرا لەلایەن", "مۆری کۆمپانیا"]) : String(c.sign_labels || "ئامادەکەر · وەرگر · واژۆ و مۆری دوکان").split(/[·|,،]/).map(x => x.trim());
  const sigIc = ["pen", "user", "stamp"];
  const signs = c.sign === false ? "" : `<div class="sd-sign">${sl.slice(0, official ? 4 : 3).map((l, i) => `<div>${I(sigIc[i] || "check")}<span>${esc(l)}</span><b>${i === 0 ? esc(data.user_name || "") : i === 1 ? esc(off.recipient || data.party_name || "") : "&nbsp;"}</b><i></i>${i === 2 && c.stamp ? `<img class="sd-stamp" src="${esc(c.stamp)}" alt="">` : ""}</div>`).join("")}${official ? `<div>${I("stamp")}<span>مۆری فەرمانگە</span><b>&nbsp;</b><i></i></div>` : ""}</div>`;
  const status = !noPrice && c.watermark === "status" && o.status ? o.status : "";
  const body = `
  ${header(c, th)}
  <div class="sd-title"><span class="sd-pill"><b>${esc(t1)}</b>${t2 && c.title_en !== false ? `<small dir="ltr">${t2}</small>` : ""}</span>${o.bc && c.show_barcode !== false ? `<span class="sd-bcx">${o.bc}</span>` : ""}</div>
  <div class="sd-info"><div class="sd-card sd-doc">${info.map(([k, v]) => `<div><span>${k}</span>${v}</div>`).join("")}${status}</div>
    <div class="sd-card sd-cus"><h4>${I("user")} ${isSup ? "زانیاری دابینکەر" : official ? "لایەنی وەرگر" : "زانیاری کڕیار"}</h4>${cust.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}</div></div>
  ${offRows.length ? `<div class="sd-card sd-off"><h4>${I("doc")} زانیاری فەرمی</h4><div class="sd-offg">${offRows.map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join("")}</div></div>` : ""}
  <table class="sd-lines"><thead>${head}</thead><tbody>${rows || `<tr><td colspan="9" class="c-e">—</td></tr>`}</tbody></table>
  <div class="sd-sum">${totalBox}<div class="sd-calc">${calc}</div></div>
  ${words}${bal}
  ${notes ? `<div class="sd-notes">${notes}</div>` : ""}
  ${signs}`;
  return wrap(c, th, o, body);
}
function voucher(d, c, th, o, V) {
  const data = d.data || {}, inn = ["payment_in", "cash_in"].includes(d.type), t = (c.titles && c.titles["k_" + d.type]) || (KIND_TITLES[d.type] || [""])[0];
  const box = (data.payments || [])[0] || {};
  return `${header(c, th)}
  <div class="sd-title"><span class="sd-pill"><b>${esc(t)}</b>${c.title_en !== false && KIND_TITLES[d.type] ? `<small dir="ltr">${KIND_TITLES[d.type][1]}</small>` : ""}</span></div>
  <div class="sd-info"><div class="sd-card sd-doc"><div><span>${I("doc")}ژمارە</span><b dir="ltr">${esc(d.number)}</b></div><div><span>${I("cal")}بەروار</span><b dir="ltr">${esc(d.date)}</b></div>${timeOf(d) ? `<div><span>${I("clock")}کات</span><b dir="ltr">${esc(timeOf(d))}</b></div>` : ""}</div>
    <div class="sd-card sd-cus"><h4>${I("user")} ${inn ? "وەرگیرا لە" : "درا بە"}</h4><div><span>ناو</span><b>${esc(data.party_name || data.account_name || "—")}</b></div>${box.cashbox ? `<div><span>شێوازی پارەدان</span><b>${esc(box.cashbox)}</b></div>` : ""}${data.note ? `<div><span>بۆ / تێبینی</span><b>${esc(data.note)}</b></div>` : ""}</div></div>
  <div class="sd-vamt"><small>بڕی پارە</small><b>${money(d.total, d.currency)}</b>${d.currency !== base() ? `<em>≈ ${money(d.total_base)}</em>` : ""}</div>
  ${c.show_words !== false ? `<div class="sd-words"><small>بە پیت:</small> ${esc(o.words ? o.words(d.total, d.currency) : "")}</div>` : ""}
  ${o.balance || ""}
  ${c.sign === false ? "" : `<div class="sd-sign"><div>${I("pen")}<span>${inn ? "وەرگر" : "پێدەر"}</span><b>${esc(data.user_name || "")}</b><i></i></div><div>${I("user")}<span>${inn ? "پارەدەر" : "وەرگر"}</span><b>${esc(data.party_name || "")}</b><i></i></div><div>${I("stamp")}<span>مۆر</span><b>&nbsp;</b><i></i>${c.stamp ? `<img class="sd-stamp" src="${esc(c.stamp)}" alt="">` : ""}</div></div>`}`;
}
function wrap(c, th, o, body) {
  const lh = c.lh_on && c.lh_image;
  const style = `--a:${esc(c.accent || th.a)};--a2:${esc(c.accent2 || th.a2)};font-size:${(+c.font || 100) * (th.table === "compact" ? .88 : 1)}%`;
  const cls = `sd th-${th.id} hd-${th.head} dc-${th.deco} tb-${th.table}${th.mono ? " mono" : ""}${lh ? " sd-lhm" : ""}`;
  const foot = lh ? "" : (o.foot || "");
  const wm = o.wm || "";
  if (lh) return `<div class="${cls}" style="${style}"><img class="sd-lhbg" src="${esc(c.lh_image)}" alt="">${wm}<table class="sd-lhw"><thead><tr><td style="height:${+c.lh_top || 45}mm"></td></tr></thead><tbody><tr><td class="sd-lhc">${body}</td></tr></tbody><tfoot><tr><td style="height:${+c.lh_bottom || 30}mm"></td></tr></tfoot></table></div>`;
  if (th.head === "sidebar") return `<div class="${cls}" style="${style}">${wm}<aside class="sd-side">${logo(c)}<div class="sd-co"><h1>${esc(c._name)}</h1>${c.name2 ? `<div class="sd-n2">${esc(c.name2)}</div>` : ""}${c._slogan ? `<div class="sd-sl">${esc(c._slogan)}</div>` : ""}</div><div class="sd-cts">${contacts(c)}</div>${o.qr || ""}</aside><main class="sd-main">${body}${foot}</main></div>`;
  return `<div class="${cls}" style="${style}">${deco(th, "top")}${wm}<div class="sd-body">${body}</div>${foot}</div>`;
}
export function footer(c, th, qr, so) {
  if (c.f_layout === "none") return c.powered ? `<div class="sd-pw">${esc((window.kayaPrintDefaults || {}).powered || "Kaya POS & ERP · KayaPC · www.kayapc.org")}</div>` : "";
  if (c.f_layout === "image" && c.f_image) return `<footer class="sd-f sd-f-img"><img src="${esc(c.f_image)}" alt=""></footer>`;
  const thx = c._thanks ? `<div class="sd-thx">♥ ${esc(c._thanks)}</div>` : "";
  return `<footer class="sd-f">${thx}${deco(th, "foot")}<div class="sd-fb">${qr ? `<div class="sd-fq">${qr}</div>` : ""}<div class="sd-fc">${contacts(c, "sd-ctf")}${so || ""}</div>${c.powered ? `<div class="sd-fp">${esc((window.kayaPrintDefaults || {}).powered_short || "Kaya POS & ERP")}<br>www.kayapc.org</div>` : ""}</div></footer>`;
}

/* ---------------- thermal receipt (58 / 80 / 100 mm) ---------------- */
export function renderReceipt(d, c, ctx = {}, o = {}) {
  const V = lineView(d), data = d.data || {}, cur = V.cur, kind = o.kind || defaultKind(d);
  const t = (c.titles && c.titles["k_" + kind]) || (KIND_TITLES[kind] || [c.titles[d.type] || ""])[0];
  const noPrice = NOPRICE.has(kind);
  if (VOUCHER.has(d.type)) {
    return `<div class="rcpt sr">${o.head}<div class="sp-rt">${esc(t)}</div><div class="r-meta"><span>ژمارە: <b dir="ltr">${esc(d.number)}</b></span><span>${esc(d.date)} ${esc(timeOf(d))}</span><span>${["payment_in", "cash_in"].includes(d.type) ? "لە" : "بۆ"}: <b>${esc(data.party_name || data.account_name || "")}</b></span></div>
    <div class="sr-amt"><small>بڕ</small><b>${money(d.total, d.currency)}</b></div>${o.words || ""}${o.balance || ""}${data.note ? `<div class="sr-note">${esc(data.note)}</div>` : ""}${o.foot || ""}</div>`;
  }
  return `<div class="rcpt sr">${o.head}<div class="sp-rt">${esc(t)}</div>
  <div class="r-meta"><span>ژمارە: <b dir="ltr">${esc(d.number)}</b></span><span>${esc(d.date)}${c.show_time !== false && timeOf(d) ? " · " + esc(timeOf(d)) : ""}</span>${c.show_cashier !== false && data.user_name ? `<span>کارمەند: ${esc(data.user_name)}</span>` : ""}${data.party_name ? `<span>کڕیار: <b>${esc(data.party_name)}</b></span>` : ""}${c.show_phone !== false && data.party_phone ? `<span>📞 ${ph(data.party_phone)}</span>` : ""}${data.table ? `<span>🍽 ${esc(data.table)}</span>` : ""}</div>
  <table class="sr-l"><thead><tr><th>کاڵا</th><th class="num">بڕ</th>${noPrice ? "" : '<th class="num">نرخ</th><th class="num">کۆ</th>'}</tr></thead><tbody>${V.lines.map(l => `<tr><td colspan="${noPrice ? 2 : 4}" class="sr-n">${esc(l.name)}${l.serials.length ? `<small dir="ltr">${esc(l.serials.join(", "))}</small>` : ""}</td></tr><tr class="sr-v"><td></td><td class="num">${num(l.qty, l.qty % 1 ? 3 : 0)}</td>${noPrice ? "" : `<td class="num">${V.fm(l.price)}</td><td class="num"><b>${V.fm(l.total)}</b></td>`}</tr>`).join("")}</tbody></table>
  ${noPrice ? `<div class="r-tot"><div><span>کۆی دانە</span><b>${num(V.qty)}</b></div></div>` : `<div class="r-tot">${V.disc > .004 ? `<div><span>کۆی سەرەتایی</span><span>${V.fm(V.gross)}</span></div><div><span>داشکاندن</span><span>− ${V.fm(V.disc)}</span></div>` : ""}<div class="r-g"><span>کۆی گشتی</span><b>${money(d.total, cur)}</b></div>${usdLine(d.total, cur, c, true)}${(data.payments || []).map(p => `<div><span>${esc(p.cashbox)}</span><span>${money(p.amount, p.currency)}</span></div>`).join("")}${data.change_base ? `<div><span>گەڕاوە</span><span>${money(data.change_base)}</span></div>` : ""}${V.rem > .5 && d.type === "sale" ? `<div class="sr-rem"><span>ماوە (قەرز)</span><b>${money(V.rem)}</b></div>` : ""}</div>`}
  ${noPrice ? "" : (o.words || "") + (o.balance || "")}
  ${data.note ? `<div class="sr-note">✎ ${esc(data.note)}</div>` : ""}${o.foot || ""}</div>`;
}
