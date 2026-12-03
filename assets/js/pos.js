// Kaya 21 — Point of Sale: barcode/scale/serial/gold/recipe items, multi-currency split payments, holds, tables + kitchen, shifts, offline queue
import { S, t, api, $, $$, esc, money, num, qtyf, can, list, invalidate, modal, toast, fail, errText, uuid, rateOf, base, picker, debounce, printHtml, barcodeSVG, today, curSym, hue, initials, table, statusChip, basePriceOf, waPhone, waFill } from './core.js';

export const routes = { pos: posView, shifts: shiftsView };

const P = { cart: newCart(), products: [], cats: [], cat: '', mode: 'store', wh: localStorage.getItem('kaya_pos_wh') || '' };
function newCart() { return { lines: [], customer: null, priceList: 'retail', disc: 0, coupon: '', note: '', table: null, holdId: null, sent: {} }; }

// ---------- offline queue ----------
const QK = 'kaya_queue';
export const queueSize = () => (JSON.parse(localStorage.getItem(QK) || '[]')).length;
function enqueue(doc) { const q = JSON.parse(localStorage.getItem(QK) || '[]'); q.push(doc); localStorage.setItem(QK, JSON.stringify(q)); window.dispatchEvent(new Event('kaya:queue')); }
let syncing = false;
export async function syncQueue() {
  if (syncing || !S.token) return; const q = JSON.parse(localStorage.getItem(QK) || '[]'); if (!q.length) return;
  syncing = true;
  try {
    const res = await api('sync', { docs: q });
    const ok = new Set(res.filter(r => r.ok).map(r => r.client_uuid));
    const bad = res.filter(r => !r.ok);
    const rest = q.filter(d => !ok.has(d.client_uuid) && !bad.some(b => b.client_uuid === d.client_uuid));
    if (bad.length) { const f = JSON.parse(localStorage.getItem(QK + '_failed') || '[]'); localStorage.setItem(QK + '_failed', JSON.stringify(f.concat(q.filter(d => bad.some(b => b.client_uuid === d.client_uuid)).map(d => ({ ...d, _error: bad.find(b => b.client_uuid === d.client_uuid).error }))))); toast(bad.length + ' × ' + errText({ code: bad[0].error }), 'bad', 7000); }
    localStorage.setItem(QK, JSON.stringify(rest));
    if (ok.size) toast(`${t('synced')}: ${ok.size}`, 'good');
  } catch (e) { /* still offline */ }
  syncing = false; window.dispatchEvent(new Event('kaya:queue'));
}

// ---------- pricing ----------
export function goldPrice(p) { const r = S.boot.settings.gold_rates || {}; const w = +p.weight_g || 0; const mk = p.making_type === 'fixed' ? +p.making_charge || 0 : w * (+p.making_charge || 0); return Math.round(w * (+r[p.karat] || 0) + mk + (+p.stone_value || 0)); }
function unitPrice(p) {
  if (p.gold_priced) return goldPrice(p);
  const wholesale = P.cart.priceList === 'wholesale' || P.cart.customer?.price_list === 'wholesale';
  return wholesale && +p.wholesale_price ? basePriceOf(p, 'wholesale_price') : basePriceOf(p);
}
function totals() {
  const sub = P.cart.lines.reduce((a, l) => a + l.qty * l.price * (1 - (l.discount || 0) / 100), 0);
  let net = sub * (1 - (P.cart.disc || 0) / 100);
  let cp = 0; const promo = P.cart._promo; if (promo) { cp = promo.kind === 'pct' ? net * promo.value / 100 : Math.min(net, +promo.value); net -= cp; }
  const tax = S.boot.settings.tax_inclusive ? 0 : P.cart.lines.reduce((a, l) => a + l.qty * l.price * (1 - (l.discount || 0) / 100) * (net / (sub || 1)) * ((l.tax ?? S.boot.settings.default_tax ?? 0) / 100), 0);
  const svc = P.cart.table ? net * (+S.boot.settings.service_charge_pct || 0) / 100 : 0;
  return { sub, discount: sub - net, tax, svc, total: Math.round((net + tax + svc) * 100) / 100, items: P.cart.lines.reduce((a, l) => a + l.qty, 0) };
}

// ---------- view ----------
async function posView(host) {
  const b = S.boot;
  P.wh = b.warehouses.some(w => w.id === P.wh) ? P.wh : b.warehouses[0]?.id;
  const restaurant = (b.settings.industries || []).some(k => ['restaurant', 'hospitality'].includes(k));
  host.innerHTML = `<div class="pos">
    <section class="pos-left">
      <div class="pos-bar"><input id="pos-q" class="search big" placeholder="${esc(t('scan_or_search'))}" autocomplete="off" dir="auto">
        ${restaurant ? `<div class="seg sm"><button data-mode="store" class="${P.mode === 'store' ? 'on' : ''}">${t('retail_mode')}</button><button data-mode="tables" class="${P.mode === 'tables' ? 'on' : ''}">${t('table_mode')}</button></div>` : ''}
        <select id="pos-pl" class="mini"><option value="retail">${t('retail')}</option><option value="wholesale" ${P.cart.priceList === 'wholesale' ? 'selected' : ''}>${t('wholesale')}</option></select>
        ${b.warehouses.length > 1 ? `<select id="pos-wh" class="mini">${b.warehouses.map(w => `<option value="${w.id}" ${w.id === P.wh ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select>` : ''}</div>
      <div class="chips cats" id="pos-cats"></div><div class="pgrid" id="pos-grid"></div>
    </section>
    <section class="pos-right">
      <div class="pos-cust"><input id="pos-cust" placeholder="☺ ${esc(t('walk_in'))} (F4)" autocomplete="off"><button class="icon-btn" id="pos-newcust" title="${t('new')}">＋</button><span id="pos-table" class="chip info" hidden></span></div>
      <div class="cart" id="cart"></div>
      <div class="pos-sum" id="pos-sum"></div>
      <div class="pos-actions"><button class="btn ghost" id="a-hold" title="F8">⏸ ${t('hold')}</button><button class="btn ghost" id="a-holds">☰ ${t('holds')}</button><button class="btn ghost" id="a-disc">% ${t('discount')}</button><button class="btn ghost" id="a-coupon">🏷 ${t('coupon')}</button><button class="btn ghost" id="a-note">✎</button><button class="btn ghost" id="a-clear">✕</button></div>
      <div class="row gap"><button class="btn ghost" id="a-kitchen" hidden>🍳 ${t('send_kitchen')}</button><button class="btn pay" id="a-pay">${t('pay')} <span id="pay-amt"></span> <kbd>F9</kbd></button></div>
      <div class="pos-foot"><button class="btn ghost sm" id="a-shift"></button><a class="btn ghost sm" href="#/docs/sales">↩ ${t('returns')}</a><span class="muted sm" id="pos-user">${esc(b.user.name)}</span></div>
    </section></div>`;
  await loadProducts();
  bind(host);
  renderCats(); renderGrid(); renderCart(); renderShift();
  if (P.mode === 'tables') renderTables();
  $('#pos-q').focus();
}

async function loadProducts(force) {
  try { P.products = (await list('product', force, { with_stock: 1, warehouse_id: P.wh })).filter(p => p.active !== false && !p.ingredient && !p.archived); }
  catch (e) { P.products = JSON.parse(localStorage.getItem('kaya_products_' + S.boot.company) || '[]'); }
  P.cats = [...new Set(P.products.map(p => p.category).filter(Boolean))];
}
function renderCats() { $('#pos-cats').innerHTML = [['', t('all')], ...P.cats.map(c => [c, c])].map(([v, l]) => `<button class="chip-btn ${P.cat === v ? 'on' : ''}" data-cat="${esc(v)}">${esc(l)}</button>`).join(''); }
function renderGrid(q = '') {
  if (P.mode === 'tables') return renderTables();
  q = q.toLowerCase();
  const items = P.products.filter(p => (!P.cat || p.category === P.cat) && (!q || (p.name + ' ' + (p.sku || '') + ' ' + (p.barcode || '') + ' ' + (p.brand || '') + ' ' + (p.generic_name || '') + ' ' + (p.isbn || '')).toLowerCase().includes(q))).slice(0, 120);
  $('#pos-grid').innerHTML = items.length ? items.map(p => {
    const st = p._stock ?? 0; const svc = ['service', 'recipe'].includes(p.type);
    return `<button class="pcard" data-pid="${p.id}">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : `<span class="pimg" style="--h:${hue(p.category || p.name)}">${esc(initials(p.name))}</span>`}
      <span class="pname">${esc(p.name)}</span><span class="pmeta"><b>${money(unitPrice(p))}</b>${svc ? '' : `<small class="${st <= (+p.min_stock || 0) ? 'bad-t' : 'muted'}">${qtyf(st)}</small>`}</span>
      ${p.track === 'serial' ? '<i class="tag">IMEI</i>' : p.track === 'batch' ? '<i class="tag">EXP</i>' : p.gold_priced ? `<i class="tag gold">${esc(p.karat)}K</i>` : ''}${p.rx_required ? '<i class="tag rx">Rx</i>' : ''}</button>`;
  }).join('') : `<div class="cart-empty"><span>▦</span>${t('empty')}${can('products.edit') ? `<a class="btn primary sm" href="#/products">＋ ${t('products')}</a>` : ''}</div>`;
}
function renderTables() {
  list('table').then(async tables => {
    const holds = await list('hold', true);
    $('#pos-grid').innerHTML = `<div class="tables">${tables.map(tb => { const h = holds.find(x => x.table === tb.name); const tot = h ? (h.cart?.lines || []).reduce((a, l) => a + l.qty * l.price, 0) : 0;
      return `<button class="tbl ${h ? 'busy' : ''} ${P.cart.table === tb.name ? 'on' : ''}" data-table="${esc(tb.name)}"><b>${esc(tb.name)}</b><small>${esc(tb.area || '')} · ${tb.seats || ''}👤</small>${h ? `<span>${money(tot)}</span>` : ''}</button>`; }).join('')}</div>`;
  });
}

function lineHtml(l, i) {
  return `<div class="cline" data-i="${i}"><div class="cl-main"><b>${esc(l.name)}</b><small class="muted">${money(l.price)}${l.unit ? ' / ' + esc(l.unit) : ''}${l.discount ? ` · -${l.discount}%` : ''}${l.serials?.length ? ' · ' + esc(l.serials.join(', ')) : ''}${l.note ? ' · ✎ ' + esc(l.note) : ''}</small></div>
    <div class="qty"><button data-q="-1">−</button><input data-qty value="${l.qty}" inputmode="decimal"><button data-q="1">＋</button></div>
    <b class="cl-tot">${money(l.qty * l.price * (1 - (l.discount || 0) / 100))}</b><button class="icon-btn sm" data-edit>⋯</button></div>`;
}
function renderCart() {
  const c = P.cart; const T = totals();
  $('#cart').innerHTML = c.lines.length ? c.lines.map(lineHtml).join('') : `<div class="cart-empty"><span>🛒</span>${t('cart_empty')}</div>`;
  $('#pos-sum').innerHTML = `<div><span>${t('subtotal')} (${qtyf(T.items)})</span><b>${money(T.sub)}</b></div>${T.discount > 0.001 ? `<div class="good-t"><span>${t('discount')}${c.coupon ? ' · ' + esc(c.coupon) : ''}</span><b>−${money(T.discount)}</b></div>` : ''}${T.tax > 0.001 ? `<div><span>${t('tax')}</span><b>${money(T.tax)}</b></div>` : ''}${T.svc > 0.001 ? `<div><span>${t('service_charge')}</span><b>${money(T.svc)}</b></div>` : ''}
    <div class="grand"><span>${t('total')}</span><b>${money(T.total)}</b></div>${base() !== 'USD' && rateOf('USD') ? `<div class="muted sm"><span>USD</span><span>≈ $${num(T.total / rateOf('USD'), 2)}</span></div>` : ''}`;
  $('#pay-amt').textContent = c.lines.length ? money(T.total) : '';
  const tb = $('#pos-table'); tb.hidden = !c.table; tb.textContent = '🍽 ' + (c.table || '');
  $('#a-kitchen').hidden = !c.table;
  $('#pos-cust').value = c.customer ? c.customer.name : '';
  if (c.table) saveTableHold();
}
const saveTableHold = debounce(async () => {
  const c = P.cart; if (!c.table) return;
  const data = { name: 'Table ' + c.table, table: c.table, cart: { ...c, _promo: undefined } };
  if (!c.lines.length && c.holdId) { await api('delete', { id: c.holdId }).catch(() => {}); c.holdId = null; return; }
  if (!c.lines.length) return;
  try { const r = await api('save', { entity: 'hold', data: c.holdId ? { id: c.holdId, ...data } : data }); c.holdId = r.id; } catch {}
}, 700);

function renderShift() { const s = S.boot.shift; const btn = $('#a-shift'); btn.textContent = s ? '● ' + t('close_shift') : '○ ' + t('open_shift'); btn.classList.toggle('good-t', !!s); }

// ---------- add items ----------
async function addProduct(p, qty = 1, extra = {}) {
  if (!p) return;
  const line = { pid: p.id, name: p.name, qty, price: extra.price ?? unitPrice(p), discount: 0, unit: p.unit || '', track: p.track, rx: !!p.rx_required, age: !!p.age_restricted, tax: p.tax_pct ?? null, serials: [], warranty: p.warranty_months };
  if (p.track === 'serial') {
    const avail = await api('available_serials', { product_id: p.id, warehouse_id: P.wh }).catch(() => []);
    const taken = new Set(P.cart.lines.flatMap(l => l.serials || []));
    const free = avail.filter(s => !taken.has(s));
    const picked = await serialDialog(p, free); if (!picked?.length) return;
    line.serials = picked; line.qty = picked.length;
    P.cart.lines.push(line);
  } else {
    const ex = P.cart.lines.find(l => l.pid === p.id && !l.serials?.length && l.price === line.price && !l.note && !extra.price);
    if (ex) ex.qty = Math.round((ex.qty + qty) * 1000) / 1000; else P.cart.lines.push(line);
  }
  renderCart(); beep();
}
function serialDialog(p, free) {
  return new Promise(res => {
    const m = modal(t('select_serials') + ' — ' + p.name, `<input class="search" id="sq" placeholder="IMEI…" dir="ltr" autofocus><div class="serial-list">${free.map(s => `<label class="check-row"><input type="checkbox" value="${esc(s)}"><span dir="ltr">${esc(s)}</span></label>`).join('') || `<p class="muted">${t('empty')}</p>`}</div>`, { foot: `<button class="btn primary" id="ok">${t('add')}</button>`, onClose: () => res(null) });
    m.$('#sq').onkeydown = e => { if (e.key === 'Enter') { const v = e.target.value.trim(); const cb = m.$$('input[type=checkbox]').find(c => c.value === v); if (cb) { cb.checked = true; e.target.value = ''; } else toast(t('err_serial_not_available'), 'bad'); } };
    m.$('#sq').oninput = e => m.$$('.check-row').forEach(r => r.hidden = !r.textContent.includes(e.target.value.trim()));
    m.$('#ok').onclick = () => { const v = m.$$('input[type=checkbox]:checked').map(c => c.value); m.el.remove(); res(v); };
  });
}
function scan(code) {
  code = code.trim(); if (!code) return false;
  const s = S.boot.settings;
  let p = P.products.find(x => x.barcode === code || x.sku === code || (x.barcodes || '').split(',').map(z => z.trim()).includes(code) || x.isbn === code);
  if (p) { addProduct(p); return true; }
  const pre = String(s.scale_prefix || ''); const id = +s.scale_item_digits || 5, vd = +s.scale_value_digits || 5;
  if (pre && code.length >= pre.length + id + vd && code.startsWith(pre)) {
    const item = code.substr(pre.length, id), val = +code.substr(pre.length + id, vd);
    p = P.products.find(x => x.plu === item || (x.plu && x.plu.padStart(id, '0') === item));
    if (p) { const pr = unitPrice(p); const qty = s.scale_value_type === 'price' ? Math.round(val / pr * 1000) / 1000 : val / 1000; addProduct(p, qty); return true; }
  }
  if (/^\d{6,14}$/.test(code) && can('products.edit')) { quickCreate(code); return true; }
  return false;
}
async function quickCreate(barcode) {
  const m = modal('＋ ' + t('product') + ' · ' + barcode, `<p class="muted">${t('qc_d')}</p><div class="grid-form"><label class="fld" style="grid-column:1/-1"><span>${t('name')}</span><input id="n" autofocus></label><label class="fld"><span>${t('price')}</span><input id="p" type="number" step="any"></label>${can('cost.view') ? `<label class="fld"><span>${t('cost')}</span><input id="c" type="number" step="any"></label>` : ''}${can('inventory.adjust') ? `<label class="fld"><span>${t('on_hand')}</span><input id="q" type="number" step="any" value="1"></label>` : ''}<label class="fld"><span>${t('category')}</span><input id="cat" list="qc-cats"><datalist id="qc-cats">${P.cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label></div>`, { foot: `<button class="btn primary" id="ok">${t('save')} + ${t('add')}</button>` });
  m.$('#ok').onclick = async () => { const name = m.$('#n').value.trim(); if (!name) return; try { const pr = await api('save', { entity: 'product', data: { name, barcode, sku: barcode, price: +m.$('#p').value || 0, cost: +(m.$('#c')?.value || 0), category: m.$('#cat').value, type: 'stock', track: 'none', unit: 'دانە', active: true } }); const q = +(m.$('#q')?.value || 0); if (q > 0) await api('post', { doc: { type: 'opening_stock', warehouse_id: P.wh, lines: [{ product_id: pr.id, qty: q, price: +(m.$('#c')?.value || 0) }], client_uuid: uuid() } }); invalidate('product'); pr._stock = q; P.products.unshift(pr); m.close(); addProduct(pr); renderGrid(); } catch (e) { fail(e); } };
}
let actx; function beep() { try { actx = actx || new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 1150; g.gain.value = 0.04; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.06); } catch {} }

// ---------- events ----------
function bind(host) {
  const q = $('#pos-q');
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (scan(q.value)) { q.value = ''; renderGrid(); } else { const first = $('.pcard'); if (first) { addProduct(P.products.find(p => p.id === first.dataset.pid)); q.value = ''; renderGrid(); } } } });
  q.addEventListener('input', debounce(() => renderGrid(q.value), 120));
  $('#pos-cats').onclick = e => { const b = e.target.closest('[data-cat]'); if (!b) return; P.cat = b.dataset.cat; renderCats(); renderGrid(q.value); };
  $('#pos-grid').onclick = e => {
    const c = e.target.closest('[data-pid]'); if (c) { addProduct(P.products.find(p => p.id === c.dataset.pid)); return; }
    const tb = e.target.closest('[data-table]'); if (tb) selectTable(tb.dataset.table);
  };
  $$('[data-mode]').forEach(b => b.onclick = () => { P.mode = b.dataset.mode; $$('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); renderGrid(); });
  $('#pos-pl').onchange = e => { P.cart.priceList = e.target.value; P.cart.lines.forEach(l => { const p = P.products.find(x => x.id === l.pid); if (p && !l.manual) l.price = unitPrice(p); }); renderGrid(q.value); renderCart(); };
  $('#pos-wh') && ($('#pos-wh').onchange = async e => { P.wh = e.target.value; localStorage.setItem('kaya_pos_wh', P.wh); invalidate('product'); await loadProducts(true); renderGrid(); });
  picker($('#pos-cust'), { source: () => list('customer'), sub: c => [c.phone, c.city].filter(Boolean).join(' · '), onPick: c => { P.cart.customer = c.walk_in ? null : c; if (c.price_list === 'wholesale') { P.cart.priceList = 'wholesale'; $('#pos-pl').value = 'wholesale'; P.cart.lines.forEach(l => { const p = P.products.find(x => x.id === l.pid); if (p && !l.manual) l.price = unitPrice(p); }); } renderCart(); q.focus(); } });
  $('#pos-cust').addEventListener('change', e => { if (!e.target.value) { P.cart.customer = null; renderCart(); } });
  $('#pos-newcust').onclick = quickCustomer;
  $('#cart').addEventListener('click', e => {
    const row = e.target.closest('.cline'); if (!row) return; const l = P.cart.lines[+row.dataset.i];
    const d = e.target.closest('[data-q]'); if (d) { if (l.serials?.length) return toast(t('select_serials'), 'warn'); l.qty = Math.max(0, Math.round((l.qty + +d.dataset.q) * 1000) / 1000); if (!l.qty) P.cart.lines.splice(+row.dataset.i, 1); renderCart(); }
    if (e.target.closest('[data-edit]')) editLine(+row.dataset.i);
  });
  $('#cart').addEventListener('change', e => { if (!e.target.matches('[data-qty]')) return; const i = +e.target.closest('.cline').dataset.i; const v = Number(e.target.value.replace(',', '.')); if (v > 0 && !P.cart.lines[i].serials?.length) P.cart.lines[i].qty = v; else if (v <= 0) P.cart.lines.splice(i, 1); renderCart(); });
  $('#a-clear').onclick = () => { if (P.cart.table) P.cart.lines = []; else P.cart = newCart(); renderCart(); };
  $('#a-disc').onclick = async () => { const v = await askNum(t('discount') + ' %', P.cart.disc); if (v == null) return; if (v > S.boot.max_discount) toast(t('err_discount_limit') + ' (' + S.boot.max_discount + '%)', 'warn'); P.cart.disc = Math.max(0, Math.min(100, v)); renderCart(); };
  $('#a-coupon').onclick = couponDlg;
  $('#a-note').onclick = async () => { const m = modal(t('note'), `<textarea id="n" rows="3">${esc(P.cart.note)}</textarea>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` }); m.$('#ok').onclick = () => { P.cart.note = m.$('#n').value; m.close(); }; };
  $('#a-hold').onclick = holdCart; $('#a-holds').onclick = holdsDlg;
  $('#a-pay').onclick = payDlg; $('#a-kitchen').onclick = sendKitchen; $('#a-shift').onclick = shiftDlg;
  const keys = e => {
    if (!document.body.classList.contains('pos-mode') || document.querySelector('.modal-wrap')) return;
    if (e.key === 'F2') { e.preventDefault(); q.focus(); q.select(); } else if (e.key === 'F9') { e.preventDefault(); payDlg(); } else if (e.key === 'F4') { e.preventDefault(); $('#pos-cust').focus(); } else if (e.key === 'F8') { e.preventDefault(); holdCart(); }
  };
  document.removeEventListener('keydown', window.__posKeys || (() => {})); window.__posKeys = keys; document.addEventListener('keydown', keys);
}
function askNum(label, def = 0) { return new Promise(res => { const m = modal(label, `<input type="number" step="any" id="v" value="${def}" class="big" autofocus>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>`, onClose: () => res(null) }); const ok = () => { const v = +m.$('#v').value; m.el.remove(); res(v); }; m.$('#ok').onclick = ok; m.$('#v').onkeydown = e => e.key === 'Enter' && ok(); }); }
function editLine(i) {
  const l = P.cart.lines[i];
  const m = modal(l.name, `<div class="grid-form"><label class="fld"><span>${t('qty')}</span><input id="q" type="number" step="any" value="${l.qty}" ${l.serials?.length ? 'disabled' : ''}></label>
    <label class="fld"><span>${t('price')}</span><input id="p" type="number" step="any" value="${l.price}" ${can('pos.price_override') ? '' : 'disabled'}></label>
    <label class="fld"><span>${t('discount')} % (≤ ${S.boot.max_discount})</span><input id="d" type="number" step="any" value="${l.discount || 0}" ${can('pos.discount') ? '' : 'disabled'}></label>
    <label class="fld" style="grid-column:1/-1"><span>${t('note')}</span><input id="n" value="${esc(l.note || '')}"></label></div>`,
    { foot: `<button class="btn danger" id="rm">${t('delete')}</button><button class="btn primary" id="ok">${t('save')}</button>` });
  m.$('#ok').onclick = () => { if (!l.serials?.length) l.qty = Math.max(0.001, +m.$('#q').value); const np = +m.$('#p').value; if (np !== l.price) { l.price = np; l.manual = true; } l.discount = Math.max(0, Math.min(100, +m.$('#d').value)); l.note = m.$('#n').value; m.close(); renderCart(); };
  m.$('#rm').onclick = () => { P.cart.lines.splice(i, 1); m.close(); renderCart(); };
}
async function quickCustomer() {
  const m = modal(t('customer') + ' — ' + t('new'), `<div class="grid-form"><label class="fld"><span>${t('name')}</span><input id="n" required></label><label class="fld"><span>${t('phone')}</span><input id="p" dir="ltr" inputmode="tel"></label><label class="fld"><span>${t('city')}</span><input id="c"></label></div>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
  m.$('#ok').onclick = async () => { try { const c = await api('save', { entity: 'customer', data: { name: m.$('#n').value, phone: m.$('#p').value, city: m.$('#c').value, points: 0 } }); invalidate('customer'); P.cart.customer = c; m.close(); renderCart(); } catch (e) { fail(e); } };
}
async function couponDlg() {
  const code = await new Promise(res => { const m = modal(t('coupon'), `<input id="c" class="big" dir="ltr" value="${esc(P.cart.coupon)}" autofocus>`, { foot: `<button class="btn ghost" id="rm">✕</button><button class="btn primary" id="ok">${t('save')}</button>`, onClose: () => res(null) }); m.$('#ok').onclick = () => { const v = m.$('#c').value.trim(); m.el.remove(); res(v); }; m.$('#rm').onclick = () => { m.el.remove(); res(''); }; });
  if (code == null) return;
  if (!code) { P.cart.coupon = ''; P.cart._promo = null; return renderCart(); }
  const promos = await list('promotion', true).catch(() => []);
  const pr = promos.find(x => String(x.code || '').toLowerCase() === code.toLowerCase() && x.active);
  if (!pr) return toast(t('err_coupon_invalid'), 'bad');
  P.cart.coupon = pr.code; P.cart._promo = pr; renderCart();
}

// ---------- holds & tables ----------
async function holdCart() {
  if (!P.cart.lines.length) return;
  if (P.cart.table) return toast('🍽 ' + P.cart.table, 'info');
  await api('save', { entity: 'hold', data: { name: (P.cart.customer?.name || t('walk_in')) + ' · ' + new Date().toLocaleTimeString().slice(0, 5), cart: { ...P.cart, _promo: undefined } } });
  P.cart = newCart(); renderCart(); toast(t('hold') + ' ✓', 'good');
}
async function holdsDlg() {
  const holds = (await list('hold', true)).filter(h => !h.table);
  const m = modal(t('holds'), holds.length ? `<div class="stack">${holds.map(h => `<div class="row between card pad sm"><div><b>${esc(h.name)}</b><br><small class="muted">${h.cart.lines.length} × · ${money(h.cart.lines.reduce((a, l) => a + l.qty * l.price, 0))}</small></div><div class="row gap"><button class="btn primary sm" data-r="${h.id}">${t('open')}</button><button class="btn ghost sm" data-d="${h.id}">✕</button></div></div>`).join('')}</div>` : `<p class="muted">${t('empty')}</p>`);
  m.el.onclick = async e => {
    const r = e.target.closest('[data-r]'), d = e.target.closest('[data-d]');
    if (r) { const h = holds.find(x => x.id === r.dataset.r); if (P.cart.lines.length) await holdCart(); P.cart = { ...newCart(), ...h.cart, holdId: null }; await api('delete', { id: h.id }); m.close(); renderCart(); }
    if (d) { await api('delete', { id: d.dataset.d }); d.closest('.row.between').remove(); }
  };
}
async function selectTable(name) {
  const holds = await list('hold', true); const h = holds.find(x => x.table === name);
  P.cart = h ? { ...newCart(), ...h.cart, holdId: h.id, table: name } : { ...newCart(), table: name };
  P.mode = 'store'; $$('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === 'store'));
  renderGrid(); renderCart();
}
async function sendKitchen() {
  const c = P.cart; const lines = c.lines.map(l => ({ product_id: l.pid, name: l.name, qty: l.qty - (c.sent[l.pid + (l.note || '')] || 0), note: l.note || '' })).filter(l => l.qty > 0);
  if (!lines.length) return toast('✓', 'info');
  try { await api('post', { doc: { type: 'kot', table: c.table, lines, note: c.note, client_uuid: uuid() } }); lines.forEach(l => c.sent[l.product_id + l.note] = (c.sent[l.product_id + l.note] || 0) + l.qty); renderCart(); toast('🍳 ' + t('send_kitchen') + ' ✓', 'good'); }
  catch (e) { fail(e); }
}

// ---------- payment ----------
function payDlg() {
  const c = P.cart; if (!c.lines.length) return;
  const T = totals(); const b = S.boot;
  const boxes = b.cashboxes; const rows = [];
  const rowRate = r => { if (r.gc) return 1; const bx = boxes.find(x => x.id === r.box); return bx.currency === base() ? 1 : rateOf(bx.currency); };
  const needRx = c.lines.some(l => l.rx), needAge = c.lines.some(l => l.age);
  const keepPrint = localStorage.getItem('kaya_print') != null ? localStorage.getItem('kaya_print') !== '0' : S.boot.settings.pos_auto_print !== false;
  const usdR = rateOf('USD'); const showUsd = S.boot.settings.show_usd_total !== false && base() !== 'USD' && usdR;
  const QC = base() === 'IQD' ? [...new Set([...[1000, 5000, 10000, 25000, 50000].map(u => Math.ceil(T.total / u) * u), ...(S.boot.settings.pos_quick_cash || []).map(Number)])].filter(v => v > T.total).sort((x, y) => x - y).slice(0, 5) : [...new Set([5, 10, 20, 50, 100].map(u => Math.ceil(T.total / u) * u))].filter(v => v > T.total).slice(0, 5);
  const m = modal(t('pay') + ' · ' + money(T.total) + (showUsd ? ` ≈ $${num(T.total / usdR, 2)}` : ''), `<div class="pay">
    <div class="pay-boxes">${boxes.map(x => `<button class="pbox" data-box="${x.id}"><b>${esc(x.name)}</b><small>${esc(x.currency)} ${x.kind && x.kind !== 'cash' ? '· ' + esc(x.kind) : ''}</small></button>`).join('')}<button class="pbox gcb" data-gc><b>🎁 ${t('giftcard')}</b><small>${t('code')}</small></button></div>
    <div class="qcash"><button class="qc" data-qc="exact">${t('total')} ✓</button>${QC.map(v => `<button class="qc" data-qc="${v}">${num(v)}</button>`).join('')}</div>
    <div id="prow" class="prows"></div>
    <div class="pay-sum"><div><span>${t('total')}</span><b>${money(T.total)}</b></div><div><span>${t('paid')}</span><b id="ps-paid"></b></div><div class="big"><span id="ps-l"></span><b id="ps-v"></b></div></div>
    ${needRx ? `<label class="fld"><span>℞ ${t('prescription_no')}</span><input id="rx" required></label>` : ''}${needAge ? `<label class="fld check"><input type="checkbox" id="age"><span>🔞 ${t('age_ok')}</span></label>` : ''}
    <div id="credit-box" hidden class="card pad sm warn-bg"><b>${t('credit_sale')}</b> — ${esc(c.customer?.name || t('err_customer_required_for_credit'))}<label class="fld"><span>${t('installments_n')}</span><input id="inst" type="number" min="0" value="0"></label></div>
    <label class="fld check"><input type="checkbox" id="prt" ${keepPrint ? 'checked' : ''}><span>⎙ ${t('print_receipt')}</span></label></div>`,
    { wide: true, foot: `<button class="btn pay block" id="done">${t('complete_sale')} ⏎</button>` });
  const draw = () => {
    m.$('#prow').innerHTML = rows.map((r, i) => { if (r.gc) return `<div class="prow gc"><b>🎁 ${esc(r.gc)}</b><input type="number" step="any" data-i="${i}" value="${r.amount}" dir="ltr"><small class="muted">${t('balance')}: ${money(r.bal)}</small><button class="icon-btn sm" data-rm="${i}">✕</button></div>`; const bx = boxes.find(x => x.id === r.box); return `<div class="prow"><b>${esc(bx.name)}</b><input type="number" step="any" data-i="${i}" value="${r.amount}" dir="ltr">${bx.currency !== base() ? `<small class="muted">≈ ${money(r.amount * rateOf(bx.currency))} @ ${num(rateOf(bx.currency))}</small>` : ''}<button class="icon-btn sm" data-rm="${i}">✕</button></div>`; }).join('');
    const paid = rows.reduce((a, r) => a + r.amount * rowRate(r), 0);
    const diff = paid - T.total;
    m.$('#ps-paid').textContent = money(paid);
    m.$('#ps-l').textContent = diff >= -0.5 ? t('change') : t('remaining');
    m.$('#ps-v').textContent = money(Math.abs(diff)); m.$('#ps-v').className = diff >= -0.5 ? 'good-t' : 'bad-t';
    m.$('#credit-box').hidden = diff >= -0.5;
  };
  const remainingIn = cur => { const paid = rows.reduce((a, r) => a + r.amount * rowRate(r), 0); const rem = Math.max(0, T.total - paid); const v = cur === base() ? rem : rem / rateOf(cur); return cur === 'IQD' ? Math.ceil(v) : Math.ceil(v * 100) / 100; };
  const cashBox = boxes.find(x => x.currency === base() && (x.kind || 'cash') === 'cash') || boxes[0];
  const dropAuto = () => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i].auto) rows.splice(i, 1); };
  const refill = () => { const r = remainingIn(base()); if (r > 0 && cashBox) rows.push({ box: cashBox.id, amount: r, auto: true }); };
  const addGiftCard = async () => {
    const code = await new Promise(res => { const q = modal('🎁 ' + t('giftcard'), `<input id="g" class="code-input" dir="ltr" placeholder="GC-XXXX-XXXX" autofocus>`, { foot: `<button class="btn primary" id="ok">${t('add')}</button>`, onClose: () => res(null) }); const ok = () => { const v = q.$('#g').value.trim(); q.el.remove(); res(v); }; q.$('#ok').onclick = ok; q.$('#g').onkeydown = ev => ev.key === 'Enter' && ok(); });
    if (!code) return;
    const g = (await list('giftcard', true).catch(() => [])).find(x => String(x.code).toLowerCase() === code.toLowerCase() && x.active);
    if (!g || +g.balance <= 0) return toast(t('err_giftcard_invalid'), 'bad');
    if (rows.some(r => r.gc === g.code)) return;
    dropAuto(); rows.unshift({ gc: g.code, bal: +g.balance, amount: Math.min(+g.balance, remainingIn(base())) }); refill(); draw();
  };
  m.$('.pay-boxes').onclick = async e => { if (e.target.closest('[data-gc]')) return addGiftCard(); const bt = e.target.closest('[data-box]'); if (!bt) return; const bx = boxes.find(x => x.id === bt.dataset.box); if (bx.currency !== base() && !rateOf(bx.currency)) return toast(t('err_no_rate') + ' ' + bx.currency, 'bad'); dropAuto(); const ex = rows.find(r => r.box === bx.id); if (ex) ex.amount += remainingIn(bx.currency); else rows.push({ box: bx.id, amount: remainingIn(bx.currency) }); draw(); m.$(`[data-i="${rows.findIndex(r => r.box === bx.id)}"]`)?.select(); };
  m.$('#prow').oninput = e => { const i = e.target.dataset.i; if (i != null) { rows[+i].amount = +e.target.value || 0; rows[+i].auto = false; const keep = e.target.selectionStart; draw(); const el = m.$(`[data-i="${i}"]`); el.focus(); try { el.setSelectionRange(keep, keep); } catch {} } };
  m.$('.qcash').onclick = e => { const b = e.target.closest('[data-qc]'); if (!b || !cashBox) return; dropAuto(); for (let i = rows.length - 1; i >= 0; i--) if (rows[i].box === cashBox.id) rows.splice(i, 1); rows.push({ box: cashBox.id, amount: b.dataset.qc === 'exact' ? remainingIn(base()) : +b.dataset.qc }); draw(); };
  m.$('#prow').onclick = e => { const r = e.target.closest('[data-rm]'); if (r) { rows.splice(+r.dataset.rm, 1); draw(); } };
  if (cashBox) rows.push({ box: cashBox.id, amount: remainingIn(cashBox.currency), auto: true });
  draw();
  let busy = false;
  const done = async () => {
    if (busy) return;
    const reqOver = +S.boot.settings.pos_require_customer_over || 0; if (reqOver && T.total > reqOver && !c.customer) return toast(t('require_customer_over') + ': ' + money(reqOver), 'warn');
    busy = true; m.$('#done').disabled = true;
    localStorage.setItem('kaya_print', m.$('#prt').checked ? '1' : '0');
    const doc = { type: 'sale', client_uuid: uuid(), date: today(), warehouse_id: P.wh, party_id: c.customer?.id || null, price_list: c.priceList, discount_pct: c.disc || 0, coupon: c.coupon || undefined, note: c.note, table: c.table || undefined,
      service_charge_pct: c.table ? +S.boot.settings.service_charge_pct || 0 : 0, prescription: m.$('#rx')?.value || undefined, age_verified: m.$('#age')?.checked || undefined, channel: 'pos',
      lines: c.lines.map(l => ({ product_id: l.pid, qty: l.qty, price: l.price, discount: l.discount || 0, serials: l.serials, note: l.note || '', unit: l.unit })),
      payments: rows.filter(r => r.amount > 0).map(r => { if (r.gc) return { giftcard: r.gc, amount: r.amount }; const bx = boxes.find(x => x.id === r.box); return { cashbox_id: bx.id, currency: bx.currency, amount: r.amount, method: bx.kind || 'cash', rate: bx.currency === base() ? 1 : rateOf(bx.currency) }; }) };
    const inst = +(m.$('#inst')?.value || 0);
    if (inst > 0) doc.installments = inst;
    let res, offline = false;
    try { res = await api('post', { doc }); }
    catch (e) {
      if (e.code === 'network') { enqueue(doc); offline = true; res = { number: 'OFF-' + doc.client_uuid.slice(0, 6).toUpperCase(), date: doc.date, data: { lines: doc.lines.map((l, i) => ({ ...l, name: c.lines[i].name, total: l.qty * l.price * (1 - l.discount / 100) })), payments: doc.payments.map(p => ({ ...p, cashbox: boxes.find(x => x.id === p.cashbox_id).name })), party_name: c.customer?.name || '', user_name: S.boot.user.name }, total: T.total, currency: base() }; }
      else { busy = false; m.$('#done').disabled = false; return fail(e); }
    }
    if (inst > 0 && !offline && c.customer) {
      const remaining = res.total_base - (res.paid_base - (res.data.change_base || 0)); const per = Math.ceil(remaining / inst); const sched = [];
      for (let i = 1; i <= inst; i++) { const d = new Date(); d.setMonth(d.getMonth() + i); sched.push({ due: d.toISOString().slice(0, 10), amount: i === inst ? remaining - per * (inst - 1) : per, paid: 0 }); }
      api('save', { entity: 'installment', data: { name: res.number + ' · ' + c.customer.name, customer_id: c.customer.id, customer_name: c.customer.name, doc_id: res.id, doc_number: res.number, total: remaining, months: inst, schedule: sched, status: 'open' } }).catch(() => {});
    }
    if (c.holdId) api('delete', { id: c.holdId }).catch(() => {});
    m.close();
    if (m.$('#prt').checked) printReceipt(res, offline);
    P.cart = newCart(); renderCart(); invalidate('product'); loadProducts(true).then(() => renderGrid());
    toast(`✓ ${res.number}${res.data?.change_base ? ' · ' + t('change') + ': ' + money(res.data.change_base) : ''}`, offline ? 'warn' : 'good', 5000);
    $('#pos-q').focus();
  };
  m.$('#done').onclick = done;
  m.el.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.matches('textarea')) { e.preventDefault(); done(); } });
}

export function receiptHtml(d, offline = false) {
  const s = S.boot.settings; const co = S.boot.companies.find(c => c.id === S.boot.company);
  const data = d.data || {}; const cur = d.currency || base();
  return `<div class="rcpt"><div class="r-c">${s.logo && s.receipt_logo !== false ? `<img class="r-logo" src="${esc(s.logo)}" alt="">` : ''}<b class="r-name">${esc(s.company_display || co?.name || '')}</b>${s.receipt_header ? `<div>${esc(s.receipt_header)}</div>` : ''}${s.phone ? `<div dir="ltr">${esc(s.phone)}</div>` : ''}${s.address ? `<div>${esc(s.address)}</div>` : ''}</div>
  <div class="r-meta"><span>${t('number')}: <b dir="ltr">${esc(d.number)}</b></span><span>${esc(d.date)} ${new Date().toLocaleTimeString('en-GB').slice(0, 5)}</span><span>${t('user')}: ${esc(data.user_name || '')}</span>${data.party_name ? `<span>${t('customer')}: ${esc(data.party_name)}</span>` : ''}${data.table ? `<span>🍽 ${esc(data.table)}</span>` : ''}</div>
  <table class="r-lines">${(data.lines || []).map(l => `<tr><td colspan="3">${esc(l.name)}${l.serials?.length ? `<div class="r-s" dir="ltr">${esc(l.serials.join(', '))}</div>` : ''}${l.warranty_months ? `<div class="r-s">${t('warranty_until')}: ${new Date(Date.now() + l.warranty_months * 2629800000).toISOString().slice(0, 10)}</div>` : ''}${l.karat ? `<div class="r-s">${esc(l.karat)}K · ${esc(l.weight_g)}g</div>` : ''}</td></tr><tr class="r-n"><td>${qtyf(l.qty)} × ${num(l.price, cur === 'IQD' ? 0 : 2)}</td><td></td><td>${num(l.total ?? l.qty * l.price, cur === 'IQD' ? 0 : 2)}</td></tr>`).join('')}</table>
  <div class="r-tot"><div class="r-g"><span>${t('total')}</span><b>${money(d.total, cur)}</b></div>${(data.payments || []).map(p => `<div><span>${esc(p.cashbox)}</span><span>${money(p.amount, p.currency)}</span></div>`).join('')}${data.change_base ? `<div><span>${t('change')}</span><span>${money(data.change_base)}</span></div>` : ''}${d.status === 'unpaid' || d.status === 'partial' ? `<div><span>${t('credit_sale')}</span><span>${money(d.total_base - (d.paid_base - (data.change_base || 0)))}</span></div>` : ''}</div>
  ${offline ? `<div class="r-c"><b>OFFLINE — ${t('offline_q')}</b></div>` : ''}
  <div class="r-c">${barcodeSVG(d.number, 34)}<div>${esc(s.receipt_footer || '')}</div><small>Kaya POS 21 · kayapc.org</small></div></div>`;
}
export function printReceipt(d, offline) { printHtml(receiptHtml(d, offline), { receipt: true }); }

// ---------- shifts ----------
function shiftDlg() {
  const s = S.boot.shift; const boxes = S.boot.cashboxes.filter(x => (x.kind || 'cash') === 'cash');
  if (!s) {
    const m = modal(t('open_shift'), `<p class="muted">${t('opening_cash')}</p>${boxes.map(x => `<label class="fld"><span>${esc(x.name)} (${x.currency})</span><input type="number" step="any" data-box="${x.id}" value="0"></label>`).join('')}`, { foot: `<button class="btn primary" id="ok">${t('open_shift')}</button>` });
    m.$('#ok').onclick = async () => { const op = {}; m.$$('[data-box]').forEach(i => op[i.dataset.box] = +i.value || 0); try { const r = await api('shift_open', { opening: op }); S.boot.shift = { id: r.id, opening: JSON.stringify(op) }; m.close(); renderShift(); toast('✓', 'good'); } catch (e) { fail(e); } };
  } else {
    const m = modal(t('close_shift'), `<p class="muted">${t('counted')}</p>${boxes.map(x => `<label class="fld"><span>${esc(x.name)} (${x.currency})</span><input type="number" step="any" data-box="${x.id}"></label>`).join('')}<label class="fld"><span>${t('note')}</span><input id="note"></label>`, { foot: `<button class="btn primary" id="ok">${t('close_shift')}</button>` });
    m.$('#ok').onclick = async () => {
      const ct = {}; m.$$('[data-box]').forEach(i => ct[i.dataset.box] = +i.value || 0);
      try { const r = await api('shift_close', { counted: ct, note: m.$('#note').value }); S.boot.shift = null; m.close(); renderShift(); showZ(r); } catch (e) { fail(e); }
    };
  }
}
function showZ(r) {
  const name = id => S.boot.cashboxes.find(x => x.id === id)?.name || id;
  const html = `<h3>Z — ${t('close_shift')}</h3><table class="dt"><thead><tr><th>${t('cashbox')}</th><th>${t('expected')}</th><th>${t('counted')}</th><th>${t('difference')}</th></tr></thead><tbody>${Object.keys(r.expected).map(k => `<tr><td>${esc(name(k))}</td><td>${num(r.expected[k])}</td><td>${num(r.counted[k] || 0)}</td><td class="${r.diff[k] < 0 ? 'bad-t' : r.diff[k] > 0 ? 'warn-t' : 'good-t'}">${num(r.diff[k])}</td></tr>`).join('')}</tbody></table>`;
  const m = modal('Z-Report', html, { foot: `<button class="btn primary" id="p">${t('print')}</button>` }); m.$('#p').onclick = () => printHtml(`<div class="rcpt">${html}<p>${esc(S.boot.user.name)} · ${new Date().toLocaleString()}</p></div>`, { receipt: true });
}
async function shiftsView(host) {
  const rows = await api('shifts');
  const name = id => S.boot.cashboxes.find(x => x.id === id)?.name || id;
  host.innerHTML = `<div class="page-head"><h1>${t('shifts')}</h1></div><div id="tb"></div>`;
  table($('#tb'), { cols: [{ k: 'user_name', label: t('user') }, { k: 'opened_at', label: t('open') }, { k: 'closed_at', label: t('close') }, { k: 'status', fmt: v => statusChip(v === 'open' ? 'open' : 'closed') },
    { k: 'counted', label: t('difference'), fmt: (v, r) => { if (r.status !== 'closed') return ''; const e = JSON.parse(r.expected || '{}'), c = JSON.parse(v || '{}'); return Object.keys(e).map(k => { const d = (c[k] || 0) - e[k]; return `<span class="${Math.abs(d) < 0.5 ? 'good-t' : 'bad-t'}">${esc(name(k))}: ${num(d)}</span>`; }).join('<br>'); } }], rows });
}
