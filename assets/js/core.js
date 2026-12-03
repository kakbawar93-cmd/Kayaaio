// Kaya 21 — core: state, API client, i18n, formatting and UI building blocks
import { LANGS, dict } from './i18n.js';

export const S = {
  token: localStorage.getItem('kaya_token') || '', lang: localStorage.getItem('kaya_lang') || 'ckb', theme: (localStorage.getItem('kaya_theme') === 'dark' ? 'dark' : 'light'),
  digits: localStorage.getItem('kaya_digits') || 'latn', boot: null, cache: {}, online: navigator.onLine,
};
export const API = 'api/index.php';

// ---------- i18n ----------
let T = dict(LANGS.find(l => l.code === S.lang)?.i ?? 0);
export function t(k, vars) { let s = T[k] ?? k; if (vars) for (const [a, b] of Object.entries(vars)) s = s.replaceAll('{' + a + '}', b); return s; }
export function setLang(code) {
  const L = LANGS.find(l => l.code === code) || LANGS[0];
  S.lang = L.code; localStorage.setItem('kaya_lang', L.code); T = dict(L.i);
  document.documentElement.lang = L.code === 'kmr' ? 'ku' : L.code; document.documentElement.dir = L.dir;
}
export const isRTL = () => document.documentElement.dir === 'rtl';
export const THEMES = [
  { id: 'kaya', n: ['KayaPC سوور و ڕەش', 'KayaPC سوور و ڕەش', 'KayaPC أحمر وأسود', 'KayaPC Red & Black'], sw: ['#0a0506', '#e11d2e', '#ff4655', '#f7f4f4'] },
  { id: 'tech', n: ['کایا تەک', 'کایا تەک', 'كايا تك', 'Kaya Tech'], sw: ['#070d1d', '#2f6bff', '#8b5cf6', '#22d3ee'] },
  { id: 'classic', n: ['کلاسیکی پیشەیی', 'کلاسیکی پیشەیی', 'كلاسيكي احترافي', 'Classic Professional'], sw: ['#10233f', '#1d4ed8', '#0ea5e9', '#f2f6fb'] },
  { id: 'sapphire', n: ['یاقووت و زێڕ', 'یاقووت و زێڕ', 'الياقوت والذهب', 'Sapphire & Gold'], sw: ['#0b1a3a', '#1d3d8f', '#d4a338', '#f3f6fb'] },
  { id: 'ocean', n: ['شینی دەریا', 'شینا دەریایێ', 'أزرق المحيط', 'Ocean Teal'], sw: ['#062a30', '#0f766e', '#0284c7', '#f1f8f9'] },
  { id: 'emerald', n: ['زومرود', 'زومرود', 'الزمرد', 'Emerald'], sw: ['#0a291f', '#059669', '#0ea5e9', '#eff6f1'] },
  { id: 'royal', n: ['شاهانە', 'شاهانە', 'ملكي', 'Royal Ruby'], sw: ['#2a0e14', '#9f1239', '#d9a441', '#fbf6f3'] },
  { id: 'sahara', n: ['بیابان', 'بیابان', 'الصحراء', 'Sahara'], sw: ['#2b1a08', '#d97706', '#f2c14e', '#faf5ec'] },
  { id: 'gradient', n: ['وەنەوشەیی', 'مۆری', 'بنفسجي متدرج', 'Violet Gradient'], sw: ['#1e1136', '#7c3aed', '#ec4899', '#f6f4fd'] },
  { id: 'midnight', n: ['نیوەشەو', 'نیڤەشەڤ', 'منتصف الليل', 'Midnight'], sw: ['#060a14', '#0a0f1e', '#34d399', '#60a5fa'], dark: true },
  { id: 'onyx', n: ['شووشەی ڕەش', 'شووشا ڕەش', 'زجاج أسود', 'Onyx Glass'], sw: ['#07070f', '#8b7cff', '#3b82f6', '#f472b6'], dark: true },
];
S.ident = localStorage.getItem('kaya_ident') || 'kaya';
export function applyAppearance() {
  const el = document.documentElement; const th = THEMES.find(x => x.id === S.ident) || THEMES[0];
  el.dataset.theme = th.id; el.classList.toggle('dark', S.theme === 'dark' || !!th.dark);
}
export function setTheme(mode) { S.theme = mode === 'dark' ? 'dark' : 'light'; localStorage.setItem('kaya_theme', S.theme); applyAppearance(); }
export function setIdent(id) { S.ident = id; localStorage.setItem('kaya_ident', id); applyAppearance(); }
export { LANGS };

// ---------- API ----------
export class ApiErr extends Error { constructor(code, http) { super(code); this.code = code; this.http = http; } }
export async function api(r, body = {}) {
  let res;
  try {
    res = await fetch(`${API}?r=${encodeURIComponent(r)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token, 'X-Kaya-Token': S.token } : {}) }, body: JSON.stringify(body) });
  } catch (e) { throw new ApiErr('network', 0); }
  let j; try { j = await res.json(); } catch { throw new ApiErr('server_error', res.status); }
  if (!j.ok) {
    if (res.status === 401 && ['session_expired', 'pass_ended', 'session_invalid', 'user_disabled'].includes(j.error)) { window.dispatchEvent(new CustomEvent('kaya:logout', { detail: j.error })); }
    throw new ApiErr(j.error || 'error', res.status);
  }
  return j.data;
}
export function errText(e) {
  const code = (e?.code || e?.message || String(e));
  const [k, extra] = code.split(':');
  const msg = T['err_' + k];
  return msg ? msg + (extra ? ' — ' + extra : '') : code.replaceAll('_', ' ');
}

// ---------- utils ----------
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
export const can = p => { const P = S.boot?.perms || []; return P.includes('*') || P.includes(p); };
export const canAny = (...ps) => ps.some(can);
export const base = () => S.boot?.settings?.base_currency || 'IQD';
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const monthStart = () => today().slice(0, 8) + '01';
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const DEC = { IQD: 0, TRY: 2, USD: 2, EUR: 2, GBP: 2, IRR: 0 };
export function num(v, d = 0) {
  const n = Number(v || 0);
  return n.toLocaleString(S.digits === 'arab' ? 'ar-IQ' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export function money(v, cur) { cur = cur || base(); const d = DEC[cur] ?? 2; const n = Number(v || 0); return num(n, Number.isInteger(n) && d ? 0 : d) + ' ' + curSym(cur); }
export function curSym(c) { return { IQD: 'د.ع', USD: '$', EUR: '€', GBP: '£', TRY: '₺' }[c] || c; }
export function qtyf(v) { const n = Number(v || 0); return num(n, Number.isInteger(n) ? 0 : 3); }
export function rateOf(cur) { if (!cur || cur === base()) return 1; return Number(S.boot?.rates?.[cur] || 0); }
export function debounce(fn, ms = 250) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function dl(name, text, type = 'text/csv') { const b = new Blob([type === 'text/csv' ? '﻿' + text : text], { type: type + ';charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
export function toCSV(cols, rows) { const q = v => '"' + String(v ?? '').replaceAll('"', '""') + '"'; return [cols.map(c => q(c.label)).join(','), ...rows.map(r => cols.map(c => q(c.csv ? c.csv(r) : (typeof r[c.k] === 'object' ? JSON.stringify(r[c.k]) : r[c.k]))).join(','))].join('\n'); }
export function statusChip(s) { const cls = { paid: 'good', posted: 'good', ready: 'good', served: 'good', unpaid: 'bad', void: 'bad', partial: 'warn', open: 'info', new: 'info', preparing: 'warn', closed: 'muted', converted: 'muted' }[s] || 'muted'; return `<span class="chip ${cls}">${esc(t('s_' + s))}</span>`; }
export function docType(tp) { return t('t_' + tp); }
export function initials(s) { return String(s || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
export function hue(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }

// ---------- cached lists ----------
export async function list(entity, force = false, extra = {}) {
  const key = entity + JSON.stringify(extra);
  if (!force && S.cache[key]) return S.cache[key];
  const rows = await api('list', { entity, ...extra });
  S.cache[key] = rows;
  if (entity === 'product') localStorage.setItem('kaya_products_' + (S.boot?.company || ''), JSON.stringify(rows.slice(0, 3000)));
  return rows;
}
export function invalidate(entity) { for (const k of Object.keys(S.cache)) if (k.startsWith(entity)) delete S.cache[k]; }

// ---------- UI: toast / modal / confirm ----------
export function toast(msg, type = 'info', ms = 3200) {
  let host = $('#toasts'); if (!host) { host = document.createElement('div'); host.id = 'toasts'; document.body.appendChild(host); }
  const el = document.createElement('div'); el.className = 'toast ' + type; el.textContent = msg; host.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
}
export function fail(e) { console.warn(e); toast(errText(e), 'bad', 5000); }
export function modal(title, body, opts = {}) {
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''} ${opts.cls || ''}" role="dialog" aria-modal="true"><header><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="${esc(t('close'))}">✕</button></header><div class="modal-body">${body}</div>${opts.foot ? `<footer>${opts.foot}</footer>` : ''}</div>`;
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); opts.onClose && opts.onClose(); };
  const onKey = e => { if (e.key === 'Escape' && document.body.lastElementChild === wrap) close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('mousedown', e => { if (e.target === wrap && !opts.sticky) close(); });
  $('[data-x]', wrap).onclick = close;
  const m = { el: wrap, close, $: s => $(s, wrap), $$: s => $$(s, wrap) };
  opts.onMount && opts.onMount(m);
  setTimeout(() => { const f = $('[autofocus]', wrap) || $('input:not([type=hidden]),select,textarea', wrap); f && f.focus(); }, 30);
  return m;
}
export function confirmDlg(msg, okLabel) {
  return new Promise(res => {
    const m = modal(t('confirm_delete'), `<p>${esc(msg)}</p>`, { foot: `<button class="btn ghost" data-no>${t('cancel')}</button><button class="btn danger" data-yes>${esc(okLabel || t('yes'))}</button>`, onClose: () => res(false) });
    m.$('[data-yes]').onclick = () => { res(true); m.el.remove(); }; m.$('[data-no]').onclick = () => m.close();
  });
}
export function promptDlg(title, label, def = '') {
  return new Promise(res => {
    const m = modal(title, `<label class="fld"><span>${esc(label)}</span><input data-v value="${esc(def)}" autofocus></label>`, { foot: `<button class="btn primary" data-ok>${t('save')}</button>`, onClose: () => res(null) });
    const ok = () => { const v = m.$('[data-v]').value; m.el.remove(); res(v); };
    m.$('[data-ok]').onclick = ok; m.$('[data-v]').onkeydown = e => e.key === 'Enter' && ok();
  });
}

// ---------- UI: forms from field schema ----------
// field: {k, label, type: text|number|date|select|bool|textarea|money|color|ref, opts:[[v,l]], ref:'customer', req, span, ph}
export function fieldHtml(f, v) {
  const lab = esc(f.label ?? t(f.k)); const id = 'f_' + f.k; const span = f.span ? ` style="grid-column: span ${f.span}"` : '';
  if (f.type === 'bool') return `<label class="fld check"${span}><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''}><span>${lab}</span></label>`;
  let input;
  if (f.type === 'select') input = `<select name="${f.k}" id="${id}">${(f.opts || []).map(([a, b]) => `<option value="${esc(a)}" ${String(v ?? f.def ?? '') === String(a) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  else if (f.type === 'textarea') input = `<textarea name="${f.k}" id="${id}" rows="${f.rows || 3}" placeholder="${esc(f.ph || '')}">${esc(v ?? '')}</textarea>`;
  else if (f.type === 'ref') input = `<select name="${f.k}" id="${id}" data-ref="${f.ref}"><option value="">—</option>${(f.items || []).map(x => `<option value="${esc(x.id)}" ${v === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
  else input = `<input name="${f.k}" id="${id}" type="${f.type === 'money' ? 'number' : (f.type || 'text')}" ${f.type === 'money' || f.type === 'number' ? 'step="any" inputmode="decimal"' : ''} value="${esc(v ?? f.def ?? '')}" placeholder="${esc(f.ph || '')}" ${f.req ? 'required' : ''} ${f.dir ? `dir="${f.dir}"` : ''}>`;
  return `<label class="fld"${span}><span>${lab}${f.req ? ' *' : ''}</span>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>`;
}
export function formHtml(fields, data = {}) { return `<div class="grid-form">${fields.map(f => f.section ? `<h4 class="form-section">${esc(f.section)}</h4>` : fieldHtml(f, data[f.k])).join('')}</div>`; }
export function readForm(el, fields) {
  const o = {};
  for (const f of fields) {
    if (f.section) continue;
    const i = el.querySelector(`[name="${f.k}"]`); if (!i) continue;
    if (f.type === 'bool') o[f.k] = i.checked;
    else if (f.type === 'number' || f.type === 'money') o[f.k] = i.value === '' ? null : Number(i.value);
    else o[f.k] = i.value.trim();
  }
  return o;
}

// ---------- UI: data table ----------
// cols: [{k, label, fmt:(v,row)=>html, cls, csv}]
export function table(host, { cols, rows, onRow, title, actions = '', searchable = true, empty, csvName, footer }) {
  let q = '', sortK = null, sortD = 1;
  host.innerHTML = `<div class="card table-card">${title || actions || searchable ? `<div class="tbar">${title ? `<h3>${esc(title)}</h3>` : ''}<div class="grow"></div>${searchable ? `<input class="search" type="search" placeholder="${esc(t('search'))}">` : ''}${actions}<button class="btn ghost sm" data-csv title="${esc(t('export'))}">⤓ CSV</button><button class="btn ghost sm" data-print>⎙</button></div>` : ''}<div class="tscroll"><table class="dt"><thead><tr>${cols.map((c, i) => `<th data-i="${i}" class="${c.cls || ''}">${esc(c.label ?? t(c.k))}</th>`).join('')}</tr></thead><tbody></tbody>${footer ? `<tfoot>${footer}</tfoot>` : ''}</table></div><div class="tcount muted sm"></div></div>`;
  const body = $('tbody', host);
  const draw = () => {
    let r = rows;
    if (q) { const qq = q.toLowerCase(); r = r.filter(x => JSON.stringify(x).toLowerCase().includes(qq)); }
    if (sortK != null) { const c = cols[sortK]; r = [...r].sort((a, b) => { const va = c.sort ? c.sort(a) : a[c.k], vb = c.sort ? c.sort(b) : b[c.k]; return (va > vb ? 1 : va < vb ? -1 : 0) * sortD; }); }
    body.innerHTML = r.length ? r.slice(0, 1500).map((x, i) => `<tr data-i="${rows.indexOf(x)}" ${onRow ? 'class="click"' : ''}>${cols.map(c => `<td class="${c.cls || ''}">${c.fmt ? c.fmt(x[c.k], x) : esc(x[c.k])}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="empty">${esc(empty || t('empty'))}</td></tr>`;
    $('.tcount', host).textContent = r.length + ' / ' + rows.length;
  };
  draw();
  const s = $('.search', host); s && (s.oninput = debounce(() => { q = s.value; draw(); }, 150));
  $$('th', host).forEach(th => th.onclick = () => { const i = +th.dataset.i; sortD = sortK === i ? -sortD : 1; sortK = i; draw(); });
  onRow && body.addEventListener('click', e => { if (e.target.closest('button,a,input')) return; const tr = e.target.closest('tr[data-i]'); tr && onRow(rows[+tr.dataset.i], e); });
  $('[data-csv]', host) && ($('[data-csv]', host).onclick = () => dl((csvName || title || 'kaya') + '.csv', toCSV(cols.filter(c => !c.nocsv).map(c => ({ ...c, label: c.label ?? t(c.k) })), rows)));
  $('[data-print]', host) && ($('[data-print]', host).onclick = () => printHtml(`<h2>${esc(title || '')}</h2>` + $('.tscroll', host).innerHTML));
  return { redraw: (nr) => { if (nr) rows = nr; draw(); } };
}

// ---------- printing ----------
export function printHtml(html, { receipt = false } = {}) {
  let area = $('#print-area'); if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.appendChild(area); }
  area.className = receipt ? 'receipt-mode w' + (S.boot?.settings?.receipt_width || 80) : 'a4-mode';
  area.innerHTML = html;
  document.body.classList.add('printing');
  setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('printing'), 400); }, 120);
}

// ---------- autocomplete picker ----------
export function picker(input, { source, label = x => x.name, sub = x => '', onPick, min = 0 }) {
  const box = document.createElement('div'); box.className = 'ac-box'; input.parentElement.style.position = 'relative'; input.parentElement.appendChild(box);
  let items = [], idx = 0;
  const render = async () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < min) { box.hidden = true; return; }
    const all = await source();
    items = all.filter(x => !q || (label(x) + ' ' + sub(x) + ' ' + (x.sku || '') + ' ' + (x.barcode || '') + ' ' + (x.phone || '')).toLowerCase().includes(q)).slice(0, 12);
    idx = 0; box.hidden = !items.length;
    box.innerHTML = items.map((x, i) => `<div class="ac-item ${i === idx ? 'on' : ''}" data-i="${i}"><b>${esc(label(x))}</b><small>${esc(sub(x))}</small></div>`).join('');
  };
  input.addEventListener('input', debounce(render, 120));
  input.addEventListener('focus', render);
  input.addEventListener('blur', () => setTimeout(() => (box.hidden = true), 180));
  input.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown') { idx = Math.min(items.length - 1, idx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); e.preventDefault(); }
    else if (e.key === 'Enter') { if (items[idx]) { e.preventDefault(); e.stopPropagation(); pick(items[idx]); } return; }
    else return;
    $$('.ac-item', box).forEach((n, i) => n.classList.toggle('on', i === idx));
  });
  box.addEventListener('mousedown', e => { const it = e.target.closest('.ac-item'); if (it) { e.preventDefault(); pick(items[+it.dataset.i]); } });
  function pick(x) { box.hidden = true; onPick(x); }
  return { close: () => (box.hidden = true) };
}

// ---------- tiny SVG charts ----------
export function barChart(series, { h = 160, color = 'var(--copper)' } = {}) {
  const ks = Object.keys(series), vs = Object.values(series).map(Number), max = Math.max(1, ...vs); const w = 100 / Math.max(1, ks.length);
  return `<svg class="chart" viewBox="0 0 100 ${h / 3}" preserveAspectRatio="none" role="img">${vs.map((v, i) => { const bh = (v / max) * (h / 3 - 6); return `<rect x="${i * w + w * 0.18}" y="${h / 3 - bh - 4}" width="${w * 0.64}" height="${Math.max(0.3, bh)}" rx="0.8" fill="${color}"><title>${ks[i]}: ${num(v)}</title></rect>`; }).join('')}</svg><div class="chart-x">${ks.map((k, i) => `<span>${i % 2 ? '' : k.slice(5)}</span>`).join('')}</div>`;
}
export function hbars(obj, fmt = v => num(v)) {
  const e = Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 8); const max = Math.max(1, ...e.map(x => Math.abs(x[1])));
  return e.length ? `<div class="hbars">${e.map(([k, v]) => `<div class="hb"><span class="hb-l">${esc(k)}</span><span class="hb-bar"><i style="width:${Math.abs(v) / max * 100}%"></i></span><span class="hb-v">${fmt(v)}</span></div>`).join('')}</div>` : `<p class="muted">${t('empty')}</p>`;
}

// ---------- Code128-B barcode (SVG) ----------
const C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
export function barcodeSVG(text, h = 40) {
  text = String(text || ''); const codes = [104]; for (const ch of text) codes.push(Math.max(0, Math.min(94, ch.charCodeAt(0) - 32)));
  let sum = 104; for (let i = 1; i < codes.length; i++) sum += codes[i] * i; codes.push(sum % 103); codes.push(106);
  let x = 10, bars = ''; for (const c of codes) { const p = C128[c]; for (let i = 0; i < p.length; i++) { const w = +p[i]; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${h}"/>`; x += w; } }
  return `<svg class="bc" viewBox="0 0 ${x + 10} ${h}" preserveAspectRatio="none"><g fill="#000">${bars}</g></svg>`;
}

// show/hide password buttons (mobile friendly)
export function eyeToggles(root = document) {
  root.querySelectorAll('input[type=password]:not([data-eye])').forEach(i => {
    i.dataset.eye = '1'; const w = document.createElement('span'); w.className = 'pw-wrap'; i.parentNode.insertBefore(w, i); w.appendChild(i);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.tabIndex = -1; b.textContent = '👁'; b.setAttribute('aria-label', 'show password');
    b.onclick = () => { const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? '🙈' : '👁'; i.focus(); };
    w.appendChild(b);
  });
}

// ---- 21.4 shared helpers ----
export const waPhone = ph => String(ph || '').replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '964');
export function waFill(tpl, vars) { return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m); }
/** product list price in base currency (USD-priced items auto-convert at today's rate) */
export function basePriceOf(p, field = 'price') {
  const v = +p[field] || 0; const c = p.price_currency || ''; if (!c || c === base()) return v;
  const r = rateOf(c); return r ? Math.round(v * r) : v;
}
