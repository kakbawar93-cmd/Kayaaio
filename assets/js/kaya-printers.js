/*! Kaya POS & ERP 21.9 · Printer Center (from Shova 4.0) — Windows Local Print Agent, this computer's printers, automatic printer per document, batch printing, print history. KayaPC */
import { S, api, esc, toast, fail, can, modal, today, monthStart, docType, money } from "./core.js";
import { prn, savePrn, agentStatus, agentPrinters, agentTest, agentDrawer, agentErr, KINDS, RULE_KEYS, printLog } from "./kaya-agent.js";
// from kaya-print.js through window.kayaPrint (no second copy of the print module)
const printDocs = (...a) => window.kayaPrint.printDocs(...a), reprintDoc = (...a) => window.kayaPrint.reprintDoc(...a);
import { KIND_TITLES } from "./kaya-doc.js";

const MODES = [["pdf", "بێدەنگ — PDF (A4 / ئۆفیس / تۆڕ)"], ["raster", "بێدەنگ — گەرمی ESC/POS (58/80mm، بڕین + دەرج)"], ["dialog", "پەنجەرەی چاپی وێبگەڕ"]];
const uid = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function center(el, _p, qs) {
  const admin = can("admin.settings");
  let tab = qs.tab || "setup";
  const P = prn();
  el.innerHTML = `<div class="page-head"><div><h1>🖨 ناوەندی چاپ و پرینتەر</h1><p class="muted">پرینتەرەکانی ئەم کۆمپیوتەرە، چاپی بێدەنگ، پرینتەری ئۆتۆماتیک بۆ هەر بەڵگەیەک، چاپی کۆمەڵ و مێژووی چاپ</p></div>
    <div class="row gap wrap"><span class="pc-ag" id="pc-ag"><i class="spv-dot"></i> <b>…</b></span>${admin ? `<a class="btn ghost" href="#/printset">🎨 دیزاینی بەڵگەکان</a>` : ""}</div></div>
    <div class="seg wrap pc-tabs" id="pc-t">${[["setup", "🔌 ئەجێنت و پرینتەر"], ["rules", "⚡ پرینتەری ئۆتۆماتیک"], ["batch", "📚 چاپی کۆمەڵ"], ["log", "🕘 مێژووی چاپ"]].map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>
    <div id="pc-b" class="mt"></div>`;
  const $ = s => el.querySelector(s), body = $("#pc-b");
  const badge = async (force) => { const a = await agentStatus(force); const b = $("#pc-ag"); if (!b) return a; b.querySelector("i").className = "spv-dot " + (a.ok ? "on" : "off"); b.querySelector("b").textContent = a.ok ? `ئەجێنت ئامادەیە · v${a.info.version || ""} · ${a.info.host || ""}` : "ئەجێنت پەیوەست نییە"; return a; };
  badge(true);
  const render = () => ({ setup, rules, batch, log }[tab])();
  $("#pc-t").onclick = e => { const b = e.target.closest("[data-tab]"); if (!b) return; tab = b.dataset.tab; el.querySelectorAll("#pc-t button").forEach(x => x.classList.toggle("on", x === b)); render(); };

  /* ---------- agent + printers ---------- */
  function setup() {
    const p = prn();
    body.innerHTML = `<div class="grid2">
      <div class="card pad"><h3>🔌 Kaya Print Agent (ویندۆز)</h3>
        <p class="muted sm">وێبگەڕ بە تەنها ناتوانێت بێدەنگ بۆ پرینتەری USB، تۆڕ یان بلوتوس چاپ بکات. ئەم بەرنامە بچووکە لەسەر کۆمپیوتەری دوکان دادەمەزرێت و لە پشتەوە کار دەکات (تەنها 127.0.0.1)، پسوولە ڕاستەوخۆ دەنێرێت بۆ پرینتەر — بڕینی کاغەز و کردنەوەی دەرجی پارەش.</p>
        <ol class="sm pc-steps"><li><a class="btn primary sm" href="kaya-print-agent.zip" download>⤓ داگرتنی Kaya Print Agent</a></li><li>فایلەکە بکەرەوە (Extract) ← <b>Install.bat</b> دوو جار کلیک بکە.</li><li>پەنجەرەیەک «کلیلی پەیوەندی» پیشان دەدات — لێرە دایبنێ و «پاشەکەوت».</li><li>«🔍 دۆزینەوەی پرینتەرەکان» ← پرینتەرەکانت زیاد بکە.</li></ol>
        <div class="grid-form"><label class="fld"><span>ناونیشانی ئەجێنت</span><input id="ag-u" dir="ltr" value="${esc(p.agent.url)}"></label><label class="fld"><span>کلیلی پەیوەندی</span><input id="ag-k" dir="ltr" value="${esc(p.agent.key)}" placeholder="XXXX-XXXX-XXXX" autocomplete="off"></label></div>
        <div class="row gap wrap mt"><button class="btn primary" id="ag-sv">✓ پاشەکەوت و پشکنین</button><button class="btn ghost" id="ag-fd">🔍 دۆزینەوەی پرینتەرەکان</button></div>
        <div id="ag-res" class="mt"></div>
        <p class="muted sm">بێ ئەجێنت: هەموو شتێک وەک پێشتر کار دەکات بە پەنجەرەی چاپی وێبگەڕ (پێشبینین ← چاپ / PDF).</p></div>
      <div class="card pad"><div class="card-h"><h3>🖨 پرینتەرەکانی ئەم کۆمپیوتەرە</h3><button class="btn primary sm" id="pr-add">＋ زیادکردن</button></div>
        <div id="pr-list">${p.printers.length ? p.printers.map(x => `<div class="pc-pr" data-id="${x.id}"><span class="pc-ic">${/^r/.test(x.kind) ? "🧾" : x.kind === "label" ? "🏷" : "📄"}</span><div class="grow"><b>${esc(x.label || x.name)}</b><small class="muted">${esc(x.name)} · ${KINDS[x.kind] || x.kind} · ${(MODES.find(m => m[0] === x.mode) || [, ""])[1]}${+x.copies > 1 ? " · " + x.copies + " کۆپی" : ""}${x.drawer ? " · 💰 دەرج" : ""}</small></div>
          <button class="btn ghost sm" data-test="${x.id}">🧪 تاقیکردنەوە</button>${x.drawer ? `<button class="btn ghost sm" data-dr="${x.id}">💰</button>` : ""}<button class="icon-btn sm" data-ed="${x.id}">✎</button><button class="icon-btn sm" data-rm="${x.id}">✕</button></div>`).join("") : `<p class="muted">هێشتا هیچ پرینتەرێک زیاد نەکراوە — چاپ لە پەنجەرەی وێبگەڕ دەکرێت.</p>`}</div>
        <label class="fld check mt"><input type="checkbox" id="pr-dd" ${p.dedupe ? "checked" : ""}><span>ڕێگری لە چاپی دووبارەی هەڵە (پرسیار دەکات ئەگەر هەمان پسوولە لە ٢٠ چرکەدا دووبارە چاپ کرا)</span></label></div></div>`;
    const res = body.querySelector("#ag-res");
    body.querySelector("#ag-sv").onclick = async () => { const q = prn(); q.agent.url = body.querySelector("#ag-u").value.trim() || "http://127.0.0.1:9123"; q.agent.key = body.querySelector("#ag-k").value.trim(); savePrn(q); const a = await badge(true);
      res.innerHTML = a.ok ? `<div class="pc-ok">✓ پەیوەست بوو · ${esc(a.info.host || "")} · Edge: ${a.info.browser ? "✓" : "✕"} · PDF: ${a.info.pdf ? "✓" : "✕ (Install.bat دووبارە)"}</div>` : `<div class="pc-bad">✕ ${esc(agentErr(a.error))}</div>`; };
    body.querySelector("#ag-fd").onclick = async () => { res.innerHTML = '<p class="muted">…</p>'; try { const list = await agentPrinters(); res.innerHTML = `<table class="dt"><thead><tr><th>پرینتەری ویندۆز</th><th>پۆرت</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td><b>${esc(x.name)}</b>${x.default ? ' <span class="chip info">بنەڕەت</span>' : ""}${x.status && x.status !== "Normal" ? ` <span class="chip warn">${esc(x.status)}</span>` : ""}</td><td dir="ltr" class="muted sm">${esc(x.port || "")}</td><td><button class="btn ghost sm" data-use="${esc(x.name)}">＋ بەکارهێنان</button></td></tr>`).join("")}</tbody></table>`;
      res.querySelectorAll("[data-use]").forEach(b => b.onclick = () => editPrinter({ name: b.dataset.use, label: b.dataset.use, kind: /80|58|pos|thermal|xp-|rongta|epson tm/i.test(b.dataset.use) ? (/58/.test(b.dataset.use) ? "r58" : "r80") : "a4" })); } catch (e) { res.innerHTML = `<div class="pc-bad">✕ ${esc(agentErr(e))}</div>`; } };
    body.querySelector("#pr-add").onclick = () => editPrinter({});
    body.querySelector("#pr-dd").onchange = e => { const q = prn(); q.dedupe = e.target.checked; savePrn(q); };
    body.querySelector("#pr-list").onclick = async e => {
      const t = e.target.closest("[data-test]"), r = e.target.closest("[data-rm]"), ed = e.target.closest("[data-ed]"), dr = e.target.closest("[data-dr]");
      const q = prn(), find = id => q.printers.find(x => x.id === id);
      if (t) { const x = find(t.dataset.test); if (x.mode === "dialog") return toast("ئەم پرینتەرە بە پەنجەرەی وێبگەڕ کار دەکات", "info"); t.disabled = true; try { await agentTest(x.name, x.mode, x.kind); toast("✓ لاپەڕەی تاقیکردنەوە نێردرا", "good"); } catch (er) { toast(agentErr(er), "bad"); } t.disabled = false; }
      if (dr) { try { await agentDrawer(find(dr.dataset.dr).name); toast("💰 دەرج کرایەوە", "good"); } catch (er) { toast(agentErr(er), "bad"); } }
      if (ed) editPrinter(find(ed.dataset.ed));
      if (r && confirm("ئەم پرینتەرە لابدرێت؟")) { q.printers = q.printers.filter(x => x.id !== r.dataset.rm); for (const k of Object.keys(q.rules)) if (q.rules[k] === r.dataset.rm) delete q.rules[k]; savePrn(q); setup(); }
    };
  }
  function editPrinter(x) {
    const v = { id: "", label: "", name: "", kind: "a4", mode: "pdf", copies: 1, cut: true, drawer: false, ...x };
    if (!x.mode && /^r/.test(v.kind)) v.mode = "raster";
    const m = modal(v.id ? "✎ پرینتەر" : "＋ پرینتەری نوێ", `<div class="grid-form">
      <label class="fld"><span>ناوی پیشاندان</span><input id="e-l" value="${esc(v.label)}" placeholder="پرینتەری کاشێر"></label>
      <label class="fld"><span>ناوی پرینتەر لە ویندۆز</span><input id="e-n" value="${esc(v.name)}" dir="ltr" placeholder="XP-80C"></label>
      <label class="fld"><span>قەبارەی کاغەز</span><select id="e-k">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${k === v.kind ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fld"><span>شێوازی چاپ</span><select id="e-m">${MODES.map(([k, l]) => `<option value="${k}" ${k === v.mode ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fld"><span>ژمارەی کۆپی</span><input id="e-c" type="number" min="1" max="5" value="${v.copies}"></label>
      <label class="fld check"><input type="checkbox" id="e-cut" ${v.cut ? "checked" : ""}><span>✂ بڕینی کاغەز لە کۆتایی (گەرمی)</span></label>
      <label class="fld check"><input type="checkbox" id="e-dr" ${v.drawer ? "checked" : ""}><span>💰 کردنەوەی دەرجی پارە دوای فرۆشتن (گەرمی)</span></label></div>
      <p class="muted sm">بۆ پرینتەری گەرمی (58/80mm) «ESC/POS» هەڵبژێرە — نووسینی کوردی وەک وێنە دەچێت، بۆیە هەمیشە دروستە. بۆ A4 و پرینتەری ئۆفیس «PDF».</p>`,
      { foot: `<button class="btn primary" id="e-ok">✓ پاشەکەوت</button>` });
    m.$("#e-k").onchange = e => { if (/^r/.test(e.target.value)) m.$("#e-m").value = "raster"; else if (m.$("#e-m").value === "raster") m.$("#e-m").value = "pdf"; };
    m.$("#e-ok").onclick = () => {
      const n = m.$("#e-n").value.trim(), mode = m.$("#e-m").value;
      if (!n && mode !== "dialog") return toast("ناوی پرینتەر لە ویندۆز پێویستە", "warn");
      const q = prn(), o = { id: v.id || uid(), label: m.$("#e-l").value.trim() || n || "وێبگەڕ", name: n, kind: m.$("#e-k").value, mode, copies: Math.max(1, Math.min(5, +m.$("#e-c").value || 1)), cut: m.$("#e-cut").checked, drawer: m.$("#e-dr").checked };
      const i = q.printers.findIndex(y => y.id === o.id); i >= 0 ? q.printers[i] = o : q.printers.push(o);
      if (!v.id) { if (/^r/.test(o.kind) && !q.rules.sale_r) q.rules.sale_r = o.id; if (/^a/.test(o.kind) && !q.rules.sale) { for (const [k] of RULE_KEYS) if (k !== "sale_r" && k !== "label" && !q.rules[k]) q.rules[k] = o.id; } if (o.kind === "label" && !q.rules.label) q.rules.label = o.id; }
      savePrn(q); m.close(); toast("✓", "good"); setup();
    };
  }

  /* ---------- automatic assignment ---------- */
  function rules() {
    const p = prn(), opt = v => `<option value="">🖥 پەنجەرەی وێبگەڕ</option>${p.printers.map(x => `<option value="${x.id}" ${v === x.id ? "selected" : ""}>${esc(x.label || x.name)} · ${KINDS[x.kind] || ""}</option>`).join("")}`;
    body.innerHTML = `<div class="card pad"><h3>⚡ هەر بەڵگەیەک بۆ کام پرینتەر؟</h3><p class="muted sm">ئەم کۆمپیوتەرە: کاتێک چاپ دەکەیت، پرینتەری گونجاو خۆکار هەڵدەبژێردرێت (لە پێشبینیندا دەتوانیت بیگۆڕیت).</p>
      <table class="dt pc-rules"><tbody>${RULE_KEYS.map(([k, l]) => `<tr><td><b>${l}</b></td><td><select data-r="${k}">${opt(p.rules[k] || "")}</select></td></tr>`).join("")}</tbody></table>
      <div class="pc-hint mt">💡 پسوولەی POS دوای «تەواوکردنی فرۆشتن» خۆکار چاپ دەبێت ئەگەر «⎙ چاپی پسوولە» لە پەنجەرەی پارەدان چالاک بێت — لەگەڵ پرینتەری گەرمی و ئەجێنت بێدەنگ و خێرا دەچێت، دەرجی پارەش دەکرێتەوە.</div></div>`;
    body.querySelectorAll("[data-r]").forEach(s => s.onchange = () => { const q = prn(); s.value ? q.rules[s.dataset.r] = s.value : delete q.rules[s.dataset.r]; savePrn(q); toast("✓", "good"); });
  }

  /* ---------- batch printing ---------- */
  async function batch() {
    const p = prn();
    body.innerHTML = `<div class="card pad"><h3>📚 چاپی کۆمەڵ</h3><div class="filters"><label class="fld"><span>جۆر</span><select id="b-t"><option value="sale">فاتورەی فرۆشتن</option><option value="quote">نرخنامە</option><option value="order">ئۆردەر</option><option value="payment_in">وەرگرتنی پارە</option><option value="purchase">کڕین</option><option value="po">داواکاری کڕین</option></select></label>
      <label class="fld"><span>لە</span><input type="date" id="b-f" value="${monthStart()}"></label><label class="fld"><span>بۆ</span><input type="date" id="b-to" value="${today()}"></label>
      <label class="fld"><span>شێواز</span><select id="b-k"><option value="">ئاسایی</option><option value="delivery">نووسینی گواستنەوە</option><option value="official">فەرمی</option></select></label>
      <label class="fld"><span>قەبارە</span><select id="b-p"><option value="a4">A4</option><option value="a5">A5</option><option value="r80">80mm</option></select></label>
      <button class="btn ghost" id="b-go">🔍 هێنان</button></div><div id="b-l" class="mt"></div></div>`;
    const L = body.querySelector("#b-l");
    body.querySelector("#b-go").onclick = async () => {
      L.innerHTML = '<p class="muted">…</p>';
      try {
        const rows = (await api("docs", { types: body.querySelector("#b-t").value, from: body.querySelector("#b-f").value, to: body.querySelector("#b-to").value })).filter(d => d.status !== "void");
        L.innerHTML = rows.length ? `<div class="row gap wrap"><label class="fld check"><input type="checkbox" id="b-all" checked><span>هەموو (${rows.length})</span></label><span class="grow"></span>
          <select id="b-pr" class="mini"><option value="">🖥 وێبگەڕ / PDF</option>${p.printers.map(x => `<option value="${x.id}">${esc(x.label || x.name)}</option>`).join("")}</select><button class="btn primary" id="b-print">⎙ چاپی هەڵبژێردراوەکان</button></div>
          <table class="dt"><tbody>${rows.map(d => `<tr><td><input type="checkbox" class="b-c" value="${d.id}" checked></td><td dir="ltr"><b>${esc(d.number)}</b></td><td>${esc(d.date)}</td><td>${esc(d.party_name || "")}</td><td class="num">${money(d.total, d.currency)}</td></tr>`).join("")}</tbody></table>` : '<p class="muted">هیچ بەڵگەیەک نییە</p>';
        if (!rows.length) return;
        L.querySelector("#b-all").onchange = e => L.querySelectorAll(".b-c").forEach(c => { c.checked = e.target.checked; });
        L.querySelector("#b-print").onclick = async () => {
          const ids = [...L.querySelectorAll(".b-c:checked")].map(c => c.value); if (!ids.length) return;
          if (ids.length > 60 && !confirm(ids.length + " بەڵگە — بەردەوام بیت؟")) return;
          const btn = L.querySelector("#b-print"); btn.disabled = true;
          try { await printDocs(ids, { fmt: body.querySelector("#b-p").value, kind: body.querySelector("#b-k").value, prof: prn().printers.find(x => x.id === L.querySelector("#b-pr").value) || null, onStep: (i, n) => { btn.textContent = `… ${i}/${n}`; } }); }
          catch (e) { fail(e); }
          btn.disabled = false; btn.textContent = "⎙ چاپی هەڵبژێردراوەکان";
        };
      } catch (e) { fail(e); L.innerHTML = ""; }
    };
  }

  /* ---------- history ---------- */
  function log() {
    const all = printLog();
    body.innerHTML = `<div class="card pad"><div class="card-h"><h3>🕘 مێژووی چاپ (ئەم کۆمپیوتەرە)</h3><div class="row gap"><input type="date" id="h-d" class="mini"><select id="h-s" class="mini"><option value="">هەموو</option><option value="ok">✓ سەرکەوتوو</option><option value="fail">✕ شکستی هێنا</option></select></div></div>
      <div class="kpis"><div class="kpi"><small>چاپی ئەمڕۆ</small><b>${all.filter(x => x.at.slice(0, 10) === today()).length}</b></div><div class="kpi bad"><small>شکستی ئەمڕۆ</small><b>${all.filter(x => x.at.slice(0, 10) === today() && x.status === "fail").length}</b></div><div class="kpi"><small>کۆی تۆمار</small><b>${all.length}</b></div></div>
      <div id="h-t"></div></div>`;
    const draw = () => {
      const dd = body.querySelector("#h-d").value, ss = body.querySelector("#h-s").value;
      const rows = all.filter(x => (!dd || x.at.slice(0, 10) === dd) && (!ss || x.status === ss));
      body.querySelector("#h-t").innerHTML = rows.length ? `<div class="tscroll"><table class="dt"><thead><tr><th>کات</th><th>بەڵگە</th><th>جۆر</th><th>پرینتەر</th><th>کۆپی</th><th>بەکارهێنەر</th><th>دۆخ</th><th></th></tr></thead><tbody>${rows.slice(0, 300).map(x => `<tr><td dir="ltr" class="sm">${esc(x.at.replace("T", " ").slice(0, 16))}</td><td dir="ltr"><b>${esc(x.number || "—")}</b></td><td>${esc((KIND_TITLES[x.kind] || [docType(x.type)])[0] || x.type)}</td><td>${esc(x.printer || "")}</td><td class="num">${x.copies || 1}</td><td>${esc(x.user || "")}</td><td>${x.status === "ok" ? '<span class="chip good">✓</span>' : `<span class="chip bad" title="${esc(x.error || "")}">✕ ${esc(x.error || "")}</span>`}</td>
        <td>${x.id && can("sales.view") ? `<button class="btn ghost sm" data-rp="${esc(x.id)}" data-f="${esc(x.fmt || "a4")}">↻ دووبارە</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">هیچ چاپێک تۆمار نەکراوە</p>';
      body.querySelectorAll("[data-rp]").forEach(b => b.onclick = () => reprintDoc(b.dataset.rp, b.dataset.f).catch(fail));
    };
    body.querySelector("#h-d").onchange = draw; body.querySelector("#h-s").onchange = draw; draw();
  }
  render();
}

export const printerRoutes = { printers: center };
