/*! Kaya POS & ERP 21.9 · Print Studio + document engine + printer center (from Shova 4.0) — custom header/footer, logo, letterhead, 14 themes, live preview and silent printing for every printout, in every edition.
    Editions set their defaults with window.kayaPrintDefaults = { def, sample, sample_more, slogan, powered, powered_short, ph_name2, ph_ig }. © KayaPC Team · www.kayapc.org */
import { S, api, esc, money, num, toast, fail, can, modal, today, printHtml, waPhone, base, barcodeSVG } from "./core.js";
import { THEMES, themeOf, renderDoc, renderReceipt, footer as docFooter, kindsFor, defaultKind, KIND_TITLES, VOUCHER } from "./kaya-doc.js";
import { prn, ruleFor, agentPrint, agentStatus, agentErr, logPrint, recentlyPrinted, KINDS } from "./kaya-agent.js";

let QR = null;
import("./kx-qr.js").then(m => { QR = m.default || m.qrcode || null; }).catch(() => {});

/* ======================= settings ======================= */
export const DEF = {
  v: 2, preset: "classic", theme: "corporate", accent: "", accent2: "", font: 100, margin: 10, title_en: true,
  reg_no: "", tax_no: "", cols: { code: "auto", unit: true, disc: "auto" },
  lh_on: false, lh_image: "", lh_top: 45, lh_bottom: 30,
  // header
  h_layout: "split", logo: "", logo_size: 66, logo_round: false, h_image: "", h_contacts: true,
  name: "", name2: "", slogan: "", lines: "", phones: "", address: "", email: "", website: "",
  // footer
  f_layout: "bar", f_thanks: "", f_terms: "", bank: "", wa: "", ig: "", fb: "", tt: "", f_image: "",
  qr: "wa", qr_text: "", sign: true, sign_labels: "ئامادەکەر · وەرگر · واژۆ و مۆری دوکان", stamp: "", powered: true,
  // documents
  titles: { sale: "پسوولەی فرۆشتن", sale_return: "پسوولەی گەڕاندنەوە", quote: "نرخنامە", order: "داواکاری کڕیار", purchase: "پسوولەی کڕین", purchase_return: "گەڕاندنەوەی کڕین", po: "داواکاری کڕین لە دابینکەر", payment_in: "پسوولەی وەرگرتنی پارە", payment_out: "پسوولەی پارەدان", expense: "پسوولەی خەرجی" },
  show_balance: true, show_words: true, show_usd: true, show_phone: true, show_cashier: true, show_time: true, show_barcode: true, page_no: true,
  watermark: "status", copy_labels: "کۆپی کڕیار · کۆپی دوکان",
  // thermal receipt
  r_style: "center", r_font: 100, r_logo: true, r_qr: true, r_barcode: true, r_margin: 2,
  // behaviour
  preview: "docs"
};
const TYPES = [["sale", "فرۆشتن"], ["sale_return", "گەڕاندنەوەی فرۆشتن"], ["quote", "نرخنامە"], ["order", "ئۆردەر"], ["purchase", "کڕین"], ["purchase_return", "گەڕاندنەوەی کڕین"], ["po", "داواکاری کڕین"], ["payment_in", "وەرگرتنی پارە"], ["payment_out", "پارەدان"], ["expense", "خەرجی"]];
const CUST = new Set(["sale", "sale_return", "payment_in", "order", "quote"]);

const coName = () => { const st = (S.boot && S.boot.settings) || {}; const co = ((S.boot && S.boot.companies) || []).find(c => c.id === S.boot.company); return st.company_display || (co && co.name) || ""; };
const ED = () => window.kayaPrintDefaults || {};
const raw = () => { const st = (S.boot && S.boot.settings) || {}; return st.print_studio || st.barg_print || {}; };
export function cfg(over) {
  const ed = ED().def || {};
  const p = { ...DEF, ...ed, ...raw(), ...(over || {}) };
  p.titles = { ...DEF.titles, ...(ed.titles || {}), ...(raw().titles || {}), ...((over && over.titles) || {}) };
  const st = (S.boot && S.boot.settings) || {};
  // empty fields fall back to the shop's main settings — nothing has to be typed twice
  p._name = p.name || coName();
  p._logo = p.logo || st.logo || "";
  p._phones = String(p.phones || st.phone || "").split(/[\n,،]+/).map(x => x.trim()).filter(Boolean);
  p._address = p.address || st.address || "";
  p._slogan = p.slogan || st.receipt_header || "";
  p._thanks = p.f_thanks || st.receipt_footer || "";
  p._lines = String(p.lines || "").split(/\n+/).map(x => x.trim()).filter(Boolean);
  return p;
}

/* ======================= helpers ======================= */
const ONES = ["", "یەک", "دوو", "سێ", "چوار", "پێنج", "شەش", "حەوت", "هەشت", "نۆ"];
const TEENS = ["دە", "یازدە", "دوازدە", "سیازدە", "چواردە", "پازدە", "شازدە", "حەڤدە", "هەژدە", "نۆزدە"];
const TENS = ["", "", "بیست", "سی", "چل", "پەنجا", "شەست", "حەفتا", "هەشتا", "نەوەد"];
const HUND = ["", "سەد", "دووسەد", "سێسەد", "چوارسەد", "پێنجسەد", "شەشسەد", "حەوتسەد", "هەشتسەد", "نۆسەد"];
function w999(n) {
  const p = [], h = Math.floor(n / 100), r = n % 100;
  if (h) p.push(HUND[h]);
  if (r >= 20) p.push(r % 10 ? TENS[Math.floor(r / 10)] + " و " + ONES[r % 10] : TENS[Math.floor(r / 10)]);
  else if (r >= 10) p.push(TEENS[r - 10]);
  else if (r) p.push(ONES[r]);
  return p.join(" و ");
}
/** Kurdish (Sorani) number to words: 1250000 → «یەک ملیۆن و دووسەد و پەنجا هەزار» */
export function kuWords(n) {
  n = Math.floor(Math.abs(+n || 0));
  if (!n) return "سفر";
  const out = [];
  for (const [w, v] of [["ملیار", 1e9], ["ملیۆن", 1e6], ["هەزار", 1e3]]) {
    const k = Math.floor(n / v);
    if (k) { out.push(k === 1 && v === 1e3 ? "هەزار" : w999(k) + " " + w); n %= v; }
  }
  if (n) out.push(w999(n));
  return out.join(" و ");
}
export function amountWords(v, cur) {
  cur = cur || base();
  const neg = +v < 0, a = Math.abs(+v || 0), whole = Math.floor(a), frac = Math.round((a - whole) * 100);
  const name = { IQD: "دیناری عێراقی", USD: "دۆلاری ئەمریکی", EUR: "یۆرۆ", TRY: "لیرەی تورکی", GBP: "پاوەند" }[cur] || cur;
  let s = kuWords(whole) + " " + name;
  if (frac && cur !== "IQD") s += " و " + kuWords(frac) + " " + (cur === "USD" ? "سەنت" : "");
  return (neg ? "کەم " : "") + s.trim() + " تەنها";
}
function utf8(s) { try { return unescape(encodeURIComponent(s)); } catch { return s; } }
export function qrSvg(text) {
  if (!QR || !text) return "";
  try { const q = QR(0, "M"); q.addData(utf8(text)); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }); } catch { return ""; }
}
const ph = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
const norm = s => String(s || "").replace(/\s+/g, " ").trim();

/* ======================= remember documents as they load / post ======================= */
const REG = new Map();
if (!window.__kayaPrintFetch) {
  window.__kayaPrintFetch = true;
  const _f = window.fetch.bind(window);
  window.fetch = async (u, o) => {
    const r = await _f(u, o);
    try {
      const s = String(u && u.url || u);
      if (/[?&]r=(doc|post)(&|$)/.test(s)) r.clone().json().then(j => {
        const d = j && j.ok && j.data;
        if (d && d.number) REG.set(d.number, { ...d, _fresh: /r=post/.test(s) ? Date.now() : (REG.get(d.number) || {})._fresh || 0 });
      }).catch(() => {});
    } catch {}
    return r;
  };
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

function docNumber(html) {
  const t = document.createElement("div"); t.innerHTML = html;
  const n = t.querySelector(".sheet-no [dir=ltr], .r-meta b[dir=ltr]");
  return n ? n.textContent.trim() : "";
}
async function context(html, c) {
  const number = docNumber(html), doc = number ? REG.get(number) : null, ctx = { doc, number };
  if (!doc) return ctx;
  const pid = doc.party_id || (doc.data && doc.data.party_id);
  const jobs = [];
  if (pid && c.show_balance && CUST.has(doc.type) && can("customers.view"))
    jobs.push(withTimeout(api("report", { name: "statement", party_id: pid }), 3000).then(r => { ctx.bal = +r.balance || 0; }).catch(() => {}));
  if (pid) jobs.push(withTimeout(api("get", { id: pid }), 2500).then(r => { ctx.party = r || {}; }).catch(() => {}));
  if (pid && c.qr === "statement" && window.kayaPlus && window.kayaPlus.statementLink)
    jobs.push(withTimeout(window.kayaPlus.statementLink(pid, 90), 3000).then(u => { ctx.link = u; }).catch(() => {}));
  await Promise.all(jobs);
  return ctx;
}

/* ======================= building blocks ======================= */
function logoImg(c, cls = "sp-logo") {
  if (!c._logo) return "";
  return `<img class="${cls}${c.logo_round ? " round" : ""}" src="${esc(c._logo)}" alt="" style="--ls:${+c.logo_size || 78}px">`;
}
function contactsA4(c) {
  return [...c._phones.map(p => `<span class="sp-ci"><i>☎</i>${ph(p)}</span>`),
    c._address && `<span class="sp-ci"><i>📍</i>${esc(c._address)}</span>`,
    c.email && `<span class="sp-ci"><i>✉</i>${ph(c.email)}</span>`,
    c.website && `<span class="sp-ci"><i>🌐</i>${ph(c.website)}</span>`].filter(Boolean).join("");
}
function socials(c, txt = false) {
  const a = [c.wa && [txt ? "WhatsApp" : "🟢", c.wa], c.ig && [txt ? "Instagram" : "📷", "@" + String(c.ig).replace(/^@/, "")], c.fb && [txt ? "Facebook" : "📘", c.fb], c.tt && [txt ? "TikTok" : "🎵", "@" + String(c.tt).replace(/^@/, "")]].filter(Boolean);
  return a.map(([k, v]) => `<span class="sp-so"><i>${k}</i>${ph(v)}</span>`).join("");
}
export function headA4(c) {
  const nm = `<div class="sp-nm"><h1>${esc(c._name)}</h1>${c.name2 ? `<div class="sp-n2" dir="auto">${esc(c.name2)}</div>` : ""}${c._slogan ? `<div class="sp-sl">${esc(c._slogan)}</div>` : ""}${c._lines.map(l => `<div class="sp-ln">${esc(l)}</div>`).join("")}</div>`;
  const ct = c.h_contacts ? `<div class="sp-cts">${contactsA4(c)}</div>` : "";
  switch (c.h_layout) {
    case "image": return c.h_image ? `<header class="sp-h sp-h-image"><img src="${esc(c.h_image)}" alt=""></header>` : `<header class="sp-h sp-h-center">${logoImg(c)}${nm}${ct}</header>`;
    case "center": return `<header class="sp-h sp-h-center">${logoImg(c)}${nm}${ct}</header>`;
    case "banner": return `<header class="sp-h sp-h-banner"><div class="sp-bn-top">${c._logo ? `<span class="sp-lbox">${logoImg(c)}</span>` : ""}${nm}</div>${ct}</header>`;
    case "modern": return `<header class="sp-h sp-h-modern"><div class="sp-md-a">${logoImg(c)}${nm}</div>${ct}</header>`;
    case "minimal": return `<header class="sp-h sp-h-minimal"><b>${esc(c._name)}</b>${c._slogan ? `<span>${esc(c._slogan)}</span>` : ""}<span class="sp-cts">${contactsA4(c)}</span></header>`;
    default: return `<header class="sp-h sp-h-split"><div class="sp-brand">${logoImg(c)}${nm}</div>${ct}</header>`;
  }
}
function band({ title, number, date, sub, bc, extra }) {
  if (!title && !number) return "";
  return `<div class="sp-tb"><div class="sp-tt"><b>${esc(title || "")}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div><div class="sp-tm">${number ? `<span><small>ژمارە</small><b dir="ltr">${esc(number)}</b></span>` : ""}${date ? `<span><small>بەروار</small><b dir="ltr">${esc(date)}</b></span>` : ""}${extra || ""}${bc ? `<span class="sp-bc">${bc}</span>` : ""}</div></div>`;
}
function qrFor(c, ctx) {
  const d = ctx.doc;
  const text = c.qr === "wa" ? ((c.wa || c._phones[0]) ? "https://wa.me/" + waPhone(c.wa || c._phones[0]) : "")
    : c.qr === "web" ? (c.website ? (/^https?:/.test(c.website) ? c.website : "https://" + c.website) : "")
    : c.qr === "statement" ? (ctx.link || "")
    : c.qr === "doc" ? (d ? `${c._name}\n${d.number}\n${d.date}\n${num(d.total)} ${d.currency || base()}` : "")
    : c.qr === "custom" ? c.qr_text : "";
  const svg = qrSvg(text);
  const cap = { wa: "واتسئاپ", web: "ماڵپەڕ", statement: "کەشف حسابەکەت", doc: "زانیاری پسوولە", custom: "" }[c.qr] || "";
  return svg ? `<div class="sp-qr">${svg}${cap ? `<small>${cap}</small>` : ""}</div>` : "";
}
export function footA4(c, ctx) {
  if (c.f_layout === "none") return c.powered ? `<div class="sp-pw">${esc(ED().powered || "Kaya POS & ERP · KayaPC · www.kayapc.org")}</div>` : "";
  if (c.f_layout === "image" && c.f_image) return `<footer class="sp-f sp-f-image"><img src="${esc(c.f_image)}" alt="">${c.powered ? `<div class="sp-pw">${esc(ED().powered || "Kaya POS & ERP · www.kayapc.org")}</div>` : ""}</footer>`;
  const qr = qrFor(c, ctx), so = socials(c);
  const thx = c._thanks ? `<div class="sp-thx">${esc(c._thanks)}</div>` : "";
  const terms = c.f_terms ? `<div class="sp-terms">${esc(c.f_terms).replace(/\n/g, "<br>")}</div>` : "";
  const bank = c.bank ? `<div class="sp-bank"><b>💳 پارەدان:</b> ${esc(c.bank).replace(/\n/g, " · ")}</div>` : "";
  const pw = c.powered ? `<div class="sp-pw">${esc(ED().powered || "Kaya POS & ERP · KayaPC · www.kayapc.org")}</div>` : "";
  if (c.f_layout === "cards") return `<footer class="sp-f sp-f-cards">${thx}<div class="sp-fc"><div><h5>پەیوەندی</h5>${contactsA4(c)}</div><div><h5>پارەدان و مەرجەکان</h5>${c.bank ? `<p>${esc(c.bank).replace(/\n/g, "<br>")}</p>` : ""}${c.f_terms ? `<p class="sp-terms">${esc(c.f_terms).replace(/\n/g, "<br>")}</p>` : ""}</div><div class="sp-fq">${qr}<div class="sp-sos">${so}</div></div></div>${pw}</footer>`;
  if (c.f_layout === "lines") return `<footer class="sp-f sp-f-lines">${thx}${terms}${bank}<div class="sp-fl">${contactsA4(c)}${so}</div>${qr}${pw}</footer>`;
  return `<footer class="sp-f sp-f-bar">${thx}${terms}<div class="sp-fbar"><div class="sp-fbar-a">${contactsA4(c)}${so}${bank}</div>${qr}</div>${pw}</footer>`;
}
function balRows(ctx, R = false) {
  const d = ctx.doc;
  if (ctx.bal == null || !d) return "";
  const b = +ctx.bal, fresh = d._fresh && Date.now() - d._fresh < 30 * 60e3, rows = [];
  const fm = v => money(v);
  if (fresh && d.type === "sale") {
    const rem = Math.max(0, (+d.total_base || 0) - ((+d.paid_base || 0) - (+((d.data || {}).change_base) || 0)));
    if (Math.abs(b) < .5 && rem < .5) return "";
    rows.push(["قەرزی پێشوو", fm(b - rem)], ["قەرزی ئەم پسوولەیە", fm(rem)], ["کۆی قەرزی ماوە", fm(b), "g"]);
  } else if (fresh && d.type === "payment_in") {
    rows.push(["قەرزی پێشوو", fm(b + (+d.total_base || 0))], ["پارەی وەرگیراو", fm(+d.total_base || 0)], ["قەرزی ماوە", fm(b), "g"]);
  } else {
    if (Math.abs(b) < .5) return "";
    rows.push([b > 0 ? `قەرزی کڕیار تا ${today()}` : `باڵانسی پێشەکی کڕیار`, fm(Math.abs(b)), "g"]);
  }
  return `<div class="${R ? "sp-rbal" : "sp-bal"}">${rows.map(([k, v, g]) => `<div class="${g ? "g" : ""}"><span>${k}</span><b>${v}</b></div>`).join("")}</div>`;
}
function wordsBox(c, ctx, R = false) {
  const d = ctx.doc;
  if (!c.show_words || !d || !(+d.total)) return "";
  return `<div class="${R ? "sp-rw" : "sp-words"}"><small>بە پیت:</small> ${esc(amountWords(d.total, d.currency))}</div>`;
}
const STATUS = { paid: ["✓ پارەدراوە", "good"], unpaid: ["قەرز", "bad"], partial: ["بەشێکی دراوە", "warn"], void: ["هەڵوەشاوەتەوە", "bad"], open: ["کراوە", "info"] };
function watermark(c, ctx) {
  if (c.watermark === "logo" && c._logo) return `<div class="sp-wm sp-wm-logo"><img src="${esc(c._logo)}" alt=""></div>`;
  if (c.watermark !== "status" || !ctx.doc) return "";
  const s = STATUS[ctx.doc.status];
  return s && ["sale", "purchase", "sale_return", "order", "quote"].includes(ctx.doc.type) ? `<div class="sp-wm sp-wm-${s[1]}"><span>${s[0]}</span></div>` : "";
}

/* thermal receipt */
export function headR(c) {
  return `<div class="sp-rh sp-rh-${c.r_style}">${c.r_logo && c._logo ? `<img class="r-logo" src="${esc(c._logo)}" alt="">` : ""}<b class="sp-rn">${esc(c._name)}</b>${c.name2 ? `<div class="sp-rn2" dir="auto">${esc(c.name2)}</div>` : ""}${c._slogan ? `<div class="sp-rs">${esc(c._slogan)}</div>` : ""}${c._lines.map(l => `<div class="sp-rs">${esc(l)}</div>`).join("")}${c._phones.length ? `<div class="sp-rp">${c._phones.map(ph).join(" · ")}</div>` : ""}${c._address ? `<div class="sp-rs">${esc(c._address)}</div>` : ""}</div>`;
}
function footR(c, ctx, bc) {
  const qr = c.r_qr ? qrFor(c, ctx) : "", so = socials(c, true);
  return `<div class="sp-rf">${c._thanks ? `<b class="sp-rthx">${esc(c._thanks)}</b>` : ""}${c.f_terms ? `<div class="sp-rterms">${esc(c.f_terms).replace(/\n/g, "<br>")}</div>` : ""}${c.bank ? `<div class="sp-rs">💳 ${esc(c.bank).replace(/\n/g, " · ")}</div>` : ""}${so ? `<div class="sp-rso">${so}</div>` : ""}${qr}${c.r_barcode && bc ? bc : ""}${c.powered ? `<small class="sp-rpw">Shova · kayapc.org</small>` : ""}</div>`;
}

/* ======================= transform a print job ======================= */
function transformA4(root, c, ctx) {
  const d = ctx.doc, names = [coName(), c._name].map(norm).filter(Boolean);
  const sh = root.querySelector(".sheet-head");
  if (sh) {
    const no = sh.querySelector(".sheet-no"), tt = sh.querySelector(".sheet-title");
    let title = "", number = "", date = "", sub = "", bc = "";
    if (no) { title = (no.querySelector("b") || {}).textContent || ""; number = (no.querySelector("[dir=ltr]") || {}).textContent || ""; date = (no.children[2] || {}).textContent || ""; bc = (no.querySelector("svg") || {}).outerHTML || ""; }
    if (tt) { title = (tt.querySelector("h3") || {}).textContent || ""; sub = (tt.querySelector(".muted") || {}).textContent || ""; }
    if (d && c.titles[d.type]) title = c.titles[d.type];
    const extra = d && c.show_cashier && d.data && d.data.user_name ? `<span><small>کارمەند</small><b>${esc(d.data.user_name)}</b></span>` : "";
    sh.outerHTML = headA4(c) + band({ title, number, date, sub, bc: c.show_barcode ? bc : "", extra });
  } else {
    const f = root.firstElementChild;
    if (f && f.tagName === "H2" && names.includes(norm(f.textContent))) {
      const h3 = f.nextElementSibling && f.nextElementSibling.tagName === "H3" ? f.nextElementSibling : null;
      const title = h3 ? h3.textContent : "";
      if (h3) h3.remove();
      f.outerHTML = headA4(c) + band({ title, date: today() });
    } else root.insertAdjacentHTML("afterbegin", headA4(c));
  }
  // party phone in the info row
  const meta = root.querySelector(".sheet-meta");
  if (meta && d && d.data && c.show_phone && d.data.party_phone) meta.insertAdjacentHTML("beforeend", `<div><small>تەلەفۆن</small><b dir="ltr">${esc(d.data.party_phone)}</b></div>`);
  // totals in words + customer balance
  const tot = root.querySelector(".sheet-tot");
  const ex = wordsBox(c, ctx) + balRows(ctx);
  if (tot && ex) tot.insertAdjacentHTML("afterend", `<div class="sp-extra">${ex}</div>`);
  // signatures + stamp
  const sg = root.querySelector(".sheet-sign");
  if (sg) {
    if (!c.sign) sg.remove();
    else {
      const labels = String(c.sign_labels || "").split(/[·|,،]/).map(x => x.trim());
      [...sg.children].forEach((b, i) => { const sp = b.querySelector("span"); if (sp && labels[i]) sp.textContent = labels[i]; });
      if (c.stamp && sg.lastElementChild) sg.lastElementChild.insertAdjacentHTML("beforeend", `<img class="sp-stamp" src="${esc(c.stamp)}" alt="">`);
    }
  }
  // the core prints settings.receipt_footer as a last small line — the footer now carries it
  const last = root.lastElementChild;
  if (last && last.matches("p.muted.sm.center") && c.f_layout !== "none") last.remove();
  root.insertAdjacentHTML("beforeend", footA4(c, ctx));
  root.insertAdjacentHTML("afterbegin", watermark(c, ctx));
}
function transformR(rc, c, ctx) {
  const d = ctx.doc;
  const title = d && c.titles[d.type] ? c.titles[d.type] : "";
  const sh = rc.querySelector(".sheet-head");
  const rcs = [...rc.children].filter(e => e.classList.contains("r-c"));
  const H = headR(c);
  if (sh) {
    const tt = sh.querySelector(".sheet-title h3"), sub = sh.querySelector(".sheet-title .muted");
    sh.outerHTML = H + `<div class="sp-rt">${esc(tt ? tt.textContent : "")}${sub ? `<small>${esc(sub.textContent)}</small>` : ""}</div>`;
  } else if (rcs.length) rcs[0].outerHTML = H + (title ? `<div class="sp-rt">${esc(title)}</div>` : "");
  else rc.insertAdjacentHTML("afterbegin", H);
  const meta = rc.querySelector(".r-meta");
  if (meta) {
    const sp = [...meta.children];
    if (!c.show_time && sp[1]) sp[1].textContent = sp[1].textContent.replace(/\s+\d{1,2}:\d{2}$/, "");
    if (!c.show_cashier && sp[2]) sp[2].remove();
    if (c.show_phone && d && d.data && d.data.party_phone) meta.insertAdjacentHTML("beforeend", `<span>📞 ${ph(d.data.party_phone)}</span>`);
  }
  const tot = rc.querySelector(".r-tot");
  const ex = wordsBox(c, ctx, true) + balRows(ctx, true);
  if (tot && ex) tot.insertAdjacentHTML("afterend", ex);
  const foot = rcs.length > 1 ? rcs[rcs.length - 1] : null;
  const bc = foot ? ((foot.querySelector("svg.bc") || {}).outerHTML || "") : "";
  if (foot) foot.outerHTML = footR(c, ctx, bc); else rc.insertAdjacentHTML("beforeend", footR(c, ctx, ""));
  rc.style.fontSize = (+c.r_font || 100) + "%";
}
export function fmtOf(cls) { const r = /receipt-mode\s+w(\d+)/.exec(cls); return r ? "r" + r[1] : (/(a5|a3|letter)-mode/.exec(cls) || [, "a4"])[1]; }
const clsOf = (fmt, dark) => (fmt.startsWith("r") ? "receipt-mode w" + fmt.slice(1) : fmt + "-mode a4-mode") + (dark ? " ink-dark" : "");
function pageH(fmt, c) { const h = { a4: 297, a5: 210, a3: 420, letter: 279 }[fmt] || 297; return c.lh_on && c.lh_image ? `${h - 1}mm` : `${h - 2 * (+c.margin || 10) - 2}mm`; }
const STATUS_CHIP = { paid: ["✓ پارەدراوە", "good"], unpaid: ["قەرز", "bad"], partial: ["بەشێکی دراوە", "warn"], void: ["هەڵوەشاوە", "bad"], open: ["کراوە", "info"], closed: ["داخراو", "info"], converted: ["گۆڕدرا", "info"] };
function docOpts(d, c, ctx, st, R) {
  const th = themeOf(c.theme), s = STATUS_CHIP[d.status];
  if (R) return { kind: st.kind, head: headR(c), foot: footR(c, ctx, c.r_barcode ? barcodeSVG(d.number, 34) : ""), words: wordsBox(c, ctx, true), balance: balRows(ctx, true) };
  const qr = qrFor(c, ctx);
  return { kind: st.kind || defaultKind(d), official: st.official, off: st.off || {}, words: amountWords, balance: balRows(ctx), qr,
    status: s && ["sale", "purchase", "sale_return", "quote", "order", "po"].includes(d.type) ? `<div class="sd-st sd-st-${s[1]}">${s[0]}</div>` : "",
    bc: barcodeSVG(d.number, 30), foot: docFooter(c, th, th.head === "sidebar" ? "" : qr, socials(c)), wm: watermark(c, ctx) };
}
function pageCss(fmt, c, land, lh) {
  const m = lh ? "0" : fmt.startsWith("r") ? `${+c.r_margin || 0}mm` : `${+c.margin || 10}mm`;
  let s = fmt.startsWith("r") ? `@page{size:${fmt.slice(1)}mm auto;margin:${m}}` : `@page{size:${{ a5: "A5", a3: "A3", letter: "letter" }[fmt] || "A4"} ${land ? "landscape" : "portrait"};margin:${m}}`;
  if (!fmt.startsWith("r") && c.page_no && !lh) s += `@page{@bottom-center{content:counter(page) " / " counter(pages);font-size:8pt;color:#777}}`;
  return s;
}
/** job = original #print-area html/class/page; returns the branded html for the chosen paper */
export function build(job, ctx, c, st) {
  const t = document.createElement("div"); t.innerHTML = job.html;
  let copies = [...t.children].filter(e => e.classList.contains("print-copy"));
  if (!copies.length) copies = [t];
  const first = copies[0].cloneNode(true);
  first.querySelectorAll(".pw-foot").forEach(e => e.remove());
  const n = Math.max(1, Math.min(5, st.copies || copies.length));
  const labels = String(c.copy_labels || "").split(/[·|,،]/).map(x => x.trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < n; i++) {
    const cp = first.cloneNode(true);
    const rc = cp.querySelector(".rcpt"), d = ctx.doc;
    if (d && (d.data && (d.data.lines || []).length || VOUCHER.has(d.type)) && !job.raw) {
      const o = docOpts(d, c, ctx, st, st.fmt.startsWith("r"));
      cp.innerHTML = st.fmt.startsWith("r") ? renderReceipt(d, c, ctx, o) : renderDoc(d, c, ctx, o);
      if (!st.fmt.startsWith("r")) { const sd = cp.querySelector(".sd"); if (sd) sd.style.setProperty("--ph", pageH(st.fmt, c)); }
    } else if (rc) transformR(rc, c, ctx);
    else {
      let a = cp.querySelector(".a4");
      if (!a) { cp.innerHTML = `<div class="a4 sp-rep">${cp.innerHTML}</div>`; a = cp.firstElementChild; }
      transformA4(a, c, ctx); a.classList.add("sp-doc"); a.style.fontSize = (+c.font || 100) + "%";
    }
    const lab = n > 1 && labels[i] ? `<div class="sp-copy">${esc(labels[i])}</div>` : "";
    out.push(`<div class="print-copy sp-copy-wrap${i ? " pb" : ""}" style="--sp-ac:${esc(c.accent || themeOf(c.theme).a)}">${lab}${cp.innerHTML}</div>`);
  }
  const land = /landscape/.test(job.page || "");
  return { html: out.join(""), cls: clsOf(st.fmt, /ink-dark/.test(job.cls)), page: pageCss(st.fmt, c, land, !!(ctx.doc && c.lh_on && c.lh_image && !st.fmt.startsWith("r"))), copies: out };
}

/* ======================= printing + preview ======================= */
const _print = window.print.bind(window);
function browserPrint(res) {
  const area = document.getElementById("print-area");
  let pg = document.getElementById("print-page");
  if (!pg) { pg = document.createElement("style"); pg.id = "print-page"; document.head.appendChild(pg); }
  area.className = res.cls; area.innerHTML = res.html; pg.textContent = res.page;
  document.body.classList.add("printing");
  const done = () => document.body.classList.remove("printing");
  const imgs = [...area.querySelectorAll("img")].filter(i => !i.complete).map(i => new Promise(r => { i.onload = i.onerror = r; }));
  Promise.race([Promise.all(imgs), new Promise(r => setTimeout(r, 1500))]).then(() => setTimeout(() => {
    try { _print(); } finally { window.addEventListener("afterprint", done, { once: true }); setTimeout(done, 2000); }
  }, 60));
}
/** rule key for the automatic printer assignment */
function jobKey(ctx, st) {
  const d = ctx.doc;
  if (!d) return st.fmt.startsWith("r") ? "sale_r" : "report";
  if (st.fmt.startsWith("r") && d.type === "sale") return "sale_r";
  if (["delivery", "handover"].includes(st.kind)) return "delivery";
  if (["purchase", "po", "purchase_return"].includes(d.type)) return "purchase";
  if (["payment_out", "expense", "cash_out"].includes(d.type)) return "payment_out";
  return d.type;
}
/** print through the chosen printer: Kaya Print Agent (silent) when set up, otherwise the browser dialog */
async function sendJob(res, ctx, st, prof) {
  const d = ctx.doc || {}, meta = { id: d.id || "", number: st.batch ? st.batch : d.number || "", type: d.type || "report", kind: st.kind || "", fmt: st.fmt, copies: 1, drawer: st.drawer };
  if (prof && prof.mode !== "dialog") {
    try {
      await agentPrint(res, st.fmt, prof, meta);
      logPrint({ ...meta, printer: prof.label || prof.name, copies: (+prof.copies || 1) * res.copies.length, status: "ok", user: (S.boot.user || {}).name, theme: cfg().theme });
      toast(`⎙ نێردرا بۆ ${prof.label || prof.name}`, "good");
      return;
    } catch (e) {
      logPrint({ ...meta, printer: prof.label || prof.name, status: "fail", error: agentErr(e), user: (S.boot.user || {}).name });
      toast("⚠ " + agentErr(e) + " — پەنجەرەی چاپی وێبگەڕ دەکرێتەوە", "warn");
    }
  }
  logPrint({ ...meta, printer: "🖥 وێبگەڕ", copies: res.copies.length, status: "ok", user: (S.boot.user || {}).name, theme: cfg().theme });
  browserPrint(res);
}
window.print = () => {
  const area = document.getElementById("print-area");
  if (window.shovaPrint && window.shovaPrint !== window.kayaPrint) return _print(); // an edition with its own print studio
  if (!area || !document.body.classList.contains("printing") || area.dataset.sp === "skip") return _print();
  const job = { html: area.innerHTML, cls: area.className, page: (document.getElementById("print-page") || {}).textContent || "" };
  // barcode labels, gift cards and kitchen tickets keep their exact layout (but may go to the label printer)
  const isLabel = /class="[^"]*\b(labels-sheet|lbl|gcard|kot|no-brand)\b/.test(job.html);
  const c = cfg(), isPos = /^#\/pos/.test(location.hash);
  if (isLabel) {
    const prof = ruleFor("label");
    if (!prof || prof.mode === "dialog") return _print();
    return sendJob({ html: job.html, cls: job.cls, page: job.page, copies: [job.html] }, {}, { fmt: prof.kind }, prof);
  }
  const want = c.preview === "always" || (c.preview === "docs" && !isPos);
  context(job.html, c).catch(() => ({})).then(ctx => {
    ctx = ctx || {};
    const st = { fmt: fmtOf(job.cls), copies: Math.max(1, (job.html.match(/class="print-copy/g) || []).length), kind: ctx.doc ? defaultKind(ctx.doc) : "", drawer: isPos };
    const off = ctx.doc && offLoad(ctx.doc.number); if (off) { st.off = off; st.official = !!off._on; }
    if (!want) {
      const prof = ruleFor(jobKey(ctx, st), st.fmt);
      if (prof && /^r/.test(prof.kind || "") !== st.fmt.startsWith("r") && !st.fmt.startsWith("r")) st.fmt = prof.kind;
      if (prn().dedupe && ctx.doc && recentlyPrinted(ctx.doc.number, 20000) && !confirm(`پسوولەی ${ctx.doc.number} ئێستا چاپ کرا. دووبارە چاپی بکەیتەوە؟`)) return;
      return sendJob(build(job, ctx, c, st), ctx, st, prof);
    }
    preview(job, ctx, st);
  });
};

/* ---------- reprint & batch printing: always from the server's stored document (original values) ---------- */
const stub = (n, R) => R ? `<div class="print-copy"><div class="rcpt"><div class="r-meta"><b dir="ltr">${esc(n)}</b></div></div></div>` : `<div class="print-copy"><div class="a4"><div class="sheet-no"><b></b><div dir="ltr">${esc(n)}</div></div></div></div>`;
export async function reprintDoc(id, fmt = "a4") {
  const d = await api("doc", { id }); REG.set(d.number, { ...d, _fresh: 0 });
  printHtml(stub(d.number, fmt.startsWith("r")).replace(/^<div class="print-copy">|<\/div>$/g, ""), { format: fmt, receipt: fmt.startsWith("r") });
}
export async function printDocs(ids, { fmt = "a4", kind = "", prof = null, onStep } = {}) {
  const c = cfg(), docs = [];
  for (const [i, id] of ids.entries()) { const d = await api("doc", { id }); docs.push(d); REG.set(d.number, { ...d, _fresh: 0 }); onStep && onStep(i + 1, ids.length); }
  const parts = [];
  for (const d of docs) {
    const ctx = await context(stub(d.number), c).catch(() => ({ doc: d }));
    const st = { fmt, copies: 1, kind: kind && kindsFor(d.type).includes(kind) ? kind : defaultKind(d) };
    parts.push(build({ html: stub(d.number, fmt.startsWith("r")), cls: clsOf(fmt), page: "" }, ctx, c, st));
  }
  if (!parts.length) return;
  const copies = parts.flatMap(r => r.copies).map((h, i) => i ? h.replace('class="print-copy sp-copy-wrap"', 'class="print-copy sp-copy-wrap pb"') : h);
  const res = { html: copies.join(""), cls: parts[0].cls, page: parts[0].page, copies };
  return sendJob(res, { doc: docs[0] }, { fmt, kind, batch: `${docs.length} بەڵگە (${docs[0].number} …)` }, prof);
}

/* official / government details are kept per document number (and the last ones as a starting point) */
const OFFK = "kaya_off_";
function offLoad(n) { try { return n ? JSON.parse(localStorage.getItem(OFFK + n) || "null") : null; } catch { return null; } }
function offSave(n, o) { try { localStorage.setItem(OFFK + n, JSON.stringify(o)); localStorage.setItem(OFFK + "_last", JSON.stringify({ ...o, letter_no: "", delivery_ref: "", po_no: "" })); } catch {} }
const OFF_FIELDS = [["ministry", "وەزارەت"], ["directorate", "بەڕێوەبەرایەتی"], ["department", "فەرمانگە / بەش"], ["letter_no", "ژمارەی نووسراوی فەرمی"], ["contract_no", "ژمارەی گرێبەست"],
  ["po_no", "ژمارەی داواکاری کڕین (PO)"], ["tender_no", "ژمارەی تەندەر"], ["delivery_ref", "ژمارەی گەیاندن"], ["delivery_date", "بەرواری گەیاندن"], ["recipient", "ناوی وەرگر"], ["representative", "نوێنەری ڕێگەپێدراو"]];
function offDialog(number, cur, done) {
  const v = { ...(JSON.parse(localStorage.getItem(OFFK + "_last") || "{}")), ...(cur || {}) };
  const m = modal("🏛 زانیاری فەرمی / حکومی", `<p class="muted sm">تەنها زانیارییەک کە خۆت دەینووسیت چاپ دەکرێت — هیچ مۆر یان ژمارەیەکی فەرمی دروست ناکرێت.</p><div class="grid-form">${OFF_FIELDS.map(([k, l]) => `<label class="fld"><span>${l}</span><input data-o="${k}" value="${esc(v[k] || "")}" ${/_no|ref|date/.test(k) ? 'dir="ltr"' : ""}></label>`).join("")}</div>`,
    { wide: true, foot: `<button class="btn ghost" id="of-off">بێ زانیاری فەرمی</button><button class="btn primary" id="of-ok">✓ دانان</button>` });
  m.$("#of-ok").onclick = () => { const o = { _on: true }; m.$$("[data-o]").forEach(i => { o[i.dataset.o] = i.value.trim(); }); offSave(number, o); m.close(); done(o); };
  m.$("#of-off").onclick = () => { offSave(number, { _on: false }); m.close(); done(null); };
}

function paperHtml(res, fmt) {
  return res.copies.map(h => `<div class="spv-paper spv-${fmt}${/sd-lhm/.test(h) ? " spv-lh" : ""}">${h}</div>`).join("");
}
function fitZoom(stage, fmt) {
  const mm = { a4: 210, a5: 148, a3: 297, letter: 216, r80: 80, r58: 58, r100: 100 }[fmt] || 210;
  const px = mm * 3.7795 + 24, w = stage.clientWidth - 24;
  return Math.min(1.25, Math.max(.3, w / px));
}
function preview(job, ctx, st) {
  const isR = st.fmt.startsWith("r"), d = ctx.doc;
  const ov = {}, P = prn();
  let prof = ruleFor(jobKey(ctx, st), st.fmt);
  const T = (k, l) => `<button class="chip-btn" data-t="${k}">${l}</button>`;
  const kinds = d && !isR ? kindsFor(d.type) : d ? kindsFor(d.type).filter(k => !["official", "handover"].includes(k)) : [];
  const m = modal("👁 پێشبینینی چاپ" + (d ? " · " + d.number : ""), `<div class="spv">
    <div class="spv-bar">
      <div class="seg sm" id="spv-f">${(isR ? [["r80", "80mm"], ["r58", "58mm"], ["r100", "100mm"]] : [["a4", "A4"], ["a5", "A5"], ["letter", "Letter"]]).map(([k, l]) => `<button data-f="${k}" class="${k === st.fmt ? "on" : ""}">${l}</button>`).join("")}</div>
      ${kinds.length > 1 ? `<select id="spv-k" class="mini" title="جۆری بەڵگە">${kinds.map(k => `<option value="${k}" ${k === st.kind ? "selected" : ""}>${(KIND_TITLES[k] || [k])[0]}</option>`).join("")}</select>` : ""}
      ${!isR && d ? `<select id="spv-th" class="mini" title="دیزاین">${THEMES.map(t => `<option value="${t.id}" ${t.id === cfg().theme ? "selected" : ""}>🎨 ${t.n}</option>`).join("")}</select>` : ""}
      ${!isR && d && !VOUCHER.has(d.type) ? `<button class="btn ghost sm" id="spv-of">🏛 فەرمی${st.official ? " ✓" : ""}</button>` : ""}
      <div class="spv-cp"><span>کۆپی</span><button class="icon-btn sm" data-c="-1">−</button><b id="spv-n">${st.copies}</b><button class="icon-btn sm" data-c="1">＋</button></div>
      <div class="seg sm" id="spv-z"><button data-z="fit" class="on">پڕ</button><button data-z="1">100%</button></div>
      <div class="spv-tg">${T("show_balance", "💳 قەرز")}${T("show_words", "🔤 بە پیت")}${T("show_usd", "💵 $")}${isR ? T("r_qr", "▦ QR") + T("r_logo", "🖼 لۆگۆ") : T("sign", "✍ واژۆ") + T("watermark", "💧 مۆر") + (cfg().lh_image ? T("lh_on", "📄 Letterhead") : "")}</div>
      ${can("admin.settings") ? `<a class="btn ghost sm" href="#/printset" data-close>🎨 دیزاین</a>` : ""}
    </div>
    <div class="spv-stage" id="spv-s"><div class="spv-zoom" id="spv-p"></div></div></div>`,
    { wide: true, cls: "spv-modal", foot: `<label class="spv-prn">🖨 <select id="spv-pr"><option value="">🖥 پەنجەرەی چاپی وێبگەڕ / PDF</option>${P.printers.map(x => `<option value="${x.id}" ${prof && prof.id === x.id ? "selected" : ""}>${esc(x.label || x.name)} · ${KINDS[x.kind] || ""}</option>`).join("")}</select><i id="spv-ag" class="spv-dot"></i></label>
      <a class="btn ghost sm" href="#/printers" data-close>⚙</a><span class="grow"></span><button class="btn ghost" id="spv-x">داخستن</button><button class="btn primary" id="spv-go">⎙ چاپکردن</button>` });
  let zoom = "fit", res;
  const tog = () => m.$$("[data-t]").forEach(b => { const c = cfg(ov), k = b.dataset.t; b.classList.toggle("on", k === "watermark" ? c.watermark !== "none" : !!c[k]); });
  const draw = () => {
    res = build(job, ctx, cfg(ov), st);
    const s = m.$("#spv-s"), p = m.$("#spv-p");
    p.innerHTML = paperHtml(res, st.fmt);
    p.style.zoom = zoom === "fit" ? fitZoom(s, st.fmt) : 1;
    tog();
  };
  const dot = async () => { const el = m.$("#spv-ag"); if (!el) return; if (!P.printers.length) { el.className = "spv-dot"; el.title = ""; return; } const a = await agentStatus(); el.className = "spv-dot " + (a.ok ? "on" : "off"); el.title = a.ok ? "ئەجێنتی چاپ ئامادەیە" : agentErr(a.error || "agent_offline"); };
  m.$("#spv-f").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; st.fmt = b.dataset.f; m.$$("#spv-f button").forEach(x => x.classList.toggle("on", x === b)); draw(); };
  m.$("#spv-z").onclick = e => { const b = e.target.closest("[data-z]"); if (!b) return; zoom = b.dataset.z; m.$$("#spv-z button").forEach(x => x.classList.toggle("on", x === b)); draw(); };
  if (m.$("#spv-k")) m.$("#spv-k").onchange = e => { st.kind = e.target.value; if (st.kind === "official") st.official = true; prof = ruleFor(jobKey(ctx, st), st.fmt) || prof; if (prof) m.$("#spv-pr").value = prof.id; draw(); };
  if (m.$("#spv-th")) m.$("#spv-th").onchange = e => { ov.theme = e.target.value; ov.accent = ""; ov.accent2 = ""; draw(); };
  if (m.$("#spv-of")) m.$("#spv-of").onclick = () => offDialog(d.number, st.off, o => { st.off = o || {}; st.official = !!o; m.$("#spv-of").textContent = "🏛 فەرمی" + (o ? " ✓" : ""); draw(); });
  m.el.querySelector(".spv-cp").onclick = e => { const b = e.target.closest("[data-c]"); if (!b) return; st.copies = Math.max(1, Math.min(5, st.copies + +b.dataset.c)); m.$("#spv-n").textContent = st.copies; draw(); };
  m.$(".spv-tg").onclick = e => { const b = e.target.closest("[data-t]"); if (!b) return; const k = b.dataset.t, c = cfg(ov); if (k === "watermark") ov.watermark = c.watermark === "none" ? "status" : "none"; else ov[k] = !c[k]; draw(); };
  m.$("#spv-pr").onchange = e => { prof = P.printers.find(x => x.id === e.target.value) || null; if (prof && prof.kind && /^r/.test(prof.kind) === isR && prof.kind !== st.fmt && (KINDS[prof.kind])) { st.fmt = prof.kind; m.$$("#spv-f button").forEach(x => x.classList.toggle("on", x.dataset.f === st.fmt)); draw(); } dot(); };
  m.$("#spv-x").onclick = () => m.close();
  m.$$("[data-close]").forEach(a => a.addEventListener("click", () => m.close()));
  m.$("#spv-go").onclick = () => {
    if (prn().dedupe && d && recentlyPrinted(d.number, 20000) && !confirm(`${d.number} ئێستا چاپ کرا. دووبارە؟`)) return;
    m.close(); sendJob(res, ctx, st, prof);
  };
  const ro = window.ResizeObserver ? new ResizeObserver(() => { const p = m.$("#spv-p"), sg = m.$("#spv-s"); if (!p || !sg || !sg.isConnected) { ro && ro.disconnect(); return; } if (zoom === "fit") p.style.zoom = fitZoom(sg, st.fmt); }) : null; // closed preview: stop watching
  ro && ro.observe(m.$("#spv-s"));
  draw(); dot();
  setTimeout(() => m.$("#spv-go").focus(), 60);
}

/* ======================= designer page #/printset ======================= */
function sampleDoc(kind) {
  const cur = base(), credit = ["credit", "delivery", "official", "long"].includes(kind);
  if (kind === "pay") return { id: "s", type: "payment_in", number: "RCV-000128", date: today(), status: "posted", currency: cur, rate: 1, total: 300000, total_base: 300000, paid_base: 300000, party_id: "s", _fresh: Date.now(),
    data: { party_name: "هێمن ئەحمەد (وەستا)", party_phone: "07701234567", user_name: (S.boot.user || {}).name, note: "دانەوەی قەرز", payments: [{ cashbox: "سندوقی سەرەکی", amount: 300000, currency: cur }] } };
  const lines = (ED().sample || [["کاڵای یەکەم", 1, 850000], ["کاڵای دووەم", 3, 145000], ["کاڵای سێیەم (مەتر)", 20, 4500], ["پارچەی یەدەک", 20, 1500], ["خزمەتگوزاری دامەزراندن", 1, 30000]]).map(([name, qty, price]) => ({ name, qty, price, total: qty * price }));
  if (kind === "long") { const extra = ED().sample_more || ["کاڵای A", "کاڵای B", "کاڵای C", "کاڵای D", "پارچەی یەدەک", "خزمەتگوزاری", "کاڵای E", "کاڵای F (مەتر)", "کاڵای G", "کاڵای H"];
    for (let i = 0; i < 25; i++) { const n = extra[i % extra.length], q = 1 + (i * 7) % 12, pr = 2500 + ((i * 3797) % 60) * 1000; lines.push({ name: n, qty: q, price: pr, total: q * pr, unit: i % 3 ? "دانە" : "مەتر", discount: i % 9 === 4 ? 5 : 0 }); if (i % 9 === 4) lines[lines.length - 1].total = Math.round(q * pr * .95); } }
  const total = lines.reduce((a, l) => a + l.total, 0), paid = credit ? 500000 : total;
  return { id: "s", type: "sale", number: "INV-000342", date: today(), status: credit ? "partial" : "paid", currency: cur, rate: 1, total, total_base: total, paid_base: paid, party_id: "s", _fresh: Date.now(),
    data: { party_name: credit ? "هێمن ئەحمەد (وەستا)" : "", party_phone: credit ? "07701234567" : "", user_name: (S.boot.user || {}).name, lines, payments: [{ cashbox: "سندوقی سەرەکی", amount: paid, currency: cur }] } };
}
async function sampleJob(kind, fmt) {
  const R = fmt.startsWith("r");
  if (kind === "report") {
    const rows = [["2026-11-02", "INV-000301", 1250000, 0], ["2026-11-10", "RCV-000110", 0, 500000], ["2026-11-24", "INV-000327", 420000, 0], ["2026-12-01", "RCV-000121", 0, 300000]];
    let bal = 0;
    const tb = `<table class="dt"><thead><tr><th>بەروار</th><th>بەڵگە</th><th class="num">زیاد</th><th class="num">کەم</th><th class="num">ماوە</th></tr></thead><tbody>${rows.map(r => { bal += r[2] - r[3]; return `<tr><td>${r[0]}</td><td dir="ltr">${r[1]}</td><td class="num">${r[2] ? num(r[2]) : ""}</td><td class="num">${r[3] ? num(r[3]) : ""}</td><td class="num"><b>${num(bal)}</b></td></tr>`; }).join("")}</tbody></table>`;
    const inner = R ? `<div class="rcpt"><h3>کەشف حساب — هێمن ئەحمەد</h3>${tb}</div>` : `<h2 style="text-align:center">${esc(coName())}</h2><h3 style="text-align:center">کەشف حساب — هێمن ئەحمەد</h3><p>07701234567 · ${today()}</p>${tb}`;
    return { job: { html: `<div class="print-copy">${inner}</div>`, cls: clsOf(fmt), page: "" }, ctx: {} };
  }
  const d = sampleDoc(kind);
  const ctx = { doc: d, bal: ["credit", "long", "official"].includes(kind) ? d.total_base - d.paid_base + 250000 : kind === "pay" ? 885000 : 0, link: location.origin + location.pathname, party: d.data.party_name ? { address: "سلێمانی — بەختیاری", code: "C-0042" } : {} };
  let inner;
  if (R) { const { receiptHtml } = await import("./pos.js"); inner = receiptHtml(d); }
  else { const { docSheet } = await import("./docs.js"); inner = `<div class="a4">${docSheet(d, true)}</div>`; }
  return { job: { html: `<div class="print-copy">${inner}</div>`, cls: clsOf(fmt), page: "" }, ctx };
}
function pickImage({ maxW = 480, maxH = 480, type = "image/png", q = .9 } = {}) {
  return new Promise(res => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return res(null);
      const fr = new FileReader();
      fr.onload = () => { const im = new Image(); im.onload = () => {
        const k = Math.min(1, maxW / im.width, maxH / im.height), cv = document.createElement("canvas");
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        const g = cv.getContext("2d"); if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); }
        g.drawImage(im, 0, 0, cv.width, cv.height); res(cv.toDataURL(type, q)); }; im.onerror = () => res(null); im.src = fr.result; };
      fr.readAsDataURL(f);
    };
    inp.click();
  });
}
const PRESETS = [
  ["classic", "کلاسیک", { h_layout: "split", f_layout: "bar", r_style: "center" }],
  ["center", "ناوەڕاست", { h_layout: "center", f_layout: "lines", r_style: "center" }],
  ["banner", "باندی ڕەنگ", { h_layout: "banner", f_layout: "bar", r_style: "invert" }],
  ["modern", "مۆدێرن", { h_layout: "modern", f_layout: "cards", r_style: "invert" }],
  ["minimal", "سادە", { h_layout: "minimal", f_layout: "lines", r_style: "compact" }],
  ["image", "وێنەی سەروو و خوارەوە", { h_layout: "image", f_layout: "image", r_style: "center" }]];
const COLORS = ["#c2410c", "#b91c1c", "#1d4ed8", "#0f766e", "#111827", "#7c3aed", "#b45309", "#15803d", "#be185d", "#0369a1"];
const getK = (o, k) => k.split(".").reduce((a, x) => (a || {})[x], o);
const setK = (o, k, v) => { const ks = k.split("."), l = ks.pop(); ks.reduce((a, x) => (a[x] = a[x] || {}), o)[l] = v; };

async function designer(el) {
  const admin = can("admin.settings");
  const ed = ED().def || {}, base0 = () => ({ ...DEF, ...ed, titles: { ...DEF.titles, ...(ed.titles || {}) } });
  const D = JSON.parse(JSON.stringify({ ...base0(), ...raw(), titles: { ...base0().titles, ...(raw().titles || {}) } }));
  const st0 = S.boot.settings || {};
  let tab = "style", fmt = "a4", kind = "credit", dirty = false;
  el.innerHTML = `<div class="page-head"><div><h1>🖨 دیزاینی چاپ و پسوولە</h1><p class="muted">سەرەوە و خوارەوەی پسوولە، لۆگۆ، ڕەنگ، ناونیشان و تەلەفۆن — پێشبینینی زیندوو بۆ <bdi dir="ltr">A4</bdi> و پسوولەی <bdi dir="ltr">80 / 58 mm</bdi></p></div>
    <div class="row gap wrap"><a class="btn ghost" href="#/printers">🖨 پرینتەرەکان</a><button class="btn ghost" id="pd-ex">⤓ هەناردن</button>${admin ? `<button class="btn ghost" id="pd-im">⤒ هاوردن</button><button class="btn ghost" id="pd-rs">↺ بنەڕەت</button><button class="btn primary" id="pd-sv">✓ پاشەکەوتکردن</button>` : ""}</div></div>
    ${admin ? "" : `<div class="card pad sm warn-bg">👁 تەنها بینین — گۆڕینی دیزاین بۆ خاوەن/بەڕێوەبەرە.</div>`}
    <div class="pd">
      <aside class="card pad pd-side"><div class="seg sm wrap pd-tabs" id="pd-t">${[["style", "🎨 شێواز"], ["head", "⬆ سەرەوە"], ["foot", "⬇ خوارەوە"], ["rcpt", "🧾 پسوولەی بچووک"], ["docs", "📄 بەڵگەکان"], ["beh", "⚙ چاپ"]].map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div><div id="pd-b" class="pd-body"></div></aside>
      <section class="card pad pd-prev"><div class="row between wrap gap"><div class="seg sm" id="pd-f">${[["a4", "A4"], ["a5", "A5"], ["r80", "80mm"], ["r58", "58mm"]].map(([k, l]) => `<button data-f="${k}" class="${k === fmt ? "on" : ""}">${l}</button>`).join("")}</div>
        <div class="seg sm wrap" id="pd-k">${[["credit", "فرۆشتنی قەرز"], ["cash", "کاش"], ["long", "٣٠ کاڵا"], ["delivery", "گواستنەوە"], ["official", "فەرمی"], ["pay", "وەرگرتنی پارە"], ["report", "ڕاپۆرت"]].map(([k, l]) => `<button data-k="${k}" class="${k === kind ? "on" : ""}">${l}</button>`).join("")}</div>
        <button class="btn ghost sm" id="pd-tp">⎙ چاپی تاقیکردنەوە</button></div>
        <div class="spv-stage pd-stage" id="pd-s"><div class="spv-zoom" id="pd-p"></div></div></section>
    </div>`;
  const $ = s => el.querySelector(s);
  const F = (k, label, type = "text", o = {}) => {
    const v = getK(D, k), ph0 = o.ph ? ` placeholder="${esc(o.ph)}"` : "", dis = admin ? "" : " disabled";
    if (type === "bool") return `<label class="fld check"><input type="checkbox" data-k="${k}" ${v ? "checked" : ""}${dis}><span>${label}</span></label>`;
    if (type === "select") return `<label class="fld"><span>${label}</span><select data-k="${k}"${dis}>${o.opts.map(([a, b]) => `<option value="${a}" ${String(v) === a ? "selected" : ""}>${b}</option>`).join("")}</select></label>`;
    if (type === "area") return `<label class="fld"><span>${label}</span><textarea data-k="${k}" rows="${o.rows || 2}"${ph0}${dis}>${esc(v || "")}</textarea>${o.hint ? `<small>${o.hint}</small>` : ""}</label>`;
    if (type === "range") return `<label class="fld"><span>${label}: <b data-rv="${k}">${v}${o.unit || ""}</b></span><input type="range" data-k="${k}" min="${o.min}" max="${o.max}" step="${o.step || 1}" value="${v}"${dis}></label>`;
    if (type === "img") return `<div class="fld"><span>${label}</span><div class="pd-img">${v ? `<img src="${esc(v)}" alt="">` : `<i>${o.empty || "—"}</i>`}${admin ? `<button class="btn ghost sm" data-img="${k}" data-w="${o.w || 480}" data-h="${o.h || 480}" data-t="${o.t || "image/png"}">⤒ دانان</button>${v ? `<button class="btn ghost sm" data-imgx="${k}">✕</button>` : ""}` : ""}</div>${o.hint ? `<small class="muted">${o.hint}</small>` : ""}</div>`;
    return `<label class="fld"><span>${label}</span><input data-k="${k}" value="${esc(v ?? "")}"${ph0}${o.dir ? ` dir="${o.dir}"` : ""}${dis}>${o.hint ? `<small>${o.hint}</small>` : ""}</label>`;
  };
  const TABS = {
    style: () => `<h4>دیزاینی بەڵگەکان (${THEMES.length})</h4><div class="pd-themes">${THEMES.map(t => `<button class="pd-th ${D.theme === t.id ? "on" : ""}" data-theme="${t.id}" ${admin ? "" : "disabled"} style="--a:${t.a};--a2:${t.a2}"><i class="tm tm-${t.head} tmd-${t.deco}${t.mono ? " tmm" : ""}"><em></em><s></s><s></s><s></s><u></u></i><b>${t.n}</b></button>`).join("")}</div>
      <h4>ڕەنگ (ئارەزوومەندانە)</h4><div class="row gap wrap"><label class="fld"><span>ڕەنگی سەرەکی</span><input type="color" data-k="accent" value="${esc(D.accent || themeOf(D.theme).a)}" ${admin ? "" : "disabled"}></label><label class="fld"><span>ڕەنگی دووەم</span><input type="color" data-k="accent2" value="${esc(D.accent2 || themeOf(D.theme).a2)}" ${admin ? "" : "disabled"}></label>${admin ? `<button class="btn ghost sm" id="pd-acr">↺ ڕەنگی دیزاین</button>` : ""}</div>
      ${F("logo", "لۆگۆ", "img", { empty: st0.logo ? "لۆگۆی سیستەم بەکاردێت" : "بێ لۆگۆ", hint: "PNG ی بێ باکگراوند باشترە. ئەگەر بەتاڵ بێت لۆگۆی ڕێکخستنەکان بەکاردێت." })}
      ${F("logo_size", "قەبارەی لۆگۆ", "range", { min: 40, max: 160, unit: "px" })}${F("logo_round", "لۆگۆ بازنەیی بێت", "bool")}
      ${F("font", "قەبارەی نووسین (A4)", "range", { min: 80, max: 130, unit: "%" })}${F("title_en", "ناونیشانی ئینگلیزی لە ژێر ناونیشان (Sales Invoice)", "bool")}
      ${F("watermark", "مۆری ناوەڕاستی لاپەڕە", "select", { opts: [["status", "دۆخی پسوولە (پارەدراوە / قەرز)"], ["logo", "لۆگۆی کاڵ"], ["none", "هیچ"]] })}`,
    head: () => `${F("h_layout", "شێوازی سەرەوە", "select", { opts: [["split", "لۆگۆ و ناو لە لایەک، پەیوەندی لە لایەکی تر"], ["center", "هەموو لە ناوەڕاست"], ["banner", "باندی ڕەنگاوڕەنگ"], ["modern", "مۆدێرن (هێڵی ڕەنگ)"], ["minimal", "سادە (یەک دێڕ)"], ["image", "وێنەی سەروو (Letterhead)"]] })}
      ${F("name", "ناوی دوکان", "text", { ph: coName() })}${F("name2", "ناوی دووەم (ئینگلیزی/عەرەبی)", "text", { ph: ED().ph_name2 || "My Store", dir: "auto" })}
      ${F("slogan", "دروشم / وەسف", "text", { ph: st0.receipt_header || ED().slogan || "" })}
      ${F("lines", "دێڕی زیادە (هەر دێڕێک جیا)", "area", { rows: 2, ph: "بریکاری فەرمی ...\nدامەزراندن و چاککردنەوە" })}
      ${F("phones", "ژمارە تەلەفۆنەکان (هەر یەک لە دێڕێک)", "area", { rows: 2, ph: st0.phone || "0750 000 0000" })}
      ${F("address", "ناونیشان", "text", { ph: st0.address || "سلێمانی — شەقامی ..." })}${F("email", "ئیمەیڵ", "text", { dir: "ltr" })}${F("website", "ماڵپەڕ", "text", { dir: "ltr" })}
      <div class="grid-2">${F("reg_no", "ژمارەی تۆماری کۆمپانیا", "text", { dir: "ltr" })}${F("tax_no", "ژمارەی باج (ئەگەر هەیە)", "text", { dir: "ltr" })}</div>
      ${F("h_contacts", "پەیوەندییەکان لە سەرەوە پیشان بدە", "bool")}
      <h4>📄 کاغەزی فەرمی (Letterhead) — هەموو لاپەڕە</h4><p class="muted sm">وێنەی تەواوی کاغەزەکەت (A4) دابنێ — سەرەوە، خوارەوە و لۆگۆی کاڵ. سیستەم ناوەڕۆک لە نێوان دوو بەشەکەدا دادەنێت و لە هەموو لاپەڕەیەک دووبارەی دەکاتەوە.</p>
      ${F("lh_image", "وێنەی کاغەز (A4 تەواو)", "img", { w: 1654, h: 2339, t: "image/jpeg", empty: "نییە" })}${F("lh_on", "کاغەزی فەرمی بەکاربهێنە بۆ A4/A5", "bool")}
      <div class="grid-2">${F("lh_top", "بۆشایی سەرەوە", "range", { min: 10, max: 90, unit: "mm" })}${F("lh_bottom", "بۆشایی خوارەوە", "range", { min: 10, max: 80, unit: "mm" })}</div>
      ${F("h_image", "وێنەی سەروو (Letterhead)", "img", { w: 2000, h: 700, t: "image/jpeg", empty: "نییە", hint: "لە Canva/Photoshop دیزاینی بکە (پانی 2480px). تەنها بۆ شێوازی «وێنەی سەروو»." })}`,
    foot: () => `${F("f_layout", "شێوازی خوارەوە", "select", { opts: [["bar", "باند (پەیوەندی + QR)"], ["lines", "دێڕی ناوەڕاست"], ["cards", "سێ ستوون (پەیوەندی · پارەدان · QR)"], ["image", "وێنەی خوارەوە"], ["none", "هیچ"]] })}
      ${F("f_thanks", "نامەی سوپاس", "text", { ph: st0.receipt_footer || "سوپاس بۆ متمانەتان 🙏" })}
      ${F("f_terms", "مەرجەکان (گەڕاندنەوە / گەرەنتی)", "area", { rows: 3, ph: "کاڵای فرۆشراو تا ٣ ڕۆژ دەگۆڕدرێتەوە بە پسوولە.\nگەرەنتی بەپێی کارتی گەرەنتی." })}
      ${F("bank", "زانیاری پارەدان (FIB / بانک / FastPay)", "area", { rows: 2, ph: "FIB: 0750 000 0000\nبانکی ... : IQ00 ..." })}
      <div class="grid-2">${F("wa", "واتسئاپ", "text", { dir: "ltr", ph: "0750..." })}${F("ig", "ئینستاگرام", "text", { dir: "ltr", ph: ED().ph_ig || "my.store" })}${F("fb", "فەیسبووک", "text", { dir: "ltr" })}${F("tt", "تیکتۆک", "text", { dir: "ltr" })}</div>
      ${F("qr", "QR کۆد", "select", { opts: [["none", "نییە"], ["wa", "واتسئاپی دوکان"], ["web", "ماڵپەڕ"], ["statement", "لینکی کەشف حسابی کڕیار (Kaya Plus)"], ["doc", "زانیاری پسوولە"], ["custom", "دەقی تایبەت"]] })}
      ${D.qr === "custom" ? F("qr_text", "دەقی QR", "text", { dir: "ltr" }) : ""}
      ${F("sign", "شوێنی واژۆ (A4)", "bool")}${F("sign_labels", "ناوی شوێنەکانی واژۆ (بە · جیا بکەرەوە)", "text")}
      ${F("stamp", "وێنەی مۆر / واژۆ", "img", { w: 500, h: 500, empty: "نییە", hint: "مۆرەکەت لەسەر کاغەزی سپی وێنە بگرە (PNG)." })}
      ${F("f_image", "وێنەی خوارەوە", "img", { w: 2000, h: 500, t: "image/jpeg", empty: "نییە", hint: "تەنها بۆ شێوازی «وێنەی خوارەوە»." })}
      ${F("powered", "دێڕی بچووکی Kaya · KayaPC", "bool")}`,
    rcpt: () => `${F("r_style", "شێوازی سەرەوەی پسوولە", "select", { opts: [["center", "ناوەڕاست"], ["invert", "ناو لەسەر باندی ڕەش"], ["compact", "بچووک و چڕ"]] })}
      ${F("r_font", "قەبارەی نووسین", "range", { min: 80, max: 135, unit: "%" })}${F("r_margin", "پەراوێز", "range", { min: 0, max: 8, unit: "mm" })}
      ${F("r_logo", "لۆگۆ لە پسوولە", "bool")}${F("r_qr", "QR لە خوارەوە", "bool")}${F("r_barcode", "بارکۆدی ژمارەی پسوولە", "bool")}
      <p class="muted sm">ناو، تەلەفۆن، ناونیشان، سوپاس و مەرجەکان لە بەشەکانی سەرەوە و خوارەوە وەردەگیرێن.</p>`,
    docs: () => `<h4>ناونیشانی بەڵگەکان</h4><p class="muted sm">بەتاڵ = ناونیشانی بنەڕەت (کوردی + ئینگلیزی).</p><div class="grid-2">${Object.entries(KIND_TITLES).map(([k, [t]]) => F("titles.k_" + k, t, "text", { ph: t })).join("")}</div>
      <h4>ستوونەکانی خشتە</h4>${F("cols.code", "کۆدی کاڵا", "select", { opts: [["auto", "ئۆتۆماتیک (ئەگەر هەبێت)"], ["true", "هەمیشە"], ["false", "نەخێر"]] })}${F("cols.unit", "یەکە (دانە، مەتر...)", "bool")}${F("cols.disc", "داشکاندن", "select", { opts: [["auto", "ئەگەر هەبێت"], ["true", "هەمیشە"], ["false", "نەخێر"]] })}
      <h4>چی پیشان بدرێت</h4>${F("show_balance", "قەرزی پێشوو / ماوەی کڕیار", "bool")}${F("show_words", "کۆی گشتی بە پیت (کوردی)", "bool")}${F("show_usd", "کۆی گشتی بە دۆلار ≈ (بە نرخی ئەمڕۆ)", "bool")}${F("show_phone", "تەلەفۆنی کڕیار", "bool")}${F("show_cashier", "ناوی کارمەند", "bool")}${F("show_time", "کات لە پسوولە", "bool")}${F("show_barcode", "بارکۆد لە A4", "bool")}${F("page_no", "ژمارەی لاپەڕە (1 / 2)", "bool")}
      ${F("copy_labels", "ناوی کۆپییەکان (بە · جیا بکەرەوە)", "text", { hint: "کاتێک ٢ کۆپی چاپ دەکەیت" })}`,
    beh: () => `${F("preview", "پێشبینینی چاپ", "select", { opts: [["docs", "بۆ بەڵگە و ڕاپۆرتەکان (POS خێرا چاپ دەکات)"], ["always", "هەمیشە، POS یش"], ["never", "هەرگیز — ڕاستەوخۆ چاپ"]] })}
      ${F("margin", "پەراوێزی A4/A5", "range", { min: 4, max: 20, unit: "mm" })}
      <div class="card pad sm"><b>💡 ئامۆژگاری</b><ul class="sm"><li>بۆ PDF: لە پەنجەرەی چاپ «Save as PDF» هەڵبژێرە.</li><li>بۆ پرینتەری گەرمی 80mm: Margins = None و Scale = 100%.</li><li>بۆ ڕەنگی باند: «Background graphics» چالاک بکە.</li></ul></div>`
  };
  const draw = () => { $("#pd-b").innerHTML = TABS[tab](); };
  let seq = 0;
  const prev = async () => {
    const my = ++seq;
    const { job, ctx } = await sampleJob(kind, fmt);
    if (my !== seq) return;
    const res = build(job, ctx, cfg({ ...D, titles: D.titles }), { fmt, copies: 1, kind: kind === "delivery" ? "delivery" : kind === "official" ? "official" : undefined, official: kind === "official",
      off: kind === "official" ? { ministry: "وەزارەتی کارەبا", directorate: "بەڕێوەبەرایەتی گشتی کارەبای سلێمانی", department: "بەشی کڕین", letter_no: "2026/1184", contract_no: "C-77/2026", po_no: "PO-5521", recipient: "ئەندازیار ئاراس محەمەد" } : {} });
    const s = $("#pd-s"), p = $("#pd-p"); if (!s || !p) return; // left the page meanwhile
    p.innerHTML = paperHtml(res, fmt); p.style.zoom = fitZoom(s, fmt);
  };
  const refresh = (() => { let t; return () => { clearTimeout(t); t = setTimeout(prev, 120); }; })();
  draw(); prev();
  $("#pd-t").onclick = e => { const b = e.target.closest("[data-tab]"); if (!b) return; tab = b.dataset.tab; el.querySelectorAll("#pd-t button").forEach(x => x.classList.toggle("on", x === b)); if (tab === "rcpt" && !fmt.startsWith("r")) { fmt = "r80"; syncF(); } draw(); prev(); };
  const syncF = () => el.querySelectorAll("#pd-f button").forEach(x => x.classList.toggle("on", x.dataset.f === fmt));
  $("#pd-f").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; fmt = b.dataset.f; syncF(); prev(); };
  $("#pd-k").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; kind = b.dataset.k; el.querySelectorAll("#pd-k button").forEach(x => x.classList.toggle("on", x === b)); prev(); };
  const body = $("#pd-b");
  const onIn = e => {
    const k = e.target.dataset.k; if (!k) return;
    let v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? +e.target.value : e.target.value;
    if (k.startsWith("cols.") && e.target.tagName === "SELECT") v = v === "true" ? true : v === "false" ? false : v;
    setK(D, k, v); dirty = true;
    const rv = body.querySelector(`[data-rv="${k}"]`); if (rv) rv.textContent = v + (rv.textContent.replace(/^[\d.]+/, ""));
    if (k === "qr" || k === "accent") draw();
    refresh();
  };
  body.addEventListener("input", onIn); body.addEventListener("change", onIn);
  body.addEventListener("click", async e => {
    const pre = e.target.closest("[data-pre]"), col = e.target.closest("[data-col]"), im = e.target.closest("[data-img]"), ix = e.target.closest("[data-imgx]");
    const thb = e.target.closest("[data-theme]");
    if (thb) { const t = themeOf(thb.dataset.theme); D.theme = t.id; D.accent = ""; D.accent2 = ""; D.h_layout = { split: "split", center: "center", official: "center", banner: "banner", minimal: "minimal", sidebar: "modern" }[t.head] || "split"; dirty = true; draw(); prev(); }
    if (e.target.closest("#pd-acr")) { D.accent = ""; D.accent2 = ""; dirty = true; draw(); prev(); }
    if (pre) { const p = PRESETS.find(x => x[0] === pre.dataset.pre); Object.assign(D, p[2], { preset: p[0] }); dirty = true; draw(); prev(); if (p[0] === "image" && !D.h_image) toast("⬆ لە بەشی «سەرەوە» وێنەی سەروو دابنێ", "info"); }
    if (col) { D.accent = col.dataset.col; dirty = true; draw(); prev(); }
    if (im) { const v = await pickImage({ maxW: +im.dataset.w, maxH: +im.dataset.h, type: im.dataset.t, q: .86 }); if (v) { setK(D, im.dataset.img, v); dirty = true; draw(); prev(); } }
    if (ix) { setK(D, ix.dataset.imgx, ""); dirty = true; draw(); prev(); }
  });
  $("#pd-tp").onclick = async () => { const { job } = await sampleJob(kind, fmt); const t = document.createElement("div"); t.innerHTML = job.html; printHtml(t.firstElementChild.innerHTML, { format: fmt, receipt: fmt.startsWith("r") }); };
  $("#pd-ex").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: "application/json" })); a.download = "kaya-print-design.json"; a.click(); };
  if (!admin) return;
  $("#pd-im").onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json"; i.onchange = () => { const f = i.files[0]; if (!f) return; f.text().then(t => { try { const o = JSON.parse(t); Object.keys(o).forEach(k => { if (k in DEF) D[k] = o[k]; }); dirty = true; draw(); prev(); toast("✓ هاوردرا — پاشەکەوتی بکە", "good"); } catch { toast("فایلەکە دروست نییە", "bad"); } }); }; i.click(); };
  $("#pd-rs").onclick = () => { if (!confirm("هەموو دیزاینەکە بگەڕێتەوە بۆ بنەڕەت؟")) return; Object.keys(D).forEach(k => delete D[k]); Object.assign(D, JSON.parse(JSON.stringify(base0()))); dirty = true; draw(); prev(); };
  $("#pd-sv").onclick = async () => {
    const out = {}; Object.keys(base0()).forEach(k => { out[k] = D[k]; });
    try { S.boot.settings = await api("settings_save", { data: { print_studio: out } }); dirty = false; toast("✓ دیزاینی چاپ پاشەکەوت کرا", "good"); } catch (e) { fail(e); }
  };
  const leave = () => { if (dirty && !location.hash.startsWith("#/printset")) toast("⚠ گۆڕانکارییەکانی دیزاینی چاپ پاشەکەوت نەکران", "warn"); window.removeEventListener("hashchange", leave); };
  window.addEventListener("hashchange", leave);
}

export const printRoutes = { printset: designer };
window.kayaPrint = { version: "21.9.1", cfg, build, kuWords, amountWords, qrSvg, reprintDoc, printDocs, DEF };
window.kayaRoutes = { ...(window.kayaRoutes || {}), printset: designer, printers: (...a) => import("./kaya-printers.js").then(m => m.printerRoutes.printers(...a)) };
// AIO menu: Settings → Print design + Printers (editions with their own menu add them themselves)
window.kayaNav = (items) => {
  if (window.shovaNav) return items;
  try {
    const L = (k, a, e) => (S.lang === "ar" ? a : S.lang === "en" ? e : k);
    const add = [[L("🖨 دیزاینی چاپ و پسوڵە", "🖨 تصميم الطباعة والفواتير", "🖨 Print & receipt design"), "printset", null, "admin.settings"], [L("🖨 پرینتەر و چاپی بێدەنگ", "🖨 الطابعات والطباعة الصامتة", "🖨 Printers & silent printing"), "printers", null, null]];
    const has = (to) => items.some((x) => x.to === to || (x.kids || []).some((k) => k[1] === to));
    const g = items.find((x) => (x.kids || []).some((k) => k[1] === "admin/settings"));
    for (const k of add) if (!has(k[1])) { if (g) g.kids = [...g.kids, k]; else items.push({ k: k[0], i: "printer", to: k[1], p: k[3] ? [k[3]] : ["pos.sell", "admin.settings"] }); }
  } catch (e) { console.warn("kaya print nav", e); }
  return items;
};
