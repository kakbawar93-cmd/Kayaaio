// Kaya 21 — app shell, auth screens, router, navigation, command palette, offline sync
import { eyeToggles, THEMES, setIdent, applyAppearance } from './core.js';
import { ic } from './icons.js';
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
  { g: 'grp_ops', k: 'nav_dashboard', i: 'layout-dashboard', to: 'dash', p: ['dashboard.view'] },
  { k: 'nav_pos', i: 'scan-barcode', to: 'pos', p: ['pos.sell'], hot: true },
  { k: 'calendar', i: 'calendar-days', to: 'calendar', p: ['dashboard.view', 'sales.view', 'industry.use'] },
  { g: 'grp_sales', k: 'nav_sales', i: 'trending-up', p: ['sales.view', 'pos.sell'], kids: [['invoices', 'docs/sales'], ['quotes', 'docs/quotes'], ['orders', 'docs/orders'], ['returns', 'docs/returns'], ['installments', 'e/installment'], ['giftcards', 'giftcards'], ['promotions', 'e/promotion'], ['shifts', 'shifts']] },
  { k: 'nav_crm', i: 'users', p: ['customers.view'], kids: [['customers', 'parties/customer'], ['leads', 'kanban/lead'], ['tickets', 'e/ticket'], ['campaigns', 'campaigns']] },
  { g: 'grp_stock', k: 'nav_purchases', i: 'truck', p: ['purchases.view', 'suppliers.view'], kids: [['purchase_invoices', 'docs/purchases'], ['pos_orders', 'docs/po'], ['suppliers', 'parties/supplier']] },
  { k: 'nav_inventory', i: 'package', p: ['inventory.view'], kids: [['products', 'products'], ['categories', 'e/category'], ['stock', 'stock'], ['batches', 'batches'], ['transfers', 'docs/transfers'], ['adjustments', 'count'], ['serial_lookup', 'serial'], ['labels', 'labels']] },
  { g: 'grp_finance', k: 'nav_finance', i: 'wallet', p: ['cash.view', 'accounting.view'], kids: [['debts', 'debts'], ['cash', 'cash'], ['fx', 'fx'], ['expenses', 'docs/money'], ['assets_t', 'assets'], ['coa', 'coa'], ['journal', 'journal'], ['ledger', 'ledger'], ['trial_balance', 'rep/trial_balance'], ['pl', 'rep/pl'], ['balance_sheet', 'rep/balance_sheet'], ['aging', 'aging'], ['integrity', 'integrity']] },
  { g: 'grp_business', k: 'nav_industries', i: 'store', p: ['industry.use'], kids: (S.boot?.settings?.industries || []).filter(k => IND[k]).map(k => [indName(k), 'ind/' + k, IND[k].icon]).concat([['jobs', 'jobs'], ['kds', 'kds']]) },
  { k: 'nav_hr', i: 'id-card', p: ['hr.view'], kids: [['employees', 'e/employee'], ['attendance', 'attendance'], ['leave', 'e/leave'], ['payroll', 'payroll']] },
  { g: 'grp_manage', k: 'nav_reports', i: 'chart-column', p: ['reports.view'], kids: [['debts', 'debts'], ['sales_analytics', 'rep/sales'], ['stock', 'stock'], ['aging', 'aging'], ['pl', 'rep/pl'], ['shifts', 'shifts']] },
  { k: 'nav_admin', i: 'settings', p: ['admin.users', 'admin.settings', 'admin.passes', 'admin.audit', 'admin.backup'], kids: [['passes', 'admin/passes', null, 'admin.passes'], ['users', 'admin/users', null, 'admin.users'], ['roles', 'admin/roles', null, 'admin.roles'], ['sessions', 'admin/sessions', null, 'admin.users'], ['audit', 'admin/audit', null, 'admin.audit'], ['settings', 'admin/settings', null, 'admin.settings'], ['companies', 'admin/companies', null, 'admin.settings'], ['backup', 'admin/backup', null, 'admin.backup']] },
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
    if (sessionStorage.getItem('kaya_pass_ended') === '1' && !pm) return passEnded();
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
function brand() { const L = S.boot?.settings?.logo || S.status?.brand?.logo; const N = S.boot?.settings?.company_display || S.status?.brand?.name; return `<div class="brand-lockup fam"><span class="logo">${L ? `<img src="${esc(L)}" alt="">` : 'K'}</span><span><b>${esc(N || 'KayaPC')}</b><small>Kaya POS & ERP 21</small></span></div>`; }

function loginScreen(code = '') {
  const app = $('#app');
  const draw = () => {
    const B = S.status?.brand || {};
    app.innerHTML = `<div class="auth"><div class="auth-art"><div>${brand()}<h1>${t('login_h1')}<br><em>${t('login_h2')}</em></h1><p>${t('login_p')}</p>
      <ul class="auth-feats"><li>${ic('scan-barcode')} ${t('login_f1')}</li><li>${ic('store')} ${t('login_f2')}</li><li>${ic('arrow-left-right')} ${t('login_f3')}</li><li>${ic('cloud-off')} ${t('login_f4')}</li></ul></div><small>${esc(B.phone || '')}${B.phone ? ' · ' : ''}Kaya POS & ERP 21 · kayapc.org</small></div>
    <div class="auth-form">${langPicker()}<div class="card"><div><h2>${t('welcome')}</h2><p class="muted" style="margin:.2rem 0 0">${t('login_hint')}</p></div>
      <div class="seg" role="tablist"><button class="on" data-tab="pw">${ic('user')} ${t('login')}</button><button data-tab="code">${ic('ticket')} ${t('access_code')}</button></div>
      <form id="f-pw"><label class="fld"><span>${t('username')}</span><span class="fld-ic">${ic('user')}<input name="u" autocomplete="username" required dir="ltr" value="${esc(localStorage.getItem('kaya_last_user') || '')}"></span></label><label class="fld"><span>${t('password')}</span><span class="fld-ic">${ic('lock')}<input name="p" type="password" autocomplete="current-password" required dir="ltr"></span></label><small class="warn-t" id="caps" hidden>⇪ Caps Lock</small><label class="fld check"><input type="checkbox" name="rem" ${localStorage.getItem('kaya_last_user') ? 'checked' : ''}><span>${t('remember_user')}</span></label><button class="btn primary block lg">${ic('key-round')} ${t('login')}</button></form>
      <form id="f-code" hidden><p class="muted">${t('have_code')}</p><label class="fld"><span>${t('access_code')}</span><input name="c" required dir="ltr" class="code-input" placeholder="XXXXX-XXXXX" value="${esc(code)}"></label><button class="btn primary block lg">${ic('ticket')} ${t('login')}</button></form>
      <p class="err" id="lerr"></p><div class="auth-chips"><span>${ic('shield-check')} ${t('secure_conn')}</span><span>${ic(navigator.onLine ? 'wifi' : 'wifi-off')} ${navigator.onLine ? 'Online' : 'Offline'}</span></div></div><p class="muted sm center">${t('powered')} · v${esc(S.status?.version || '')}</p></div></div>`;
    bindLang(app, draw); eyeToggles(app);
    const tab = k => { $$('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === k)); $('#f-pw').hidden = k !== 'pw'; $('#f-code').hidden = k !== 'code'; };
    $$('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
    if (code) tab('code');
    $('#f-pw [name=p]').addEventListener('keyup', e => { $('#caps').hidden = !(e.getModifierState && e.getModifierState('CapsLock')); });
    $('#f-pw').onsubmit = async e => { e.preventDefault(); const f = e.target; f.rem.checked ? localStorage.setItem('kaya_last_user', f.u.value) : localStorage.removeItem('kaya_last_user'); try { const r = await api('login', { username: f.u.value, password: f.p.value }); done(r); } catch (er) { $('#lerr').textContent = errText(er); } };
    $('#f-code').onsubmit = async e => { e.preventDefault(); try { const r = await api('pass_login', { code: e.target.c.value }); done(r); } catch (er) { $('#lerr').textContent = errText(er); } };
  };
  const done = r => { S.token = r.token; localStorage.setItem('kaya_token', r.token); sessionStorage.removeItem('kaya_pass_ended'); if (!location.hash || location.hash.startsWith('#/pass')) location.hash = '#/dash'; start(); };
  draw();
}

function passEnded() {
  sessionStorage.setItem('kaya_pass_ended', '1');
  $('#app').innerHTML = `<div class="center-screen"><div class="card pad ended">${brand()}<h2>⏱ ${t('pass_ended_t')}</h2><p>${t('pass_ended_d')}</p><div class="row gap center"><a class="btn primary" href="https://wa.me/9647701232180" target="_blank" rel="noopener">WhatsApp 0770 123 2180</a><a class="btn ghost" href="https://www.kayapc.org" target="_blank" rel="noopener">kayapc.org</a></div><button class="btn ghost sm" onclick="sessionStorage.removeItem('kaya_pass_ended');location.hash='';location.reload()">${t('login')}</button></div></div>`;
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
        S.token = r.token; localStorage.setItem('kaya_token', r.token); sessionStorage.removeItem('kaya_pass_ended'); localStorage.removeItem('kaya_gs_hide'); location.hash = '#/dash'; start();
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
  const L = b.settings.logo; const shop = b.settings.company_display || co?.name || 'Kaya';
  const role = b.user.is_pass ? '🎟 ' + t('passes') : (b.perms.includes('*') ? t('owner') : t('user'));
  $('#app').innerHTML = `<div class="shell">
    <aside class="side" id="side">
      <div class="side-brand"><span class="logo">${L ? `<img src="${esc(L)}" alt="">` : 'K'}</span><span class="grow" style="min-width:0"><b>${esc(shop)}</b><small>Kaya POS & ERP 21 · ${t('tagline_short')}</small></span><button class="icon-btn only-m" id="side-x" style="color:inherit">${ic('x')}</button></div>
      <div class="acct"><span class="av">${esc(Array.from(b.user.name || '?')[0])}</span><span style="min-width:0"><b>${esc(b.user.name)}</b><small>${esc(role)}</small></span><span class="dot ${S.online ? '' : 'off'}" id="acct-dot"></span></div>
      ${b.companies.length > 1 && !b.pass ? `<select id="co-sw" class="co-sw">${b.companies.map(c => `<option value="${c.id}" ${c.id === b.company ? 'selected' : ''}>${esc(c.name)}${c.is_demo ? ' · DEMO' : ''}</option>`).join('')}</select>` : ''}
      <nav id="nav"></nav>
      <div class="side-foot">
        ${can('admin.settings') ? `<a href="#/admin/settings"><span class="ni">${ic('settings')}</span>${t('settings')}</a>` : ''}
        <button id="appear"><span class="ni">${ic('palette')}</span>${t('appearance')} · ${esc(LANGS.find(l => l.code === S.lang)?.name || '')}</button>
        <button id="out" class="out"><span class="ni">${ic('log-out')}</span>${t('logout')}</button>
        <small>${t('version')} ${esc(b.version)} · KayaPC</small>
      </div></aside>
    <div class="main"><header class="top">
      <button class="icon-btn only-m" id="menu">${ic('menu')}</button>
      <span class="top-title" id="top-title"></span>
      <button class="cmd" id="cmd">${ic('search')} <span>${t('command')}</span></button><div class="grow hide-s"></div>
      <span id="net" class="net"></span>
      <button class="icon-btn bell" id="bell" title="${t('notifications')}">${ic('bell')}</button>
      <button class="icon-btn" id="theme" title="${t('theme')}">${ic(S.theme === 'dark' ? 'sun' : 'moon')}</button>
      <select id="lang-sw" class="mini hide-s">${LANGS.map(l => `<option value="${l.code}" ${S.lang === l.code ? 'selected' : ''}>${l.name}</option>`).join('')}</select>
      <button class="user-btn hide-s" id="userbtn"><span class="avatar">${esc(Array.from(b.user.name || '?')[0])}</span><span>${esc(b.user.name)}</span></button>
    </header>${b.pass ? `<div class="pass-banner" id="passbar">🎟 ${t('pass_banner')} <b id="pass-left">—</b> · <a href="https://wa.me/9647701232180" target="_blank" rel="noopener">KayaPC</a></div>` : ''}
    <main id="view" class="view"></main>
    <nav class="bottom-nav only-m">${[['dash', 'layout-dashboard', 'nav_dashboard'], ['docs/sales', 'trending-up', 'nav_sales'], ['pos', 'scan-barcode', 'nav_pos'], ['products', 'package', 'products'], ['more', 'menu', 'more']].filter(([to]) => to !== 'pos' || can('pos.sell')).map(([to, i, k]) => `<a href="#/${to}" data-to="${to}" class="${to === 'pos' ? 'pos-tab' : ''}"><span>${ic(i)}</span><small>${t(k)}</small></a>`).join('')}</nav></div></div>`;
  drawNav();
  const close = () => { $('#side').classList.remove('open'); $('.side-backdrop')?.remove(); };
  $('#menu').onclick = () => { $('#side').classList.add('open'); const bd = document.createElement('div'); bd.className = 'side-backdrop'; bd.onclick = close; document.body.appendChild(bd); };
  $('#side-x').onclick = close; window.__closeSide = close;
  $('#lang-sw').onchange = e => { setLang(e.target.value); shell(); route(); };
  $('#theme').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); applyBrand(S.boot.settings.brand_color); $('#theme').innerHTML = ic(S.theme === 'dark' ? 'sun' : 'moon'); };
  $('#co-sw') && ($('#co-sw').onchange = async e => { await api('switch_company', { company: e.target.value }); S.cache = {}; location.hash = '#/dash'; start(); });
  $('#userbtn').onclick = userMenu; $('#cmd').onclick = palette; $('#appear').onclick = () => { close(); appearance(); };
  $('#out').onclick = async () => { try { await api('logout'); } catch {} S.token = ''; localStorage.removeItem('kaya_token'); location.hash = ''; start(); };
  document.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); } };
  renderNet(); bell();
  if (b.pass) passTimer(); else idleLock();
}
function appearance() {
  const li = LANGS.findIndex(l => l.code === S.lang);
  const m = modal(t('appearance'), `<div class="stack">
    <div class="mode-pick">${['light', 'dark'].map(x => `<button data-mode="${x}" class="${S.theme === x ? 'on' : ''}">${ic(x === 'light' ? 'sun' : 'moon')}${t(x === 'light' ? 'mode_light' : 'mode_dark')}</button>`).join('')}</div>
    <div class="themes">${THEMES.map(th => `<button class="theme-pick ${S.ident === th.id && localStorage.getItem('kaya_ident') ? 'on' : ''}" data-id="${th.id}"><span class="sw4">${th.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span><span>${esc(th.n[li] || th.n[3])}${S.ident === th.id ? ic('check') : ''}</span></button>`).join('')}</div>
    ${S.boot.settings.brand_color ? `<button class="btn ghost sm" id="brandc">${ic('palette')} ${t('use_brand')}</button>` : ''}
    <div class="lang-grid">${LANGS.map(l => `<button data-lang="${l.code}" class="${S.lang === l.code ? 'on' : ''}">${l.name}</button>`).join('')}</div></div>`, { wide: true });
  m.$$('[data-mode]').forEach(x => x.onclick = () => { setTheme(x.dataset.mode); applyBrand(S.boot.settings.brand_color); m.close(); shell(); route(); appearance(); });
  m.$$('.theme-pick').forEach(x => x.onclick = () => { setIdent(x.dataset.id); applyBrand(S.boot.settings.brand_color); m.close(); appearance(); });
  m.$('#brandc') && (m.$('#brandc').onclick = () => { localStorage.removeItem('kaya_ident'); S.ident = 'kaya'; applyAppearance(); applyBrand(S.boot.settings.brand_color); m.close(); });
  m.$$('[data-lang]').forEach(x => x.onclick = () => { setLang(x.dataset.lang); m.close(); shell(); route(); });
}
function drawNav() {
  const cur = location.hash.slice(2).split('?')[0];
  $('#nav').innerHTML = NAV().filter(n => canAny(...n.p)).map(n => {
    const head = n.g ? `<div class="nav-grp-l">${t(n.g)}</div>` : '';
    if (!n.kids) return head + `<a class="nav-i ${cur.startsWith(n.to) ? 'on' : ''} ${n.hot ? 'hot' : ''}" href="#/${n.to}"><span class="ni">${ic(n.i)}</span>${t(n.k)}</a>`;
    const kids = n.kids.filter(k => !k[3] || can(k[3]));
    if (!kids.length) return head;
    const open = kids.some(k => cur === k[1] || cur.startsWith(k[1] + '/'));
    return head + `<details class="nav-g" ${open ? 'open' : ''}><summary><span class="ni">${ic(n.i)}</span>${t(n.k)}</summary>${kids.map(([k, to, icn]) => `<a class="nav-s ${cur === to ? 'on' : ''}" href="#/${to}">${icn ? icn + ' ' : ''}${esc(t(k))}</a>`).join('')}</details>`;
  }).join('');
  $$('#nav a').forEach(a => a.addEventListener('click', () => window.__closeSide && window.__closeSide()));
}
function renderNet() { const d = $('#acct-dot'); d && d.classList.toggle('off', !S.online); const n = $('#net'); if (!n) return; const q = pos.queueSize(); n.className = 'net ' + (S.online ? (q ? 'warn' : 'good') : 'bad'); n.textContent = S.online ? (q ? '⟳ ' + q : '●') : '⚠ offline' + (q ? ' · ' + q : ''); n.title = q ? t('offline_q') : ''; }
window.addEventListener('kaya:queue', renderNet);

// ---------- idle auto-lock (cashier walks away → screen locks, data stays) ----------
let idleT = 0, idleBound = false;
function idleLock() {
  const mins = +S.boot.settings.idle_lock_minutes || 0; clearTimeout(idleT);
  if (sessionStorage.getItem('kaya_locked') === '1') return lockScreen();
  if (!mins) return;
  const arm = () => { clearTimeout(idleT); if (!document.getElementById('lock')) idleT = setTimeout(lockScreen, mins * 60000); };
  if (!idleBound) { idleBound = true; ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => addEventListener(ev, () => { if (+S.boot?.settings?.idle_lock_minutes) arm(); }, { passive: true })); }
  arm();
}
function lockScreen() {
  if (document.getElementById('lock')) return;
  sessionStorage.setItem('kaya_locked', '1');
  const el = document.createElement('div'); el.id = 'lock'; el.className = 'lock-screen';
  el.innerHTML = `<form class="card pad lock-card">${brand()}<span class="lock-av">${esc((S.boot.user.name || '?').slice(0, 1))}</span><h2>${esc(S.boot.user.name)}</h2><p class="muted">🔒 ${t('locked_d')}</p><input type="password" id="lk-pw" dir="ltr" autocomplete="current-password" placeholder="••••••••" autofocus><button class="btn primary block">${t('unlock')}</button><button type="button" class="btn ghost sm" id="lk-out">${t('logout')}</button></form>`;
  document.body.appendChild(el); setTimeout(() => el.querySelector('#lk-pw').focus(), 50);
  el.querySelector('form').onsubmit = async e => { e.preventDefault(); try { await api('verify_password', { password: el.querySelector('#lk-pw').value }); sessionStorage.removeItem('kaya_locked'); el.remove(); idleLock(); } catch (er) { el.querySelector('#lk-pw').value = ''; el.querySelector('.lock-card').classList.add('shake'); setTimeout(() => el.querySelector('.lock-card')?.classList.remove('shake'), 500); toast(errText ? errText(er) : t('error'), 'bad'); } };
  el.querySelector('#lk-out').onclick = async () => { try { await api('logout'); } catch {} sessionStorage.removeItem('kaya_locked'); S.token = ''; localStorage.removeItem('kaya_token'); el.remove(); location.hash = ''; start(); };
}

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
    ${!b.pass ? `<button class="btn ghost" id="um-lock">${ic('lock')} ${t('lock_now')}</button>` : ''}
    <button class="btn danger" id="um-out">${t('logout')}</button></div>`);
  m.$('#um-lang').onchange = e => { setLang(e.target.value); m.close(); shell(); route(); };
  m.$('#um-dig').onchange = e => { S.digits = e.target.value; localStorage.setItem('kaya_digits', S.digits); m.close(); route(); };
  m.$('#um-lock') && (m.$('#um-lock').onclick = () => { m.close(); lockScreen(); });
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
  if (path === 'more') { $('#menu')?.click(); history.replaceState(null, '', location.pathname + '#/dash'); return; }
  const view = $('#view'); if (!view) return;
  document.body.classList.toggle('pos-mode', parts[0] === 'pos');
  $$('.bottom-nav a').forEach(a => a.classList.toggle('on', path.startsWith(a.dataset.to)));
  drawNav();
  view.onclick = view.oninput = view.onchange = view.onkeydown = null; // handlers from the previous page must not leak
  view.innerHTML = `<div class="loading">${t('loading')}</div>`;
  if (!fn) { view.innerHTML = `<div class="card pad">404 — ${esc(path)}</div>`; return; }
  try { await fn(view, args, params); } catch (e) { console.error(e); view.innerHTML = `<div class="card pad err-box"><b>${t('error')}</b><p>${esc(errText(e))}</p></div>`; }
  view.scrollTop = 0; window.scrollTo(0, 0);
  const h1 = $('#view h1'); const tt = $('#top-title'); if (tt) tt.textContent = h1 ? h1.textContent.trim() : '';
}
export { route };
