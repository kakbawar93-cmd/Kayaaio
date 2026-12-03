// Kaya 21 — app shell, auth screens, router, navigation, command palette, offline sync
import { S, t, api, $, $$, esc, can, canAny, setLang, setTheme, LANGS, toast, fail, errText, modal, money, num, list, debounce, today } from './core.js';
import { IND, indName } from './industry.js';
import * as pos from './pos.js';
import * as docs from './docs.js';
import * as masters from './masters.js';
import * as finance from './finance.js';
import * as industry from './industry.js';
import * as admin from './admin.js';
import * as dash from './dashboard.js';

const ROUTES = { ...dash.routes, ...pos.routes, ...docs.routes, ...masters.routes, ...finance.routes, ...industry.routes, ...admin.routes };

const NAV = () => [
  { k: 'nav_dashboard', i: '◈', to: 'dash', p: ['dashboard.view'] },
  { k: 'nav_pos', i: '⌁', to: 'pos', p: ['pos.sell'], hot: true },
  { k: 'nav_sales', i: '↗', p: ['sales.view', 'pos.sell'], kids: [['invoices', 'docs/sales'], ['quotes', 'docs/quotes'], ['orders', 'docs/orders'], ['returns', 'docs/returns'], ['installments', 'e/installment'], ['promotions', 'e/promotion'], ['shifts', 'shifts']] },
  { k: 'nav_crm', i: '☺', p: ['customers.view'], kids: [['customers', 'parties/customer'], ['leads', 'kanban/lead'], ['tickets', 'e/ticket'], ['campaigns', 'campaigns']] },
  { k: 'nav_purchases', i: '↙', p: ['purchases.view', 'suppliers.view'], kids: [['purchase_invoices', 'docs/purchases'], ['pos_orders', 'docs/po'], ['suppliers', 'parties/supplier']] },
  { k: 'nav_inventory', i: '▦', p: ['inventory.view'], kids: [['products', 'products'], ['categories', 'e/category'], ['stock', 'stock'], ['batches', 'batches'], ['transfers', 'docs/transfers'], ['adjustments', 'count'], ['serial_lookup', 'serial'], ['labels', 'labels']] },
  { k: 'nav_finance', i: '◎', p: ['cash.view', 'accounting.view'], kids: [['cash', 'cash'], ['fx', 'fx'], ['expenses', 'docs/money'], ['coa', 'coa'], ['journal', 'journal'], ['ledger', 'ledger'], ['trial_balance', 'rep/trial_balance'], ['pl', 'rep/pl'], ['balance_sheet', 'rep/balance_sheet'], ['aging', 'aging'], ['integrity', 'integrity']] },
  { k: 'nav_industries', i: '⬡', p: ['industry.use'], kids: (S.boot?.settings?.industries || []).filter(k => IND[k]).map(k => [indName(k), 'ind/' + k, IND[k].icon]).concat([['jobs', 'jobs'], ['kds', 'kds']]) },
  { k: 'nav_hr', i: '♙', p: ['hr.view'], kids: [['employees', 'e/employee'], ['attendance', 'attendance'], ['leave', 'e/leave'], ['payroll', 'payroll']] },
  { k: 'nav_reports', i: '▤', p: ['reports.view'], kids: [['sales_analytics', 'rep/sales'], ['stock', 'stock'], ['aging', 'aging'], ['pl', 'rep/pl'], ['shifts', 'shifts']] },
  { k: 'nav_admin', i: '⚙', p: ['admin.users', 'admin.settings', 'admin.passes', 'admin.audit', 'admin.backup'], kids: [['passes', 'admin/passes', null, 'admin.passes'], ['users', 'admin/users', null, 'admin.users'], ['roles', 'admin/roles', null, 'admin.roles'], ['sessions', 'admin/sessions', null, 'admin.users'], ['audit', 'admin/audit', null, 'admin.audit'], ['settings', 'admin/settings', null, 'admin.settings'], ['companies', 'admin/companies', null, 'admin.settings'], ['backup', 'admin/backup', null, 'admin.backup']] },
];

// ---------------- boot ----------------
setLang(S.lang); setTheme(S.theme);
window.addEventListener('kaya:logout', e => { const ended = e.detail === 'pass_ended' || !!S.boot?.pass; S.token = ''; localStorage.removeItem('kaya_token'); S.boot = null; ended ? passEnded() : start(); });
window.addEventListener('hashchange', () => S.boot && route());
window.addEventListener('online', () => { S.online = true; pos.syncQueue(); renderNet(); });
window.addEventListener('offline', () => { S.online = false; renderNet(); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
start();

async function start() {
  const app = $('#app');
  const pm = location.hash.match(/^#\/pass\/([A-Z0-9-]+)/i);
  if (!S.token) {
    let st; try { st = await api('status'); } catch (e) { app.innerHTML = `<div class="center-screen"><div class="card pad"><h2>Kaya 21</h2><p>${esc(errText(e))}</p><button class="btn primary" onclick="location.reload()">↻</button></div></div>`; return; }
    if (!st.installed) return installScreen();
    return loginScreen(pm ? pm[1] : '');
  }
  try { S.boot = await api('boot'); }
  catch (e) {
    if (e.code === 'network') { const c = localStorage.getItem('kaya_boot'); if (c) { S.boot = JSON.parse(c); toast(t('offline_q'), 'warn'); } else { app.innerHTML = `<div class="center-screen"><p>${t('err_network')}</p></div>`; return; } }
    else { S.token = ''; localStorage.removeItem('kaya_token'); return loginScreen(); }
  }
  localStorage.setItem('kaya_boot', JSON.stringify(S.boot));
  if (pm) location.hash = '#/dash';
  shell(); route(); pos.syncQueue(); setInterval(pos.syncQueue, 20000);
}

// ---------------- screens ----------------
function langPicker() { return `<div class="lang-pick">${LANGS.map(l => `<button class="${S.lang === l.code ? 'on' : ''}" data-lang="${l.code}">${l.name}</button>`).join('')}</div>`; }
function bindLang(root, redraw) { $$('[data-lang]', root).forEach(b => b.onclick = () => { setLang(b.dataset.lang); redraw(); }); }
function brand() { return `<div class="brand-lockup"><span class="logo-k"><svg viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="var(--ink)"/><path d="M12 9v22M12 21l11-12M15.5 18.5 25 31" stroke="var(--panel)" stroke-width="3.6" stroke-linecap="square" fill="none"/><rect x="24" y="6" width="7" height="7" fill="var(--copper)"/></svg></span><span><b>Kaya<span class="cu">PC</span></b><small>کایا پی سی</small></span></div>`; }

function loginScreen(code = '') {
  const app = $('#app');
  const draw = () => {
    app.innerHTML = `<div class="auth"><div class="auth-art"><div>${brand()}<h1>${t('app_name')}</h1><p>${t('tagline')}</p><ul class="auth-feats"><li>⌁ POS · ${t('nav_inventory')} · ${t('nav_finance')}</li><li>⬡ 22 ${t('industries')}</li><li>⇄ IQD · USD · EUR · TRY</li><li>⟲ Offline-ready</li></ul></div><small>www.kayapc.org · 0770 123 2180</small></div>
    <div class="auth-form">${langPicker()}<div class="card pad"><div class="seg" role="tablist"><button class="on" data-tab="pw">${t('login')}</button><button data-tab="code">${t('access_code')}</button></div>
      <form id="f-pw"><label class="fld"><span>${t('username')}</span><input name="u" autocomplete="username" required dir="ltr"></label><label class="fld"><span>${t('password')}</span><input name="p" type="password" autocomplete="current-password" required dir="ltr"></label><button class="btn primary block">${t('login')}</button></form>
      <form id="f-code" hidden><p class="muted">${t('have_code')}</p><label class="fld"><span>${t('access_code')}</span><input name="c" required dir="ltr" class="code-input" placeholder="XXXXX-XXXXX" value="${esc(code)}"></label><button class="btn primary block">${t('login')}</button></form>
      <p class="err" id="lerr"></p></div><p class="muted sm center">${t('powered')} · v${'21.1'}</p></div></div>`;
    bindLang(app, draw);
    const tab = k => { $$('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === k)); $('#f-pw').hidden = k !== 'pw'; $('#f-code').hidden = k !== 'code'; };
    $$('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
    if (code) tab('code');
    $('#f-pw').onsubmit = async e => { e.preventDefault(); const f = e.target; try { const r = await api('login', { username: f.u.value, password: f.p.value }); done(r); } catch (er) { $('#lerr').textContent = errText(er); } };
    $('#f-code').onsubmit = async e => { e.preventDefault(); try { const r = await api('pass_login', { code: e.target.c.value }); done(r); } catch (er) { $('#lerr').textContent = errText(er); } };
  };
  const done = r => { S.token = r.token; localStorage.setItem('kaya_token', r.token); if (!location.hash || location.hash.startsWith('#/pass')) location.hash = '#/dash'; start(); };
  draw();
}

function passEnded() {
  $('#app').innerHTML = `<div class="center-screen"><div class="card pad ended">${brand()}<h2>⏱ ${t('pass_ended_t')}</h2><p>${t('pass_ended_d')}</p><div class="row gap center"><a class="btn primary" href="https://wa.me/9647701232180" target="_blank" rel="noopener">WhatsApp 0770 123 2180</a><a class="btn ghost" href="https://www.kayapc.org" target="_blank" rel="noopener">kayapc.org</a></div><button class="btn ghost sm" onclick="location.hash='';location.reload()">${t('login')}</button></div></div>`;
}

function installScreen() {
  const app = $('#app'); const picked = new Set(['retail']);
  const draw = () => {
    app.innerHTML = `<div class="install">${langPicker()}<div class="card pad"><div class="row">${brand()}</div><h2>${t('install_t')}</h2><p class="muted">${t('install_d')}</p>
    <form id="inst"><div class="grid-form">
      <label class="fld" style="grid-column:1/-1"><span>🔑 ${t('setup_key')}</span><input name="setup_key" required dir="ltr" class="code-input" placeholder="KAYA-XXXXXXXX-XXXXXXXX" autocomplete="off"></label>
      <label class="fld"><span>${t('company_name')}</span><input name="company" required value="KayaPC"></label>
      <label class="fld"><span>${t('base_currency')}</span><select name="base"><option>IQD</option><option>USD</option><option>EUR</option><option>TRY</option></select></label>
      <label class="fld"><span>${t('your_name')}</span><input name="name" required></label>
      <label class="fld"><span>${t('username')}</span><input name="username" required minlength="3" dir="ltr" autocomplete="username"></label>
      <label class="fld"><span>${t('password')} (8+)</span><input name="password" type="password" required minlength="8" dir="ltr" autocomplete="new-password"></label>
      <label class="fld check"><input type="checkbox" name="demo" checked><span>${t('with_demo')}</span></label></div>
      <h4>${t('choose_industries')}</h4><div class="ind-grid">${Object.entries(IND).map(([k, v]) => `<button type="button" class="ind-pick ${picked.has(k) ? 'on' : ''}" data-k="${k}"><span>${v.icon}</span>${esc(indName(k))}</button>`).join('')}</div>
      <button class="btn primary block lg">${t('start')} →</button><p class="err" id="ierr"></p></form></div></div>`;
    bindLang(app, draw);
    $$('.ind-pick').forEach(b => b.onclick = () => { picked.has(b.dataset.k) ? picked.delete(b.dataset.k) : picked.add(b.dataset.k); b.classList.toggle('on'); });
    $('#inst').onsubmit = async e => {
      e.preventDefault(); const f = e.target; const btn = $('button.lg', f); btn.disabled = true; btn.textContent = t('loading');
      try { const r = await api('install', { setup_key: f.setup_key.value, company: f.company.value, base_currency: f.base.value, name: f.name.value, username: f.username.value, password: f.password.value, demo: f.demo.checked, industries: [...picked], lang: S.lang });
        S.token = r.token; localStorage.setItem('kaya_token', r.token); location.hash = '#/dash'; start(); }
      catch (er) { $('#ierr').textContent = errText(er); btn.disabled = false; btn.textContent = t('start'); }
    };
  };
  draw();
}

// ---------------- shell ----------------
function shell() {
  const b = S.boot; const co = b.companies.find(c => c.id === b.company);
  $('#app').innerHTML = `<div class="shell">
    <aside class="side" id="side"><div class="side-top">${brand()}<button class="icon-btn only-m" id="side-x">✕</button></div>
      ${b.companies.length > 1 && !b.pass ? `<select id="co-sw" class="co-sw">${b.companies.map(c => `<option value="${c.id}" ${c.id === b.company ? 'selected' : ''}>${esc(c.name)}${c.is_demo ? ' · DEMO' : ''}</option>`).join('')}</select>` : `<div class="co-name">${esc(co?.name || '')}</div>`}
      <nav id="nav"></nav><div class="side-foot muted sm">${t('version')} ${esc(b.version)} · ${t('powered')}</div></aside>
    <div class="main"><header class="top">
      <button class="icon-btn only-m" id="menu">☰</button>
      <button class="cmd" id="cmd">⌕ <span>${t('command')}</span></button><div class="grow"></div>
      <span id="net" class="net"></span>
      <select id="lang-sw" class="mini">${LANGS.map(l => `<option value="${l.code}" ${S.lang === l.code ? 'selected' : ''}>${l.name}</option>`).join('')}</select>
      <button class="icon-btn" id="theme" title="${t('theme')}">${S.theme === 'dark' ? '☀' : '☾'}</button>
      <button class="user-btn" id="userbtn"><span class="avatar">${esc(Array.from(b.user.name || '?')[0])}</span><span class="hide-s">${esc(b.user.name)}</span></button>
    </header>${b.pass ? `<div class="pass-banner" id="passbar">🎟 ${t('pass_banner')} <b id="pass-left">—</b> · <a href="https://wa.me/9647701232180" target="_blank" rel="noopener">KayaPC</a></div>` : ''}
    <main id="view" class="view"></main>
    <nav class="bottom-nav only-m">${[['dash', '◈', 'nav_dashboard'], ['pos', '⌁', 'nav_pos'], ['docs/sales', '↗', 'nav_sales'], ['products', '▦', 'products'], ['more', '☰', 'more']].map(([to, i, k]) => `<a href="#/${to}" data-to="${to}"><span>${i}</span><small>${t(k)}</small></a>`).join('')}</nav></div></div>`;
  drawNav();
  $('#menu').onclick = () => $('#side').classList.add('open'); $('#side-x').onclick = () => $('#side').classList.remove('open');
  $('#lang-sw').onchange = e => { setLang(e.target.value); shell(); route(); };
  $('#theme').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); $('#theme').textContent = S.theme === 'dark' ? '☀' : '☾'; };
  $('#co-sw') && ($('#co-sw').onchange = async e => { await api('switch_company', { company: e.target.value }); S.cache = {}; location.hash = '#/dash'; start(); });
  $('#userbtn').onclick = userMenu; $('#cmd').onclick = palette;
  document.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); } };
  renderNet();
  if (b.pass) passTimer();
}
function drawNav() {
  const cur = location.hash.slice(2);
  $('#nav').innerHTML = NAV().filter(n => canAny(...n.p)).map(n => {
    if (!n.kids) return `<a class="nav-i ${cur.startsWith(n.to) ? 'on' : ''} ${n.hot ? 'hot' : ''}" href="#/${n.to}"><span class="ni">${n.i}</span>${t(n.k)}</a>`;
    const kids = n.kids.filter(k => !k[3] || can(k[3]));
    if (!kids.length) return '';
    const open = kids.some(k => cur.startsWith(k[1]));
    return `<details class="nav-g" ${open ? 'open' : ''}><summary><span class="ni">${n.i}</span>${t(n.k)}</summary>${kids.map(([k, to, ic]) => `<a class="nav-s ${cur === to ? 'on' : ''}" href="#/${to}">${ic ? ic + ' ' : ''}${esc(t(k))}</a>`).join('')}</details>`;
  }).join('');
  $$('#nav a').forEach(a => a.addEventListener('click', () => $('#side').classList.remove('open')));
}
function renderNet() { const n = $('#net'); if (!n) return; const q = pos.queueSize(); n.className = 'net ' + (S.online ? (q ? 'warn' : 'good') : 'bad'); n.textContent = S.online ? (q ? '⟳ ' + q : '●') : '⚠ offline' + (q ? ' · ' + q : ''); n.title = q ? t('offline_q') : ''; }
window.addEventListener('kaya:queue', renderNet);

function passTimer() {
  const skew = Date.now() - Date.parse(S.boot.server_time.replace(' ', 'T') + 'Z');
  const end = Date.parse(S.boot.pass.expires_at.replace(' ', 'T') + 'Z') + skew;
  const tick = () => {
    const ms = end - Date.now(); const el = $('#pass-left'); if (!el) return clearInterval(iv);
    if (ms <= 0) { clearInterval(iv); window.dispatchEvent(new CustomEvent('kaya:logout', { detail: 'pass_ended' })); return; }
    const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
    el.textContent = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    $('#passbar').classList.toggle('urgent', ms < 15 * 6e4);
  };
  const iv = setInterval(tick, 1000); tick();
  setInterval(() => api('boot').catch(() => {}), 60000); // server confirms the pass is still valid (admin may end it)
}

function userMenu() {
  const b = S.boot;
  const m = modal(b.user.name, `<div class="stack">
    <div class="muted">@${esc(b.user.username)} · ${esc(b.companies.find(c => c.id === b.company)?.name || '')}</div>
    <label class="fld"><span>${t('language')}</span><select id="um-lang">${LANGS.map(l => `<option value="${l.code}" ${S.lang === l.code ? 'selected' : ''}>${l.name}</option>`).join('')}</select></label>
    <label class="fld"><span>123 / ١٢٣</span><select id="um-dig"><option value="latn" ${S.digits === 'latn' ? 'selected' : ''}>1 2 3</option><option value="arab" ${S.digits === 'arab' ? 'selected' : ''}>١ ٢ ٣</option></select></label>
    ${!b.pass ? `<button class="btn ghost" id="um-pw">${t('change_password')}</button>` : ''}
    <button class="btn danger" id="um-out">${t('logout')}</button></div>`);
  m.$('#um-lang').onchange = e => { setLang(e.target.value); m.close(); shell(); route(); };
  m.$('#um-dig').onchange = e => { S.digits = e.target.value; localStorage.setItem('kaya_digits', S.digits); m.close(); route(); };
  m.$('#um-out').onclick = async () => { try { await api('logout'); } catch {} S.token = ''; localStorage.removeItem('kaya_token'); m.close(); location.hash = ''; start(); };
  m.$('#um-pw') && (m.$('#um-pw').onclick = () => {
    m.close(); const p = modal(t('change_password'), `<label class="fld"><span>${t('password')}</span><input type="password" id="o" dir="ltr"></label><label class="fld"><span>${t('new')}</span><input type="password" id="n" dir="ltr" minlength="8"></label>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
    p.$('#ok').onclick = async () => { try { await api('me_password', { old: p.$('#o').value, new: p.$('#n').value }); toast(t('saved'), 'good'); p.close(); } catch (e) { fail(e); } };
  });
}

// ---------------- command palette ----------------
async function palette() {
  const entries = [];
  NAV().filter(n => canAny(...n.p)).forEach(n => { if (n.to) entries.push({ l: t(n.k), to: n.to, i: n.i }); (n.kids || []).forEach(k => (!k[3] || can(k[3])) && entries.push({ l: t(k[0]), to: k[1], i: n.i, s: t(n.k) })); });
  [['t_sale', 'doc/new/sale'], ['t_purchase', 'doc/new/purchase'], ['t_quote', 'doc/new/quote'], ['t_transfer', 'doc/new/transfer'], ['t_expense', 'cash?do=expense'], ['receive_payment', 'cash?do=payment_in']].forEach(([k, to]) => entries.push({ l: '+ ' + t(k), to, i: '＋' }));
  const m = modal(t('command'), `<input id="pq" class="search big" placeholder="${esc(t('search'))}" autofocus><div id="pr" class="pal-list"></div>`, { cls: 'palette' });
  let prods = [], custs = [];
  try { if (can('inventory.view')) prods = await list('product'); if (can('customers.view')) custs = await list('customer'); } catch {}
  const draw = () => {
    const q = m.$('#pq').value.trim().toLowerCase();
    let r = entries.filter(e => !q || (e.l + ' ' + (e.s || '')).toLowerCase().includes(q)).slice(0, 10);
    if (q.length > 1) {
      r = r.concat(prods.filter(p => (p.name + ' ' + (p.sku || '') + ' ' + (p.barcode || '')).toLowerCase().includes(q)).slice(0, 6).map(p => ({ l: p.name, s: money(p.price), to: 'product/' + p.id, i: '▦' })));
      r = r.concat(custs.filter(c => (c.name + ' ' + (c.phone || '')).toLowerCase().includes(q)).slice(0, 5).map(c => ({ l: c.name, s: c.phone || '', to: 'party/' + c.id, i: '☺' })));
      if (/^[a-z]{2,4}-?\d+/i.test(q)) r.unshift({ l: q.toUpperCase(), s: t('number'), to: 'docs/all?q=' + encodeURIComponent(q), i: '#' });
    }
    m.$('#pr').innerHTML = r.map((e, i) => `<a href="#/${e.to}" class="pal-i ${i ? '' : 'on'}"><span>${e.i || ''}</span><b>${esc(e.l)}</b><small>${esc(e.s || '')}</small></a>`).join('');
    m.$$('.pal-i').forEach(a => a.onclick = () => m.close());
  };
  m.$('#pq').oninput = draw; m.$('#pq').onkeydown = e => { if (e.key === 'Enter') { const a = m.$('.pal-i'); if (a) { location.hash = a.getAttribute('href'); m.close(); } } };
  draw();
}

// ---------------- router ----------------
async function route() {
  const h = location.hash.slice(2) || (can('dashboard.view') ? 'dash' : 'pos');
  const [path, qs] = h.split('?'); const params = Object.fromEntries(new URLSearchParams(qs || ''));
  const parts = path.split('/');
  let fn = null, args = [];
  for (let n = parts.length; n > 0; n--) { const key = parts.slice(0, n).join('/'); if (ROUTES[key]) { fn = ROUTES[key]; args = parts.slice(n); break; } }
  if (path === 'more') { $('#side').classList.add('open'); return; }
  const view = $('#view'); if (!view) return;
  document.body.classList.toggle('pos-mode', parts[0] === 'pos');
  $$('.bottom-nav a').forEach(a => a.classList.toggle('on', path.startsWith(a.dataset.to)));
  drawNav();
  view.innerHTML = `<div class="loading">${t('loading')}</div>`;
  if (!fn) { view.innerHTML = `<div class="card pad">404 — ${esc(path)}</div>`; return; }
  try { await fn(view, args, params); } catch (e) { console.error(e); view.innerHTML = `<div class="card pad err-box"><b>${t('error')}</b><p>${esc(errText(e))}</p></div>`; }
  view.scrollTop = 0; window.scrollTo(0, 0);
}
export { route };
