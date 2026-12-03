// Kaya 21.2 — branding, notifications, calendar, gift cards, fixed assets
import { S, t, api, $, $$, esc, money, num, can, list, invalidate, modal, toast, fail, base, table, today, uuid, printHtml, barcodeSVG, picker, docType, confirmDlg } from './core.js';

export const routes = { calendar: calendarView, giftcards: giftcardsView, assets: assetsView };

// ---------- branding ----------
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mix(h, w, a) { const [r, g, b] = hexToRgb(h); return `rgb(${Math.round(r + (w - r) * a)}, ${Math.round(g + (w - g) * a)}, ${Math.round(b + (w - b) * a)})`; }
export function applyBrand(color) {
  // Company brand colour (from setup/settings) tints the family theme — unless the user picked an identity themselves.
  const st = document.documentElement.style; const keys = ['--primary', '--grad-a', '--grad-b', '--ring', '--accent', '--accent-foreground', '--sidebar-primary', '--signal', '--sidebar-accent'];
  keys.forEach(k => st.removeProperty(k));
  const c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '';
  if (!c || localStorage.getItem('kaya_ident') || c.toLowerCase() === '#b87333' || c.toLowerCase() === '#e11d2e') return;
  const dark = document.documentElement.classList.contains('dark');
  st.setProperty('--primary', c); st.setProperty('--grad-a', mix(c, 255, 0.12)); st.setProperty('--grad-b', mix(c, 0, 0.28)); st.setProperty('--ring', c); st.setProperty('--sidebar-primary', c); st.setProperty('--signal', mix(c, 255, 0.3)); { const [r, g, b] = hexToRgb(c); st.setProperty('--sidebar-accent', `rgba(${r}, ${g}, ${b}, 0.16)`); }
  st.setProperty('--accent', dark ? mix(c, 20, 0.78) : mix(c, 255, 0.88)); st.setProperty('--accent-foreground', dark ? mix(c, 255, 0.45) : mix(c, 0, 0.3));
}
export function logoImg(cls = 'brand-logo') { const l = S.boot?.settings?.logo; return l ? `<img class="${cls}" src="${esc(l)}" alt="">` : ''; }
export function readImage(file, max = 360) {
  return new Promise((res, rej) => {
    const r = new FileReader(); r.onerror = rej;
    r.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL(file.type === 'image/png' || file.type === 'image/svg+xml' ? 'image/png' : 'image/jpeg', 0.88)); }; img.onerror = rej; img.src = r.result; };
    r.readAsDataURL(file);
  });
}
export const SWATCHES = ['#e11d2e', '#b87333', '#c9a227', '#d0453d', '#e07a2e', '#1f8f62', '#0f766e', '#2f6fc9', '#4f46e5', '#7c3aed', '#c026d3', '#db2777', '#1c1f24'];

// ---------- notifications bell ----------
export async function bell() {
  const btn = $('#bell'); if (!btn) return;
  let items = [];
  const load = async () => { try { items = await api('notifications'); } catch { items = []; } const n = items.reduce((a, x) => a + (x.level === 'bad' || x.level === 'warn' ? 1 : 0), 0); btn.dataset.n = items.length ? (n || items.length) : ''; btn.classList.toggle('has', !!items.length); };
  btn.onclick = () => {
    const m = modal('🔔 ' + t('notifications'), items.length ? `<div class="stack">${items.map(x => `<a class="ntf ${x.level}" href="${x.href}"><span>${x.icon}</span><div>${esc(t(x.key, { n: num(x.n) }))}</div><b>›</b></a>`).join('')}</div>` : `<p class="muted center">✓ ${t('ntf_none')}</p>`);
    m.$$('a').forEach(a => a.onclick = () => m.close());
  };
  await load(); clearInterval(window.__bellIv); window.__bellIv = setInterval(load, 120000);
}

// ---------- calendar ----------
async function calendarView(host, a, params) {
  let cur = params.m || today().slice(0, 7);
  const draw = async () => {
    const [y, m] = cur.split('-').map(Number); const first = new Date(Date.UTC(y, m - 1, 1)); const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const safe = async e => { try { return await list(e, true); } catch { return []; } };
    const [inst, leases, events, jobs, dels, custs, rentals] = await Promise.all(['installment', 'lease', 'event', 'job', 'delivery', 'customer', 'rental'].map(safe));
    const ev = {}; const add = (d, cls, txt, href) => { if (!d || d.slice(0, 7) !== cur) return; (ev[d] = ev[d] || []).push({ cls, txt, href }); };
    inst.forEach(i => (i.schedule || []).forEach(s => add(s.due, s.paid >= s.amount ? 'good' : s.due < today() ? 'bad' : 'warn', `💳 ${i.customer_name || ''} ${money(s.amount - (s.paid || 0))}`, '#/e/installment')));
    leases.forEach(l => { add(l.end, 'info', `🏢 ${l.name} ⏹`, '#/e/lease'); if (l.start && l.status !== 'ended') { const dd = l.start.slice(8, 10); add(`${cur}-${dd}`, 'info', `🏢 ${l.name} · ${money(l.rent, l.currency)}`, '#/e/lease'); } });
    events.forEach(e => add(e.date, 'copper', `🎉 ${e.name}`, '#/e/event'));
    jobs.forEach(j => add(j.due, j.status === 'delivered' ? 'good' : 'warn', `🛠 ${j.title}`, '#/jobs'));
    dels.forEach(d => add(d.date, d.status === 'delivered' ? 'good' : 'info', `🚚 ${d.name}`, '#/e/delivery'));
    rentals.forEach(r => add(r.end, 'info', `📦 ${r.name} ↩`, '#/e/rental'));
    custs.forEach(c => c.birthday && add(`${cur}-${c.birthday.slice(8, 10)}`, 'copper', `🎂 ${c.name}`, '#/campaigns'));
    const lead = (first.getUTCDay() + 1) % 7; // week starts Saturday (Kurdistan/Iraq)
    const wd = S.lang === 'en' ? ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'] : ['شەممە', 'یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی'];
    host.innerHTML = `<div class="page-head"><h1>📅 ${t('calendar')}</h1><div class="row gap"><button class="btn ghost" id="prev">‹</button><b class="cal-m">${new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(S.lang === 'en' ? 'en-GB' : 'ar-IQ', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b><button class="btn ghost" id="next">›</button><button class="btn ghost" id="tod">${t('today')}</button></div></div>
      <div class="cal">${wd.map(d => `<div class="cal-h">${d}</div>`).join('')}${Array(lead).fill('<div class="cal-d off"></div>').join('')}${Array.from({ length: days }, (_, i) => { const d = `${cur}-${String(i + 1).padStart(2, '0')}`; const it = ev[d] || []; return `<div class="cal-d ${d === today() ? 'today' : ''}"><span class="cal-n">${i + 1}</span>${it.slice(0, 4).map(e => `<a class="cal-e ${e.cls}" href="${e.href}">${esc(e.txt)}</a>`).join('')}${it.length > 4 ? `<small class="muted">+${it.length - 4}</small>` : ''}</div>`; }).join('')}</div>`;
    const shift = k => { const d = new Date(Date.UTC(y, m - 1 + k, 1)); cur = d.toISOString().slice(0, 7); draw(); };
    $('#prev').onclick = () => shift(document.dir === 'rtl' ? 1 : -1); $('#next').onclick = () => shift(document.dir === 'rtl' ? -1 : 1); $('#tod').onclick = () => { cur = today().slice(0, 7); draw(); };
  };
  await draw();
}

// ---------- gift cards ----------
export function printGiftCard(code, amount) {
  const s = S.boot.settings;
  printHtml(`<div class="rcpt gcard"><div class="r-c">${s.logo ? `<img src="${esc(s.logo)}" class="r-logo">` : ''}<b class="r-name">${esc(s.company_display || '')}</b><div>🎁 ${t('giftcard')}</div></div><div class="r-c"><b style="font-size:1.6em">${money(amount)}</b>${barcodeSVG(code, 38)}<b dir="ltr">${esc(code)}</b></div><div class="r-c"><small>${esc(s.phone || '')}</small></div></div>`, { receipt: true });
}
async function giftcardsView(host) {
  const rows = await list('giftcard', true);
  const out = rows.reduce((a, g) => a + (+g.balance || 0), 0);
  host.innerHTML = `<div class="page-head"><h1>🎁 ${t('giftcards')}</h1>${canIssue() ? `<button class="btn primary" id="iss">＋ ${t('gc_issue')}</button>` : ''}</div>
    <div class="kpis"><div class="kpi accent"><small>${t('gc_outstanding')}</small><b>${money(out)}</b></div><div class="kpi"><small>#</small><b>${rows.length}</b></div></div><p class="muted">${t('gc_d')}</p><div id="tb"></div>`;
  table($('#tb'), { rows, csvName: 'gift-cards', cols: [{ k: 'code', fmt: v => `<b dir="ltr">${esc(v)}</b>` }, { k: 'customer_name', label: t('customer') }, { k: 'balance', cls: 'num', fmt: v => `<b>${money(v)}</b>` }, { k: 'issued_at', label: t('date') }, { k: 'last_used', label: '↻' }, { k: 'active', fmt: v => v ? '<span class="chip good">✓</span>' : '<span class="chip bad">✕</span>' }, { k: 'id', label: t('actions'), nocsv: 1, fmt: (v, g) => `<button class="btn ghost sm" data-p="${v}">⎙</button>${canIssue() ? ` <button class="btn ghost sm" data-top="${v}">＋</button>` : ''}` }] });
  $('#iss') && ($('#iss').onclick = () => issueDlg(null, () => giftcardsView(host)));
  host.onclick = e => { const p = e.target.closest('[data-p]'), tp = e.target.closest('[data-top]'); if (p) { const g = rows.find(x => x.id === p.dataset.p); printGiftCard(g.code, g.balance); } if (tp) issueDlg(rows.find(x => x.id === tp.dataset.top), () => giftcardsView(host)); };
}
const canIssue = () => can('pos.sell') || can('sales.create');
function issueDlg(gc, after) {
  const boxes = S.boot.cashboxes.filter(x => x.currency === base());
  const m = modal('🎁 ' + t('gc_issue'), `<div class="grid-form"><label class="fld"><span>${t('code')}</span><input id="c" dir="ltr" value="${esc(gc?.code || '')}" placeholder="auto" ${gc ? 'disabled' : ''}></label><label class="fld"><span>${t('amount')} (${base()})</span><input id="a" type="number" autofocus></label><label class="fld"><span>${t('cashbox')}</span><select id="b">${boxes.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label><label class="fld"><span>${t('customer')}</span><input id="cu" autocomplete="off"></label></div><div class="chips" style="margin-top:.6rem">${[10000, 25000, 50000, 100000].map(v => `<button class="chip-btn" data-v="${v}">${num(v)}</button>`).join('')}</div>`, { foot: `<button class="btn primary" id="ok">${t('post_doc')} ✓</button>` });
  let cust = null; picker(m.$('#cu'), { source: () => list('customer'), sub: x => x.phone || '', onPick: x => { cust = x; m.$('#cu').value = x.name; } });
  m.$$('[data-v]').forEach(b => b.onclick = () => m.$('#a').value = b.dataset.v);
  m.$('#ok').onclick = async () => { try { const d = await api('post', { doc: { type: 'giftcard_issue', code: gc?.code || m.$('#c').value, amount: +m.$('#a').value, cashbox_id: m.$('#b').value, party_id: cust?.id || null, client_uuid: uuid() } }); invalidate('giftcard'); m.close(); toast('🎁 ' + d.data.code, 'good'); printGiftCard(d.data.code, d.total); after(); } catch (e) { fail(e); } };
}

// ---------- fixed assets & depreciation ----------
async function assetsView(host) {
  const rows = await list('asset', true);
  const book = a => (+a.cost || 0) - (+a.accumulated || 0);
  host.innerHTML = `<div class="page-head"><h1>🏷 ${t('assets_t')}</h1><div class="row gap wrap">${can('accounting.journal') ? `<button class="btn primary" id="add">＋ ${t('new')}</button><input type="month" id="m" class="mini" value="${today().slice(0, 7)}"><button class="btn ghost" id="run">⟳ ${t('run_dep')}</button>` : ''}</div></div>
    <div class="kpis"><div class="kpi"><small>${t('cost')}</small><b>${money(rows.reduce((s, a) => s + (+a.cost || 0), 0))}</b></div><div class="kpi"><small>${t('acc_dep')}</small><b>${money(rows.reduce((s, a) => s + (+a.accumulated || 0), 0))}</b></div><div class="kpi accent"><small>${t('book_value')}</small><b>${money(rows.reduce((s, a) => s + book(a), 0))}</b></div></div><div id="tb"></div>`;
  const { editEntity } = await import('./masters.js');
  table($('#tb'), { rows, csvName: 'assets', onRow: r => editEntity('asset', r, () => assetsView(host)), cols: [{ k: 'name', fmt: v => `<b>${esc(v)}</b>` }, { k: 'category' }, { k: 'purchase_date', label: t('date') }, { k: 'life_years', label: t('life'), cls: 'num' }, { k: 'cost', cls: 'num', fmt: v => num(v) }, { k: 'accumulated', label: t('acc_dep'), cls: 'num', fmt: v => num(v || 0) }, { k: 'bv', label: t('book_value'), cls: 'num', fmt: (v, a) => `<b>${num(book(a))}</b>` }, { k: 'monthly', label: t('month'), cls: 'num', fmt: (v, a) => a.life_years ? num((+a.cost || 0) / (a.life_years * 12)) : '' }] });
  $('#add') && ($('#add').onclick = () => editEntity('asset', { purchase_date: today(), life_years: 5 }, () => assetsView(host)));
  $('#run') && ($('#run').onclick = async () => { const mo = $('#m').value; if (!await confirmDlg(t('run_dep') + ' ' + mo, t('run_dep'))) return; try { const d = await api('post', { doc: { type: 'depreciation', month: mo, client_uuid: 'dep-' + S.boot.company + '-' + mo } }); toast((d.duplicate ? '⚠ ' : '✓ ') + d.number + ' · ' + money(d.total), d.duplicate ? 'warn' : 'good'); invalidate('asset'); assetsView(host); } catch (e) { fail(e); } });
}
