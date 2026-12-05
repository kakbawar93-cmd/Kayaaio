/*! Kaya POS & ERP 21.9 · Kaya Print — device printer setup + client for the Windows Local Print Agent (127.0.0.1). From Shova 4.0 · KayaPC
   A web page cannot silently reach USB / network / Bluetooth printers. The agent (a small PowerShell service on the shop PC)
   does that job: it lists Windows printers, prints PDF silently, and drives 58/80mm thermal printers in ESC/POS (cut + cash drawer).
   Printers and rules are kept per device (each cashier PC has its own printers). */
const LS = "kaya_prn", LOGK = "kaya_prn_log";
export const KINDS = { a4: "A4", a5: "A5", a3: "A3", letter: "Letter", r80: "80mm", r58: "58mm", r100: "100mm", label: "لەیبڵ 50×30" };
export const RULE_KEYS = [
  ["sale_r", "🧾 پسوولەی فرۆشتن (POS / بچووک)"], ["sale", "📄 فاتورەی فرۆشتن (A4)"], ["sale_return", "↩ گەڕاندنەوە"], ["quote", "💬 نرخنامە"], ["order", "📋 ئۆردەر"],
  ["delivery", "🚚 نووسینی گواستنەوە"], ["payment_in", "💵 وەرگرتنی پارە"], ["payment_out", "💸 پارەدان / خەرجی"], ["purchase", "🛒 کڕین / داواکاری کڕین"],
  ["report", "📊 ڕاپۆرت و کەشف حساب"], ["label", "🏷 لەیبڵ و بارکۆد"]];
const DEF = { agent: { url: "http://127.0.0.1:9123", key: "" }, printers: [], rules: {}, auto_after_sale: true, dedupe: true };
export function prn() { try { const o = JSON.parse(localStorage.getItem(LS) || "{}"); return { ...DEF, ...o, agent: { ...DEF.agent, ...(o.agent || {}) }, rules: { ...(o.rules || {}) }, printers: o.printers || [] }; } catch { return JSON.parse(JSON.stringify(DEF)); } }
export function savePrn(p) { try { localStorage.setItem(LS, JSON.stringify(p)); } catch {} }

/* ---------- agent client ---------- */
let last = { ok: null, at: 0, info: null };
export const agentState = () => last;
async function call(path, body, ms = 8000) {
  const p = prn(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(p.agent.url.replace(/\/$/, "") + path, { method: body ? "POST" : "GET", signal: ctl.signal, cache: "no-store",
      headers: { "X-Shova-Key": p.agent.key || "", ...(body ? { "Content-Type": "text/plain;charset=utf-8" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({ ok: false, error: "bad_response" }));
    if (!r.ok || !j.ok) throw new Error(j.error || ("HTTP " + r.status));
    return j;
  } catch (e) { throw new Error(e.name === "AbortError" ? "agent_timeout" : e.name === "TypeError" ? "agent_offline" : e.message); }
  finally { clearTimeout(t); }
}
export async function agentStatus(force = false) {
  if (!force && Date.now() - last.at < 15000 && last.ok !== null) return last;
  try { const j = await call("/status", null, 2500); last = j.auth === false ? { ok: false, at: Date.now(), info: j, error: "bad_key" } : { ok: true, at: Date.now(), info: j }; }
  catch (e) { last = { ok: false, at: Date.now(), info: null, error: e.message }; }
  window.dispatchEvent(new Event("kaya:agent"));
  return last;
}
export const agentPrinters = () => call("/printers").then(j => j.printers || []);
export const agentTest = (printer, mode, kind) => call("/test", { printer, mode, dots: kind === "r58" ? 384 : kind === "r100" ? 800 : 576 }, 60000);
export const agentDrawer = printer => call("/drawer", { printer }, 10000);
export const AGENT_ERR = { agent_offline: "ئەجێنتی چاپ کار ناکات لەم کۆمپیوتەرە (Kaya Print Agent)", agent_timeout: "ئەجێنتی چاپ وەڵامی نەدایەوە", bad_key: "کلیلی ئەجێنت هەڵەیە — لە «پرینتەرەکان» دووبارە دایبنێ", printer_not_found: "پرینتەرەکە لە ویندۆز نەدۆزرایەوە", no_pdf_printer: "SumatraPDF دانەمەزراوە — Install.bat دووبارە لێبدە", no_browser: "Microsoft Edge یان Chrome نەدۆزرایەوە" };
export const agentErr = e => AGENT_ERR[String(e && e.message || e).split(":")[0]] || String(e && e.message || e);

/* ---------- standalone html for the agent (all CSS inline, fonts from the site) ---------- */
function cssText() {
  let out = "";
  for (const sh of [...document.styleSheets]) { try { for (const r of [...sh.cssRules]) out += r.cssText + "\n"; } catch {} }
  return out;
}
const MM = { a4: [210, 297], a5: [148, 210], a3: [297, 420], letter: [216, 279], r80: [80, 0], r58: [58, 0], r100: [100, 0], label: [50, 30] };
export function standalone(res, fmt, raster) {
  const base = location.href.split("#")[0].replace(/[^/]*$/, "") + "assets/css/";
  const body = raster
    ? `<div id="print-area" class="${res.cls}" style="display:block">${res.copies.map(h => `<div class="spv-paper spv-${fmt} agent-r">${h}</div>`).join("")}</div>`
    : `<div id="print-area" class="${res.cls}" style="display:block">${res.html}</div>`;
  return `<!doctype html><html dir="${document.documentElement.dir || "rtl"}" lang="${document.documentElement.lang || "ckb"}"><head><meta charset="utf-8"><base href="${base}">
<style>${cssText()}</style><style>${res.page || ""} html,body{background:#fff!important;margin:0} body>*:not(#print-area){display:none!important}
.agent-r{box-shadow:none!important;margin:0!important;width:${(MM[fmt] || [80])[0]}mm} #print-area{color:#000}</style></head><body class="printing">${body}</body></html>`;
}

/** pick the printer profile for a job; null → browser dialog */
export function ruleFor(key, fmt) {
  const p = prn(), id = p.rules[key] || p.rules[fmt && fmt.startsWith("r") ? "sale_r" : key];
  return p.printers.find(x => x.id === id) || null;
}
/** send a rendered job to the agent. Returns true when printed silently. */
export async function agentPrint(res, fmt, prof, meta = {}) {
  const raster = prof.mode === "raster";
  const job = { printer: prof.name, mode: raster ? "raster" : "pdf", html: standalone(res, fmt, raster), paper: MM[prof.kind] || MM[fmt] || MM.a4,
    landscape: /landscape/.test(res.page || ""), paperName: { a4: "A4", a5: "A5", a3: "A3", letter: "letter" }[prof.kind] || "", copies: Math.max(1, +prof.copies || 1) * (meta.copies || 1), cut: prof.cut !== false, drawer: !!(prof.drawer && meta.drawer),
    dots: prof.kind === "r58" ? 384 : prof.kind === "r100" ? 800 : 576, title: meta.number || "Kaya" };
  await call("/print", job, 60000);
  return true;
}

/* ---------- print history (this device) ---------- */
export function logPrint(e) {
  try { const a = JSON.parse(localStorage.getItem(LOGK) || "[]"); a.unshift({ at: new Date().toISOString(), ...e }); localStorage.setItem(LOGK, JSON.stringify(a.slice(0, 400))); } catch {}
}
export const printLog = () => { try { return JSON.parse(localStorage.getItem(LOGK) || "[]"); } catch { return []; } };
export function recentlyPrinted(number, ms = 90000) { return !!number && printLog().some(x => x.number === number && x.status === "ok" && Date.now() - Date.parse(x.at) < ms); }
