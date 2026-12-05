/*! Kaya POS & ERP 21.9 · live US-dollar market rate for Kurdistan / Iraq (from Shova 4.0) for every edition:
    a "💵 $100 = …" chip in the top bar, one-tap update from the market, optional automatic update,
    "≈ $" next to dinar amounts on screen, and a guard against dollar rates typed per $100 or with a digit too many.
    Shova keeps its own copy (this module stays idle there). © KayaPC Team · www.kayapc.org */
import { S, api, num, toast, can, today, modal, fail } from "./core.js";

const L = (k, a, e) => (S.lang === "ar" ? a : S.lang === "en" ? e : k);
const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } };
const SET = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const fxAuto = () => LS("kaya_fx_auto", "1") === "1";
export const usdEqOn = () => LS("kaya_usd_eq", "1") === "1";
export const setFxAuto = (on) => SET("kaya_fx_auto", on ? "1" : "0");
export const setUsdEq = (on) => { SET("kaya_usd_eq", on ? "1" : "0"); document.documentElement.classList.toggle("sh-noeq", !on); rescan(true); };
export const usdRate = () => +((S.boot && S.boot.rates) || {}).USD || 0; // IQD per $1
const isShova = () => !!window.SHOVA_VERSION;
const baseCur = () => (S.boot && S.boot.settings && S.boot.settings.base_currency) || "IQD";

/* ---------- live market rate (server caches 20 min; client 5 min) ---------- */
let live = null, liveAt = 0, inflight = null;
export async function liveFx(force = false) {
  if (!force && live && Date.now() - liveAt < 3e5) return live;
  if (inflight) return inflight;
  inflight = fetch("api/kaya-fx.php" + (force ? "?force=1" : ""), { cache: "no-store" }).then((r) => r.json()).then((j) => {
    if (j && j.ok && j.data && +j.data.rate100 > 0) { live = j.data; liveAt = Date.now(); window.dispatchEvent(new CustomEvent("kaya:fx", { detail: live })); }
    return live;
  }).catch(() => live).finally(() => { inflight = null; });
  return inflight;
}
export const liveRate = () => live;

export async function applyLive(l, quiet = false) {
  if (!l || !can("fx.manage")) return false;
  const r = +l.rate100 / 100;
  await api("fx_save", { currency: "USD", rate: r, buy: r, sell: r });
  S.boot.rates = { ...(S.boot.rates || {}), USD: r };
  SET("kaya_fx_applied", today());
  if (!quiet) toast(`💵 ${L("نرخی دۆلار نوێکرایەوە", "تم تحديث سعر الدولار", "Dollar rate updated")}: $100 = ${num(l.rate100)}`, "good");
  window.dispatchEvent(new Event("kaya:rate")); rescan(true); chip();
  return true;
}
async function autoTick() {
  if (isShova() || !S.boot || !S.token || baseCur() !== "IQD") return;
  const l = await liveFx(); if (!l || l.stale) return;
  if (!fxAuto() || !can("fx.manage")) return;
  const cur = usdRate() * 100, moved = !cur || Math.abs(cur - l.rate100) >= 100, daily = LS("kaya_fx_applied", "") !== today();
  if (moved || daily) { try { await applyLive(l, !moved); } catch {} }
}

/* ---------- the rate dialog ---------- */
export async function editUsd(after) {
  const cur = usdRate(), mg = can("fx.manage");
  const liveBox = (l) => l ? `<div class="sh-fxlive"><div><small>🟢 ${L("نرخی بازاڕی ئێستا (هەولێر / سلێمانی)", "سعر السوق الآن (أربيل / السليمانية)", "Market rate now (Erbil / Sulaymaniyah)")}</small><b dir="ltr">$100 = ${num(l.rate100)}</b>
      <small class="muted">${l.source ? L("سەرچاوە", "المصدر", "Source") + ": " + l.source + " · " : ""}${new Date(l.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}${l.stale ? " · ⚠ " + L("کۆن", "قديم", "old") : ""}</small></div>
      ${mg ? `<button class="btn primary sm" id="u-live">✓ ${L("ئەم نرخە بەکاربهێنە", "استخدم هذا السعر", "Use this rate")}</button>` : ""}</div>`
    : `<div class="sh-fxlive off"><small>⏳ ${L("نرخی بازاڕ وەرنەگیرا — دەتوانیت دەستی بینووسیت.", "تعذر جلب سعر السوق — يمكنك كتابته يدوياً.", "Market rate unavailable — you can type it.")}</small></div>`;
  const m = modal("💵 " + L("نرخی دۆلار", "سعر الدولار", "Dollar rate"), `<div id="u-lv">${liveBox(live)}</div>
    ${mg ? `<div class="grid-form"><label class="fld"><span>${L("نرخی ١٠٠ دۆلار (دینار) — دەستی", "سعر 100 دولار (دينار) — يدوي", "Price of $100 in IQD — manual")}</span><input id="u-r" type="number" step="any" inputmode="decimal" value="${cur ? Math.round(cur * 100) : ""}"></label></div>` : `<p>$100 = <b>${cur ? num(cur * 100) : "—"}</b></p>`}
    <label class="fld check"><input type="checkbox" id="u-eq" ${usdEqOn() ? "checked" : ""}><span>${L("نرخ بە دۆلاریش پیشان بدە (≈ $) لە تەنیشت نرخی دینار", "اعرض ما يعادله بالدولار (≈ $) بجانب الدينار", "Show the dollar equivalent (≈ $) next to dinar amounts")}</span></label>
    ${mg ? `<label class="fld check"><input type="checkbox" id="u-auto" ${fxAuto() ? "checked" : ""}><span>${L("نوێکردنەوەی خۆکار بە نرخی بازاڕ (هەر ٢٠ خولەک)", "تحديث تلقائي بسعر السوق (كل 20 دقيقة)", "Update automatically from the market (every 20 min)")}</span></label>` : ""}`,
    { foot: `<button class="btn ghost" id="u-rf">⟳ ${L("نوێکردنەوە", "تحديث", "Refresh")}</button>${mg ? `<button class="btn primary" id="u-ok">${L("پاشەکەوت", "حفظ", "Save")}</button>` : ""}` });
  const wire = () => { const b = m.$("#u-live"); if (b) b.onclick = async () => { try { await applyLive(live); m.close(); after && after(usdRate()); } catch (e) { fail(e); } }; };
  wire();
  liveFx().then((l) => { const x = m.$("#u-lv"); if (x) { x.innerHTML = liveBox(l); wire(); } });
  m.$("#u-rf").onclick = async () => { const x = m.$("#u-lv"); x.innerHTML = `<div class="sh-fxlive off"><small>⏳ …</small></div>`; const l = await liveFx(true); x.innerHTML = liveBox(l); wire(); };
  m.$("#u-eq").onchange = (e) => setUsdEq(e.target.checked);
  if (m.$("#u-auto")) m.$("#u-auto").onchange = (e) => setFxAuto(e.target.checked);
  if (m.$("#u-ok")) m.$("#u-ok").onclick = async () => {
    const r = (+m.$("#u-r").value || 0) / 100; if (!(r > 0)) return toast(L("نرخ هەڵەیە", "سعر غير صحيح", "Invalid rate"), "bad");
    try { await api("fx_save", { currency: "USD", rate: r, buy: r, sell: r }); S.boot.rates = { ...(S.boot.rates || {}), USD: r }; rescan(true); chip(); m.close(); toast(`✓ $100 = ${num(r * 100)}`, "good"); after && after(r); } catch (e) { fail(e); }
  };
}

/* ---------- top-bar chip ---------- */
function chip() {
  if (isShova() || !S.token || !S.boot || baseCur() !== "IQD") return;
  const top = document.querySelector("#app .top"); if (!top) return;
  let w = top.querySelector(".sh-usd-top");
  const u = usdRate(), h = u ? `<button class="sh-usd" data-kusd title="${L("نرخی دۆلار — بازاڕی کوردستان", "سعر الدولار — سوق كردستان", "Dollar rate — Kurdistan market")}">💵 $100 = <b>${num(u * 100)}</b> <i class="sh-live-dot"></i></button>`
    : can("fx.manage") ? `<button class="sh-usd warn" data-kusd>💵 ${L("نرخی دۆلار دابنێ", "حدد سعر الدولار", "Set dollar rate")}</button>` : "";
  if (!h) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement("span"); w.className = "sh-usd-top"; top.insertBefore(w, top.querySelector("#bell") || null); }
  if (w.innerHTML !== h) w.innerHTML = h;
}

/* ---------- "≈ $12.50" after dinar amounts ---------- */
const RX = /^\s*[⁦-⁩‎‏]*([-−]?[\d,٠-٩٬]+(?:[.٫][\d٠-٩]+)?)[⁦-⁩‎‏]*\s*(?:د\.ع|IQD|ع\.د)\s*$/;
const toLat = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[٬,]/g, "").replace("٫", ".").replace("−", "-");
export const usdFmt = (iqd) => { const r = usdRate(); if (!r) return ""; const u = iqd / r, a = Math.abs(u); return (u < 0 ? "−" : "") + "$" + num(a, a >= 100 ? 0 : 2); };
const SKIP = "#print-area, input, textarea, select, option, script, style, .sh-noeq-zone, .spv, .pd-prev, .sh-usd";
function mark(el) {
  const t = el.textContent; if (el.dataset.shSrc === t + "|" + usdRate()) return;
  const m = RX.exec(t); el.dataset.shSrc = t + "|" + usdRate();
  const v = m ? +toLat(m[1]) : 0;
  if (!m || Math.abs(v) < 500 || !usdRate()) { el.removeAttribute("data-sh-usd"); return; }
  el.setAttribute("data-sh-usd", "≈ " + usdFmt(v));
}
function scan() {
  if (isShova()) return;
  document.querySelectorAll("[data-sh-usd]").forEach((el) => { if (!document.contains(el) || el.dataset.shSrc !== el.textContent + "|" + usdRate()) mark(el); });
  chip();
  if (!usdEqOn() || !usdRate() || !document.body || baseCur() !== "IQD") return;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/د\.ع|IQD|ع\.د/.test(n.nodeValue) ? 1 : 3) });
  const seen = new Set(); let n;
  while ((n = w.nextNode())) { const el = n.parentElement; if (!el || seen.has(el) || el.childElementCount || el.closest(SKIP)) continue; seen.add(el); mark(el); }
}
export function rescan(all) { if (all) document.querySelectorAll("[data-sh-src]").forEach((e) => delete e.dataset.shSrc); queue(); }
let qt = 0; const queue = () => { if (qt) return; qt = setTimeout(() => { qt = 0; try { scan(); } catch {} }, 150); };

/* ---------- dollar documents: catch a rate typed for $100 (168000) or with a digit too many/few (16800, 167) ---------- */
function rateGuard() {
  const _f = window.fetch;
  window.fetch = async function (u, o) {
    try {
      if (!isShova() && typeof u === "string" && /[?&]r=post\b/.test(u) && o && o.body) {
        const b = JSON.parse(o.body), d = b && b.doc, bc = baseCur();
        const ref = d && d.currency && d.currency !== bc ? +((S.boot.rates || {})[d.currency]) : 0;
        if (ref && +d.rate > 0) {
          const r = +d.rate, ratio = r / ref;
          if (ratio > 1.5 || ratio < 0.67) {
            const cand = [100, 10, 0.1, 0.01, 1000].map((k) => r / k).find((x) => x / ref > 0.8 && x / ref < 1.25);
            const msg = L(`نرخی ${d.currency} لەم بەڵگەیەدا ${num(r)}ـە، بەڵام نرخی ئەمڕۆ ${num(ref)}ـە (بۆ ١ ${d.currency}).`, `سعر ${d.currency} في هذا المستند ${num(r)} لكن سعر اليوم ${num(ref)} (لكل 1 ${d.currency}).`, `The ${d.currency} rate on this document is ${num(r)}, but today's rate is ${num(ref)} (per 1 ${d.currency}).`)
              + (cand ? "\n\n" + L(`مەبەستت ${num(cand)} بوو؟ «OK» = بیکە ${num(cand)}`, `هل تقصد ${num(cand)}؟ «OK» = استخدم ${num(cand)}`, `Did you mean ${num(cand)}? OK = use ${num(cand)}`) : "");
            if (cand && confirm(msg)) { d.rate = cand; o = { ...o, body: JSON.stringify(b) }; }
            else { if (!cand) toast(L("نرخی دراو هەڵەیە — پاشەکەوت نەکرا", "سعر العملة غير صحيح — لم يُحفظ", "Wrong currency rate — not saved"), "bad", 6000); return new Response(JSON.stringify({ ok: false, error: "rate_check" }), { status: 400, headers: { "Content-Type": "application/json" } }); }
          }
        }
      }
    } catch {}
    return _f.call(this, u, o);
  };
}

window.kayaFx = { liveFx, applyLive, editUsd, usdRate, usdFmt, rescan };
const start = () => {
  if (isShova()) return; // Shova has the same features built in
  rateGuard();
  new MutationObserver(queue).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  document.documentElement.classList.toggle("sh-noeq", !usdEqOn());
  queue(); addEventListener("hashchange", queue);
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-kusd]"); if (b) { e.preventDefault(); editUsd(() => window.dispatchEvent(new Event("hashchange"))); } });
  setTimeout(autoTick, 4000); setInterval(autoTick, 20 * 60e3);
  addEventListener("visibilitychange", () => { if (!document.hidden) autoTick(); });
};
if (document.readyState === "loading") addEventListener("DOMContentLoaded", start, { once: true }); else setTimeout(start, 0);
