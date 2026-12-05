/*! Kaya POS & ERP 21.9 · interface polish for every edition (AIO, Shova, Barg, Gold, Pharmacy …):
    Arabic / English for Kurdish-only labels in shared modules, readable names for icon-only buttons,
    Enter-to-sign-in, honest online status on the login screen, "," instead of "،" in English.
    Editions extend it: window.kayaFix.add("ku|ar|en\n…"), window.kayaFix.hide(["#/route", …]), window.kayaFix.onRender(fn).
    © 2024-2026 KayaPC Team · Ibrahim Qandily · www.kayapc.org */
import { S, toast } from "./core.js";
import { DICT } from "./kaya-i18n-data.js";

if (!window.kayaFix) {
  const KU = /[؀-ۿ]/;
  const MAP = new Map();
  const add = (txt) => String(txt || "").split("\n").forEach((l) => { const p = l.split("|"); if (p.length === 3 && p[0].trim()) MAP.set(p[0].trim(), [p[1].trim(), p[2].trim()]); });
  add(DICT);
  const lang = () => (S.lang === "ar" ? 0 : S.lang === "en" ? 1 : -1);
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SELECT", "CODE", "PRE"]);
  const SPLIT = /^(\s*[^؀-ۿA-Za-z0-9(«]*)(.*?)([\s:：·—›…*]*)$/s;

  const tr = (text, li) => {
    if (!text || !KU.test(text)) return null;
    const m = text.match(SPLIT); if (!m) return null;
    const core = m[2].trim(); let hit = MAP.get(core);
    if (!hit && /\s\d+$/.test(core)) { const b = core.replace(/\s\d+$/, ""), h = MAP.get(b); if (h) hit = [h[0] + core.slice(b.length), h[1] + core.slice(b.length)]; }
    if (!hit && /[،,]\s?/.test(core)) { // "بەیانیت باش، Admin" → "Good morning, Admin"
      const parts = core.split(/\s*[،,]\s*/); let any = false;
      const out = parts.map((x) => { const h = MAP.get(x.trim()); if (h) { any = true; return h[li]; } return x; });
      if (any) return m[1] + out.join(li === 1 ? ", " : "، ") + m[3];
    }
    if (!hit) return null;
    return m[1] + hit[li] + m[3];
  };
  const fixText = (node, li) => {
    const v = node.nodeValue; if (!v) return;
    let t = KU.test(v) ? tr(v, li) : null;
    if (li === 1) { const s = (t ?? v).replace(/،\s?/g, ", "); if (s !== (t ?? v)) t = s; }
    if (t != null && t !== v) node.nodeValue = t;
  };
  const walk = (root, li) => {
    if (!root) return;
    if (root.nodeType === 3) { fixText(root, li); return; }
    if (root.nodeType !== 1 || SKIP.has(root.tagName) || root.closest?.("[data-no-tr],.rcpt,.sp-doc,#print-area")) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: (n) => (n.nodeType === 1 && (SKIP.has(n.tagName) || n.hasAttribute("data-no-tr")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    let n = root; do {
      if (n.nodeType === 3) fixText(n, li);
      else if (n.nodeType === 1) for (const a of ["placeholder", "title", "aria-label"]) { const v = n.getAttribute(a); if (v && KU.test(v)) { const t = tr(v, li); if (t) n.setAttribute(a, t); } }
    } while ((n = w.nextNode()));
  };

  // icon-only buttons get a readable name (tooltip + screen readers)
  const ICON = { "⎙": ["چاپ", "طباعة", "Print"], "🖨": ["چاپ", "طباعة", "Print"], "⧉": ["کۆپی", "نسخ", "Copy"], "✕": ["داخستن", "إغلاق", "Close"], "✎": ["دەستکاری", "تعديل", "Edit"], "↺": ["گەڕاندنەوە", "استعادة", "Restore"], "⇄": ["گواستنەوە", "نقل", "Transfer"], "▥": ["بارکۆد", "باركود", "Barcode"], "☑": ["ژماردن", "جرد", "Count"], "💬": ["واتسئاپ", "واتساب", "WhatsApp"], "⟳": ["نوێکردنەوە", "تحديث", "Refresh"], "🗑": ["سڕینەوە", "حذف", "Delete"], "👁": ["بینین", "عرض", "View"] };
  const nameIcons = (root) => {
    (root.querySelectorAll ? root.querySelectorAll("button,a.btn") : []).forEach((b) => {
      const t = (b.textContent || "").trim(); if (!t || t.length > 3 || b.getAttribute("aria-label")) return;
      const e = ICON[t]; if (!e) return; const nm = e[lang() + 1];
      b.setAttribute("aria-label", nm); if (!b.title) b.title = nm;
    });
  };

  // routes an edition does not use (set by the edition with window.kayaFix.hide)
  const HIDE = []; const HIDE_TOOLS = [];
  const hideForeign = (root) => {
    if (!HIDE.length && !HIDE_TOOLS.length) return;
    (root.querySelectorAll ? root.querySelectorAll("a[href],button[data-tool],button[data-pb]") : []).forEach((a) => {
      const h = a.getAttribute("href") || "", tool = a.dataset.tool || a.dataset.pb || "";
      if (HIDE.some((x) => h === x || h.startsWith(x + "?") || h.startsWith(x + "/")) || HIDE_TOOLS.includes(tool)) {
        const tile = a.closest("li,.tool,.ez-tile,.kp-tile") || a; tile.style.display = "none"; tile.setAttribute("data-k-hidden", "1");
      }
    });
  };

  // login: Enter signs in; the online pill follows the real connection
  const loginKeys = (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    const inp = e.target; if (!(inp instanceof HTMLInputElement) || S.token) return;
    const box = inp.closest(".auth-form, .auth, .login, [class*=auth]"); if (!box || inp.closest("form")) return;
    let el = inp.parentElement, btn = null;
    const vis = (b) => !b.disabled && b.offsetParent !== null && /\bprimary\b/.test(b.className);
    while (el && !btn) { btn = [...el.querySelectorAll("button")].find(vis) || null; if (el === box) break; el = el.parentElement; }
    if (btn) { e.preventDefault(); btn.click(); }
  };
  let pillChecked = 0;
  const onlinePill = async () => {
    if (S.token || Date.now() - pillChecked < 15000) return; const box = document.querySelector(".auth-form, .auth"); if (!box) return;
    const el = [...box.querySelectorAll("span,small,b,div,em,i")].find((x) => x.children.length <= 1 && /^\s*(offline|ئۆفلاین|غير متصل|أوفلاين)\s*$/i.test(x.textContent || "")); if (!el) return;
    pillChecked = Date.now();
    try {
      const r = await fetch("api/index.php?r=status", { cache: "no-store" }); if (!r.ok) return; const li = lang();
      el.textContent = li === 0 ? "متصل" : li === 1 ? "Online" : "ئۆنلاین"; const pill = el.closest("[class*=off],[class*=status],[class*=net]") || el;
      pill.className = pill.className.replace(/\boff(line)?\b/g, "on").replace(/\bbad\b/g, "good"); pill.classList.add("k-online");
    } catch {}
  };


  /* 21.9 · from Shova 4.0: symbols some phones/PCs have no font for (⎙ ⤓ ✎ ✕ ☰ …) become drawn icons;
     negative numbers keep their minus on the left in right-to-left screens. Shova does both itself. */
  const SVG = d => `<svg class="ic sh-g" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const G = {
    "⎙": [SVG('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'), "چاپ"],
    "⤓": [SVG('<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>'), "داگرتن"],
    "⤒": [SVG('<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>'), "هاوردن"],
    "✎": [SVG('<path d="M21.17 6.81a1 1 0 0 0-3.98-3.98L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>'), "دەستکاری"],
    "✕": [SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'), "داخستن"], "✖": [SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'), "سڕینەوە"], "✗": [SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'), "نەخێر"],
    "☰": [SVG('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>'), "لیست"],
    "⌕": [SVG('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'), "گەڕان"],
    "⟳": [SVG('<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>'), "نوێکردنەوە"],
    "↻": [SVG('<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>'), "نوێکردنەوە"],
    "↺": [SVG('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'), "گەڕاندنەوە"], "⟲": [SVG('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'), "گەڕاندنەوە"],
    "↩": [SVG('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>'), "گەڕانەوە"],
    "⇄": [SVG('<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>'), "گۆڕین"],
    "＋": [SVG('<path d="M5 12h14"/><path d="M12 5v14"/>'), "زیادکردن"], "➕": [SVG('<path d="M5 12h14"/><path d="M12 5v14"/>'), "زیادکردن"],
    "▦": [SVG('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>'), ""],
    "☺": [SVG('<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>'), ""],
    "⧉": [SVG('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'), "کۆپی"],
    "⏸": [SVG('<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>'), "ڕاگرتن"],
    "⏹": [SVG('<rect x="5" y="5" width="14" height="14" rx="2"/>'), "وەستان"],
    "⛶": [SVG('<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>'), "پڕ شاشە"],
    "⏏": [SVG('<path d="m9 18 3-3 3 3"/><path d="M12 15v6"/><path d="M5 9h14L12 2z"/>'), "دەرکردن"],
    "⌫": [SVG('<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/><path d="m12 9 6 6"/><path d="m18 9-6 6"/>'), "سڕینەوە"],
  };
  const GN = {"چاپ": ["چاپ", "طباعة", "Print"], "داگرتن": ["داگرتن", "تنزيل", "Download"], "هاوردن": ["هاوردن", "استيراد", "Import"], "دەستکاری": ["دەستکاری", "تعديل", "Edit"], "داخستن": ["داخستن", "إغلاق", "Close"], "سڕینەوە": ["سڕینەوە", "حذف", "Delete"], "نەخێر": ["نەخێر", "لا", "No"], "لیست": ["لیست", "القائمة", "Menu"], "گەڕان": ["گەڕان", "بحث", "Search"], "نوێکردنەوە": ["نوێکردنەوە", "تحديث", "Refresh"], "گەڕاندنەوە": ["گەڕاندنەوە", "استعادة", "Restore"], "گەڕانەوە": ["گەڕانەوە", "رجوع", "Back"], "گۆڕین": ["گۆڕین", "تبديل", "Swap"], "زیادکردن": ["زیادکردن", "إضافة", "Add"], "کۆپی": ["کۆپی", "نسخ", "Copy"], "ڕاگرتن": ["ڕاگرتن", "إيقاف مؤقت", "Pause"], "وەستان": ["وەستان", "إيقاف", "Stop"], "پڕ شاشە": ["پڕ شاشە", "ملء الشاشة", "Full screen"], "دەرکردن": ["دەرکردن", "إخراج", "Eject"]};
  const GRX = new RegExp("[" + Object.keys(G).join("") + "]"), GSPLIT = new RegExp("([" + Object.keys(G).join("") + "])");
  const ZONE = "button, a, th, summary, label, .chip, .tab, .seg > *, .kpi small, h1, h2, h3, h4";
  const gName = (k) => { const n = G[k] && G[k][1]; if (!n) return ""; const t = GN[n]; return t ? t[lang() + 1] : n; };
  const glyphify = (root) => {
    if (!root || window.SHOVA_VERSION || root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (GRX.test(n.nodeValue) ? 1 : 3) }), todo = [];
    let n; while ((n = w.nextNode())) { const el = n.parentElement; if (el && !el.closest("input, textarea, select, option, script, style, #print-area, .sh-g-skip, .sp-doc, .rcpt, .spv, .pd-prev") && el.closest(ZONE)) todo.push(n); }
    for (const t of todo) {
      const f = document.createDocumentFragment();
      for (const p of t.nodeValue.split(GSPLIT)) { if (!p) continue; if (G[p]) { const sp = document.createElement("span"); sp.className = "sh-gw"; sp.innerHTML = G[p][0]; sp.dataset.g = p; f.appendChild(sp); } else f.appendChild(document.createTextNode(p)); }
      const host = t.parentElement.closest("button, a"); t.replaceWith(f);
      if (host && !host.getAttribute("aria-label")) { const txt = host.textContent.replace(/\s+/g, "").trim(), g = host.querySelector(".sh-gw"); if (!txt && g) { const nm = gName(g.dataset.g); if (nm) { host.setAttribute("aria-label", nm); if (!host.title) host.title = nm; } } }
    }
  };
  const NEG = /(^|[\s(:·])(-\d[\d,٬.]*)/g;
  const fixMinus = (root) => {
    if (!root || window.SHOVA_VERSION || root.nodeType !== 1 || document.documentElement.dir !== "rtl") return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/(^|[\s(:·])-\d/.test(n.nodeValue) && !n.nodeValue.includes("\u2066") ? 1 : 3) });
    const todo = []; let n; while ((n = w.nextNode())) { const el = n.parentElement; if (el && !el.closest("input, textarea, select, option, script, style, svg, code, pre, [contenteditable]")) todo.push(n); }
    for (const t of todo) t.nodeValue = t.nodeValue.replace(NEG, (m, a, b) => a + "\u2066" + b + "\u2069");
  };

  const HOOKS = [];
  let queued = false; const pending = new Set();
  const flush = () => {
    queued = false; const li = lang(); const nodes = [...pending]; pending.clear();
    for (const n of nodes) { if (!n.isConnected) continue; if (li >= 0) walk(n, li); if (n.nodeType === 1) { hideForeign(n); glyphify(n); nameIcons(n); fixMinus(n); } }
    onlinePill(); HOOKS.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
  };
  const queue = (n) => { pending.add(n); if (!queued) { queued = true; requestAnimationFrame(flush); } };
  const start = () => {
    new MutationObserver((ms) => { for (const m of ms) { if (m.type === "characterData") { if (lang() >= 0 && KU.test(m.target.nodeValue || "")) queue(m.target); continue; } m.addedNodes.forEach(queue); } }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    queue(document.body || document.documentElement);
    addEventListener("keydown", loginKeys, true);
    addEventListener("hashchange", () => setTimeout(() => queue(document.body), 60));
    addEventListener("online", () => { pillChecked = 0; onlinePill(); });
  };
  /* 21.9.1 · buttons that used to do nothing silently now say why (empty cart, no low-stock items) */
  const TT = (k, a, e) => (lang() === 0 ? a : lang() === 1 ? e : k);
  const quiet = (e) => {
    const b = e.target.closest && e.target.closest("button"); if (!b) return;
    // period buttons on reports (Month · YTD · All) show which one is chosen
    if (b.dataset.q && b.parentElement && b.parentElement.classList.contains("seg")) b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    if (!b.id) return;
    if (["a-hold", "a-pay", "a-disc", "a-coupon", "a-kitchen", "a-note"].includes(b.id) && /^#\/pos/.test(location.hash) && document.querySelector(".cart-empty")) {
      e.stopImmediatePropagation(); e.preventDefault();
      toast(TT("سەبەتەکە بەتاڵە — سەرەتا کاڵا زیاد بکە (بارکۆد بخوێنەرەوە یان کاڵایەک هەڵبژێرە)", "السلة فارغة — أضف صنفاً أولاً (امسح الباركود أو اختر صنفاً)", "The cart is empty — add an item first (scan a barcode or tap a product)"), "warn");
      const q = document.querySelector("#pos-q"); if (q) q.focus();
    } else if (b.id === "po" && /^#\/stock/.test(location.hash)) {
      const low = document.querySelector(".kpi.bad b"); if (low && +String(low.textContent).replace(/\D/g, "") === 0) { e.stopImmediatePropagation(); toast(TT("هیچ کاڵایەکی کەمبوو نییە — بۆ کاڵاکان «کەمترین بڕ» دابنێ", "لا توجد أصناف ناقصة — حدد «الحد الأدنى» للأصناف", "No low-stock items — set a minimum quantity on your products"), "info"); }
    }
  };
  addEventListener("click", quiet, true);
  // a blocked pop-up (TV display, print window) no longer breaks the button: say how to allow it
  const _open = window.open;
  window.open = function (...a) {
    const w = _open.apply(this, a);
    if (w || /noopener|noreferrer/i.test(String(a[2] || ""))) return w; // "noopener" always returns null by design
    toast(TT("وێبگەڕەکە پەنجەرەی نوێی ڕێگری کرد — لە شریتی ناونیشان «Allow pop-ups» بکە بۆ ئەم ماڵپەڕە", "المتصفح منع النافذة المنبثقة — اسمح بالنوافذ المنبثقة لهذا الموقع", "The browser blocked the pop-up — allow pop-ups for this site"), "warn", 6000);
    const noop = () => {}; return { document: { write: noop, writeln: noop, open: noop, close: noop, body: null }, focus: noop, print: noop, close: noop, closed: true, location: {} };
  };

  window.kayaFix = {
    version: "21.9.1",
    add: (txt) => { add(txt); if (document.body) queue(document.body); },
    hide: (routes, tools) => { HIDE.push(...(routes || [])); HIDE_TOOLS.push(...(tools || [])); if (document.body) queue(document.body); },
    onRender: (fn) => HOOKS.push(fn),
    translate: (text) => { const li = lang(); return li < 0 ? text : (tr(text, li) ?? text); },
    refresh: () => document.body && queue(document.body),
  };
  try { if (document.readyState === "loading") addEventListener("DOMContentLoaded", start, { once: true }); else start(); } catch (e) { console.warn("kaya fix", e); }
}
