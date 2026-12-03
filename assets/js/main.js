// Kaya 21 — app shell, auth screens, router, navigation, command palette, offline sync
import { eyeToggles } from './core.js';
import { S, t, api, $, $$, esc, can, canAny, setLang, setTheme, LANGS, toast, fail, errText, modal, money, num, list, debounce, today } from './core.js';
import { IND, indName } from './industry.js';
import * as pos from './pos.js';
import * as docs from './docs.js';
import * as masters from './masters.js';
import * as finance from './finance.js';
import * as industry from './industry.js';
import * as admin from './admin.js';
import * as dash from './dashboard.js';
import * as extras from './extras.js';
import { applyBrand, bell, SWATCHES, readImage } from './extras.js';

const ROUTES = { ...dash.routes, ...pos.routes, ...docs.routes, ...masters.routes, ...finance.routes, ...industry.routes, ...admin.routes, ...extras.routes };

const NAV = () => [
  { k: 'nav_dashboard', i: '◈', to: 'dash', p: ['dashboard.view'] },
  { k: 'nav_pos', i: '⌁', to: 'pos', p: ['pos.sell'], hot: true },
  { k: 'calendar', i: '▦', to: 'calendar', p: ['dashboard.view', 'sales.view', 'industry.use'] },
  { k: 'nav_sales', i: '↗', p: ['sales.view', 'pos.sell'], kids: [['invoices', 'docs/sales'], ['quotes', 'docs/quotes'], ['orders', 'docs/orders'], ['returns', 'docs/returns'], ['installments', 'e/installment'], ['giftcards', 'giftcards'], ['promotions', 'e/promotion'], ['shifts', 'shifts']] },
  { k: 'nav_crm', i: '☺', p: ['customers.view'], kids: [['customers', 'parties/customer'], ['leads', 'kanban/lead'], ['tickets', 'e/ticket'], ['campaigns', 'campaigns']] },
  { k: 'nav_purchases', i: '↙', p: ['purchases.view', 'suppliers.view'], kids: [['purchase_invoices', 'docs/purchases'], ['pos_orders', 'docs/po'], ['suppliers', 'parties/supplier']] },
  { k: 'nav_inventory', i: '▦', p: ['inventory.view'], kids: [['products', 'products'], ['categories', 'e/category'], ['stock', 'stock'], ['batches', 'batches'], ['transfers', 'docs/transfers'], ['adjustments', 'count'], ['serial_lookup', 'serial'], ['labels', 'labels']] },
  { k: 'nav_finance', i: '◎', p: ['cash.view', 'accounting.view'], kids: [['cash', 'cash'], ['fx', 'fx'], ['expenses', 'docs/money'], ['assets_t', 'assets'], ['coa', 'coa'], ['journal', 'journal'], ['ledger', 'ledger'], ['trial_balance', 'rep/trial_balance'], ['pl', 'rep/pl'], ['balance_sheet', 'rep/balance_sheet'], ['aging', 'aging'], ['integrity', 'integrity']] },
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
    S.status = st; if (st.brand?.color) applyBrand(st.brand.color);
    if (!st.installed) return installScreen(st);
    return loginScreen(pm ? pm[1] : '');
  }
  try { S.boot = await api('boot'); }
  catch (e) {
    if (e.code === 'network') { const c = localStorage.getItem('kaya_boot'); if (c) { S.boot = JSON.parse(c); toast(t('offline_q'), 'warn'); } else { app.innerHTML = `<div class="center-screen"><p>${t('err_network')}</p></div>`; return; } }
    else { S.token = ''; localStorage.removeItem('kaya_token'); return loginScreen(); }
  }
  localStorage.setItem('kaya_boot', JSON.stringify(S.boot)); applyBrand(S.boot.settings.brand_color);
  if (pm) location.hash = '#/dash';
  shell(); route(); pos.syncQueue(); setInterval(pos.syncQueue, 20000);
}

// ---------------- screens ----------------
function langPicker() { return `<div class="lang-pick">${LANGS.map(l => `<button class="${S.lang === l.code ? 'on' : ''}" data-lang="${l.code}">${l.name}</button>`).join('')}</div>`; }
function bindLang(root, redraw) { $$('[data-lang]', root).forEach(b => b.onclick = () => { setLang(b.dataset.lang); redraw(); }); }
function brand() { const L = S.boot?.settings?.logo || S.status?.brand?.logo; const N = S.boot?.settings?.company_display || S.status?.brand?.name; if (L) return `<div class="brand-lockup custom"><img class="brand-logo" src="${esc(L)}" alt=""><span><b>${esc(N || 'Kaya')}</b><small>Kaya POS & ERP 21</small></span></div>`; return `<div class="brand-lockup"><span class="logo-k"><svg viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="var(--ink)"/><path d="M12 9v22M12 21l11-12M15.5 18.5 25 31" stroke="var(--panel)" stroke-width="3.6" stroke-linecap="square" fill="none"/><rect x="24" y="6" width="7" height="7" fill="var(--copper)"/></svg></span><span><b>Kaya<span class="cu">PC</span></b><small>کایا پی سی</small></span></div>`; }

function loginScreen(code = '') {
  const app = $('#app');
  const draw = () => {
    app.innerHTML = `<div class="auth"><div class="auth-art"><div>${brand()}<h1>${t('app_name')}</h1><p>${t('tagline')}</p><ul class="auth-feats"><li>⌁ POS · ${t('nav_inventory')} · ${t('nav_finance')}</li><li>⬡ 22 ${t('industries')}</li><li>⇄ IQD · USD · EUR · TRY</li><li>⟲ Offline-ready</li></ul></div><small>${esc(S.status?.brand?.phone || '')} · Kaya POS & ERP 21 · kayapc.org</small></div>
    <div class="auth-form">${langPicker()}<div class="card pad"><div class="seg" role="tablist"><button class="on" data-tab="pw">${t('login')}</button><button data-tab="code">${t('access_code')}</button></div>
      <form id="f-pw"><label class="fld"><span>${t('username')}</span><input name="u" autocomplete="username" required dir="ltr"></label><label class="fld"><span>${t('password')}</span><input name="p" type="password" autocomplete="current-password" required dir="ltr"></label><button class="btn primary block">${t('login')}</button></form>
      <form id="f-code" hidden><p class="muted">${t('have_code')}</p><label class="fld"><span>${t('access_code')}</span><input name="c" required dir="ltr" class="code-input" placeholder="XXXXX-XXXXX" value="${esc(code)}"></label><button class="btn primary block">${t('login')}</button></form>
      <p class="err" id="lerr"></p></div><p class="muted sm center">${t('powered')} · v${'21.1'}</p></div></div>`;
    bindLang(app, draw); eyeToggles(app);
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

function installScreen(st = {}) {
  const app = $('#app');
  const W = { step: 0, key: '', company: '', phone: '', city: '', address: '', base: 'IQD', logo: '', color: '#b87333', footer: 'سوپاس بۆ کڕینەکەت', inds: new Set(['retail']), name: '', username: '', password: '', password2: '', demo: true };
  const steps = [['🔑', 'wz_key'], ['🏢', 'wz_business'], ['🎨', 'wz_brand'], ['⬡', 'industries'], ['👤', 'wz_owner'], ['✓', 'wz_review']];
  const needKey = st.needs_key !== false;
  if (!needKey) W.step = 1;
  const field = (k, label, attrs = '') => `<label class="fld"><span>${label}</span><input data-w="${k}" value="${esc(W[k])}" ${attrs}></label>`;
  const body = () => {
    switch (W.step) {
      case 0: return `<p class="muted">${t('wz_key_d')}</p><label class="fld"><span>🔑 ${t('setup_key')}</span><input data-w="key" value="${esc(W.key)}" dir="ltr" class="code-input" placeholder="KAYA-XXXXXXXX-XXXXXXXX" autocomplete="off" autofocus></label>`;
      case 1: return `<div class="grid-form">${field('company', t('company_name'), 'required autofocus')}${field('phone', t('phone'), 'dir="ltr" inputmode="tel" placeholder="0750 000 0000"')}${field('city', t('city'), 'placeholder="هەولێر"')}${field('address', t('address'))}<label class="fld"><span>${t('base_currency')}</span><select data-w="base">${['IQD', 'USD', 'EUR', 'TRY'].map(c => `<option ${W.base === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>`;
      case 2: return `<div class="grid2"><div><label class="fld"><span>${t('logo')}</span><label class="logo-drop">${W.logo ? `<img src="${esc(W.logo)}" alt="">` : `<span>＋ ${t('upload')}</span>`}<input type="file" accept="image/*" id="w-logo" hidden></label></label>${W.logo ? `<button class="btn ghost sm" id="w-nologo">✕</button>` : ''}
        <label class="fld"><span>${t('brand_color')}</span><div class="swatches">${SWATCHES.map(c => `<button type="button" class="sw ${W.color === c ? 'on' : ''}" style="--c:${c}" data-c="${c}"></button>`).join('')}<input type="color" data-w="color" value="${W.color}"></div></label>
        ${field('footer', t('receipt_footer'))}</div><div><small class="muted">${t('preview')}</small><div class="wz-preview" id="wzp" style="--copper:${W.color}"><div class="wzp-top">${W.logo ? `<img src="${esc(W.logo)}">` : `<span class="wzp-k">K</span>`}<b>${esc(W.company || 'KayaPC')}</b></div><div class="wzp-btn">⌁ ${t('nav_pos')}</div><div class="wzp-kpi"><small>${t('today_sales')}</small><b>1,250,000 ${W.base}</b></div><div class="rcpt wzp-r"><div class="r-c">${W.logo ? `<img class="r-logo" src="${esc(W.logo)}">` : ''}<b>${esc(W.company || '')}</b><small dir="ltr">${esc(W.phone)}</small></div><div class="r-tot"><div class="r-g"><span>${t('total')}</span><b>25,000</b></div></div><div class="r-c"><small>${esc(W.footer)}</small></div></div></div></div></div>`;
      case 3: return `<p class="muted">${t('choose_industries')}</p><div class="ind-grid">${Object.entries(IND).map(([k, v]) => `<button type="button" class="ind-pick ${W.inds.has(k) ? 'on' : ''}" data-k="${k}"><span>${v.icon}</span>${esc(indName(k))}</button>`).join('')}</div><div class="row gap"><button type="button" class="btn ghost sm" id="w-all">✓ ${t('all')}</button><button type="button" class="btn ghost sm" id="w-none">✕</button></div>`;
      case 4: return `<div class="grid-form">${field('name', t('your_name'), 'required autofocus')}${field('username', t('username'), 'dir="ltr" autocomplete="username" required minlength="3"')}<label class="fld"><span>${t('password')} (8+)</span><input data-w="password" type="password" value="${esc(W.password)}" dir="ltr" autocomplete="new-password"></label><label class="fld"><span>${t('password')} ✓</span><input data-w="password2" type="password" value="${esc(W.password2)}" dir="ltr" autocomplete="new-password"></label></div><div class="pw-meter"><i style="width:${Math.min(100, W.password.length * 8)}%;background:${W.password.length >= 12 ? 'var(--good)' : W.password.length >= 8 ? 'var(--warn)' : 'var(--bad)'}"></i></div>
        <label class="fld check"><input type="checkbox" data-w="demo" ${W.demo ? 'checked' : ''}><span>${t('with_demo')}</span></label>`;
      case 5: return `<div class="wz-sum">${W.logo ? `<img src="${esc(W.logo)}">` : ''}<dl><dt>${t('company_name')}</dt><dd>${esc(W.company)}</dd><dt>${t('phone')}</dt><dd dir="ltr">${esc(W.phone || '—')}</dd><dt>${t('base_currency')}</dt><dd>${W.base}</dd><dt>${t('industries')}</dt><dd>${[...W.inds].map(k => IND[k].icon + ' ' + esc(indName(k))).join(' · ')}</dd><dt>${t('username')}</dt><dd dir="ltr">${esc(W.username)}</dd><dt>${t('with_demo')}</dt><dd>${W.demo ? '✓' : '✕'}</dd></dl></div>`;
    }
  };
  const valid = () => {
    if (W.step === 0 && !/^KAYA-/i.test(W.key.trim())) return t('err_setup_key_invalid');
    if (W.step === 1 && !W.company.trim()) return t('company_name') + ' *';
    if (W.step === 3 && !W.inds.size) return t('choose_industries');
    if (W.step === 4) { if (!W.name.trim() || W.username.trim().length < 3) return t('username') + ' *'; if (W.password.length < 8) return t('password') + ' (8+)'; if (W.password !== W.password2) return t('wz_pw_match'); }
    return '';
  };
  const refreshPreview = () => { const old = $('#wzp', app); if (!old) return; const tmp = document.createElement('div'); tmp.innerHTML = body(); const nw = tmp.querySelector('#wzp'); if (nw) old.replaceWith(nw); $$('.sw', app).forEach(b => b.classList.toggle('on', b.dataset.c === W.color)); const ci = $('[data-w=color]', app); if (ci && ci.value !== W.color) ci.value = W.color; };
  const draw = () => {
    app.innerHTML = `<div class="install">${langPicker()}<div class="card pad wz"><div class="row between wrap gap">${brand()}<span class="chip info">v${esc(st.version || '')}</span></div><h2>${t('install_t')}</h2><p class="muted">${t('install_d')}</p>
      <ol class="wz-steps">${steps.map(([i, k], n) => `<li class="${n === W.step ? 'on' : n < W.step ? 'done' : ''}"><span>${n < W.step ? '✓' : i}</span><small>${t(k)}</small></li>`).join('')}</ol>
      <form id="wz" autocomplete="off"><div class="wz-body">${body()}</div><p class="err" id="werr"></p>
      <div class="row between"><button type="button" class="btn ghost" id="wb" ${W.step === (needKey ? 0 : 1) ? 'disabled' : ''}>‹ ${t('back')}</button><button class="btn primary lg" id="wn">${W.step === 5 ? '🚀 ' + t('start') : t('next') + ' ›'}</button></div></form></div></div>`;
    bindLang(app, draw); eyeToggles(app);
    $$('[data-w]', app).forEach(i => i.addEventListener(i.type === 'checkbox' ? 'change' : 'input', () => {
      W[i.dataset.w] = i.type === 'checkbox' ? i.checked : i.value;
      // update only the parts that depend on this value — never re-render the form while typing (keeps focus & cursor)
      if (i.dataset.w === 'password') { const bar = $('.pw-meter i', app); if (bar) { bar.style.width = Math.min(100, W.password.length * 8) + '%'; bar.style.background = W.password.length >= 12 ? 'var(--good)' : W.password.length >= 8 ? 'var(--warn)' : 'var(--bad)'; } }
      if (W.step === 2) refreshPreview();
      $('#werr').textContent = '';
    }));
    $$('.sw', app).forEach(b => b.onclick = () => { W.color = b.dataset.c; refreshPreview(); });
    $$('.ind-pick', app).forEach(b => b.onclick = () => { W.inds.has(b.dataset.k) ? W.inds.delete(b.dataset.k) : W.inds.add(b.dataset.k); b.classList.toggle('on'); });
    $('#w-all') && ($('#w-all').onclick = () => { Object.keys(IND).forEach(k => W.inds.add(k)); draw(); }); $('#w-none') && ($('#w-none').onclick = () => { W.inds.clear(); draw(); });
    $('#w-logo') && ($('#w-logo').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { W.logo = await readImage(f, 360); draw(); } catch { toast(t('error'), 'bad'); } });
    $('#w-nologo') && ($('#w-nologo').onclick = () => { W.logo = ''; draw(); });
    $('#wb').onclick = () => { W.step--; draw(); };
    $('#wz').onsubmit = async e => {
      e.preventDefault(); const er = valid(); if (er) { $('#werr').textContent = er; return; }
      if (W.step < 5) { W.step++; draw(); return; }
      const btn = $('#wn'); btn.disabled = true; btn.textContent = t('loading');
      try {
        const r = await api('install', { setup_key: W.key.trim(), company: W.company.trim(), phone: W.phone, city: W.city, address: W.address, base_currency: W.base, logo: W.logo, brand_color: W.color, receipt_footer: W.footer, receipt_header: '', name: W.name.trim(), username: W.username.trim(), password: W.password, demo: W.demo, industries: [...W.inds], lang: S.lang });
        S.token = r.token; localStorage.setItem('kaya_token', r.token); localStorage.removeItem('kaya_gs_hide'); location.hash = '#/dash'; start();
      } catch (er2) { if (er2.code === 'setup_key_invalid') W.step = 0; draw(); $('#werr').textContent = errText(er2); }
    };
    if (lastStep !== W.step) { lastStep = W.step; setTimeout(() => $('[autofocus]', app)?.focus(), 30); }
  };
  let lastStep = -1;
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
      <span id="net" class="net"></span><button class="icon-btn bell" id="bell" title="${t('notifications')}">🔔</button>
      <select id="lang-sw" class="mini">${LANGS.map(l => `<option value="${l.code}" ${S.lang === l.code ? 'selected' : ''}>${l.name}</option>`).join('')}</select>
      <button class="icon-btn" id="theme" title="${t('theme')}">${S.theme === 'dark' ? '☀' : '☾'}</button>
      <button class="user-btn" id="userbtn"><span class="avatar">${esc(Array.from(b.user.name || '?')[0])}</span><span class="hide-s">${esc(b.user.name)}</span></button>
    </header>${b.pass ? `<div class="pass-banner" id="passbar">🎟 ${t('pass_banner')} <b id="pass-left">—</b> · <a href="https://wa.me/9647701232180" target="_blank" rel="noopener">KayaPC</a></div>` : ''}
    <main id="view" class="view"></main>
    <nav class="bottom-nav only-m">${[['dash', '◈', 'nav_dashboard'], ['pos', '⌁', 'nav_pos'], ['docs/sales', '↗', 'nav_sales'], ['products', '▦', 'products'], ['more', '☰', 'more']].map(([to, i, k]) => `<a href="#/${to}" data-to="${to}"><span>${i}</span><small>${t(k)}</small></a>`).join('')}</nav></div></div>`;
  drawNav();
  $('#menu').onclick = () => $('#side').classList.add('open'); $('#side-x').onclick = () => $('#side').classList.remove('open');
  $('#lang-sw').onchange = e => { setLang(e.target.value); shell(); route(); };
  $('#theme').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); applyBrand(S.boot.settings.brand_color); $('#theme').textContent = S.theme === 'dark' ? '☀' : '☾'; };
  $('#co-sw') && ($('#co-sw').onchange = async e => { await api('switch_company', { company: e.target.value }); S.cache = {}; location.hash = '#/dash'; start(); });
  $('#userbtn').onclick = userMenu; $('#cmd').onclick = palette;
  document.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); } };
  renderNet(); bell();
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
  view.onclick = view.oninput = view.onchange = view.onkeydown = null; // handlers from the previous page must not leak
  view.innerHTML = `<div class="loading">${t('loading')}</div>`;
  if (!fn) { view.innerHTML = `<div class="card pad">404 — ${esc(path)}</div>`; return; }
  try { await fn(view, args, params); } catch (e) { console.error(e); view.innerHTML = `<div class="card pad err-box"><b>${t('error')}</b><p>${esc(errText(e))}</p></div>`; }
  view.scrollTop = 0; window.scrollTo(0, 0);
}
export { route };
