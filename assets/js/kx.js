/*! Kaya Plus (kx) 1.1 — electronic payments (FIB · FastPay · ZainCash · QiCard) set up in Settings, QR / code / link requests with live status,
    automatic receipts, refunds; debt reminders with customer statement links.
    Shared by Kaya POS & ERP 21 AIO, Shova and Kaya Gold. © 2024-2026 KayaPC Team · Ibrahim Qandily · www.kayapc.org */
import { S, api, list, modal, toast, fail, esc, money, num, can, uuid, waPhone, confirmDlg } from "./core.js";
import qrcode from "./kx-qr.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const st = () => (S.boot && S.boot.settings) || {};
const shopName = () => st().company_display || st().company_name || "";
const any = (...p) => p.some(x => can(x));
const ERR = {
  pay_not_configured: "دەروازەکە ڕێکنەخراوە — زانیارییەکانی لە ڕێکخستن ← دەروازەی پارەدان پڕ بکەوە", pay_disabled: "ئەم دەروازەیە ناچالاکە", pay_auth_failed: "ناوی بەکارهێنەر / کلیل / وشەی نهێنی هەڵەیە",
  pay_network: "پەیوەندی بە دەروازەکەوە نەکرا", pay_error: "دەروازەکە هەڵەی گەڕاندەوە", pay_curl_missing: "سێرڤەر cURLی نییە", amount_invalid: "بڕ کەمترە لە کەمترین بڕی ئەم دەروازەیە",
  pay_not_cancelable: "ئەم پارەدانە ناتوانرێت هەڵبوەشێتەوە", pay_not_refundable: "ناتوانرێت بگەڕێندرێتەوە", pay_refund_no_phone: "ژمارەی پارەدەر نەزانراوە — گەڕاندنەوە لە داشبۆردی FastPay بکە",
  pay_refund_unsupported: "ئەم دەروازەیە گەڕاندنەوەی ئۆنلاینی نییە — لە داشبۆردی دەروازەکە بیکە", pay_url_https: "ناونیشانی API دەبێت بە https:// دەست پێبکات", cashbox_not_found: "سندوق نەدۆزرایەوە",
  pay_provider_unknown: "دەروازەی نەناسراو", link_expired: "لینکەکە بەسەرچووە",
  fib_not_configured: "FIB ڕێکنەخراوە", fib_disabled: "FIB ناچالاکە", fib_auth_failed: "FIB: Client ID یان Secret هەڵەیە", fib_curl_missing: "سێرڤەر cURLی نییە", fib_not_cancelable: "ئەم پارەدانە ناتوانرێت هەڵبوەشێتەوە" };
const why = e => { const m = String((e && e.message) || e || ""); const k = Object.keys(ERR).find(x => m.startsWith(x)); return k ? ERR[k] + (m.length > k.length ? " (" + m.slice(k.length + 1) + ")" : "") : m; };
const bad = e => toast(why(e), "bad", 6000);

/* provider look + help (credentials are entered in Settings and stay on the server) */
const PV = {
  fib: { label: "FIB", c1: "#14b8a6", c2: "#0b7f8a", logo: "🏦", how: "لە بانکی یەکەمی عێراقی (FIB) داوای پەیوەستبوون بکە (FIB Online Shop / Payment API) ← Client ID و Client Secret دەدەن. کڕیار بە ئەپی FIB QR سکان دەکات یان کۆد دەنووسێت.", tip: "کەمترین بڕ ٢٥٠ دینار · گەڕاندنەوە تا ٧ ڕۆژ" },
  fastpay: { label: "FastPay", c1: "#f43f5e", c2: "#be123c", logo: "⚡", how: "وەک بازرگان لە FastPay تۆمار بکە (Merchant ← QR Vending) ← Store ID و Store Password دەدەن. کڕیار بە ئەپی FastPay QR سکان دەکات.", tip: "کەمترین بڕ ١٬٠٠٠ دینار · QR بۆ ١٥ خولەک" },
  zaincash: { label: "ZainCash", c1: "#a855f7", c2: "#6b21a8", logo: "📱", how: "لە زەین کاش داوای هەژماری بازرگانی بکە ← ژمارەی جزدان (MSISDN)، Merchant ID و Secret دەدەن. کڕیار QR سکان دەکات و لە پەڕەی زەین کاش پارە دەدات.", tip: "کەمترین بڕ ٢٥٠ دینار · گەڕاندنەوە لە داشبۆردی زەین کاش" },
  qicard: { label: "QiCard", c1: "#f59e0b", c2: "#b45309", logo: "💳", how: "بۆ وەرگرتنی پارە بە کارتی کی کارد / Visa / Mastercard. Username، Password و Terminal ID لە QiCard (Payment Gateway) وەربگرە؛ بۆ Production ناونیشانی API کە پێت دەدەن بنووسە.", tip: "Beta · پەڕەی کارت لە QR یان لینکەوە دەکرێتەوە" },
};
const pv = p => PV[p] || { label: p, c1: "#64748b", c2: "#334155", logo: "💳", how: "", tip: "" };

/* ---------------- styles (one block, light + dark) ---------------- */
const css = document.createElement("style");
css.textContent = `
.kx-qr{display:flex;flex-direction:column;align-items:center;gap:.6rem;text-align:center}
.kx-qr img,.kx-qr .kx-svg{width:min(260px,70vw);height:auto;border-radius:16px;background:#fff;padding:10px;box-shadow:0 8px 30px -12px rgba(0,0,0,.35)}
.kx-qr .kx-svg svg{display:block;width:100%;height:auto}
.kx-amt{font-size:1.9rem;font-weight:800;letter-spacing:.02em}
.kx-code{font:800 1.3rem/1.2 ui-monospace,Consolas,monospace;letter-spacing:.1em;padding:.35rem .8rem;border-radius:12px;background:var(--muted-bg,#f3f3f3);direction:ltr;user-select:all;word-break:break-all}
.kx-st{display:inline-flex;align-items:center;gap:.4rem;padding:.3rem .8rem;border-radius:999px;font-weight:700;font-size:.9rem}
.kx-st.UNPAID{background:#fff4d6;color:#8a5a00}.kx-st.PAID{background:#dcf5ea;color:#0f7a5f}.kx-st.DECLINED{background:#fde2e6;color:#9f1d3a}.kx-st.REFUNDED{background:#e6ecfb;color:#1e4fa8}
.kx-done{font-size:4rem;line-height:1}
.kx-fab{position:fixed;inset-inline-start:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;gap:.45rem;padding:.7rem 1rem;border-radius:999px;border:0;cursor:pointer;
 background:linear-gradient(135deg,#1db9a6,#0b7f8a);color:#fff;font-weight:800;box-shadow:0 12px 28px -10px rgba(11,127,138,.7)}
@media(min-width:900px){.kx-fab{bottom:20px}}
.kx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:.75rem}
.kx-kpi{padding:.9rem;border-radius:14px;background:var(--card,#fff);border:1px solid var(--border,#e5e7eb)}.kx-kpi span{display:block;opacity:.7;font-size:.82rem}.kx-kpi b{font-size:1.35rem}
.kx-row-sent{opacity:.55}
.kx-num{font-size:2rem;font-weight:800;text-align:center;width:100%;direction:ltr}
.kx-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:.4rem;margin-top:.5rem}.kx-pad button{padding:.8rem;font-size:1.2rem;font-weight:700;border-radius:12px;border:1px solid var(--border,#e5e7eb);background:var(--card,#fff);color:inherit;cursor:pointer}
.kx-pick{display:flex;flex-wrap:wrap;gap:.4rem;margin:.2rem 0 .6rem}
.kx-pick button{flex:1 1 120px;display:flex;align-items:center;justify-content:center;gap:.35rem;padding:.6rem .7rem;border-radius:12px;border:2px solid var(--border,#e5e7eb);background:var(--card,#fff);color:inherit;font-weight:800;cursor:pointer}
.kx-pick button.on{border-color:var(--kc1);background:color-mix(in srgb,var(--kc1) 12%,var(--card,#fff));box-shadow:0 0 0 3px color-mix(in srgb,var(--kc1) 25%,transparent)}
.kx-badge{display:inline-flex;align-items:center;gap:.3rem;padding:.15rem .55rem;border-radius:999px;font-size:.75rem;font-weight:800;color:#fff;background:linear-gradient(135deg,var(--kc1),var(--kc2))}
.kx-gw{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:1rem}
.kx-gcard{border-radius:18px;border:1px solid var(--border,#e5e7eb);background:var(--card,#fff);overflow:hidden;display:flex;flex-direction:column}
.kx-ghead{display:flex;align-items:center;gap:.7rem;padding:.85rem 1rem;color:#fff;background:linear-gradient(135deg,var(--kc1),var(--kc2))}
.kx-ghead .lg{font-size:1.6rem;width:2.4rem;height:2.4rem;display:grid;place-items:center;border-radius:12px;background:rgba(255,255,255,.18)}
.kx-ghead h3{margin:0;font-size:1.05rem;color:#fff}.kx-ghead small{opacity:.9}
.kx-ghead>div{flex:1;min-width:0}.kx-ghead .kx-sw{flex-shrink:0;white-space:nowrap;display:flex;align-items:center;gap:.4rem;font-weight:800;font-size:.85rem;cursor:pointer;padding:.3rem .6rem;border-radius:999px;background:rgba(255,255,255,.18)}.kx-ghead .kx-sw input{width:1.1rem;height:1.1rem;margin:0;accent-color:#fff}
.kx-gbody{padding:1rem;display:flex;flex-direction:column;gap:.6rem;flex:1}
.kx-gbody .fld{display:flex;flex-direction:column;gap:.25rem}.kx-gbody .fld span{font-size:.82rem;opacity:.8;font-weight:700}
.kx-gbody input,.kx-gbody select{width:100%}
.kx-gfoot{display:flex;flex-wrap:wrap;gap:.5rem;padding:.75rem 1rem;border-top:1px solid var(--border,#e5e7eb)}
.kx-state{display:flex;flex-wrap:wrap;gap:.35rem;font-size:.78rem;font-weight:700}.kx-state i{font-style:normal;padding:.15rem .55rem;border-radius:999px;background:var(--muted-bg,#f1f5f9)}
.kx-state i.ok{background:#dcf5ea;color:#0f7a5f}.kx-state i.no{background:#fde2e6;color:#9f1d3a}
.kx-cb{font-size:.75rem;direction:ltr;user-select:all;word-break:break-all;opacity:.75}
.kx-tabs{display:flex;flex-wrap:wrap;gap:.35rem;margin:.6rem 0}.kx-tabs button{padding:.35rem .8rem;border-radius:999px;border:1px solid var(--border,#e5e7eb);background:var(--card,#fff);color:inherit;font-weight:700;cursor:pointer}.kx-tabs button.on{background:var(--accent,#0b7f8a);color:#fff;border-color:transparent}
`;
document.head.appendChild(css);

/* ================================================================ electronic payments ================================================================ */
let on = null; // cached list of enabled providers [{provider,name,min}]
async function enabled(force) { if (on && !force) return on; try { on = (await api("kx_version")).providers || []; } catch { on = []; } return on; }
const fibEnabled = async f => (await enabled(f)).some(x => x.provider === "fib");
const STATUS = { UNPAID: "⏳ چاوەڕێی پارەدان", PAID: "✅ پارە درا", DECLINED: "✖ هەڵوەشاوە / بەسەرچوو", REFUNDED: "↩ گەڕێندرایەوە" };
const chip = s => `<span class="kx-st ${esc(s)}">${STATUS[s] || esc(s)}</span>`;
const badge = p => { const v = pv(p); return `<span class="kx-badge" style="--kc1:${v.c1};--kc2:${v.c2}">${v.logo} ${esc(v.label)}</span>`; };
const LAST = "kx_pay_last";
function qrSvg(text) { try { const q = qrcode(0, "M"); q.addData(String(text)); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch { return ""; } }

/** gateway setup — rendered as a tab inside Settings, and in a dialog from the payments page */
async function gatewayPanel(el, after) {
  if (!can("admin.settings")) { el.innerHTML = `<p class="muted">تەنها بەڕێوەبەر دەتوانێت دەروازەکان ڕێک بخات.</p>`; return; }
  el.innerHTML = `<div class="loading">…</div>`;
  let cfg; try { cfg = await api("kx_pay_cfg_get"); } catch (e) { el.innerHTML = `<p class="muted">${esc(why(e))}</p>`; return; }
  const boxes = (S.boot.cashboxes || []).filter(b => b.active !== false && (b.currency || "IQD") === "IQD");
  const card = c => {
    const v = pv(c.provider), guess = c.cashbox_id || (boxes.find(b => new RegExp(v.label, "i").test(b.name)) || {}).id || "";
    const fields = Object.entries(c.fields).map(([f, lbl]) => {
      const sec = c.secret_fields.includes(f), hid = f === "base_url" && c.env !== "prod";
      return `<label class="fld" data-f="${f}" ${hid ? "hidden" : ""}><span>${esc(lbl)}${sec && c["has_" + f] ? " · ✓ پاشەکەوت کراوە (بەتاڵی بهێڵە بۆ نەگۆڕین)" : ""}</span><input name="${f}" dir="ltr" ${sec ? `type="password" autocomplete="new-password" placeholder="${c["has_" + f] ? "••••••••" : ""}"` : `autocomplete="off" value="${esc(c[f] || "")}"`} ${f === "base_url" ? `placeholder="https://…/api/v1"` : ""}></label>`;
    }).join("");
    return `<div class="kx-gcard" data-p="${c.provider}" style="--kc1:${v.c1};--kc2:${v.c2}">
      <div class="kx-ghead"><span class="lg">${v.logo}</span><div><h3>${esc(c.name)}</h3><small>${esc(v.tip)}</small></div>
        <label class="kx-sw"><input type="checkbox" name="enabled" ${c.enabled ? "checked" : ""}> چالاک</label></div>
      <div class="kx-gbody">
        <div class="kx-state">${c.enabled ? `<i class="ok">● چالاکە</i>` : `<i>○ ناچالاک</i>`}${c.ready ? `<i class="ok">✓ زانیاری تەواوە</i>` : `<i class="no">زانیاری ناتەواوە</i>`}${c.tested_at ? `<i class="ok">🔌 تاقیکرایەوە ${esc(String(c.tested_at).slice(0, 10))}</i>` : ""}${c.env && /prod|live/.test(c.env) ? `<i class="ok">ڕاستەقینە</i>` : `<i>تاقیکردنەوە</i>`}</div>
        <p class="muted sm" style="margin:0">${esc(v.how)}</p>
        <label class="fld"><span>ژینگە</span><select name="env">${Object.entries(c.envs).map(([k, l]) => `<option value="${k}" ${k === c.env ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
        ${fields}
        <label class="fld"><span>سندوق (پارەی وەرگیراو لێرە تۆمار دەکرێت)</span><select name="cashbox_id"><option value="">—</option>${boxes.map(b => `<option value="${b.id}" ${b.id === guess ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>
        <div class="kx-cb">Callback: ${esc(c.callback)}</div>
      </div>
      <div class="kx-gfoot"><button type="button" class="btn primary" data-a="save">💾 پاشەکەوت</button><button type="button" class="btn ghost" data-a="test">🔌 تاقیکردنەوە</button>${c.enabled && c.ready ? `<button type="button" class="btn ghost" data-a="try">📲 داواکاری تاقیکاری</button>` : ""}${c.secret_fields.some(f => c["has_" + f]) ? `<button type="button" class="btn ghost" data-a="clear" title="سڕینەوەی نهێنییەکان">🗑</button>` : ""}</div></div>`;
  };
  el.innerHTML = `<div class="row between wrap" style="margin-bottom:.6rem"><div><h2 style="margin:0">💳 دەروازەکانی پارەدانی ئەلیکترۆنی</h2>
     <p class="muted sm" style="margin:.2rem 0 0">کڕیار بە مۆبایل QR سکان دەکات و سیستەم خۆکار دەزانێت کە پارە درا — پسوڵەی وەرگرتن خۆکار تۆمار دەبێت. نهێنییەکان تەنها لەسەر سێرڤەر هەڵدەگیرێن و هەرگیز نیشان نادرێنەوە.</p></div>
     ${cfg.curl ? "" : `<b class="bad-t">⚠ cURL لەسەر سێرڤەر نییە</b>`}</div><div class="kx-gw">${cfg.providers.map(card).join("")}</div>
     <p class="muted sm" style="margin-top:.8rem">💡 سەرەتا لە ژینگەی <b>تاقیکردنەوە</b> تاقی بکەرەوە، پاشان بگۆڕە بۆ <b>ڕاستەقینە</b>. باشترە بۆ هەر دەروازەیەک سندوقێکی جیا دروست بکەیت (بۆ نموونە «FIB»، «FastPay») بۆ ئەوەی کۆتایی ڕۆژ ڕێک بێت.</p>`;
  $$(".kx-gcard", el).forEach(cd => {
    const p = cd.dataset.p, val = () => { const o = { provider: p }; $$("input,select", cd).forEach(i => { o[i.name] = i.type === "checkbox" ? i.checked : i.value.trim(); }); return o; };
    const env = $("[name=env]", cd), bu = $("[data-f=base_url]", cd); if (bu) env.onchange = () => { bu.hidden = env.value !== "prod"; };
    const busy = async (b, fn) => { b.disabled = true; try { await fn(); } catch (e) { bad(e); } finally { b.disabled = false; } };
    const redraw = () => { on = null; gatewayPanel(el, after); fab(); after && after(); };
    $("[data-a=save]", cd).onclick = e => busy(e.currentTarget, async () => { await api("kx_pay_cfg_save", val()); toast("✓ " + pv(p).label + " پاشەکەوت کرا", "good"); redraw(); });
    $("[name=enabled]", cd).onchange = e => busy(e.currentTarget, async () => { await api("kx_pay_cfg_save", { provider: p, enabled: e.target.checked }); toast(e.target.checked ? "✓ چالاک کرا" : "ناچالاک کرا", "good"); redraw(); });
    $("[data-a=test]", cd).onclick = e => busy(e.currentTarget, async () => { await api("kx_pay_cfg_save", val()); const r = await api("kx_pay_test", { provider: p }); toast("✓ پەیوەندی بە " + pv(p).label + " سەرکەوتوو بوو — زانیارییەکان قبوڵکران", "good", 6000); redraw(); });
    const tr = $("[data-a=try]", cd); if (tr) tr.onclick = () => payRequest({ provider: p, amount: 1000, note: "تاقیکردنەوە" });
    const cl = $("[data-a=clear]", cd); if (cl) cl.onclick = async () => { if (!await confirmDlg("نهێنییەکانی " + pv(p).label + " دەسڕدرێنەوە و دەروازەکە ناچالاک دەبێت.", "سڕینەوە")) return; busy(cl, async () => { await api("kx_pay_cfg_save", { provider: p, clear_secret: 1, enabled: false }); redraw(); }); };
  });
}
function gatewayDialog(after) { const m = modal("💳 ڕێکخستنی دەروازەکانی پارەدان", `<div id="kx-gwp"></div>`, { wide: true }); gatewayPanel(m.$("#kx-gwp"), after); }

/* add a «💳 دەروازەی پارەدان» tab to AIO's Settings page (same tab look; our pane sits next to the built-in ones) */
function settingsTab() {
  const tabs = $(".set-tabs"); if (!tabs || $("[data-kxtab]", tabs) || !can("admin.settings")) return;
  const wrap = tabs.closest(".set-wrap") || tabs.parentElement, form = $(".set-panes", wrap) || wrap;
  const b = document.createElement("button"); b.type = "button"; b.dataset.kxtab = "1"; b.innerHTML = `<b style="font-size:1.1rem">💳</b><span>دەروازەی پارەدان</span>`;
  const pane = document.createElement("section"); pane.dataset.kxpane = "1"; pane.hidden = true; form.after ? form.after(pane) : wrap.appendChild(pane);
  const show = () => { $$("[data-tab]", tabs).forEach(x => x.classList.remove("on")); b.classList.add("on"); $$("[data-pane]", wrap).forEach(s => s.hidden = true); form.hidden = true; pane.hidden = false; gatewayPanel(pane); };
  b.onclick = show; tabs.appendChild(b);
  $$("[data-tab]", tabs).forEach(x => x.addEventListener("click", () => { b.classList.remove("on"); pane.hidden = true; form.hidden = false; }));
  if (/[?&]tab=pay\b/.test(location.hash)) show();
}
new MutationObserver(() => { if (/^#\/(admin\/)?settings/.test(location.hash)) settingsTab(); }).observe(document.documentElement, { childList: true, subtree: true });

/** amount entry (big number + keypad) + gateway picker → create payment → QR */
export async function payRequest(pre = {}) {
  const prov = await enabled(true);
  if (!prov.length) { if (can("admin.settings")) { toast("سەرەتا دەروازەیەکی پارەدان ڕێک بخە", "warn"); return gatewayDialog(() => {}); } return toast("هیچ دەروازەیەکی پارەدان چالاک نییە", "bad"); }
  let sel = (prov.find(x => x.provider === pre.provider) || prov.find(x => x.provider === (localStorage.getItem(LAST) || "")) || prov[0]).provider;
  let customers = []; try { if (can("customers.view")) customers = (await list("customer")).filter(c => c.active !== false && !c.walk_in); } catch {}
  const m = modal("💳 داواکردنی پارە (QR)", `${prov.length > 1 ? `<div class="kx-pick">${prov.map(x => { const v = pv(x.provider); return `<button type="button" data-pv="${x.provider}" style="--kc1:${v.c1}">${v.logo} ${esc(v.label)}</button>`; }).join("")}</div>` : `<div class="kx-pick">${badge(sel)}</div>`}
    <input id="kq-a" class="kx-num" inputmode="numeric" placeholder="0" value="${pre.amount ? Math.round(pre.amount) : ""}">
    <div class="kx-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "000", 0, "⌫"].map(k => `<button type="button" data-k="${k}">${k}</button>`).join("")}</div>
    <p class="muted sm center" id="kq-min"></p>
    <div class="grid-form" style="margin-top:.5rem">
     <label class="fld"><span>کڕیار (ئارەزوومەندانە)</span><input id="kq-c" list="kq-cl" placeholder="ناو یان مۆبایل…" value="${esc(pre.party_name || "")}"><datalist id="kq-cl">${customers.slice(0, 800).map(c => `<option value="${esc(c.name)}${c.phone ? " · " + esc(c.phone) : ""}">`).join("")}</datalist></label>
     <label class="fld"><span>تێبینی (لە ئەپی کڕیار دەردەکەوێت)</span><input id="kq-n" maxlength="50" value="${esc(pre.note || "")}"></label>
     <label class="fld check"><input type="checkbox" id="kq-r" ${pre.party_id ? "checked" : ""}><span>کاتێک پارە درا، خۆکار وەک پارەی وەرگیراو لە کڕیار تۆمار بکە</span></label></div>`,
    { foot: `<button class="btn primary big" id="kq-ok">📲 دروستکردنی QR</button>` });
  const min = () => (prov.find(x => x.provider === sel) || {}).min || 250;
  const pick = () => { m.$$("[data-pv]").forEach(b => b.classList.toggle("on", b.dataset.pv === sel)); m.$("#kq-min").textContent = "کەمترین بڕ: " + money(min()); };
  m.$$("[data-pv]").forEach(b => b.onclick = () => { sel = b.dataset.pv; pick(); }); pick();
  const inp = m.$("#kq-a"); const fmt = () => { const v = inp.value.replace(/[^\d]/g, ""); inp.value = v ? Number(v).toLocaleString("en-US") : ""; };
  m.$$("[data-k]").forEach(b => b.onclick = () => { let v = inp.value.replace(/[^\d]/g, ""); v = b.dataset.k === "⌫" ? v.slice(0, -1) : v + b.dataset.k; inp.value = v; fmt(); });
  inp.oninput = fmt; fmt(); setTimeout(() => inp.focus(), 60);
  m.$("#kq-ok").onclick = async () => {
    const amount = Number(inp.value.replace(/[^\d]/g, "")); if (!(amount >= min())) return toast(ERR.amount_invalid + " (" + money(min()) + ")", "bad");
    const cv = m.$("#kq-c").value.trim(), cust = pre.party_id ? { id: pre.party_id, name: pre.party_name } : customers.find(c => cv && (cv === c.name || cv.startsWith(c.name + " · ")));
    const auto = m.$("#kq-r").checked; if (auto && !cust) return toast("بۆ تۆمارکردنی خۆکار کڕیار هەڵبژێرە", "bad");
    m.$("#kq-ok").disabled = true; try { localStorage.setItem(LAST, sel); } catch {}
    try { const p = await api("kx_pay_create", { provider: sel, amount, description: m.$("#kq-n").value.trim(), party_id: cust ? cust.id : "", auto_receipt: auto, ref: pre.ref || "" }); m.close(); payShow(p, { auto, cust }); }
    catch (e) { m.$("#kq-ok").disabled = false; bad(e); }
  };
}
export const fibRequest = (pre = {}) => payRequest({ provider: "fib", ...pre });

/** QR screen with live status (polls the server; the server asks the provider) */
export function payShow(p, opt = {}) {
  let timer = null, closed = false;
  const m = modal("💳 " + pv(p.provider).label, `<div class="kx-qr" id="kx-body"></div>`, { foot: `<button class="btn ghost" id="kx-open">🔗 کردنەوە</button><button class="btn ghost" id="kx-wa">📤 ناردن</button><button class="btn ghost" id="kx-cancel">✖ هەڵوەشاندنەوە</button><button class="btn primary" id="kx-close">داخستن</button>` });
  const stop = () => { closed = true; clearTimeout(timer); };
  const link = () => p.app_link || p.pay_url || "";
  const qr = () => /^data:image\//.test(p.qr_img || "") ? `<img src="${esc(p.qr_img)}" alt="QR">` : p.qr_text ? `<div class="kx-svg">${qrSvg(p.qr_text)}</div>` : p.pay_url ? `<div class="kx-svg">${qrSvg(p.pay_url)}</div>` : /^https:\/\//.test(p.qr_img || "") ? `<img src="${esc(p.qr_img)}" alt="QR" referrerpolicy="no-referrer">` : "";
  const hint = { fib: "کڕیار ئەپی FIB دەکاتەوە ← سکانی QR یان نووسینی کۆدەکە.", fastpay: "کڕیار ئەپی FastPay دەکاتەوە ← سکانی QR.", zaincash: "کڕیار بە کامێرای مۆبایل QR سکان دەکات ← پەڕەی زەین کاش ← ژمارە و PIN.", qicard: "کڕیار بە کامێرای مۆبایل QR سکان دەکات ← زانیاری کارت." }[p.provider] || "";
  const draw = () => {
    const left = p.valid_until ? Math.max(0, Math.round((new Date(p.valid_until) - Date.now()) / 1000)) : 0;
    m.$("#kx-body").innerHTML = (p.status === "PAID" ? `${badge(p.provider)}<div class="kx-done">✅</div><div class="kx-amt">${money(p.amount)}</div>${chip(p.status)}<p>${p.paid_by ? "پارەدەر: <b>" + esc(p.paid_by) + "</b>" : ""}</p>${p.doc_number ? `<p class="muted">تۆمارکرا: <b>${esc(p.doc_number)}</b></p>` : opt.auto ? `<p class="muted">… تۆمارکردن</p>` : `<p class="muted">ئێستا لە POS فرۆشتنەکە تەواو بکە و سندوقی ${esc(pv(p.provider).label)} هەڵبژێرە.</p>`}`
      : p.status === "UNPAID" ? `${badge(p.provider)}${qr()}<div class="kx-amt">${money(p.amount)}</div>${p.code && p.provider === "fib" ? `<div class="kx-code" title="کۆد">${esc(p.code)}</div>` : ""}${chip(p.status)}
         <p class="muted sm">${hint} ${left && left < 86400 ? `بەسەردەچێت لە <b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</b>` : ""}</p>${p.party_name ? `<p>👤 ${esc(p.party_name)}</p>` : ""}`
      : `${badge(p.provider)}<div class="kx-done">${p.status === "REFUNDED" ? "↩" : "✖"}</div><div class="kx-amt">${money(p.amount)}</div>${chip(p.status)}<p class="muted">${esc(p.declining_reason || "")}</p>`);
    m.$("#kx-cancel").hidden = p.status !== "UNPAID"; m.$("#kx-wa").hidden = m.$("#kx-open").hidden = p.status !== "UNPAID" || !link();
  };
  const record = async () => {
    if (!opt.auto || !opt.cust || p.doc_id || p.status !== "PAID") return;
    try {
      const box = p.cashbox_id || ((S.boot.cashboxes || []).find(b => new RegExp(pv(p.provider).label, "i").test(b.name)) || {}).id;
      if (!box) return toast("سندوقی " + pv(p.provider).label + " دیاری نەکراوە — پارەکە بە دەستی تۆمار بکە", "warn", 7000);
      const d = await api("post", { doc: { type: "payment_in", client_uuid: (p.provider === "fib" ? "fib-" : "pay-") + p.id, party_id: opt.cust.id, cashbox_id: box, amount: p.amount, note: pv(p.provider).label + " " + (p.code || p.id) + (p.paid_by ? " · " + p.paid_by : "") } });
      p = await api("kx_pay_link_doc", { id: p.id, doc_id: d.id, doc_number: d.number }); draw(); toast("✓ " + d.number + " تۆمارکرا", "good");
    } catch (e) { bad(e); }
  };
  const poll = async () => {
    if (closed) return;
    try { p = await api("kx_pay_status", { id: p.id, quiet: 1 }); draw(); if (p.status === "PAID") { try { navigator.vibrate && navigator.vibrate(200); } catch {} return record(); } if (p.status !== "UNPAID") return; } catch {}
    timer = setTimeout(poll, 3000);
  };
  m.$("#kx-close").onclick = () => { stop(); m.close(); window.dispatchEvent(new Event("kx:pay")); };
  m.$("#kx-cancel").onclick = async () => { if (!await confirmDlg("ئەم داواکارییە هەڵدەوەشێتەوە؟", "هەڵوەشاندنەوە")) return; try { p = await api("kx_pay_cancel", { id: p.id }); draw(); } catch (e) { bad(e); } };
  m.$("#kx-open").onclick = () => window.open(link(), "_blank", "noopener");
  m.$("#kx-wa").onclick = () => { const t = `${shopName()}\nداواکاری پارەدان (${pv(p.provider).label}): ${money(p.amount)}${p.provider === "fib" && p.code ? "\nکۆد: " + p.code : ""}\n${link()}`; if (navigator.share) navigator.share({ text: t }).catch(() => {}); else window.open("https://wa.me/?text=" + encodeURIComponent(t), "_blank"); };
  const obs = new MutationObserver(() => { if (!document.body.contains(m.$("#kx-body"))) { stop(); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
  draw(); if (p.status === "UNPAID") timer = setTimeout(poll, 2500); else if (p.status === "PAID") record();
}
export const fibShow = payShow;

const REFUNDABLE = { fib: 1, fastpay: 1, qicard: 1 };
async function payPage(el) {
  if (!any("pos.sell", "sales.create", "cash.manage", "cash.view")) { el.innerHTML = `<div class="card pad">دەسەڵاتت نییە</div>`; return; }
  let flt = "";
  el.innerHTML = `<div class="page-head"><h1>💳 پارەدانی ئەلیکترۆنی</h1><div class="row gap wrap">${can("admin.settings") ? `<button class="btn ghost" id="kp-set">⚙ دەروازەکان</button>` : ""}<button class="btn primary" id="kp-new">➕ داواکاری پارە (QR)</button></div></div>
   <p class="muted">FIB · FastPay · ZainCash · QiCard — کڕیار بە مۆبایل QR سکان دەکات و سیستەم خۆکار دەزانێت کە پارەکە درا. هیچ ئامێرێکی تایبەت پێویست نییە.</p>
   <div id="kp-on"></div><div id="kp-kpi" class="kx-grid"></div><div class="card pad" style="margin-top:1rem"><div class="row between wrap"><h3>دوایین داواکارییەکان</h3><button class="btn ghost sm" id="kp-r">⟳</button></div><div class="kx-tabs" id="kp-t"></div><div id="kp-l"><div class="loading">…</div></div></div>`;
  if ($("#kp-set", el)) $("#kp-set", el).onclick = () => gatewayDialog(() => payPage(el));
  $("#kp-new", el).onclick = () => payRequest();
  const prov = await enabled(true);
  $("#kp-on", el).innerHTML = prov.length ? `<div class="kx-pick">${prov.map(x => badge(x.provider)).join(" ")}</div>` : `<div class="card pad" style="margin-bottom:1rem">⚠ هیچ دەروازەیەک چالاک نییە. ${can("admin.settings") ? `<a href="#/admin/settings?tab=pay">ڕێکخستن ← دەروازەی پارەدان</a>` : "بەڕێوەبەر ڕێکی بخات."}</div>`;
  const load = async () => {
    let rows = [];
    try { rows = await api("kx_pay_list", { limit: 200 }); if (!Array.isArray(rows)) rows = rows.rows || []; } catch (e) { $("#kp-l", el).innerHTML = `<p class="muted">${esc(why(e))}</p>`; return; }
    const day = new Date().toISOString().slice(0, 10), td = rows.filter(r => String(r.created_at).slice(0, 10) === day);
    const paidT = td.filter(r => r.status === "PAID"), by = {}; paidT.forEach(r => by[r.provider] = (by[r.provider] || 0) + r.amount);
    $("#kp-kpi", el).innerHTML = `<div class="kx-kpi"><span>وەرگیراو ئەمڕۆ</span><b>${money(paidT.reduce((t, r) => t + r.amount, 0))}</b></div><div class="kx-kpi"><span>داواکاری ئەمڕۆ</span><b>${num(td.length)}</b></div><div class="kx-kpi"><span>چاوەڕێ</span><b>${num(rows.filter(r => r.status === "UNPAID").length)}</b></div>` +
      Object.entries(by).map(([k, v]) => `<div class="kx-kpi"><span>${esc(pv(k).label)} ئەمڕۆ</span><b>${money(v)}</b></div>`).join("");
    const used = [...new Set(rows.map(r => r.provider))];
    $("#kp-t", el).innerHTML = used.length > 1 ? [["", "هەموو"], ...used.map(k => [k, pv(k).label])].map(([k, l]) => `<button data-t="${k}" class="${k === flt ? "on" : ""}">${esc(l)}</button>`).join("") : "";
    $$("[data-t]", el).forEach(b => b.onclick = () => { flt = b.dataset.t; load(); });
    const vis = rows.filter(r => !flt || r.provider === flt);
    $("#kp-l", el).innerHTML = vis.length ? `<div class="tscroll"><table class="dt"><thead><tr><th>کات</th><th>دەروازە</th><th>کڕیار / تێبینی</th><th class="num">بڕ</th><th>دۆخ</th><th>تۆمار</th><th></th></tr></thead><tbody>${vis.map(r => `<tr><td>${esc(String(r.created_at).slice(5, 16))}<br><small class="muted">${esc(r.by)}</small></td><td>${badge(r.provider)}${r.provider === "fib" && r.code ? `<br><small dir="ltr">${esc(r.code)}</small>` : ""}</td><td>${esc(r.party_name || "")}<br><small class="muted">${esc(r.description || "")}${r.paid_by ? " · " + esc(r.paid_by) : ""}</small></td><td class="num"><b>${money(r.amount)}</b></td><td>${chip(r.refunded ? "REFUNDED" : r.status)}</td><td>${r.doc_id ? `<a href="#/doc/${esc(r.doc_id)}">${esc(r.doc_number)}</a>` : ""}</td>
      <td>${r.status === "UNPAID" ? `<button class="btn ghost sm" data-o="${esc(r.id)}">QR</button>` : ""}${r.status === "PAID" && !r.refunded && REFUNDABLE[r.provider] && can("sales.void") ? `<button class="btn ghost sm" data-f="${esc(r.id)}" title="گەڕاندنەوە">↩</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted center">هێشتا هیچ داواکارییەک نییە</p>`;
    $$("[data-o]", el).forEach(b => b.onclick = async () => { try { payShow(await api("kx_pay_status", { id: b.dataset.o })); } catch (e) { bad(e); } });
    $$("[data-f]", el).forEach(b => b.onclick = async () => { const r = rows.find(x => x.id === b.dataset.f); if (!await confirmDlg(`${money(r.amount)} لە ڕێگەی ${pv(r.provider).label} دەگەڕێندرێتەوە بۆ کڕیار. دڵنیایت؟`, "گەڕاندنەوە")) return; try { await api("kx_pay_refund", { id: r.id }); toast("✓ داوای گەڕاندنەوە نێردرا — پسوڵەی گەڕاوە بە دەستی تۆمار بکە", "good", 7000); load(); } catch (e) { bad(e); } });
  };
  $("#kp-r", el).onclick = load; window.addEventListener("kx:pay", load, { once: true }); load();
}

/* floating QR button on the POS / sell screens (only when a gateway is enabled) */
const FAB_ROUTES = /^#\/(pos|gsell|gex|sell|qsale)(\/|\?|$)/;
async function fab() {
  const old = $(".kx-fab");
  if (!FAB_ROUTES.test(location.hash) || !S.boot || !any("pos.sell", "sales.create")) { if (old) old.remove(); return; }
  const prov = await enabled(); if (!prov.length) { if (old) old.remove(); return; }
  const lbl = prov.length === 1 ? pv(prov[0].provider).logo + " " + pv(prov[0].provider).label + " QR" : "💳 QR پارەدان";
  if (old) { old.innerHTML = lbl; return; }
  const b = document.createElement("button"); b.className = "kx-fab"; b.type = "button"; b.innerHTML = lbl; b.title = "داواکردنی پارە بە QR";
  b.onclick = () => payRequest(); document.body.appendChild(b);
}
window.addEventListener("hashchange", () => setTimeout(fab, 300));
setTimeout(fab, 2500);

/* ================================================================ Debt reminders + statement links ================================================================ */
const TPL_KEY = "kx_remind_tpl", SENT_KEY = "kx_remind_sent";
const DEF_TPL = "سڵاو بەڕێز {name} 🌷\nبڕی ماوەی حسابەکەت لای {shop}: {amount}\nکەشفی حسابەکەت لێرە ببینە: {link}\nسوپاس بۆ متمانەتان.";
const tpl = () => { try { return localStorage.getItem(TPL_KEY) || DEF_TPL; } catch { return DEF_TPL; } };
const sent = () => { try { const o = JSON.parse(localStorage.getItem(SENT_KEY) || "{}"), d = new Date().toISOString().slice(0, 10); return o.d === d ? o : { d, ids: [] }; } catch { return { d: "", ids: [] }; } };
const markSent = id => { const o = sent(); if (!o.ids.includes(id)) o.ids.push(id); try { localStorage.setItem(SENT_KEY, JSON.stringify(o)); } catch {} };

export async function statementLink(party_id, days = 30) { return (await api("kx_stmt_link", { party_id, days })).url; }
export async function remindOne(p) {
  try {
    const link = await statementLink(p.party_id || p.id);
    const msg = tpl().replaceAll("{name}", p.name || "").replaceAll("{shop}", shopName()).replaceAll("{amount}", money(p.total ?? p.balance ?? 0)).replaceAll("{link}", link).replaceAll("{days}", String(p.oldest_days ?? ""));
    window.open(`https://wa.me/${waPhone(p.phone || "")}?text=${encodeURIComponent(msg)}`, "_blank"); markSent(p.party_id || p.id); return true;
  } catch (e) { bad(e); return false; }
}

async function debtPage(el) {
  if (!any("customers.view", "reports.view")) { el.innerHTML = `<div class="card pad">دەسەڵاتت نییە</div>`; return; }
  el.innerHTML = `<div class="page-head"><h1>🔔 بیرخستنەوەی قەرز</h1><div class="row gap wrap"><button class="btn ghost" id="kd-tpl">✎ نامەکە</button><button class="btn primary" id="kd-next">📲 ناردنی دواتر</button></div></div>
   <p class="muted">هەر کڕیارێک لینکێکی تایبەتی کەشف حساب وەردەگرێت (٣٠ ڕۆژ کار دەکات، تەنها بینین). بە یەک دەست لێدان نامەی واتسئاپ ئامادە دەبێت.</p>
   <div id="kd-kpi" class="kx-grid"></div>
   <div class="card pad" style="margin-top:1rem"><div class="row gap wrap"><input class="search" id="kd-q" placeholder="🔍 ناو یان مۆبایل…"><select id="kd-f"><option value="0">هەموو قەرزدارەکان</option><option value="30">زیاتر لە ٣٠ ڕۆژ</option><option value="60">زیاتر لە ٦٠ ڕۆژ</option><option value="90">زیاتر لە ٩٠ ڕۆژ</option><option value="lim">سەرووی سنووری قەرز</option></select><label class="check"><input type="checkbox" id="kd-h"> شاردنەوەی نێردراوەکانی ئەمڕۆ</label></div><div id="kd-l"><div class="loading">…</div></div></div>`;
  let rows = [];
  const arr = x => Array.isArray(x) ? x : (x && (x.rows || x.items)) || [];
  try { rows = arr(await api("report", { name: "aging", kind: "customer" })); }
  catch (e) {
    try { rows = arr(await api("report", { name: "parties", kind: "customer" })).filter(x => (+x.balance || 0) > 0.5).map(x => ({ party_id: x.id, name: x.name, phone: x.phone, total: +x.balance, oldest_days: 0, buckets: {} })); }
    catch (e2) { $("#kd-l", el).innerHTML = `<p class="muted">${esc(why(e))}</p>`; return; }
  }
  rows.sort((a, b) => b.total - a.total);
  const tot = rows.reduce((t, r) => t + r.total, 0), late = rows.filter(r => r.oldest_days > 30);
  $("#kd-kpi", el).innerHTML = `<div class="kx-kpi"><span>کۆی قەرزی لای خەڵک</span><b>${money(tot)}</b></div><div class="kx-kpi"><span>قەرزدار</span><b>${num(rows.length)}</b></div><div class="kx-kpi"><span>زیاتر لە ٣٠ ڕۆژ</span><b class="bad-t">${num(late.length)} · ${money(late.reduce((t, r) => t + r.total, 0))}</b></div>`;
  const filt = () => { const q = $("#kd-q", el).value.trim().toLowerCase(), f = $("#kd-f", el).value, h = $("#kd-h", el).checked, s = sent().ids;
    return rows.filter(r => (!q || (r.name + " " + (r.phone || "")).toLowerCase().includes(q)) && (f === "0" || (f === "lim" ? r.credit_limit > 0 && r.total > r.credit_limit : r.oldest_days > +f)) && (!h || !s.includes(r.party_id))); };
  const draw = () => { const L = filt(), s = sent().ids;
    $("#kd-l", el).innerHTML = L.length ? `<div class="tscroll"><table class="dt"><thead><tr><th>کڕیار</th><th class="num">قەرز</th><th class="num">کۆنترین (ڕۆژ)</th><th class="num">+٩٠</th><th></th></tr></thead><tbody>${L.map(r => `<tr class="${s.includes(r.party_id) ? "kx-row-sent" : ""}"><td><b>${esc(r.name)}</b><br><small class="muted" dir="ltr">${esc(r.phone || "—")}</small></td><td class="num"><b>${money(r.total)}</b>${r.credit_limit > 0 && r.total > r.credit_limit ? `<br><small class="bad-t">سنوور ${money(r.credit_limit)}</small>` : ""}</td><td class="num">${num(r.oldest_days || 0)}</td><td class="num">${(r.buckets || {})["90p"] ? money(r.buckets["90p"]) : ""}</td>
      <td class="row gap"><button class="btn primary sm" data-w="${esc(r.party_id)}" ${r.phone ? "" : "disabled title='مۆبایل نییە'"}>📲</button><button class="btn ghost sm" data-c="${esc(r.party_id)}" title="کۆپی لینک">🔗</button>${any("pos.sell", "cash.manage") ? `<button class="btn ghost sm" data-p="${esc(r.party_id)}" title="داواکردنی پارە (QR)">💳</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted center">هیچ قەرزدارێک نییە 🎉</p>`;
    $$("[data-w]", el).forEach(b => b.onclick = async () => { if (await remindOne(rows.find(r => r.party_id === b.dataset.w))) draw(); });
    $$("[data-c]", el).forEach(b => b.onclick = async () => { try { const u = await statementLink(b.dataset.c); await navigator.clipboard.writeText(u).catch(() => {}); toast("✓ لینک کۆپی کرا", "good"); } catch (e) { bad(e); } });
    $$("[data-p]", el).forEach(b => b.onclick = () => { const r = rows.find(x => x.party_id === b.dataset.p); payRequest({ amount: r.total, party_id: r.party_id, party_name: r.name, note: "قەرز · " + shopName() }); });
  };
  ["#kd-q", "#kd-f", "#kd-h"].forEach(id => $(id, el).addEventListener("input", draw));
  $("#kd-next", el).onclick = async () => { const s = sent().ids, n = filt().find(r => r.phone && !s.includes(r.party_id)); if (!n) return toast("هەموویان نێردران ✓", "good"); if (await remindOne(n)) draw(); };
  $("#kd-tpl", el).onclick = () => { const m = modal("✎ نامەی بیرخستنەوە", `<textarea id="kt-t" rows="7" style="width:100%">${esc(tpl())}</textarea><p class="muted sm">{name} ناو · {amount} بڕی قەرز · {shop} ناوی دوکان · {link} لینکی کەشف · {days} ڕۆژی دواکەوتن</p>`, { foot: `<button class="btn ghost" id="kt-d">بنەڕەت</button><button class="btn primary" id="kt-ok">پاشەکەوت</button>` });
    m.$("#kt-ok").onclick = () => { try { localStorage.setItem(TPL_KEY, m.$("#kt-t").value); } catch {} m.close(); toast("✓", "good"); };
    m.$("#kt-d").onclick = () => { m.$("#kt-t").value = DEF_TPL; }; };
  draw();
}

/* ================================================================ registration (works with AIO, Shova and Gold) ================================================================ */
const KX_ROUTES = { kxpay: payPage, kxfib: payPage, kxdebt: debtPage };
const KX_NAV = [{ k: "💳 پارەدانی ئەلیکترۆنی", i: "scan-barcode", to: "kxpay", p: ["pos.sell", "sales.create", "cash.manage", "cash.view"] },
  { k: "🔔 بیرخستنەوەی قەرز", i: "bell", to: "kxdebt", p: ["customers.view", "reports.view"] }];
function kxNav(items) {
  if (!Array.isArray(items)) return items;
  const out = items.filter(it => !KX_NAV.some(k => k.to === it.to) && it.to !== "kxfib");
  const at = out.findIndex(i => i.to === "pos" || i.to === "gsell" || i.to === "qarz");
  out.splice(at >= 0 ? at + 1 : out.length, 0, ...KX_NAV);
  return out;
}
// editions (Shova, Gold) assign window.shovaRoutes / window.shovaNav themselves; these accessors keep Kaya Plus merged in whatever the load order
(() => {
  let routes = window.shovaRoutes || {}, nav = window.shovaNav || null;
  try {
    Object.defineProperty(window, "shovaRoutes", { configurable: true, get: () => ({ ...KX_ROUTES, ...routes }), set: v => { routes = v || {}; } });
    Object.defineProperty(window, "shovaNav", { configurable: true, get: () => items => kxNav(nav ? nav(items) : items), set: v => { nav = v; } });
  } catch (e) { console.warn("kx", e); }
})();
window.kayaPlus = { version: "1.1.0", payRequest, payShow, fibRequest, fibShow, gatewayDialog, remindOne, statementLink };
