/*! Kaya POS & ERP 21.8.1 · interface polish for every edition (AIO, Shova, Barg, Gold, Pharmacy …):
    Arabic / English for Kurdish-only labels in shared modules, readable names for icon-only buttons,
    Enter-to-sign-in, honest online status on the login screen, "," instead of "،" in English.
    Editions extend it: window.kayaFix.add("ku|ar|en\n…"), window.kayaFix.hide(["#/route", …]), window.kayaFix.onRender(fn).
    © 2024-2026 KayaPC Team · Ibrahim Qandily · www.kayapc.org */
import { S } from "./core.js";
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

  const HOOKS = [];
  let queued = false; const pending = new Set();
  const flush = () => {
    queued = false; const li = lang(); const nodes = [...pending]; pending.clear();
    for (const n of nodes) { if (!n.isConnected) continue; if (li >= 0) walk(n, li); if (n.nodeType === 1) { hideForeign(n); nameIcons(n); } }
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
  window.kayaFix = {
    version: "21.8.1",
    add: (txt) => { add(txt); if (document.body) queue(document.body); },
    hide: (routes, tools) => { HIDE.push(...(routes || [])); HIDE_TOOLS.push(...(tools || [])); if (document.body) queue(document.body); },
    onRender: (fn) => HOOKS.push(fn),
    translate: (text) => { const li = lang(); return li < 0 ? text : (tr(text, li) ?? text); },
    refresh: () => document.body && queue(document.body),
  };
  try { if (document.readyState === "loading") addEventListener("DOMContentLoaded", start, { once: true }); else start(); } catch (e) { console.warn("kaya fix", e); }
}
