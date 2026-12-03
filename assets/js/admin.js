// Kaya 21 — administration: one-time access passes, users, roles, sessions, audit, settings, companies, backup
import { S, t, api, $, $$, esc, money, num, can, modal, toast, fail, table, confirmDlg, dl, LANGS, today } from './core.js';
import { IND, indName } from './industry.js';
import { SWATCHES, readImage, applyBrand } from './extras.js';
import { ic } from './icons.js';

export const routes = { admin: adminView };

async function adminView(host, [page = 'passes']) {
  const fn = { passes, users, roles, sessions, audit, settings, companies, backup }[page];
  if (!fn) throw new Error('404');
  await fn(host);
}

// ---------- demo access: one-click login generator ----------
const durLabel = m => m >= 1440 ? `${num(m / 1440, m % 1440 ? 1 : 0)} ${t('days')}` : m >= 60 ? `${num(m / 60, m % 60 ? 1 : 0)} ${t('hours')}` : `${m} ${t('minutes')}`;
function credText(c) {
  const url = `${location.origin}${location.pathname}`;
  return `${S.boot.settings.company_display || 'Kaya POS & ERP 21'} — ${t('demo_access')}\n🌐 ${url}\n👤 ${t('username')}: ${c.username}\n🔑 ${t('password')}: ${c.password}\n🎟 ${t('access_code')}: ${c.code}\n⏱ ${durLabel(c.minutes)}`;
}
function credCard(c) {
  const url = `${location.origin}${location.pathname}#/pass/${c.code}`;
  return `<div class="cred"><div class="cred-h"><b>${esc(c.label || t('demo_access'))}</b><span class="chip info">⏱ ${durLabel(c.minutes)}</span></div>
    <div class="cred-g"><div><small>${t('username')}</small><code dir="ltr">${esc(c.username)}</code></div><div><small>${t('password')}</small><code dir="ltr">${esc(c.password)}</code></div><div><small>${t('access_code')}</small><code dir="ltr">${esc(c.code)}</code></div></div>
    <div class="row gap wrap"><button class="btn ghost sm" data-copy="${esc(credText(c))}">${ic('files')} ${t('copy')}</button><a class="btn primary sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(credText(c) + '\n' + url)}">${ic('message-circle')} WhatsApp</a><a class="btn ghost sm" target="_blank" rel="noopener" href="${esc(url)}">${ic('arrow-up-right')} ${t('open')}</a></div></div>`;
}
async function passes(host) {
  const [{ passes: rows, server_time }, rolesR] = await Promise.all([api('passes'), api('roles')]);
  const skew = Date.now() - Date.parse(server_time.replace(' ', 'T') + 'Z');
  const demo = S.boot.companies.find(c => +c.is_demo);
  const presets = (S.boot.settings.demo_presets || [180, 1440, 4320]).map(Number);
  host.innerHTML = `<div class="page-head"><div><h1>${ic('ticket')} ${t('demo_access')}</h1><p class="muted">${t('passes_d')}</p></div><button class="btn danger" id="endall">${ic('x')} ${t('end_all')}</button></div>
  <div class="grid2"><div class="card pad"><h3>${ic('zap')} ${t('quick_demo')}</h3><p class="muted sm">${t('quick_demo_d')}</p>
    <div class="preset-grid">${[...new Set([60, ...presets, 10080])].map(m => `<button class="preset" data-m="${m}"><b>${durLabel(m)}</b><small>${t('one_click')}</small></button>`).join('')}</div>
    <details class="adv"><summary>${ic('settings')} ${t('advanced')}</summary><div class="grid-form">
      <label class="fld" style="grid-column:1/-1"><span>${t('label')}</span><input id="pl" placeholder="مارکێتی نەورۆز — Ahmad"></label>
      <label class="fld"><span>${t('custom')} (${t('minutes')})</span><input id="pm" type="number" min="5" placeholder="90"></label>
      <label class="fld"><span>${t('how_many')}</span><input id="pn" type="number" min="1" max="25" value="1"></label>
      <label class="fld"><span>${t('role')}</span><select id="pr">${rolesR.roles.filter(r => r.id !== 'owner').map(r => `<option value="${r.id}" ${r.id === 'demo' ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>${t('company')}</span><select id="pc">${S.boot.companies.map(c => `<option value="${c.id}" ${demo ? (c.id === demo.id ? 'selected' : '') : (c.id === S.boot.company ? 'selected' : '')}>${esc(c.name)}${+c.is_demo ? ' · DEMO' : ''}</option>`).join('')}</select></label>
      <label class="fld"><span>${t('devices')}</span><input id="pu" type="number" min="1" max="10" value="2"></label>
      <label class="fld check"><input type="checkbox" id="ps" checked><span>${t('start_on_use')}</span></label>
      <label class="fld" style="grid-column:1/-1"><span>${t('note')}</span><input id="pnote" placeholder="${t('phone')} / Facebook / …"></label></div>
      <button class="btn primary" id="mk">${ic('plus')} ${t('create_pass')}</button></details>
    <p class="muted sm">💡 ${t('sandbox_hint')} ${S.boot.perms.includes('*') ? `<a class="link" href="#/admin/companies">⟲ ${t('demo_reset')}</a>` : ''}</p></div>
    <div><div id="made"></div><div class="card pad"><h3>${ic('users')} ${t('st_active')} <span class="chip good" id="live-n">0</span></h3><div id="live" class="stack"></div></div></div></div><div id="tb"></div>`;
  const create = async (minutes) => {
    const body = { minutes, label: $('#pl').value, role_id: $('#pr').value, company_id: $('#pc').value, max_uses: +$('#pu').value || 2, start_on_use: $('#ps').checked, count: +$('#pn').value || 1, note: $('#pnote').value };
    try {
      const r = await api('pass_create', body); const list = r.bulk || [r];
      $('#made').innerHTML = `<div class="card pad made"><div class="card-h"><h3>${ic('circle-check')} ${t('created')} (${list.length})</h3>${list.length > 1 ? `<button class="btn ghost sm" id="copyall">${ic('files')} ${t('copy')} ${t('all')}</button>` : ''}</div><div class="stack">${list.map(credCard).join('')}</div><p class="muted sm">⚠ ${t('pw_once')}</p></div>`;
      $('#copyall') && ($('#copyall').onclick = () => { navigator.clipboard?.writeText(list.map(credText).join('\n\n')); toast(t('copied'), 'good'); });
      $('#made').scrollIntoView({ behavior: 'smooth', block: 'start' }); refresh();
    } catch (e) { fail(e); }
  };
  $$('.preset').forEach(b => b.onclick = () => create(+b.dataset.m));
  $('#mk').onclick = () => create(+$('#pm').value || 180);
  const refresh = async () => { const r = await api('passes'); drawList(r.passes); };
  const left = p => { if (!p.expires_at) return durLabel(p.minutes); const ms = Date.parse(p.expires_at.replace(' ', 'T') + 'Z') + skew - Date.now(); if (ms <= 0) return '0'; const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}:${String(m).padStart(2, '0')}`; };
  const drawList = rs => {
    const live = rs.filter(p => p.state === 'active');
    $('#live-n').textContent = live.length;
    $('#live').innerHTML = live.length ? live.map(p => `<div class="live-row"><span class="tile good">${ic('user')}</span><div class="grow" style="min-width:0"><b>${esc(p.label || p.username || p.code)}</b><small class="muted" dir="ltr">${esc(p.username || '')} · ${esc(p.code)} · 👤 ${p.active_sessions}</small></div><span class="chip good">⏱ ${left(p)}</span><button class="icon-btn sm" title="+1h" data-ext="${p.id}" data-min="60">${ic('plus')}</button><button class="icon-btn sm danger-t" title="${t('end_now')}" data-end="${p.id}">${ic('x')}</button></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
    table($('#tb'), { title: t('demo_access'), rows: rs, csvName: 'demo-access',
      cols: [{ k: 'label', fmt: (v, p) => `<b>${esc(v || '—')}</b>${p.note ? `<br><small class="muted">${esc(p.note)}</small>` : ''}` }, { k: 'username', fmt: v => `<code dir="ltr">${esc(v || '')}</code>` }, { k: 'code', fmt: v => `<span dir="ltr" class="muted">${esc(v)}</span>` }, { k: 'role_name', label: t('role') }, { k: 'minutes', label: t('duration'), fmt: v => durLabel(v) },
        { k: 'state', fmt: v => `<span class="chip ${{ active: 'good', unused: 'info', expired: 'muted', revoked: 'bad' }[v]}">${t('st_' + v)}</span>` }, { k: 'expires_at', label: t('ends'), fmt: (v, p) => v ? esc(new Date(Date.parse(v.replace(' ', 'T') + 'Z')).toLocaleString()) + (p.state === 'active' ? ` <small class="muted">(${left(p)})</small>` : '') : '—' },
        { k: 'uses', label: '#', fmt: (v, p) => `${v} · 👤${p.active_sessions}/${p.max_uses}` }, { k: 'id', label: t('actions'), nocsv: 1, fmt: (v, p) => `<div class="row gap">${p.state === 'revoked' ? '' : `<button class="btn ghost sm" data-ext="${v}" data-min="60">+1h</button><button class="btn ghost sm" data-ext="${v}" data-min="1440">+1d</button>`}${p.username ? `<button class="btn ghost sm" data-rpw="${v}" title="${t('new_password')}">${ic('key-round')}</button>` : ''}${p.state === 'revoked' || p.state === 'expired' ? '' : `<button class="btn danger sm" data-end="${v}">${t('end_now')}</button>`}</div>` }] });
  };
  host.onclick = async e => {
    const cp = e.target.closest('[data-copy]'); if (cp) { navigator.clipboard?.writeText(cp.dataset.copy); toast(t('copied'), 'good'); return; }
    const en = e.target.closest('[data-end]'), ex = e.target.closest('[data-ext]'), rp = e.target.closest('[data-rpw]');
    if (en) { if (!await confirmDlg(t('end_now') + '?', t('end_now'))) return; await api('pass_revoke', { id: en.dataset.end }); toast('✓', 'good'); refresh(); }
    if (ex) { await api('pass_extend', { id: ex.dataset.ext, minutes: +ex.dataset.min }); toast(t('extend') + ' ✓', 'good'); refresh(); }
    if (rp) { const r = await api('pass_reset_password', { id: rp.dataset.rpw }); const p = rows.find(x => x.id === rp.dataset.rpw) || (await api('passes')).passes.find(x => x.id === rp.dataset.rpw); $('#made').innerHTML = `<div class="card pad made">${credCard({ ...p, password: r.password })}</div>`; $('#made').scrollIntoView({ behavior: 'smooth' }); }
  };
  $('#endall').onclick = async () => { if (!await confirmDlg(t('end_all_d'), t('end_all'))) return; const r = await api('pass_end_all'); toast(`✓ ${r.ended}`, 'good'); refresh(); };
  drawList(rows);
  const iv = setInterval(() => { if (!location.hash.startsWith('#/admin/passes')) return clearInterval(iv); refresh(); }, 30000);
}

// ---------- users ----------
async function users(host) {
  const [rows, rolesR] = await Promise.all([api('users'), api('roles')]);
  host.innerHTML = `<div class="page-head"><h1>${t('users')}</h1><button class="btn primary" id="add">＋ ${t('new')}</button></div><div id="tb"></div>`;
  const role = id => rolesR.roles.find(r => r.id === id)?.name || id;
  table($('#tb'), { rows, onRow: u => edit(u), cols: [{ k: 'name', fmt: v => `<b>${esc(v)}</b>` }, { k: 'username', fmt: v => `<span dir="ltr">@${esc(v)}</span>` }, { k: 'role_id', label: t('role'), fmt: v => esc(role(v)) }, { k: 'company_ids', label: t('company'), fmt: v => esc(v.map(id => S.boot.companies.find(c => c.id === id)?.name || '').join(', ')) }, { k: 'active', fmt: v => v ? '<span class="chip good">✓</span>' : '<span class="chip bad">✕</span>' }] });
  const edit = (u = { active: 1, role_id: 'cashier', company_ids: [S.boot.company], lang: S.lang }) => {
    const m = modal(u.id ? u.name : t('new'), `<div class="grid-form"><label class="fld"><span>${t('name')}</span><input id="n" value="${esc(u.name || '')}"></label><label class="fld"><span>${t('username')}</span><input id="u" dir="ltr" value="${esc(u.username || '')}" ${u.id ? 'disabled' : ''}></label>
      <label class="fld"><span>${t('password')} ${u.id ? '(—)' : ''}</span><input id="p" type="password" dir="ltr" autocomplete="new-password"></label><label class="fld"><span>${t('role')}</span><select id="r">${rolesR.roles.map(r => `<option value="${r.id}" ${r.id === u.role_id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>${t('language')}</span><select id="l">${LANGS.map(l => `<option value="${l.code}" ${l.code === u.lang ? 'selected' : ''}>${l.name}</option>`).join('')}</select></label><label class="fld check"><input type="checkbox" id="a" ${u.active ? 'checked' : ''}><span>${t('active')}</span></label>
      <div class="fld" style="grid-column:1/-1"><span>${t('company')}</span>${S.boot.companies.map(c => `<label class="check-row"><input type="checkbox" data-co="${c.id}" ${u.company_ids.includes(c.id) ? 'checked' : ''}><span>${esc(c.name)}</span></label>`).join('')}</div></div>`,
      { wide: true, foot: `${u.id ? `<button class="btn ghost" id="kill">${t('kill')}</button>` : ''}<button class="btn primary" id="ok">${t('save')}</button>` });
    m.$('#ok').onclick = async () => { try { await api('user_save', { data: { id: u.id, name: m.$('#n').value, username: m.$('#u').value, password: m.$('#p').value || undefined, role_id: m.$('#r').value, lang: m.$('#l').value, active: m.$('#a').checked, company_ids: m.$$('[data-co]:checked').map(x => x.dataset.co) } }); m.close(); users(host); } catch (e) { fail(e); } };
    m.$('#kill') && (m.$('#kill').onclick = async () => { await api('session_kill', { user_id: u.id }); toast('✓', 'good'); });
  };
  $('#add').onclick = () => edit();
}

// ---------- roles ----------
async function roles(host) {
  const r = await api('roles');
  const groups = {}; r.all_perms.forEach(p => { const g = p.split('.')[0]; (groups[g] = groups[g] || []).push(p); });
  host.innerHTML = `<div class="page-head"><h1>${t('roles')}</h1><button class="btn primary" id="add">＋ ${t('new')}</button></div><div class="card tscroll"><table class="dt perm-matrix"><thead><tr><th>${t('perms')}</th>${r.roles.map(x => `<th><button class="link" data-role="${x.id}">${esc(x.name)}</button><br><small class="muted">≤ ${x.max_discount}%</small></th>`).join('')}</tr></thead><tbody>${Object.entries(groups).map(([g, ps]) => `<tr class="grp"><td colspan="${r.roles.length + 1}"><b>${esc(g)}</b></td></tr>${ps.map(p => `<tr><td dir="ltr">${esc(p)}</td>${r.roles.map(x => `<td class="center">${x.perms.includes('*') || x.perms.includes(p) ? '<span class="good-t">●</span>' : '<span class="muted">·</span>'}</td>`).join('')}</tr>`).join('')}`).join('')}</tbody></table></div>`;
  const edit = (role = { name: '', perms: [], max_discount: 0 }) => {
    if (role.id === 'owner') return toast('Owner = *', 'info');
    const m = modal(role.name || t('new'), `<div class="grid-form"><label class="fld"><span>${t('name')}</span><input id="n" value="${esc(role.name)}"></label><label class="fld"><span>${t('max_discount')}</span><input id="d" type="number" value="${role.max_discount}"></label></div><div class="perm-grid">${Object.entries(groups).map(([g, ps]) => `<fieldset><legend>${esc(g)}</legend>${ps.map(p => `<label class="check-row"><input type="checkbox" value="${p}" ${role.perms.includes(p) ? 'checked' : ''}><span dir="ltr">${esc(p.split('.')[1])}</span></label>`).join('')}</fieldset>`).join('')}</div>`, { wide: true, foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
    m.$('#ok').onclick = async () => { try { await api('role_save', { id: role.id, name: m.$('#n').value, max_discount: +m.$('#d').value, perms: m.$$('.perm-grid input:checked').map(x => x.value) }); m.close(); roles(host); } catch (e) { fail(e); } };
  };
  $('#add').onclick = () => edit();
  $$('[data-role]').forEach(b => b.onclick = () => edit(r.roles.find(x => x.id === b.dataset.role)));
}

async function sessions(host) {
  const rows = await api('sessions');
  host.innerHTML = `<div class="page-head"><h1>${ic('monitor')} ${t('sessions')} <span class="chip info">${rows.length}</span></h1><button class="btn danger" id="killall">${ic('log-out')} ${t('end_others')}</button></div><div id="tb"></div>`;
  const ago = v => { const m = Math.round((Date.now() - Date.parse(v.replace(' ', 'T') + 'Z')) / 6e4); return m < 1 ? t('now') : m < 60 ? `${m} ${t('minutes')}` : `${Math.round(m / 60)} ${t('hours')}`; };
  const dev = ua => /iphone|ipad/i.test(ua) ? '📱 iOS' : /android/i.test(ua) ? '📱 Android' : /windows/i.test(ua) ? '💻 Windows' : /mac/i.test(ua) ? '💻 Mac' : /linux/i.test(ua) ? '💻 Linux' : '🌐';
  table($('#tb'), { rows, cols: [{ k: 'name', fmt: (v, s) => `<b>${esc(v)}</b> ${s.pass_id ? `<span class="chip ${+s.pass_revoked ? 'bad' : 'info'}">🎟 ${esc(s.pass_label || '')}</span>` : ''}` }, { k: 'ua', label: t('device'), fmt: v => `${dev(v || '')}<br><small class="muted">${esc((v || '').slice(0, 50))}</small>` }, { k: 'ip', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'last_seen', label: t('last_seen'), fmt: v => esc(ago(v)) }, { k: 'expires_at', label: t('ends') }, { k: 'token_hash', label: t('actions'), nocsv: 1, fmt: v => `<button class="btn danger sm" data-k="${v}">${t('kill')}</button>` }] });
  host.onclick = async e => { const b = e.target.closest('[data-k]'); if (b) { await api('session_kill', { token_hash: b.dataset.k }); sessions(host); } };
  $('#killall').onclick = async () => { if (!await confirmDlg(t('end_others') + '?', t('end_others'))) return; await api('session_kill', { all_except_me: true }); toast('✓', 'good'); sessions(host); };
}
async function audit(host) {
  const rows = await api('audit');
  host.innerHTML = `<div class="page-head"><h1>${t('audit')}</h1></div><div id="tb"></div>`;
  table($('#tb'), { rows, csvName: 'audit', cols: [{ k: 'at', label: t('date') }, { k: 'user_name', label: t('user') }, { k: 'action', fmt: v => `<span class="chip ${/void|delete|failed|revoke|kill/.test(v) ? 'bad' : /login|pass/.test(v) ? 'info' : 'muted'}">${esc(v)}</span>` }, { k: 'entity' }, { k: 'detail', fmt: v => `<small class="muted" dir="ltr">${esc((v || '').slice(0, 140))}</small>` }, { k: 'ip', fmt: v => `<small dir="ltr">${esc(v)}</small>` }] });
}

// ---------- settings (professional, tabbed) ----------
const SET_TABS = [['business', 'building-2', 'set_business'], ['brand', 'palette', 'wz_brand'], ['pos', 'scan-barcode', 'set_pos'], ['inventory', 'package', 'nav_inventory'], ['money', 'coins', 'set_money'], ['print', 'printer', 'set_print'], ['numbering', 'list', 'set_numbering'], ['messages', 'message-circle', 'set_messages'], ['security', 'shield-check', 'set_security'], ['industries', 'store', 'industries'], ['fields', 'layers', 'custom_fields'], ['system', 'database', 'set_system']];
async function settings(host, tab) {
  const s = S.boot.settings; tab = tab || sessionStorage.getItem('kaya_set_tab') || 'business';
  const inds = new Set(s.industries || []);
  const f = (k, label, type = 'text', extra = '') => `<label class="fld"><span>${label || t(k)}</span><input name="${k}" type="${type}" value="${esc(Array.isArray(s[k]) ? s[k].join(', ') : (s[k] ?? ''))}" ${extra}></label>`;
  const c = (k, label) => `<label class="fld check sw-row"><span class="tog"><input type="checkbox" name="${k}" ${s[k] ? 'checked' : ''}><i></i></span><span>${label || t(k)}</span></label>`;
  const sel = (k, label, opts) => `<label class="fld"><span>${label}</span><select name="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[k] ?? '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const area = (k, label, rows = 3, ph = '') => `<label class="fld" style="grid-column:1/-1"><span>${label}</span><textarea name="${k}" rows="${rows}" placeholder="${esc(ph)}">${esc(s[k] || '')}</textarea></label>`;
  const card = (title, body, desc = '') => `<div class="card pad set-card"><h3>${title}</h3>${desc ? `<p class="muted sm">${desc}</p>` : ''}<div class="grid-form">${body}</div></div>`;
  const NUM = [['sale', t('t_sale')], ['sale_return', t('t_sale_return')], ['purchase', t('t_purchase')], ['quote', t('t_quote')], ['order', t('t_order')], ['po', t('t_po')], ['payment_in', t('t_payment_in')], ['payment_out', t('t_payment_out')], ['expense', t('t_expense')], ['transfer', t('t_transfer')], ['journal', t('t_journal')], ['giftcard_issue', t('giftcard')]];
  const DEF = { sale: 'INV', sale_return: 'SRN', purchase: 'PUR', quote: 'QT', order: 'SO', po: 'PO', payment_in: 'RCV', payment_out: 'PAY', expense: 'EXP', transfer: 'TRF', journal: 'JV', giftcard_issue: 'GC' };
  const nums = s.numbering && !Array.isArray(s.numbering) ? s.numbering : {};
  const panes = {
    business: card(t('set_business'), `<label class="fld"><span>${t('company_name')}</span><input name="company_display" value="${esc(s.company_display)}"></label>${f('phone', '', 'text', 'dir="ltr"')}${f('address')}${f('tax_no', t('tax_no'), 'text', 'dir="ltr"')}${f('email', '', 'email', 'dir="ltr"')}${f('website', t('website'), 'text', 'dir="ltr"')}<label class="fld"><span>${t('base_currency')}</span><input value="${esc(s.base_currency)}" disabled></label>${sel('primary_industry', t('primary_industry'), Object.keys(IND).map(k => [k, IND[k].icon + ' ' + indName(k)]))}`),
    brand: `<div class="card pad set-card"><h3>${t('wz_brand')}</h3><div class="grid2"><div>
      <label class="fld"><span>${t('logo')}</span><label class="logo-drop" id="lg">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : `<span>＋ ${t('upload')}</span>`}<input type="file" accept="image/*" id="lgf" hidden></label></label>${s.logo ? `<button type="button" class="btn ghost sm" id="lgx">✕ ${t('delete')}</button>` : ''}
      ${c('receipt_logo', t('receipt_logo'))}</div>
      <div><label class="fld"><span>${t('brand_color')}</span><div class="swatches">${SWATCHES.map(x => `<button type="button" class="sw ${s.brand_color === x ? 'on' : ''}" style="--c:${x}" data-c="${x}"></button>`).join('')}<input type="color" name="brand_color" value="${esc(s.brand_color || '#e11d2e')}"></div></label><p class="muted sm">${t('brand_hint')}</p></div></div></div>`,
    pos: card(t('set_pos'), `${f('pos_quick_cash', t('quick_cash'), 'text', 'dir="ltr" placeholder="5000, 10000, 25000"')}${f('pos_require_customer_over', t('require_customer_over'), 'number')}${f('service_charge_pct', t('service_charge'), 'number')}${f('default_tax', t('default_tax'), 'number')}${c('tax_inclusive')}${c('require_shift')}${c('pos_auto_print', t('auto_print'))}${c('pos_sound', t('pos_sound'))}${c('show_usd_total', t('show_usd_total'))}${f('points_per', t('points_per'), 'number')}`, t('set_pos_d')),
    inventory: card(t('nav_inventory'), `${c('allow_negative_stock', t('allow_negative'))}${c('block_expired')}${f('expiry_alert_days', t('expiry_days'), 'number')}${sel('default_price_currency', t('default_price_currency'), [['', s.base_currency], ...(s.currencies || []).filter(x => x !== s.base_currency).map(x => [x, x])])}<h4 class="form-section">⚖ ${t('scale')}</h4>${f('scale_prefix', 'Prefix', 'text', 'dir="ltr"')}${f('scale_item_digits', 'Item digits', 'number')}${f('scale_value_digits', 'Value digits', 'number')}${sel('scale_value_type', t('value'), [['weight', 'Weight (g)'], ['price', t('price')]])}`),
    money: card(t('set_money'), `<label class="fld"><span>${t('currency')}</span><input name="currencies" value="${esc((s.currencies || []).join(', '))}" dir="ltr"></label>${f('fx_limit_base', t('fx_limit'), 'number')}${f('lock_date', t('lock_date'), 'date')}<div class="fld"><span>${t('rate')}</span><a class="btn ghost" href="#/fx">${ic('arrow-left-right')} ${t('fx')}</a></div><div class="fld"><span>${t('cashbox')}</span><a class="btn ghost" href="#/e/cashbox">${ic('wallet')} ${t('cashbox')} — FIB · ZainCash · FastPay · Qi · AsiaPay</a></div>`, t('set_money_d')),
    print: card(t('set_print'), `${f('receipt_header')}${f('receipt_footer')}${sel('receipt_width', t('receipt') + ' mm', [[80, '80 mm'], [58, '58 mm']])}${c('receipt_show_barcode', t('receipt_barcode'))}${c('a4_signatures', t('a4_signatures'))}${area('invoice_terms', t('invoice_terms'), 4)}`),
    numbering: `<div class="card pad set-card"><h3>${t('set_numbering')}</h3><p class="muted sm">${t('set_numbering_d')}</p><div class="grid-form">${NUM.map(([k, l]) => `<label class="fld"><span>${esc(l)}</span><input data-num="${k}" value="${esc(nums[k] || '')}" placeholder="${DEF[k]}" dir="ltr" maxlength="12"><small class="muted" dir="ltr">${esc(nums[k] || DEF[k])}-000123</small></label>`).join('')}</div></div>`,
    messages: card(t('set_messages'), `${area('wa_invoice', t('wa_invoice'), 4, 'سڵاو {name} 🌷\\nپسوڵەی {number} — {total}\\nسوپاس بۆ کڕینەکەت')}${area('wa_debt', t('wa_debt'), 4, 'سڵاو {name}، قەرزی ماوەت {balance}ە. تکایە سەردانمان بکە 🙏')}<p class="muted sm" style="grid-column:1/-1">{name} {number} {total} {balance} {company} {phone} {date}</p>`, t('set_messages_d')),
    security: card(t('set_security'), `${f('session_hours', t('session_hours'), 'number', 'min="1" max="720"')}${f('idle_lock_minutes', t('idle_lock'), 'number', 'min="0"')}${f('min_password', t('min_password'), 'number', 'min="6"')}<label class="fld"><span>${t('demo_presets')}</span><input name="demo_presets" value="${esc((s.demo_presets || []).join(', '))}" dir="ltr" placeholder="180, 1440, 4320"><small class="muted">${t('minutes')}</small></label><div class="fld"><span>${t('sessions')}</span><a class="btn ghost" href="#/admin/sessions">${ic('monitor')} ${t('sessions')}</a></div><div class="fld"><span>${t('audit')}</span><a class="btn ghost" href="#/admin/audit">${ic('history')} ${t('audit')}</a></div>`, t('set_security_d')),
    industries: `<div class="card pad set-card"><h3>${t('industries')}</h3><div class="ind-grid">${Object.entries(IND).map(([k, v]) => `<label class="ind-pick ${inds.has(k) ? 'on' : ''}"><input type="checkbox" name="ind" value="${k}" ${inds.has(k) ? 'checked' : ''} hidden><span>${v.icon}</span>${esc(indName(k))}</label>`).join('')}</div></div>`,
    fields: `<div class="card pad set-card"><h3>${t('custom_fields')}</h3><p class="muted sm">${t('custom_fields_d')}</p><div id="cfx"></div></div>`,
    system: `<div class="card pad set-card"><h3>${t('set_system')}</h3><div id="sysinfo" class="sys-grid">${t('loading')}</div><div class="row gap wrap mt">${c('public_catalog', t('public_catalog'))}</div><div class="row gap wrap mt"><a class="btn ghost" href="#/admin/backup">${ic('download')} ${t('backup')}</a><a class="btn ghost" href="#/integrity">${ic('shield-check')} ${t('integrity')}</a><a class="btn ghost" href="#/admin/companies">${ic('building-2')} ${t('companies')}</a><a class="btn ghost" href="#/e/branch">${t('branch')}</a><a class="btn ghost" href="#/e/warehouse">${t('warehouse')}</a><a class="btn ghost" href="#/e/table">${t('tables')}</a></div></div>`,
  };
  host.innerHTML = `<div class="page-head"><h1>${ic('settings')} ${t('settings')}</h1><button class="btn primary" id="save">${ic('check')} ${t('save')}</button></div>
    <div class="set-wrap"><nav class="set-tabs">${SET_TABS.map(([k, i, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${ic(i)}<span>${t(l)}</span></button>`).join('')}</nav>
    <form id="sf" class="set-panes" onsubmit="return false">${SET_TABS.map(([k]) => `<section data-pane="${k}" ${k === tab ? '' : 'hidden'}>${panes[k]}</section>`).join('')}</form></div>`;
  $$('.set-tabs [data-tab]', host).forEach(b => b.onclick = () => { tab = b.dataset.tab; sessionStorage.setItem('kaya_set_tab', tab); $$('.set-tabs [data-tab]', host).forEach(x => x.classList.toggle('on', x === b)); $$('[data-pane]', host).forEach(p => p.hidden = p.dataset.pane !== tab); if (tab === 'system') loadSys(); });
  $$('.ind-pick input', host).forEach(i => i.onchange = () => i.parentElement.classList.toggle('on', i.checked));
  // branding
  let logo = s.logo || '';
  const bindLogo = () => { $('#lgf').onchange = async e => { const fl = e.target.files[0]; if (!fl) return; logo = await readImage(fl, 360); $('#lg').innerHTML = `<img src="${logo}" alt=""><input type="file" accept="image/*" id="lgf" hidden>`; bindLogo(); }; }; bindLogo();
  $('#lgx') && ($('#lgx').onclick = () => { logo = ''; $('#lg').innerHTML = `<span>✕</span><input type="file" accept="image/*" id="lgf" hidden>`; bindLogo(); });
  $$('.sw', host).forEach(b => b.onclick = () => { $$('.sw', host).forEach(x => x.classList.toggle('on', x === b)); $('[name=brand_color]').value = b.dataset.c; applyBrand(b.dataset.c); });
  $('[name=brand_color]').oninput = e => applyBrand(e.target.value);
  // custom fields
  const cf = JSON.parse(JSON.stringify(s.custom_fields && !Array.isArray(s.custom_fields) ? s.custom_fields : {}));
  const ENTS = [['product', t('product')], ['customer', t('customer')], ['supplier', t('supplier')], ['employee', t('employees')], ['job', t('jobs')], ['property', 'Property']];
  const drawCF = () => { $('#cfx').innerHTML = ENTS.map(([e, l]) => `<div class="cf-ent"><b>${esc(l)}</b>${(cf[e] || []).map((fd, i) => `<div class="cf-row"><input data-e="${e}" data-i="${i}" data-f="label" value="${esc(fd.label)}" placeholder="${t('name')}"><select data-e="${e}" data-i="${i}" data-f="type">${[['text', 'Text'], ['number', '123'], ['date', '📅'], ['bool', '✓/✕'], ['select', '▾ List']].map(([v, n]) => `<option value="${v}" ${fd.type === v ? 'selected' : ''}>${n}</option>`).join('')}</select><input data-e="${e}" data-i="${i}" data-f="options" value="${esc(fd.options || '')}" placeholder="a, b, c" ${fd.type === 'select' ? '' : 'hidden'}><button type="button" class="icon-btn sm" data-cfx="${e}:${i}">✕</button></div>`).join('')}<button type="button" class="btn ghost sm" data-cfa="${e}">＋ ${t('add')}</button></div>`).join(''); };
  drawCF();
  $('#cfx').oninput = $('#cfx').onchange = e => { const x = e.target; if (!x.dataset.e) return; const fd = cf[x.dataset.e][+x.dataset.i]; fd[x.dataset.f] = x.value; if (x.dataset.f === 'label' && !fd.fixed) fd.key = (x.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'f') + '_' + fd.id; if (x.dataset.f === 'type') drawCF(); };
  $('#cfx').onclick = e => { const a2 = e.target.closest('[data-cfa]'), d = e.target.closest('[data-cfx]'); if (a2) { const id = Math.random().toString(36).slice(2, 6); (cf[a2.dataset.cfa] = cf[a2.dataset.cfa] || []).push({ id, key: 'f_' + id, label: '', type: 'text' }); drawCF(); } if (d) { const [en, i] = d.dataset.cfx.split(':'); cf[en].splice(+i, 1); drawCF(); } };
  const loadSys = async () => { try { const i = await api('system_info'); $('#sysinfo').innerHTML = [[t('version'), i.version], ['PHP', i.php], ['DB', i.driver + (i.db_size ? ` · ${num(i.db_size / 1048576, 1)} MB` : '')], [t('recent_docs'), num(i.counts.docs)], [t('products'), num(i.counts.products)], [t('customers'), num(i.counts.customers)], [t('users'), num(i.counts.users)], [t('sessions'), num(i.counts.sessions)], [t('audit'), num(i.counts.audit)], ['TZ', i.timezone]].map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join(''); } catch (e) { $('#sysinfo').textContent = '—'; } };
  if (tab === 'system') loadSys();
  $('#save').onclick = async () => {
    const F = $('#sf'); const d = {};
    F.querySelectorAll('input[name],select[name],textarea[name]').forEach(i => { if (i.name === 'ind') return; d[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? (i.value === '' ? 0 : +i.value) : i.value; });
    d.currencies = String(d.currencies).split(',').map(x => x.trim().toUpperCase()).filter(Boolean); if (!d.currencies.includes(s.base_currency)) d.currencies.unshift(s.base_currency);
    d.pos_quick_cash = String(d.pos_quick_cash || '').split(',').map(x => +x.trim()).filter(x => x > 0);
    d.demo_presets = String(d.demo_presets || '').split(',').map(x => +x.trim()).filter(x => x >= 5);
    d.industries = $$('input[name=ind]:checked', F).map(i => i.value);
    d.numbering = Object.fromEntries($$('[data-num]', F).map(i => [i.dataset.num, i.value.trim().toUpperCase()]).filter(([, v]) => v));
    d.logo = logo; d.custom_fields = Object.fromEntries(Object.entries(cf).map(([k, v]) => [k, v.filter(x => x.label.trim()).map(x => ({ ...x, fixed: true }))]));
    try { S.boot.settings = await api('settings_save', { data: d }); toast(t('saved'), 'good'); setTimeout(() => location.reload(), 500); } catch (e) { fail(e); }
  };
}
async function companies(host) {
  host.innerHTML = `<div class="page-head"><h1>${t('companies')}</h1>${S.boot.perms.includes('*') ? `<button class="btn primary" id="add">＋ ${t('company')}</button>` : ''}</div><div id="tb"></div><div class="row gap wrap mt"><a class="btn ghost" href="#/e/branch">${t('branch')}</a><a class="btn ghost" href="#/e/warehouse">${t('warehouse')}</a><a class="btn ghost" href="#/e/cashbox">${t('cashbox')}</a></div>`;
  table($('#tb'), { rows: S.boot.companies, cols: [{ k: 'name', fmt: (v, c) => `<b>${esc(v)}</b>${+c.is_demo ? ' <span class="chip info">DEMO</span>' : ''}${c.id === S.boot.company ? ' <span class="chip good">●</span>' : ''}` }, { k: 'base_currency', label: t('base_currency') },
    { k: 'id', label: t('actions'), nocsv: 1, fmt: (v, c) => +c.is_demo && S.boot.perms.includes('*') ? `<button class="btn ghost sm" data-reset="${v}">⟲ ${t('demo_reset')}</button>` : '' }] });
  host.onclick = async e => { const b = e.target.closest('[data-reset]'); if (!b) return; if (!await confirmDlg(t('demo_reset_d'), t('demo_reset'))) return; b.disabled = true; try { await api('demo_reset', { company_id: b.dataset.reset }); toast('✓', 'good'); } catch (er) { fail(er); } b.disabled = false; };
  $('#add') && ($('#add').onclick = () => { const m = modal(t('company'), `<div class="grid-form"><label class="fld"><span>${t('company_name')}</span><input id="n"></label><label class="fld"><span>${t('base_currency')}</span><select id="c"><option>IQD</option><option>USD</option><option>EUR</option><option>TRY</option></select></label></div>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
    m.$('#ok').onclick = async () => { try { await api('company_save', { name: m.$('#n').value, base_currency: m.$('#c').value, industries: S.boot.settings.industries }); location.reload(); } catch (e) { fail(e); } }; });
}
async function backup(host) {
  host.innerHTML = `<div class="page-head"><h1>${t('backup')}</h1></div><div class="card pad"><p>${t('backup_d')}</p><div class="row gap wrap"><button class="btn primary" id="dl">⤓ ${t('download_backup')}</button><label class="btn danger">⤒ ${t('restore')}<input type="file" id="up" accept=".json" hidden></label></div><p class="muted sm">SQLite: data/kaya.sqlite · cron/Hostinger backups recommended daily.</p></div>`;
  $('#dl').onclick = async () => { try { const b = await api('backup'); dl(`kaya21-backup-${today()}.json`, JSON.stringify(b), 'application/json'); toast('✓', 'good'); } catch (e) { fail(e); } };
  $('#up').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (!await confirmDlg(t('backup_d'), t('restore'))) return; try { const b = JSON.parse(await f.text()); await api('restore', { backup: b }); toast('✓', 'good'); setTimeout(() => location.reload(), 800); } catch (er) { fail(er); } };
}
