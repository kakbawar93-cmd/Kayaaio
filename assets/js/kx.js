/*! Kaya Plus (kx) 1.0 — Pay with FIB (QR / code / app link) and debt reminders with customer statement links.
    Shared by Kaya POS & ERP 21 AIO, Shova and Kaya Gold. © 2024-2026 KayaPC Team · Ibrahim Qandily · www.kayapc.org */
import { S, api, list, modal, toast, fail, esc, money, num, can, uuid, waPhone, confirmDlg } from "./core.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const st = () => (S.boot && S.boot.settings) || {};
const shopName = () => st().company_display || st().company_name || "";
const any = (...p) => p.some(x => can(x));
const ERR = { fib_not_configured: "FIB ڕێکنەخراوە — Client ID و Secret لە ڕێکخستنی FIB دابنێ", fib_disabled: "FIB ناچالاکە", fib_auth_failed: "FIB: Client ID یان Secret هەڵەیە", amount_invalid: "بڕ هەڵەیە (کەمترین ٢٥٠ دینار)", fib_curl_missing: "سێرڤەر cURLی نییە", link_expired: "لینکەکە بەسەرچووە", fib_not_cancelable: "ئەم پارەدانە ناتوانرێت هەڵبوەشێتەوە" };
const why = e => { const m = String((e && e.message) || e || ""); const k = Object.keys(ERR).find(x => m.startsWith(x)); return k ? ERR[k] + (m.length > k.length ? " (" + m.slice(k.length + 1) + ")" : "") : m; };
const bad = e => toast(why(e), "bad", 6000);

/* ---------------- styles (one block, light + dark) ---------------- */
const css = document.createElement("style");
css.textContent = `
.kx-qr{display:flex;flex-direction:column;align-items:center;gap:.6rem;text-align:center}
.kx-qr img{width:min(260px,70vw);height:auto;border-radius:16px;background:#fff;padding:10px;box-shadow:0 8px 30px -12px rgba(0,0,0,.35)}
.kx-amt{font-size:1.9rem;font-weight:800;letter-spacing:.02em}
.kx-code{font:800 1.5rem/1.2 ui-monospace,Consolas,monospace;letter-spacing:.12em;padding:.35rem .8rem;border-radius:12px;background:var(--muted-bg,#f3f3f3);direction:ltr;user-select:all}
.kx-st{display:inline-flex;align-items:center;gap:.4rem;padding:.3rem .8rem;border-radius:999px;font-weight:700;font-size:.9rem}
.kx-st.UNPAID{background:#fff4d6;color:#8a5a00}.kx-st.PAID{background:#dcf5ea;color:#0f7a5f}.kx-st.DECLINED{background:#fde2e6;color:#9f1d3a}.kx-st.REFUNDED{background:#e6ecfb;color:#1e4fa8}
.kx-done{font-size:4rem;line-height:1}
.kx-fab{position:fixed;inset-inline-start:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;gap:.45rem;padding:.7rem 1rem;border-radius:999px;border:0;cursor:pointer;
 background:linear-gradient(135deg,#1db9a6,#0b7f8a);color:#fff;font-weight:800;box-shadow:0 12px 28px -10px rgba(11,127,138,.7)}
@media(min-width:900px){.kx-fab{bottom:20px}}
.kx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:.75rem}
.kx-kpi{padding:.9rem;border-radius:14px;background:var(--card,#fff);border:1px solid var(--border,#e5e7eb)}.kx-kpi span{display:block;opacity:.7;font-size:.82rem}.kx-kpi b{font-size:1.35rem}
.kx-row-sent{opacity:.55}
.kx-num{font-size:2rem;font-weight:800;text-align:center;width:100%;direction:ltr}
.kx-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:.4rem;margin-top:.5rem}.kx-pad button{padding:.8rem;font-size:1.2rem;font-weight:700;border-radius:12px;border:1px solid var(--border,#e5e7eb);background:var(--card,#fff);color:inherit;cursor:pointer}
`;
document.head.appendChild(css);

/* ================================================================ Pay with FIB ================================================================ */
let fibOn = null; // cached "enabled" flag
async function fibEnabled(force) { if (fibOn !== null && !force) return fibOn; try { fibOn = !!(await api("kx_version")).fib; } catch { fibOn = false; } return fibOn; }
const STATUS = { UNPAID: "⏳ چاوەڕێی پارەدان", PAID: "✅ پارە درا", DECLINED: "✖ هەڵوەشاوە / بەسەرچوو", REFUNDED: "↩ گەڕێندرایەوە" };
const chip = s => `<span class="kx-st ${esc(s)}">${STATUS[s] || esc(s)}</span>`;

async function fibSettings(after) {
  let c; try { c = await api("kx_fib_cfg_get"); } catch (e) { return bad(e); }
  const boxes = (S.boot.cashboxes || []).filter(b => b.active !== false && (b.currency || "IQD") === "IQD");
  const guess = c.cashbox_id || (boxes.find(b => /fib/i.test(b.name)) || {}).id || "";
  const m = modal("⚙ ڕێکخستنی Pay with FIB", `<div class="grid-form">
    <label class="fld"><span>ژینگە</span><select id="kf-env"><option value="stage" ${c.env !== "prod" ? "selected" : ""}>تاقیکردنەوە (Stage / Sandbox)</option><option value="prod" ${c.env === "prod" ? "selected" : ""}>ڕاستەقینە (Production)</option></select></label>
    <label class="fld"><span>Client ID</span><input id="kf-id" dir="ltr" value="${esc(c.client_id)}" autocomplete="off"></label>
    <label class="fld"><span>Client Secret ${c.has_secret ? "(پاشەکەوت کراوە — بەتاڵی بهێڵە بۆ نەگۆڕین)" : ""}</span><input id="kf-sec" dir="ltr" type="password" autocomplete="new-password" placeholder="${c.has_secret ? "••••••••" : ""}"></label>
    <label class="fld"><span>سندوقی FIB (پارەی وەرگیراو دەچێتە ئێرە)</span><select id="kf-box"><option value="">—</option>${boxes.map(b => `<option value="${b.id}" ${b.id === guess ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>
    <label class="fld check"><input type="checkbox" id="kf-on" ${c.enabled ? "checked" : ""}><span>چالاککردنی پارەدان بە FIB</span></label></div>
    <p class="muted sm">Client ID و Secret لە بانکی FIB وەربگرە (فۆرمی FIB Integration Request). Secret تەنها لەسەر سێرڤەر هەڵدەگیرێت و هەرگیز نیشان نادرێتەوە.<br>Callback URL: <code dir="ltr" style="user-select:all">${esc(c.callback)}</code>${c.curl ? "" : "<br><b class='bad-t'>⚠ cURL لەسەر سێرڤەر نییە</b>"}</p>`,
    { foot: `<button class="btn ghost" id="kf-test">🔌 تاقیکردنەوەی پەیوەندی</button><button class="btn primary" id="kf-ok">پاشەکەوت</button>` });
  const save = async () => api("kx_fib_cfg_save", { env: m.$("#kf-env").value, client_id: m.$("#kf-id").value.trim(), client_secret: m.$("#kf-sec").value.trim(), cashbox_id: m.$("#kf-box").value, enabled: m.$("#kf-on").checked });
  m.$("#kf-ok").onclick = async () => { try { await save(); fibOn = null; m.close(); toast("✓ پاشەکەوت کرا", "good"); after && after(); } catch (e) { bad(e); } };
  m.$("#kf-test").onclick = async () => { try { await save(); await api("kx_fib_test"); toast("✓ پەیوەندی بە FIB سەرکەوتوو بوو", "good"); } catch (e) { bad(e); } };
}

/** amount entry (big number + keypad) → create FIB payment → QR */
export async function fibRequest(pre = {}) {
  if (!(await fibEnabled())) { if (can("admin.settings")) { toast("سەرەتا FIB ڕێک بخە", "warn"); return fibSettings(() => fibRequest(pre)); } return toast(ERR.fib_disabled, "bad"); }
  let customers = []; try { if (can("customers.view")) customers = (await list("customer")).filter(c => c.active !== false && !c.walk_in); } catch {}
  const m = modal("📲 داواکردنی پارە بە FIB", `<input id="kq-a" class="kx-num" inputmode="numeric" placeholder="0" value="${pre.amount ? Math.round(pre.amount) : ""}">
    <div class="kx-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "000", 0, "⌫"].map(k => `<button type="button" data-k="${k}">${k}</button>`).join("")}</div>
    <div class="grid-form" style="margin-top:.75rem">
     <label class="fld"><span>کڕیار (ئارەزوومەندانە)</span><input id="kq-c" list="kq-cl" placeholder="ناو یان مۆبایل…" value="${esc(pre.party_name || "")}"><datalist id="kq-cl">${customers.slice(0, 800).map(c => `<option value="${esc(c.name)}${c.phone ? " · " + esc(c.phone) : ""}">`).join("")}</datalist></label>
     <label class="fld"><span>تێبینی (لە ئەپی FIB دەردەکەوێت)</span><input id="kq-n" maxlength="50" value="${esc(pre.note || "")}"></label>
     <label class="fld check"><input type="checkbox" id="kq-r" ${pre.party_id ? "checked" : ""}><span>کاتێک پارە درا، خۆکار وەک پارەی وەرگیراو لە کڕیار تۆمار بکە</span></label></div>`,
    { foot: `<button class="btn primary big" id="kq-ok">📲 دروستکردنی QR</button>` });
  const inp = m.$("#kq-a"); const fmt = () => { const v = inp.value.replace(/[^\d]/g, ""); inp.value = v ? Number(v).toLocaleString("en-US") : ""; };
  m.$$("[data-k]").forEach(b => b.onclick = () => { let v = inp.value.replace(/[^\d]/g, ""); v = b.dataset.k === "⌫" ? v.slice(0, -1) : v + b.dataset.k; inp.value = v; fmt(); });
  inp.oninput = fmt; fmt(); setTimeout(() => inp.focus(), 60);
  m.$("#kq-ok").onclick = async () => {
    const amount = Number(inp.value.replace(/[^\d]/g, "")); if (!(amount >= 250)) return toast(ERR.amount_invalid, "bad");
    const cv = m.$("#kq-c").value.trim(), cust = pre.party_id ? { id: pre.party_id, name: pre.party_name } : customers.find(c => cv && (cv === c.name || cv.startsWith(c.name + " · ")));
    const auto = m.$("#kq-r").checked; if (auto && !cust) return toast("بۆ تۆمارکردنی خۆکار کڕیار هەڵبژێرە", "bad");
    m.$("#kq-ok").disabled = true;
    try { const p = await api("kx_fib_create", { amount, description: m.$("#kq-n").value.trim(), party_id: cust ? cust.id : "", auto_receipt: auto, ref: pre.ref || "" }); m.close(); fibShow(p, { auto, cust }); }
    catch (e) { m.$("#kq-ok").disabled = false; bad(e); }
  };
}

/** QR screen with live status (polls the server; the server asks FIB) */
export function fibShow(p, opt = {}) {
  let timer = null, closed = false;
  const m = modal("📲 Pay with FIB", `<div class="kx-qr" id="kx-body"></div>`, { foot: `<button class="btn ghost" id="kx-wa">📤 ناردنی لینک</button><button class="btn ghost" id="kx-cancel">✖ هەڵوەشاندنەوە</button><button class="btn primary" id="kx-close">داخستن</button>` });
  const stop = () => { closed = true; clearTimeout(timer); };
  const draw = () => {
    const left = p.valid_until ? Math.max(0, Math.round((new Date(p.valid_until) - Date.now()) / 1000)) : 0;
    m.$("#kx-body").innerHTML = p.status === "PAID" ? `<div class="kx-done">✅</div><div class="kx-amt">${money(p.amount)}</div>${chip(p.status)}<p>${p.paid_by ? "پارەدەر: <b>" + esc(p.paid_by) + "</b>" : ""}</p>${p.doc_number ? `<p class="muted">تۆمارکرا: <b>${esc(p.doc_number)}</b></p>` : opt.auto ? `<p class="muted">… تۆمارکردن</p>` : `<p class="muted">ئێستا لە POS فرۆشتنەکە تەواو بکە و سندوقی FIB هەڵبژێرە.</p>`}`
      : p.status === "UNPAID" ? `${p.qr ? `<img src="${esc(p.qr)}" alt="FIB QR">` : ""}<div class="kx-amt">${money(p.amount)}</div><div class="kx-code" title="کۆد">${esc(p.readable_code)}</div>${chip(p.status)}
         <p class="muted sm">کڕیار ئەپی FIB دەکاتەوە ← سکانی QR یان نووسینی کۆدەکە. ${left ? `بەسەردەچێت لە <b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</b>` : ""}</p>${p.party_name ? `<p>👤 ${esc(p.party_name)}</p>` : ""}`
      : `<div class="kx-done">✖</div><div class="kx-amt">${money(p.amount)}</div>${chip(p.status)}<p class="muted">${esc(p.declining_reason || "")}</p>`;
    m.$("#kx-cancel").hidden = p.status !== "UNPAID"; m.$("#kx-wa").hidden = p.status !== "UNPAID" || !p.personal_link;
  };
  const record = async () => {
    if (!opt.auto || !opt.cust || p.doc_id || p.status !== "PAID") return;
    try {
      const box = (await api("kx_fib_cfg_get").catch(() => ({}))).cashbox_id || ((S.boot.cashboxes || []).find(b => /fib/i.test(b.name)) || {}).id;
      if (!box) return toast("سندوقی FIB دیاری نەکراوە — پارەکە بە دەستی تۆمار بکە", "warn", 7000);
      const d = await api("post", { doc: { type: "payment_in", client_uuid: "fib-" + p.id, party_id: opt.cust.id, cashbox_id: box, amount: p.amount, note: "FIB " + (p.readable_code || p.id) + (p.paid_by ? " · " + p.paid_by : "") } });
      p = await api("kx_fib_link_doc", { id: p.id, doc_id: d.id, doc_number: d.number }); draw(); toast("✓ " + d.number + " تۆمارکرا", "good");
    } catch (e) { bad(e); }
  };
  const poll = async () => {
    if (closed) return;
    try { p = await api("kx_fib_status", { id: p.id, quiet: 1 }); draw(); if (p.status === "PAID") { try { navigator.vibrate && navigator.vibrate(200); } catch {} return record(); } if (p.status !== "UNPAID") return; } catch {}
    timer = setTimeout(poll, 3000);
  };
  m.$("#kx-close").onclick = () => { stop(); m.close(); window.dispatchEvent(new Event("kx:fib")); };
  m.$("#kx-cancel").onclick = async () => { if (!await confirmDlg("ئەم داواکارییە هەڵدەوەشێتەوە؟", "هەڵوەشاندنەوە")) return; try { p = await api("kx_fib_cancel", { id: p.id }); draw(); } catch (e) { bad(e); } };
  m.$("#kx-wa").onclick = () => { const t = `${shopName()}\nداواکاری پارەدان بە FIB: ${money(p.amount)}\nکۆد: ${p.readable_code}\n${p.personal_link}`; if (navigator.share) navigator.share({ text: t }).catch(() => {}); else window.open("https://wa.me/?text=" + encodeURIComponent(t), "_blank"); };
  const obs = new MutationObserver(() => { if (!document.body.contains(m.$("#kx-body"))) { stop(); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
  draw(); if (p.status === "UNPAID") timer = setTimeout(poll, 2500); else if (p.status === "PAID") record();
}

async function fibPage(el) {
  if (!any("pos.sell", "sales.create", "cash.manage", "cash.view")) { el.innerHTML = `<div class="card pad">دەسەڵاتت نییە</div>`; return; }
  el.innerHTML = `<div class="page-head"><h1>📲 Pay with FIB</h1><div class="row gap wrap">${can("admin.settings") ? `<button class="btn ghost" id="kp-set">⚙ ڕێکخستن</button>` : ""}<button class="btn primary" id="kp-new">➕ داواکاری پارە (QR)</button></div></div>
   <p class="muted">کڕیار بە ئەپی FIB QR سکان دەکات یان کۆدەکە دەنووسێت — سیستەم خۆکار دەزانێت کە پارەکە درا. هیچ ئامێرێکی تایبەت پێویست نییە.</p>
   <div id="kp-kpi" class="kx-grid"></div><div class="card pad" style="margin-top:1rem"><div class="row between wrap"><h3>دوایین داواکارییەکان</h3><button class="btn ghost sm" id="kp-r">⟳</button></div><div id="kp-l"><div class="loading">…</div></div></div>`;
  if ($("#kp-set", el)) $("#kp-set", el).onclick = () => fibSettings(() => fibPage(el));
  $("#kp-new", el).onclick = () => fibRequest();
  const load = async () => {
    let rows = [];
    try { rows = await api("kx_fib_list", { limit: 150 }); if (!Array.isArray(rows)) rows = rows.rows || []; } catch (e) { $("#kp-l", el).innerHTML = `<p class="muted">${esc(why(e))}</p>`; return; }
    const day = new Date().toISOString().slice(0, 10), td = rows.filter(r => String(r.created_at).slice(0, 10) === day);
    $("#kp-kpi", el).innerHTML = `<div class="kx-kpi"><span>وەرگیراو ئەمڕۆ</span><b>${money(td.filter(r => r.status === "PAID" && !r.refunded).reduce((t, r) => t + r.amount, 0))}</b></div><div class="kx-kpi"><span>داواکاری ئەمڕۆ</span><b>${num(td.length)}</b></div><div class="kx-kpi"><span>چاوەڕێ</span><b>${num(rows.filter(r => r.status === "UNPAID").length)}</b></div>`;
    $("#kp-l", el).innerHTML = rows.length ? `<div class="tscroll"><table class="dt"><thead><tr><th>کات</th><th>کۆد</th><th>کڕیار / تێبینی</th><th class="num">بڕ</th><th>دۆخ</th><th>تۆمار</th><th></th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${esc(String(r.created_at).slice(5, 16))}<br><small class="muted">${esc(r.by)}</small></td><td dir="ltr">${esc(r.readable_code)}</td><td>${esc(r.party_name || "")}<br><small class="muted">${esc(r.description || "")}${r.paid_by ? " · " + esc(r.paid_by) : ""}</small></td><td class="num"><b>${money(r.amount)}</b></td><td>${chip(r.refunded ? "REFUNDED" : r.status)}</td><td>${r.doc_id ? `<a href="#/doc/${esc(r.doc_id)}">${esc(r.doc_number)}</a>` : ""}</td>
      <td>${r.status === "UNPAID" ? `<button class="btn ghost sm" data-o="${i}">QR</button>` : ""}${r.status === "PAID" && !r.refunded && can("sales.void") ? `<button class="btn ghost sm" data-f="${i}">↩</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted center">هێشتا هیچ داواکارییەک نییە</p>`;
    $$("[data-o]", el).forEach(b => b.onclick = async () => { try { fibShow(await api("kx_fib_status", { id: rows[+b.dataset.o].id })); } catch (e) { bad(e); } });
    $$("[data-f]", el).forEach(b => b.onclick = async () => { const r = rows[+b.dataset.f]; if (!await confirmDlg(`${money(r.amount)} دەگەڕێندرێتەوە بۆ کڕیار لە FIB. دڵنیایت؟`, "گەڕاندنەوە")) return; try { await api("kx_fib_refund", { id: r.id }); toast("✓ داوای گەڕاندنەوە نێردرا — پسوڵەی گەڕاوە بە دەستی تۆمار بکە", "good", 7000); load(); } catch (e) { bad(e); } });
  };
  $("#kp-r", el).onclick = load; window.addEventListener("kx:fib", load, { once: true }); load();
}

/* floating FIB button on the POS / sell screens (only when FIB is enabled) */
const FAB_ROUTES = /^#\/(pos|gsell|gex|sell|qsale)(\/|\?|$)/;
async function fab() {
  const old = $(".kx-fab");
  if (!FAB_ROUTES.test(location.hash) || !S.boot || !any("pos.sell", "sales.create") || !(await fibEnabled())) { if (old) old.remove(); return; }
  if (old) return;
  const b = document.createElement("button"); b.className = "kx-fab"; b.type = "button"; b.innerHTML = "📲 FIB QR"; b.title = "داواکردنی پارە بە FIB";
  b.onclick = () => fibRequest(); document.body.appendChild(b);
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
      <td class="row gap"><button class="btn primary sm" data-w="${esc(r.party_id)}" ${r.phone ? "" : "disabled title='مۆبایل نییە'"}>📲</button><button class="btn ghost sm" data-c="${esc(r.party_id)}" title="کۆپی لینک">🔗</button>${any("pos.sell", "cash.manage") ? `<button class="btn ghost sm" data-p="${esc(r.party_id)}" title="FIB QR">FIB</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted center">هیچ قەرزدارێک نییە 🎉</p>`;
    $$("[data-w]", el).forEach(b => b.onclick = async () => { if (await remindOne(rows.find(r => r.party_id === b.dataset.w))) draw(); });
    $$("[data-c]", el).forEach(b => b.onclick = async () => { try { const u = await statementLink(b.dataset.c); await navigator.clipboard.writeText(u).catch(() => {}); toast("✓ لینک کۆپی کرا", "good"); } catch (e) { bad(e); } });
    $$("[data-p]", el).forEach(b => b.onclick = () => { const r = rows.find(x => x.party_id === b.dataset.p); fibRequest({ amount: r.total, party_id: r.party_id, party_name: r.name, note: "قەرز · " + shopName() }); });
  };
  ["#kd-q", "#kd-f", "#kd-h"].forEach(id => $(id, el).addEventListener("input", draw));
  $("#kd-next", el).onclick = async () => { const s = sent().ids, n = filt().find(r => r.phone && !s.includes(r.party_id)); if (!n) return toast("هەموویان نێردران ✓", "good"); if (await remindOne(n)) draw(); };
  $("#kd-tpl", el).onclick = () => { const m = modal("✎ نامەی بیرخستنەوە", `<textarea id="kt-t" rows="7" style="width:100%">${esc(tpl())}</textarea><p class="muted sm">{name} ناو · {amount} بڕی قەرز · {shop} ناوی دوکان · {link} لینکی کەشف · {days} ڕۆژی دواکەوتن</p>`, { foot: `<button class="btn ghost" id="kt-d">بنەڕەت</button><button class="btn primary" id="kt-ok">پاشەکەوت</button>` });
    m.$("#kt-ok").onclick = () => { try { localStorage.setItem(TPL_KEY, m.$("#kt-t").value); } catch {} m.close(); toast("✓", "good"); };
    m.$("#kt-d").onclick = () => { m.$("#kt-t").value = DEF_TPL; }; };
  draw();
}

/* ================================================================ registration (works with AIO, Shova and Gold) ================================================================ */
const KX_ROUTES = { kxfib: fibPage, kxdebt: debtPage };
const KX_NAV = [{ k: "📲 Pay with FIB", i: "scan-barcode", to: "kxfib", p: ["pos.sell", "sales.create", "cash.manage", "cash.view"] },
  { k: "🔔 بیرخستنەوەی قەرز", i: "bell", to: "kxdebt", p: ["customers.view", "reports.view"] }];
function kxNav(items) {
  if (!Array.isArray(items)) return items;
  const out = items.filter(it => !KX_NAV.some(k => k.to === it.to));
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
window.kayaPlus = { version: "1.0.0", fibRequest, fibShow, remindOne, statementLink };
