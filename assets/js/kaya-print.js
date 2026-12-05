/*! Kaya POS & ERP 21.8.1 · Print Studio (from Shova 3.7) — custom header/footer, logo, letterhead, terms, live designer and print preview for every printout, in every edition. Editions set their own defaults with window.kayaPrintDefaults = { def, sample, slogan, powered }. © KayaPC Team · www.kayapc.org */
import { S, api, esc, money, num, toast, fail, can, modal, today, printHtml, waPhone, base } from "./core.js";

let QR = null;
import("./kx-qr.js").then(m => { QR = m.default || m.qrcode || null; }).catch(() => {});

/* ======================= settings ======================= */
export const DEF = {
  v: 1, preset: "classic",
  accent: "", font: 100, margin: 10,
  // header
  h_layout: "split", logo: "", logo_size: 78, logo_round: false, h_image: "", h_contacts: true,
  name: "", name2: "", slogan: "", lines: "", phones: "", address: "", email: "", website: "",
  // footer
  f_layout: "bar", f_thanks: "", f_terms: "", bank: "", wa: "", ig: "", fb: "", tt: "", f_image: "",
  qr: "wa", qr_text: "", sign: true, sign_labels: "ئامادەکەر · وەرگر · واژۆ و مۆری دوکان", stamp: "", powered: true,
  // documents
  titles: { sale: "پسوولەی فرۆشتن", sale_return: "پسوولەی گەڕاندنەوە", quote: "نرخنامە", order: "داواکاری کڕیار", purchase: "پسوولەی کڕین", purchase_return: "گەڕاندنەوەی کڕین", po: "داواکاری کڕین لە دابینکەر", payment_in: "پسوولەی وەرگرتنی پارە", payment_out: "پسوولەی پارەدان", expense: "پسوولەی خەرجی" },
  show_balance: true, show_words: true, show_phone: true, show_cashier: true, show_time: true, show_barcode: true, page_no: true,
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
  p.accent = p.accent || st.brand_color || "#b87333";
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
export function fmtOf(cls) { return /receipt-mode/.test(cls) ? (/w58/.test(cls) ? "r58" : "r80") : /a5-mode/.test(cls) ? "a5" : "a4"; }
const clsOf = (fmt, dark) => (fmt.startsWith("r") ? "receipt-mode w" + fmt.slice(1) : fmt + "-mode a4-mode") + (dark ? " ink-dark" : "");
function pageCss(fmt, c, land) {
  const m = fmt.startsWith("r") ? `${+c.r_margin || 0}mm` : `${+c.margin || 10}mm`;
  let s = fmt === "r58" ? `@page{size:58mm auto;margin:${m}}` : fmt === "r80" ? `@page{size:80mm auto;margin:${m}}` : `@page{size:${fmt === "a5" ? "A5" : "A4"} ${land ? "landscape" : "portrait"};margin:${m}}`;
  if (!fmt.startsWith("r") && c.page_no) s += `@page{@bottom-center{content:counter(page) " / " counter(pages);font-size:8pt;color:#777}}`;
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
    const rc = cp.querySelector(".rcpt");
    if (rc) transformR(rc, c, ctx);
    else {
      let a = cp.querySelector(".a4");
      if (!a) { cp.innerHTML = `<div class="a4 sp-rep">${cp.innerHTML}</div>`; a = cp.firstElementChild; }
      transformA4(a, c, ctx); a.classList.add("sp-doc"); a.style.fontSize = (+c.font || 100) + "%";
    }
    const lab = n > 1 && labels[i] ? `<div class="sp-copy">${esc(labels[i])}</div>` : "";
    out.push(`<div class="print-copy sp-copy-wrap${i ? " pb" : ""}" style="--sp-ac:${esc(c.accent || DEF.accent)}">${lab}${cp.innerHTML}</div>`);
  }
  const land = /landscape/.test(job.page || "");
  return { html: out.join(""), cls: clsOf(st.fmt, /ink-dark/.test(job.cls)), page: pageCss(st.fmt, c, land), copies: out };
}

/* ======================= printing + preview ======================= */
const _print = window.print.bind(window);
function realPrint(res) {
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
window.print = () => {
  const area = document.getElementById("print-area");
  if (window.shovaPrint && window.shovaPrint !== window.kayaPrint) return _print(); // an edition with its own print studio
  if (!area || !document.body.classList.contains("printing") || area.dataset.sp === "skip") return _print();
  const job = { html: area.innerHTML, cls: area.className, page: (document.getElementById("print-page") || {}).textContent || "" };
  // barcode labels, gift cards and kitchen tickets keep their exact layout
  if (/class="[^"]*\b(labels-sheet|lbl|gcard|kot|no-brand)\b/.test(job.html)) return _print();
  const c = cfg(), isPos = /^#\/pos/.test(location.hash);
  const want = c.preview === "always" || (c.preview === "docs" && !isPos);
  context(job.html, c).catch(() => ({})).then(ctx => {
    const st = { fmt: fmtOf(job.cls), copies: Math.max(1, (job.html.match(/class="print-copy/g) || []).length) };
    if (!want) return realPrint(build(job, ctx || {}, c, st));
    preview(job, ctx || {}, st);
  });
};

function paperHtml(res, fmt) {
  return res.copies.map(h => `<div class="spv-paper spv-${fmt}">${h}</div>`).join("");
}
function fitZoom(stage, fmt) {
  const mm = { a4: 210, a5: 148, r80: 80, r58: 58 }[fmt] || 210;
  const px = mm * 3.7795 + 24, w = stage.clientWidth - 24;
  return Math.min(1.25, Math.max(.3, w / px));
}
function preview(job, ctx, st) {
  const isR = st.fmt.startsWith("r");
  const ov = {};
  const T = (k, l) => `<button class="chip-btn" data-t="${k}">${l}</button>`;
  const m = modal("👁 پێشبینینی چاپ", `<div class="spv">
    <div class="spv-bar">
      <div class="seg sm" id="spv-f">${(isR ? [["r80", "80mm"], ["r58", "58mm"]] : [["a4", "A4"], ["a5", "A5"]]).map(([k, l]) => `<button data-f="${k}" class="${k === st.fmt ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="spv-cp"><span>کۆپی</span><button class="icon-btn sm" data-c="-1">−</button><b id="spv-n">${st.copies}</b><button class="icon-btn sm" data-c="1">＋</button></div>
      <div class="seg sm" id="spv-z"><button data-z="fit" class="on">پڕ بە پەنجەرە</button><button data-z="1">100%</button></div>
      <div class="spv-tg">${T("show_balance", "💳 قەرزی کڕیار")}${T("show_words", "🔤 بە پیت")}${isR ? T("r_qr", "▦ QR") + T("r_logo", "🖼 لۆگۆ") : T("sign", "✍ واژۆ") + T("watermark", "💧 مۆری دۆخ") + T("page_no", "# لاپەڕە")}</div>
      ${can("admin.settings") ? `<a class="btn ghost sm" href="#/printset" id="spv-d">🎨 دیزاین</a>` : ""}
    </div>
    <div class="spv-stage" id="spv-s"><div class="spv-zoom" id="spv-p"></div></div></div>`,
    { wide: true, cls: "spv-modal", foot: `<span class="muted sm spv-hint">بۆ PDF: لە پەنجەرەی چاپ «Save as PDF» هەڵبژێرە</span><button class="btn ghost" id="spv-x">داخستن</button><button class="btn primary" id="spv-go">⎙ چاپکردن</button>` });
  let zoom = "fit", res;
  const tog = () => m.$$("[data-t]").forEach(b => { const c = cfg(ov), k = b.dataset.t; b.classList.toggle("on", k === "watermark" ? c.watermark !== "none" : !!c[k]); });
  const draw = () => {
    res = build(job, ctx, cfg(ov), st);
    const s = m.$("#spv-s"), p = m.$("#spv-p");
    p.innerHTML = paperHtml(res, st.fmt);
    p.style.zoom = zoom === "fit" ? fitZoom(s, st.fmt) : 1;
    tog();
  };
  m.$("#spv-f").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; st.fmt = b.dataset.f; m.$$("#spv-f button").forEach(x => x.classList.toggle("on", x === b)); draw(); };
  m.$("#spv-z").onclick = e => { const b = e.target.closest("[data-z]"); if (!b) return; zoom = b.dataset.z; m.$$("#spv-z button").forEach(x => x.classList.toggle("on", x === b)); draw(); };
  m.el.querySelector(".spv-cp").onclick = e => { const b = e.target.closest("[data-c]"); if (!b) return; st.copies = Math.max(1, Math.min(5, st.copies + +b.dataset.c)); m.$("#spv-n").textContent = st.copies; draw(); };
  m.$(".spv-tg").onclick = e => { const b = e.target.closest("[data-t]"); if (!b) return; const k = b.dataset.t, c = cfg(ov); if (k === "watermark") ov.watermark = c.watermark === "none" ? "status" : "none"; else ov[k] = !c[k]; draw(); };
  m.$("#spv-x").onclick = () => m.close();
  if (m.$("#spv-d")) m.$("#spv-d").onclick = () => m.close();
  m.$("#spv-go").onclick = () => { m.close(); realPrint(res); };
  const ro = window.ResizeObserver ? new ResizeObserver(() => { if (zoom === "fit") m.$("#spv-p").style.zoom = fitZoom(m.$("#spv-s"), st.fmt); }) : null;
  ro && ro.observe(m.$("#spv-s"));
  draw();
  setTimeout(() => m.$("#spv-go").focus(), 60);
}

/* ======================= designer page #/printset ======================= */
function sampleDoc(kind) {
  const cur = base(), credit = kind === "credit";
  if (kind === "pay") return { id: "s", type: "payment_in", number: "RCV-000128", date: today(), status: "posted", currency: cur, rate: 1, total: 300000, total_base: 300000, paid_base: 300000, party_id: "s", _fresh: Date.now(),
    data: { party_name: "شیلان ئەحمەد", party_phone: "07701234567", user_name: (S.boot.user || {}).name, note: "دانەوەی قەرز", payments: [{ cashbox: "سندوقی سەرەکی", amount: 300000, currency: cur }] } };
  const lines = (ED().sample || [["کاڵای یەکەم", 1, 35000], ["کاڵای دووەم", 2, 42000], ["خزمەتگوزاری دامەزراندن", 1, 125000], ["کاڵای سێیەم", 3, 15000], ["پارچەی یەدەک", 1, 18000]]).map(([name, qty, price]) => ({ name, qty, price, total: qty * price }));
  const total = lines.reduce((a, l) => a + l.total, 0), paid = credit ? 500000 : total;
  return { id: "s", type: "sale", number: "INV-000342", date: today(), status: credit ? "partial" : "paid", currency: cur, rate: 1, total, total_base: total, paid_base: paid, party_id: "s", _fresh: Date.now(),
    data: { party_name: credit ? "شیلان ئەحمەد" : "", party_phone: credit ? "07701234567" : "", user_name: (S.boot.user || {}).name, lines, payments: [{ cashbox: "سندوقی سەرەکی", amount: paid, currency: cur }] } };
}
async function sampleJob(kind, fmt) {
  const R = fmt.startsWith("r");
  if (kind === "report") {
    const rows = [["2026-11-02", "INV-000301", 1250000, 0], ["2026-11-10", "RCV-000110", 0, 500000], ["2026-11-24", "INV-000327", 420000, 0], ["2026-12-01", "RCV-000121", 0, 300000]];
    let bal = 0;
    const tb = `<table class="dt"><thead><tr><th>بەروار</th><th>بەڵگە</th><th class="num">زیاد</th><th class="num">کەم</th><th class="num">ماوە</th></tr></thead><tbody>${rows.map(r => { bal += r[2] - r[3]; return `<tr><td>${r[0]}</td><td dir="ltr">${r[1]}</td><td class="num">${r[2] ? num(r[2]) : ""}</td><td class="num">${r[3] ? num(r[3]) : ""}</td><td class="num"><b>${num(bal)}</b></td></tr>`; }).join("")}</tbody></table>`;
    const inner = R ? `<div class="rcpt"><h3>کەشف حساب — شیلان ئەحمەد</h3>${tb}</div>` : `<h2 style="text-align:center">${esc(coName())}</h2><h3 style="text-align:center">کەشف حساب — شیلان ئەحمەد</h3><p>07701234567 · ${today()}</p>${tb}`;
    return { job: { html: `<div class="print-copy">${inner}</div>`, cls: clsOf(fmt), page: "" }, ctx: {} };
  }
  const d = sampleDoc(kind);
  const ctx = { doc: d, bal: kind === "credit" ? 1185000 : kind === "pay" ? 885000 : 0, link: location.origin + location.pathname };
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
const COLORS = ["#b8326a", "#5b2a6e", "#c9a25e", "#c2410c", "#b91c1c", "#1d4ed8", "#0f766e", "#111827", "#7c3aed", "#b45309", "#15803d", "#be185d", "#0369a1"];
const getK = (o, k) => k.split(".").reduce((a, x) => (a || {})[x], o);
const setK = (o, k, v) => { const ks = k.split("."), l = ks.pop(); ks.reduce((a, x) => (a[x] = a[x] || {}), o)[l] = v; };

async function designer(el) {
  const admin = can("admin.settings");
  const ed = ED().def || {}, base0 = () => ({ ...DEF, ...ed, titles: { ...DEF.titles, ...(ed.titles || {}) } });
  const st0 = S.boot.settings || {};
  const D = JSON.parse(JSON.stringify({ ...base0(), ...raw(), titles: { ...base0().titles, ...(raw().titles || {}) } }));
  D.accent = D.accent || st0.brand_color || "#b87333";
  let tab = "style", fmt = "a4", kind = "credit", dirty = false;
  el.innerHTML = `<div class="page-head"><div><h1>🖨 دیزاینی چاپ و پسوولە</h1><p class="muted">سەرەوە و خوارەوەی پسوولە، لۆگۆ، ڕەنگ، ناونیشان و تەلەفۆن — پێشبینینی زیندوو بۆ A4 و پسوولەی 80/58mm</p></div>
    <div class="row gap wrap"><button class="btn ghost" id="pd-ex">⤓ هەناردن</button>${admin ? `<button class="btn ghost" id="pd-im">⤒ هاوردن</button><button class="btn ghost" id="pd-rs">↺ بنەڕەت</button><button class="btn primary" id="pd-sv">✓ پاشەکەوتکردن</button>` : ""}</div></div>
    ${admin ? "" : `<div class="card pad sm warn-bg">👁 تەنها بینین — گۆڕینی دیزاین بۆ خاوەن/بەڕێوەبەرە.</div>`}
    <div class="pd">
      <aside class="card pad pd-side"><div class="seg sm wrap pd-tabs" id="pd-t">${[["style", "🎨 شێواز"], ["head", "⬆ سەرەوە"], ["foot", "⬇ خوارەوە"], ["rcpt", "🧾 پسوولەی بچووک"], ["docs", "📄 بەڵگەکان"], ["beh", "⚙ چاپ"]].map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div><div id="pd-b" class="pd-body"></div></aside>
      <section class="card pad pd-prev"><div class="row between wrap gap"><div class="seg sm" id="pd-f">${[["a4", "A4"], ["a5", "A5"], ["r80", "80mm"], ["r58", "58mm"]].map(([k, l]) => `<button data-f="${k}" class="${k === fmt ? "on" : ""}">${l}</button>`).join("")}</div>
        <div class="seg sm" id="pd-k">${[["credit", "فرۆشتنی قەرز"], ["cash", "فرۆشتنی کاش"], ["pay", "وەرگرتنی پارە"], ["report", "ڕاپۆرت"]].map(([k, l]) => `<button data-k="${k}" class="${k === kind ? "on" : ""}">${l}</button>`).join("")}</div>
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
    style: () => `<h4>شێوازی ئامادە</h4><div class="pd-presets">${PRESETS.map(([k, l, p]) => `<button class="pd-pre ${D.preset === k ? "on" : ""}" data-pre="${k}" ${admin ? "" : "disabled"}><i class="pp-${p.h_layout}"><em></em><s></s><u></u></i><b>${l}</b></button>`).join("")}</div>
      <h4>ڕەنگی سەرەکی</h4><div class="swatches">${COLORS.map(x => `<button class="sw ${D.accent === x ? "on" : ""}" style="--c:${x}" data-col="${x}" ${admin ? "" : "disabled"}></button>`).join("")}<input type="color" data-k="accent" value="${esc(D.accent)}" ${admin ? "" : "disabled"}></div>
      ${F("logo", "لۆگۆ", "img", { empty: st0.logo ? "لۆگۆی سیستەم بەکاردێت" : "بێ لۆگۆ", hint: "PNG ی بێ باکگراوند باشترە. ئەگەر بەتاڵ بێت لۆگۆی ڕێکخستنەکان بەکاردێت." })}
      ${F("logo_size", "قەبارەی لۆگۆ", "range", { min: 40, max: 160, unit: "px" })}${F("logo_round", "لۆگۆ بازنەیی بێت", "bool")}
      ${F("font", "قەبارەی نووسین (A4)", "range", { min: 80, max: 130, unit: "%" })}
      ${F("watermark", "مۆری ناوەڕاستی لاپەڕە", "select", { opts: [["status", "دۆخی پسوولە (پارەدراوە / قەرز)"], ["logo", "لۆگۆی کاڵ"], ["none", "هیچ"]] })}`,
    head: () => `${F("h_layout", "شێوازی سەرەوە", "select", { opts: [["split", "لۆگۆ و ناو لە لایەک، پەیوەندی لە لایەکی تر"], ["center", "هەموو لە ناوەڕاست"], ["banner", "باندی ڕەنگاوڕەنگ"], ["modern", "مۆدێرن (هێڵی ڕەنگ)"], ["minimal", "سادە (یەک دێڕ)"], ["image", "وێنەی سەروو (Letterhead)"]] })}
      ${F("name", "ناوی دوکان", "text", { ph: coName() })}${F("name2", "ناوی دووەم (ئینگلیزی/عەرەبی)", "text", { ph: "My Store", dir: "auto" })}
      ${F("slogan", "دروشم / وەسف", "text", { ph: st0.receipt_header || ED().slogan || "" })}
      ${F("lines", "دێڕی زیادە (هەر دێڕێک جیا)", "area", { rows: 2, ph: "بریکاری فەرمی ...\nدامەزراندن و چاککردنەوە" })}
      ${F("phones", "ژمارە تەلەفۆنەکان (هەر یەک لە دێڕێک)", "area", { rows: 2, ph: st0.phone || "0750 000 0000" })}
      ${F("address", "ناونیشان", "text", { ph: st0.address || "سلێمانی — شەقامی ..." })}${F("email", "ئیمەیڵ", "text", { dir: "ltr" })}${F("website", "ماڵپەڕ", "text", { dir: "ltr" })}
      ${F("h_contacts", "پەیوەندییەکان لە سەرەوە پیشان بدە", "bool")}
      ${F("h_image", "وێنەی سەروو (Letterhead)", "img", { w: 2000, h: 700, t: "image/jpeg", empty: "نییە", hint: "لە Canva/Photoshop دیزاینی بکە (پانی 2480px). تەنها بۆ شێوازی «وێنەی سەروو»." })}`,
    foot: () => `${F("f_layout", "شێوازی خوارەوە", "select", { opts: [["bar", "باند (پەیوەندی + QR)"], ["lines", "دێڕی ناوەڕاست"], ["cards", "سێ ستوون (پەیوەندی · پارەدان · QR)"], ["image", "وێنەی خوارەوە"], ["none", "هیچ"]] })}
      ${F("f_thanks", "نامەی سوپاس", "text", { ph: st0.receipt_footer || "سوپاس بۆ متمانەتان 🙏" })}
      ${F("f_terms", "مەرجەکان (گەڕاندنەوە / گەرەنتی)", "area", { rows: 3, ph: "کاڵای فرۆشراو تا ٣ ڕۆژ دەگۆڕدرێتەوە بە پسوولە.\nگەرەنتی بەپێی کارتی گەرەنتی." })}
      ${F("bank", "زانیاری پارەدان (FIB / بانک / FastPay)", "area", { rows: 2, ph: "FIB: 0750 000 0000\nبانکی ... : IQ00 ..." })}
      <div class="grid-2">${F("wa", "واتسئاپ", "text", { dir: "ltr", ph: "0750..." })}${F("ig", "ئینستاگرام", "text", { dir: "ltr", ph: "my.store" })}${F("fb", "فەیسبووک", "text", { dir: "ltr" })}${F("tt", "تیکتۆک", "text", { dir: "ltr" })}</div>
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
    docs: () => `<h4>ناونیشانی بەڵگەکان</h4><div class="grid-2">${TYPES.map(([k, l]) => F("titles." + k, l)).join("")}</div>
      <h4>چی پیشان بدرێت</h4>${F("show_balance", "قەرزی پێشوو / ماوەی کڕیار", "bool")}${F("show_words", "کۆی گشتی بە پیت (کوردی)", "bool")}${F("show_phone", "تەلەفۆنی کڕیار", "bool")}${F("show_cashier", "ناوی کارمەند", "bool")}${F("show_time", "کات لە پسوولە", "bool")}${F("show_barcode", "بارکۆد لە A4", "bool")}${F("page_no", "ژمارەی لاپەڕە (1 / 2)", "bool")}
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
    const res = build(job, ctx, cfg({ ...D, titles: D.titles }), { fmt, copies: 1 });
    const s = $("#pd-s"), p = $("#pd-p");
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
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? +e.target.value : e.target.value;
    setK(D, k, v); dirty = true;
    const rv = body.querySelector(`[data-rv="${k}"]`); if (rv) rv.textContent = v + (rv.textContent.replace(/^[\d.]+/, ""));
    if (k === "qr" || k === "accent") draw();
    refresh();
  };
  body.addEventListener("input", onIn); body.addEventListener("change", onIn);
  body.addEventListener("click", async e => {
    const pre = e.target.closest("[data-pre]"), col = e.target.closest("[data-col]"), im = e.target.closest("[data-img]"), ix = e.target.closest("[data-imgx]");
    if (pre) { const p = PRESETS.find(x => x[0] === pre.dataset.pre); Object.assign(D, p[2], { preset: p[0] }); dirty = true; draw(); prev(); if (p[0] === "image" && !D.h_image) toast("⬆ لە بەشی «سەرەوە» وێنەی سەروو دابنێ", "info"); }
    if (col) { D.accent = col.dataset.col; dirty = true; draw(); prev(); }
    if (im) { const v = await pickImage({ maxW: +im.dataset.w, maxH: +im.dataset.h, type: im.dataset.t, q: .86 }); if (v) { setK(D, im.dataset.img, v); dirty = true; draw(); prev(); } }
    if (ix) { setK(D, ix.dataset.imgx, ""); dirty = true; draw(); prev(); }
  });
  $("#pd-tp").onclick = async () => { const { job } = await sampleJob(kind, fmt); const t = document.createElement("div"); t.innerHTML = job.html; printHtml(t.firstElementChild.innerHTML, { format: fmt, receipt: fmt.startsWith("r") }); };
  $("#pd-ex").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: "application/json" })); a.download = "kaya-print-design.json"; a.click(); };
  if (!admin) return;
  $("#pd-im").onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json"; i.onchange = () => { const f = i.files[0]; if (!f) return; f.text().then(t => { try { const o = JSON.parse(t); Object.keys(o).forEach(k => { if (k in DEF) D[k] = o[k]; }); dirty = true; draw(); prev(); toast("✓ هاوردرا — پاشەکەوتی بکە", "good"); } catch { toast("فایلەکە دروست نییە", "bad"); } }); }; i.click(); };
  $("#pd-rs").onclick = () => { if (!confirm("هەموو دیزاینەکە بگەڕێتەوە بۆ بنەڕەت؟")) return; Object.keys(D).forEach(k => delete D[k]); Object.assign(D, JSON.parse(JSON.stringify(base0()))); D.accent = D.accent || st0.brand_color || "#b87333"; dirty = true; draw(); prev(); };
  $("#pd-sv").onclick = async () => {
    const out = {}; Object.keys(DEF).forEach(k => { out[k] = D[k]; });
    try { S.boot.settings = await api("settings_save", { data: { print_studio: out } }); dirty = false; toast("✓ دیزاینی چاپ پاشەکەوت کرا", "good"); } catch (e) { fail(e); }
  };
  const leave = () => { if (dirty && !location.hash.startsWith("#/printset")) toast("⚠ گۆڕانکارییەکانی دیزاینی چاپ پاشەکەوت نەکران", "warn"); window.removeEventListener("hashchange", leave); };
  window.addEventListener("hashchange", leave);
}

export const printRoutes = { printset: designer };
window.kayaPrint = { version: "21.8.1", cfg, build, kuWords, amountWords, qrSvg, DEF };
window.kayaRoutes = { ...(window.kayaRoutes || {}), printset: designer };
// menu: Settings → Print & receipt design (AIO menu; editions with their own menu add it themselves)
window.kayaNav = (items) => {
  if (window.shovaNav) return items; // editions (Shova, Barg …) build their own menu
  try {
    const lbl = S.lang === "ar" ? "🖨 تصميم الطباعة والفواتير" : S.lang === "en" ? "🖨 Print & receipt design" : "🖨 دیزاینی چاپ و پسوڵە";
    const has = (x) => x.to === "printset" || (x.kids || []).some((k) => k[1] === "printset");
    if (items.some(has)) return items;
    const g = items.find((x) => (x.kids || []).some((k) => k[1] === "admin/settings"));
    if (g) g.kids = [...g.kids, [lbl, "printset", null, "admin.settings"]];
    else items.push({ k: lbl, i: "file-text", to: "printset", p: ["admin.settings"] });
  } catch (e) { console.warn("kaya print nav", e); }
  return items;
};
