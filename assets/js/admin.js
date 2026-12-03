// Kaya 21 — administration: one-time access passes, users, roles, sessions, audit, settings, companies, backup
import { S, t, api, $, $$, esc, money, num, can, modal, toast, fail, table, confirmDlg, dl, LANGS, today } from './core.js';
import { IND, indName } from './industry.js';
import { SWATCHES, readImage, applyBrand } from './extras.js';

export const routes = { admin: adminView };

async function adminView(host, [page = 'passes']) {
  const fn = { passes, users, roles, sessions, audit, settings, companies, backup }[page];
  if (!fn) throw new Error('404');
  await fn(host);
}

// ---------- one-time access passes ----------
const DUR = [[60, '1 ' + 'h'], [180, '3 h'], [360, '6 h'], [1440, '1 d'], [4320, '3 d'], [10080, '7 d']];
async function passes(host) {
  const [{ passes: rows, server_time }, rolesR] = await Promise.all([api('passes'), api('roles')]);
  const skew = Date.now() - Date.parse(server_time.replace(' ', 'T') + 'Z');
  const demo = S.boot.companies.find(c => +c.is_demo);
  host.innerHTML = `<div class="page-head"><div><h1>🎟 ${t('passes')}</h1><p class="muted">${t('passes_d')}</p></div></div>
  <div class="grid2"><div class="card pad"><h3>＋ ${t('create_pass')}</h3><div class="grid-form">
    <label class="fld" style="grid-column:1/-1"><span>${t('label')}</span><input id="pl" placeholder="مارکێتی نەورۆز — Ahmad"></label>
    <div class="fld" style="grid-column:1/-1"><span>${t('duration')}</span><div class="seg wrap" id="dur">${DUR.map(([m, l], i) => `<button data-m="${m}" class="${m === 180 ? 'on' : ''}">${l.replace('h', t('hours')).replace('d', t('days'))}</button>`).join('')}<input id="custom" type="number" min="5" placeholder="${t('minutes')}" class="mini"></div></div>
    <label class="fld"><span>${t('role')}</span><select id="pr">${rolesR.roles.filter(r => r.id !== 'owner').map(r => `<option value="${r.id}" ${r.id === 'demo' ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    <label class="fld"><span>${t('company')}</span><select id="pc">${S.boot.companies.map(c => `<option value="${c.id}" ${demo ? (c.id === demo.id ? 'selected' : '') : (c.id === S.boot.company ? 'selected' : '')}>${esc(c.name)}${+c.is_demo ? ' · DEMO' : ''}</option>`).join('')}</select></label>
    <label class="fld"><span>${t('max_uses')}</span><input id="pu" type="number" min="1" value="1"></label>
    <label class="fld check"><input type="checkbox" id="ps" checked><span>${t('start_on_use')}</span></label></div>
    <p class="muted sm">💡 ${t('sandbox_hint')} ${S.boot.perms.includes('*') ? `<a class="link" href="#/admin/companies">⟲ ${t('demo_reset')}</a>` : ''}</p><button class="btn primary block" id="mk">🎟 ${t('create_pass')}</button><div id="made"></div></div>
    <div class="card pad"><h3>${t('st_active')}</h3><div id="live" class="stack"></div></div></div><div id="tb"></div>`;
  let mins = 180;
  $('#dur').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; mins = +b.dataset.m; $('#custom').value = ''; $$('#dur [data-m]').forEach(x => x.classList.toggle('on', x === b)); };
  $('#custom').oninput = e => { mins = +e.target.value || 180; $$('#dur [data-m]').forEach(x => x.classList.remove('on')); };
  $('#mk').onclick = async () => {
    try {
      const r = await api('pass_create', { label: $('#pl').value, minutes: mins, role_id: $('#pr').value, company_id: $('#pc').value, max_uses: +$('#pu').value || 1, start_on_use: $('#ps').checked });
      const link = `${location.origin}${location.pathname}#/pass/${r.code}`;
      const msg = `${S.boot.settings.company_display || 'Kaya POS & ERP 21'}\n🎟 ${t('access_code')}: ${r.code}\n${link}\n⏱ ${mins >= 1440 ? mins / 1440 + ' ' + t('days') : mins / 60 + ' ' + t('hours')}`;
      $('#made').innerHTML = `<div class="pass-made"><div class="code-big" dir="ltr">${r.code}</div><code dir="ltr" class="code">${esc(link)}</code><div class="row gap wrap center"><button class="btn ghost sm" id="cp">⧉ ${t('copy')}</button><a class="btn primary sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">💬 WhatsApp</a></div></div>`;
      $('#cp').onclick = () => { navigator.clipboard?.writeText(msg); toast(t('copied'), 'good'); };
      refresh();
    } catch (e) { fail(e); }
  };
  const refresh = async () => { const r = await api('passes'); drawList(r.passes); };
  const left = p => { if (!p.expires_at) return `${p.minutes} ${t('minutes')}`; const ms = Date.parse(p.expires_at.replace(' ', 'T') + 'Z') + skew - Date.now(); if (ms <= 0) return '0'; const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4); return `${h}:${String(m).padStart(2, '0')}`; };
  const drawList = rs => {
    const live = rs.filter(p => p.state === 'active');
    $('#live').innerHTML = live.length ? live.map(p => `<div class="row between card pad sm"><div><b>${esc(p.label || p.code)}</b><br><small class="muted" dir="ltr">${esc(p.code)} · ${esc(p.company_name)} · 👤 ${p.active_sessions}</small></div><div class="row gap"><span class="chip good">⏱ ${left(p)}</span><button class="btn ghost sm" data-ext="${p.id}" data-min="60">+1h</button><button class="btn danger sm" data-end="${p.id}">${t('end_now')}</button></div></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
    table($('#tb'), { title: t('passes'), rows: rs, csvName: 'access-passes',
      cols: [{ k: 'code', fmt: v => `<b dir="ltr">${esc(v)}</b>` }, { k: 'label' }, { k: 'role_name', label: t('role') }, { k: 'company_name', label: t('company') }, { k: 'minutes', label: t('duration'), fmt: v => v >= 1440 ? num(v / 1440, 1) + ' ' + t('days') : num(v / 60, 1) + ' ' + t('hours') },
        { k: 'state', fmt: v => `<span class="chip ${{ active: 'good', unused: 'info', expired: 'muted', revoked: 'bad' }[v]}">${t('st_' + v)}</span>` }, { k: 'expires_at', label: t('ends'), fmt: (v, p) => v ? esc(new Date(Date.parse(v.replace(' ', 'T') + 'Z')).toLocaleString()) + (p.state === 'active' ? ` <small class="muted">(${left(p)})</small>` : '') : '—' },
        { k: 'uses', label: '#', fmt: (v, p) => `${v}/${p.max_uses}` }, { k: 'id', label: t('actions'), nocsv: 1, fmt: (v, p) => p.state === 'revoked' ? '' : `<button class="btn ghost sm" data-ext="${v}" data-min="1440">+1d</button> <button class="btn danger sm" data-end="${v}">${t('end_now')}</button>` }] });
  };
  host.onclick = async e => {
    const en = e.target.closest('[data-end]'), ex = e.target.closest('[data-ext]');
    if (en) { if (!await confirmDlg(t('end_now') + '?', t('end_now'))) return; await api('pass_revoke', { id: en.dataset.end }); toast('✓', 'good'); refresh(); }
    if (ex) { await api('pass_extend', { id: ex.dataset.ext, minutes: +ex.dataset.min }); toast(t('extend') + ' ✓', 'good'); refresh(); }
  };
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
  host.innerHTML = `<div class="page-head"><h1>${t('sessions')}</h1></div><div id="tb"></div>`;
  table($('#tb'), { rows, cols: [{ k: 'name', fmt: (v, s) => `<b>${esc(v)}</b> ${s.pass_id ? '<span class="chip info">🎟</span>' : ''}` }, { k: 'ip', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'ua', label: 'Device', fmt: v => `<small class="muted">${esc((v || '').slice(0, 60))}</small>` }, { k: 'last_seen', label: t('date') }, { k: 'expires_at', label: t('ends') }, { k: 'token_hash', label: t('actions'), nocsv: 1, fmt: v => `<button class="btn danger sm" data-k="${v}">${t('kill')}</button>` }] });
  host.onclick = async e => { const b = e.target.closest('[data-k]'); if (b) { await api('session_kill', { token_hash: b.dataset.k }); sessions(host); } };
}
async function audit(host) {
  const rows = await api('audit');
  host.innerHTML = `<div class="page-head"><h1>${t('audit')}</h1></div><div id="tb"></div>`;
  table($('#tb'), { rows, csvName: 'audit', cols: [{ k: 'at', label: t('date') }, { k: 'user_name', label: t('user') }, { k: 'action', fmt: v => `<span class="chip ${/void|delete|failed|revoke|kill/.test(v) ? 'bad' : /login|pass/.test(v) ? 'info' : 'muted'}">${esc(v)}</span>` }, { k: 'entity' }, { k: 'detail', fmt: v => `<small class="muted" dir="ltr">${esc((v || '').slice(0, 140))}</small>` }, { k: 'ip', fmt: v => `<small dir="ltr">${esc(v)}</small>` }] });
}

// ---------- settings ----------
async function settings(host) {
  const s = S.boot.settings; const inds = new Set(s.industries || []);
  const f = (k, type = 'text', extra = '') => `<label class="fld"><span>${t(k)}</span><input name="${k}" type="${type}" value="${esc(s[k] ?? '')}" ${extra}></label>`;
  const c = k => `<label class="fld check"><input type="checkbox" name="${k}" ${s[k] ? 'checked' : ''}><span>${t(k === 'allow_negative_stock' ? 'allow_negative' : k)}</span></label>`;
  host.innerHTML = `<div class="page-head"><h1>${t('settings')}</h1><button class="btn primary" id="save">${t('save')}</button></div><form id="sf">
  <div class="card pad"><h3>🎨 ${t('wz_brand')}</h3><div class="grid2"><div>
    <label class="fld"><span>${t('logo')}</span><label class="logo-drop" id="lg">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : `<span>＋ ${t('upload')}</span>`}<input type="file" accept="image/*" id="lgf" hidden></label></label>${s.logo ? `<button type="button" class="btn ghost sm" id="lgx">✕ ${t('delete')}</button>` : ''}
    <label class="fld check"><input type="checkbox" name="receipt_logo" ${s.receipt_logo !== false ? 'checked' : ''}><span>${t('receipt_logo')}</span></label></div>
    <div><label class="fld"><span>${t('brand_color')}</span><div class="swatches">${SWATCHES.map(c => `<button type="button" class="sw ${s.brand_color === c ? 'on' : ''}" style="--c:${c}" data-c="${c}"></button>`).join('')}<input type="color" name="brand_color" value="${esc(s.brand_color || '#b87333')}"></div></label>
    <label class="fld"><span>${t('invoice_terms')}</span><textarea name="invoice_terms" rows="4">${esc(s.invoice_terms || '')}</textarea></label></div></div></div>
  <div class="card pad"><h3>${t('general')}</h3><div class="grid-form"><label class="fld"><span>${t('company_name')}</span><input name="company_display" value="${esc(s.company_display)}"></label>${f('phone', 'text', 'dir="ltr"')}${f('address')}<label class="fld"><span>${t('base_currency')}</span><input value="${esc(s.base_currency)}" disabled></label>${f('receipt_header')}${f('receipt_footer')}<label class="fld"><span>${t('receipt')} mm</span><select name="receipt_width"><option ${s.receipt_width == 80 ? 'selected' : ''}>80</option><option ${s.receipt_width == 58 ? 'selected' : ''}>58</option></select></label><label class="fld"><span>${t('currency')}</span><input name="currencies" value="${esc((s.currencies || []).join(', '))}" dir="ltr"></label></div></div>
  <div class="card pad"><h3>${t('sales_rules')}</h3><div class="grid-form">${c('tax_inclusive')}${f('default_tax', 'number')}${c('allow_negative_stock')}${c('block_expired')}${c('require_shift')}${f('points_per', 'number')}${f('expiry_alert_days', 'number')}<label class="fld"><span>${t('service_charge')}</span><input name="service_charge_pct" type="number" value="${s.service_charge_pct || 0}"></label>${f('lock_date', 'date')}<label class="fld"><span>${t('fx_limit')}</span><input name="fx_limit_base" type="number" value="${s.fx_limit_base || 0}"></label><label class="fld"><span>⏰ Work start</span><input name="work_start" type="time" value="${s.work_start || '09:00'}"></label></div></div>
  <div class="card pad"><h3>🧩 ${t('custom_fields')}</h3><p class="muted sm">${t('custom_fields_d')}</p><div id="cfx"></div></div>
  <div class="card pad"><h3>${t('industries')}</h3><div class="ind-grid">${Object.entries(IND).map(([k, v]) => `<label class="ind-pick ${inds.has(k) ? 'on' : ''}"><input type="checkbox" name="ind" value="${k}" ${inds.has(k) ? 'checked' : ''} hidden><span>${v.icon}</span>${esc(indName(k))}</label>`).join('')}</div></div>
  <div class="card pad"><h3>⚖ ${t('scale')}</h3><div class="grid-form"><label class="fld"><span>Prefix</span><input name="scale_prefix" value="${esc(s.scale_prefix)}" dir="ltr"></label><label class="fld"><span>Item digits</span><input name="scale_item_digits" type="number" value="${s.scale_item_digits}"></label><label class="fld"><span>Value digits</span><input name="scale_value_digits" type="number" value="${s.scale_value_digits}"></label><label class="fld"><span>Value</span><select name="scale_value_type"><option value="weight" ${s.scale_value_type === 'weight' ? 'selected' : ''}>Weight (g)</option><option value="price" ${s.scale_value_type === 'price' ? 'selected' : ''}>Price</option></select></label></div></div>
  <div class="card pad"><h3>🌐 ${t('public_catalog')}</h3>${c('public_catalog')}</div>
  <div class="card pad"><h3>⚙ ${t('companies')}</h3><div class="row gap wrap"><a class="btn ghost" href="#/e/branch">${t('branch')}</a><a class="btn ghost" href="#/e/warehouse">${t('warehouse')}</a><a class="btn ghost" href="#/e/cashbox">${t('cashbox')}</a><a class="btn ghost" href="#/e/table">${t('tables')}</a><a class="btn ghost" href="#/fx">${t('rate')}</a><a class="btn ghost" href="#/integrity">${t('integrity')}</a></div></div></form>`;
  $$('.ind-pick input').forEach(i => i.onchange = () => i.parentElement.classList.toggle('on', i.checked));
  let logo = s.logo || ''; const cf = JSON.parse(JSON.stringify(s.custom_fields && !Array.isArray(s.custom_fields) ? s.custom_fields : {}));
  const ENTS = [['product', t('product')], ['customer', t('customer')], ['supplier', t('supplier')], ['employee', t('employees')], ['job', t('jobs')], ['property', 'Property']];
  const drawCF = () => { $('#cfx').innerHTML = ENTS.map(([e, l]) => `<div class="cf-ent"><b>${esc(l)}</b>${(cf[e] || []).map((f, i) => `<div class="cf-row"><input data-e="${e}" data-i="${i}" data-f="label" value="${esc(f.label)}" placeholder="${t('name')}"><select data-e="${e}" data-i="${i}" data-f="type">${[['text', 'Text'], ['number', '123'], ['date', '📅'], ['bool', '✓/✕'], ['select', '▾ List']].map(([v, n]) => `<option value="${v}" ${f.type === v ? 'selected' : ''}>${n}</option>`).join('')}</select><input data-e="${e}" data-i="${i}" data-f="options" value="${esc(f.options || '')}" placeholder="a, b, c" ${f.type === 'select' ? '' : 'hidden'}><button type="button" class="icon-btn sm" data-cfx="${e}:${i}">✕</button></div>`).join('')}<button type="button" class="btn ghost sm" data-cfa="${e}">＋ ${t('add')}</button></div>`).join(''); };
  drawCF();
  $('#cfx').oninput = $('#cfx').onchange = e => { const x = e.target; if (!x.dataset.e) return; const f = cf[x.dataset.e][+x.dataset.i]; f[x.dataset.f] = x.value; if (x.dataset.f === 'label' && !f.fixed) f.key = (x.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'f') + '_' + f.id; if (x.dataset.f === 'type') drawCF(); };
  $('#cfx').onclick = e => { const a = e.target.closest('[data-cfa]'), d = e.target.closest('[data-cfx]'); if (a) { const id = Math.random().toString(36).slice(2, 6); (cf[a.dataset.cfa] = cf[a.dataset.cfa] || []).push({ id, key: 'f_' + id, label: '', type: 'text' }); drawCF(); } if (d) { const [en, i] = d.dataset.cfx.split(':'); cf[en].splice(+i, 1); drawCF(); } };
  $$('.sw', host).forEach(b => b.onclick = () => { $$('.sw', host).forEach(x => x.classList.toggle('on', x === b)); $('[name=brand_color]').value = b.dataset.c; applyBrand(b.dataset.c); });
  $('[name=brand_color]').oninput = e => applyBrand(e.target.value);
  const bindLogo = () => { $('#lgf').onchange = async e => { const f = e.target.files[0]; if (!f) return; logo = await readImage(f, 360); $('#lg').innerHTML = `<img src="${logo}" alt=""><input type="file" accept="image/*" id="lgf" hidden>`; bindLogo(); }; }; bindLogo();
  $('#lgx') && ($('#lgx').onclick = () => { logo = ''; $('#lg').innerHTML = `<span>✕</span><input type="file" accept="image/*" id="lgf" hidden>`; bindLogo(); });
  host.__extra = () => ({ logo, custom_fields: Object.fromEntries(Object.entries(cf).map(([k, v]) => [k, v.filter(f => f.label.trim()).map(f => ({ ...f, fixed: true }))])) });
  $('#save').onclick = async () => {
    const F = $('#sf'); const d = {};
    F.querySelectorAll('input[name],select[name],textarea[name]').forEach(i => { if (i.name === 'ind') return; d[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value; });
    d.currencies = String(d.currencies).split(',').map(x => x.trim().toUpperCase()).filter(Boolean); if (!d.currencies.includes(s.base_currency)) d.currencies.unshift(s.base_currency);
    d.industries = $$('input[name=ind]:checked', F).map(i => i.value);
    Object.assign(d, host.__extra ? host.__extra() : {});
    try { S.boot.settings = await api('settings_save', { data: d }); toast(t('saved'), 'good'); location.reload(); } catch (e) { fail(e); }
  };
}
async function companies(host) {
  host.innerHTML = `<div class="page-head"><h1>${t('companies')}</h1>${S.boot.perms.includes('*') ? `<button class="btn primary" id="add">＋ ${t('company')}</button>` : ''}</div><div id="tb"></div><div class="row gap wrap mt"><a class="btn ghost" href="#/e/branch">${t('branch')}</a><a class="btn ghost" href="#/e/warehouse">${t('warehouse')}</a><a class="btn ghost" href="#/e/cashbox">${t('cashbox')}</a></div>`;
  table($('#tb'), { rows: S.boot.companies, cols: [{ k: 'name', fmt: (v, c) => `<b>${esc(v)}</b>${+c.is_demo ? ' <span class="chip info">DEMO</span>' : ''}${c.id === S.boot.company ? ' <span class="chip good">●</span>' : ''}` }, { k: 'base_currency', label: t('base_currency') },
    { k: 'id', label: t('actions'), nocsv: 1, fmt: (v, c) => +c.is_demo && S.boot.perms.includes('*') ? `<button class="btn ghost sm" data-reset="${v}">⟲ ${t('demo_reset')}</button>` : '' }] });
  host.addEventListener('click', async e => { const b = e.target.closest('[data-reset]'); if (!b) return; if (!await confirmDlg(t('demo_reset_d'), t('demo_reset'))) return; b.disabled = true; try { await api('demo_reset', { company_id: b.dataset.reset }); toast('✓', 'good'); } catch (er) { fail(er); } b.disabled = false; });
  $('#add') && ($('#add').onclick = () => { const m = modal(t('company'), `<div class="grid-form"><label class="fld"><span>${t('company_name')}</span><input id="n"></label><label class="fld"><span>${t('base_currency')}</span><select id="c"><option>IQD</option><option>USD</option><option>EUR</option><option>TRY</option></select></label></div>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
    m.$('#ok').onclick = async () => { try { await api('company_save', { name: m.$('#n').value, base_currency: m.$('#c').value, industries: S.boot.settings.industries }); location.reload(); } catch (e) { fail(e); } }; });
}
async function backup(host) {
  host.innerHTML = `<div class="page-head"><h1>${t('backup')}</h1></div><div class="card pad"><p>${t('backup_d')}</p><div class="row gap wrap"><button class="btn primary" id="dl">⤓ ${t('download_backup')}</button><label class="btn danger">⤒ ${t('restore')}<input type="file" id="up" accept=".json" hidden></label></div><p class="muted sm">SQLite: data/kaya.sqlite · cron/Hostinger backups recommended daily.</p></div>`;
  $('#dl').onclick = async () => { try { const b = await api('backup'); dl(`kaya21-backup-${today()}.json`, JSON.stringify(b), 'application/json'); toast('✓', 'good'); } catch (e) { fail(e); } };
  $('#up').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (!await confirmDlg(t('backup_d'), t('restore'))) return; try { const b = JSON.parse(await f.text()); await api('restore', { backup: b }); toast('✓', 'good'); setTimeout(() => location.reload(), 800); } catch (er) { fail(er); } };
}
