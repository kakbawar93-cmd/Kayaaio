// Kaya 21 — master data: generic entities, products, parties, stock, counts, serials, labels, CRM pipeline, campaigns, HR
import { S, t, api, $, $$, esc, money, num, qtyf, can, list, invalidate, modal, toast, fail, base, formHtml, readForm, table, confirmDlg, printHtml, barcodeSVG, today, monthStart, dl, uuid, statusChip, docType, hue, initials, picker, basePriceOf, waPhone, waFill } from './core.js';
import { IND, PRODUCT_FIELDS } from './industry.js';
import { moneyDialog } from './finance.js';

export const routes = { e: entityView, products: productsView, product: productView, parties: partiesView, party: partyView, stock: stockView, batches: batchesView, count: countView, serial: serialView, labels: labelsView, kanban: kanbanView, campaigns: campaignsView, attendance: attendanceView, payroll: payrollView };

const sel = (arr) => arr.map(x => Array.isArray(x) ? x : [x, t('s_' + x) !== 's_' + x ? t('s_' + x) : x]);
export const customFields = entity => ((S.boot?.settings?.custom_fields || {})[entity] || []).map(f => ({ k: 'cf_' + f.key, label: f.label, type: f.type === 'select' ? 'select' : f.type, opts: f.type === 'select' ? [['', '—'], ...String(f.options || '').split(',').map(o => [o.trim(), o.trim()])] : undefined }));
const withCF = (defs) => { for (const [e, d] of Object.entries(defs)) { const cf = customFields(e); if (cf.length) d.f = [...d.f, ...cf]; } return defs; };
export const ENT = () => withCF(ENT0());
const ENT0 = () => {
  const curs = S.boot.settings.currencies.map(c => [c, c]);
  return {
    category: { title: 'categories', f: [{ k: 'name', req: 1 }, { k: 'parent', label: t('parent') }] },
    customer: { title: 'customers', f: [{ k: 'name', req: 1 }, { k: 'phone', dir: 'ltr' }, { k: 'city' }, { k: 'address' }, { k: 'group', type: 'select', opts: [['retail', t('retail')], ['wholesale', t('wholesale')], ['vip', 'VIP'], ['company', t('company')]] }, { k: 'price_list', type: 'select', opts: [['retail', t('retail')], ['wholesale', t('wholesale')]] }, { k: 'credit_limit', type: 'money' }, { k: 'email', dir: 'ltr' }, { k: 'birthday', label: '🎂', type: 'date' }, { k: 'national_id', label: 'ID', dir: 'ltr' }, { k: 'note', type: 'textarea', span: 2 }] },
    supplier: { title: 'suppliers', f: [{ k: 'name', req: 1 }, { k: 'phone', dir: 'ltr' }, { k: 'city' }, { k: 'address' }, { k: 'payment_terms', type: 'number' }, { k: 'credit_limit', type: 'money' }, { k: 'email', dir: 'ltr' }, { k: 'note', type: 'textarea', span: 2 }] },
    employee: { title: 'employees', f: [{ k: 'name', req: 1 }, { k: 'phone', dir: 'ltr' }, { k: 'position', label: t('position_t') }, { k: 'department', label: 'Dept' }, { k: 'salary', type: 'money' }, { k: 'allowances', type: 'money' }, { k: 'hired_at', label: t('date'), type: 'date' }, { k: 'status', type: 'select', opts: [['active', t('active')], ['left', '✕']] }, { k: 'national_id', label: 'ID', dir: 'ltr' }, { k: 'commission_pct', label: t('commission') + ' %', type: 'number' }, { k: 'note', type: 'textarea', span: 2 }] },
    leave: { title: 'leave', f: [{ k: 'name', label: t('employees'), req: 1 }, { k: 'kind', type: 'select', opts: [['annual', 'Annual / ساڵانە'], ['sick', 'Sick / نەخۆشی'], ['unpaid', 'Unpaid / بێ مووچە']] }, { k: 'from', type: 'date' }, { k: 'to', type: 'date' }, { k: 'status', type: 'select', opts: sel([['pending', '⏳'], ['approved', '✓'], ['rejected', '✕']]) }, { k: 'note' }] },
    promotion: { title: 'promotions', f: [{ k: 'name', req: 1 }, { k: 'code', dir: 'ltr', label: t('coupon') }, { k: 'kind', type: 'select', opts: [['pct', '%'], ['fixed', base()]] }, { k: 'value', type: 'number' }, { k: 'min_total', label: 'Min ' + t('total'), type: 'money' }, { k: 'starts', label: t('from'), type: 'date' }, { k: 'ends', label: t('to'), type: 'date' }, { k: 'active', type: 'bool', def: true }] },
    ticket: { title: 'tickets', f: [{ k: 'title', label: t('title'), req: 1 }, { k: 'customer_name', label: t('customer') }, { k: 'phone', dir: 'ltr' }, { k: 'priority', type: 'select', opts: [['normal', 'Normal'], ['high', 'High ⚠'], ['urgent', 'Urgent 🔥']] }, { k: 'status', type: 'select', opts: [['open', t('s_open')], ['in_progress', t('s_preparing')], ['resolved', t('s_closed')]] }, { k: 'note', type: 'textarea', span: 2 }] },
    lead: { title: 'leads', f: [{ k: 'name', req: 1 }, { k: 'phone', dir: 'ltr' }, { k: 'stage', label: t('stage'), type: 'select', opts: [['new', t('s_new')], ['contacted', '☎'], ['proposal', t('t_quote')], ['won', '✓ Won'], ['lost', '✕ Lost']] }, { k: 'value', type: 'money', label: t('value') }, { k: 'source' }, { k: 'note', type: 'textarea', span: 2 }] },
    asset: { title: 'assets_t', f: [{ k: 'name', req: 1 }, { k: 'category', label: t('category') }, { k: 'cost', type: 'money' }, { k: 'purchase_date', label: t('date'), type: 'date' }, { k: 'life_years', label: t('life'), type: 'number' }, { k: 'salvage', label: t('salvage'), type: 'money' }, { k: 'accumulated', label: t('acc_dep'), type: 'money' }, { k: 'location', label: t('address') }, { k: 'serial', label: 'Serial', dir: 'ltr' }, { k: 'note', type: 'textarea', span: 2 }] },
    vehicle: { title: 'Vehicles', f: [{ k: 'name', req: 1 }, { k: 'plate', dir: 'ltr' }, { k: 'vin', label: 'VIN', dir: 'ltr' }, { k: 'model' }, { k: 'year', type: 'number' }, { k: 'driver' }, { k: 'mileage', type: 'number' }, { k: 'insurance_until', type: 'date' }, { k: 'registration_until', type: 'date' }, { k: 'owner', label: t('customer') }] },
    property: { title: 'Properties', f: [{ k: 'name', req: 1 }, { k: 'kind', type: 'select', opts: [['apartment', 'Apartment / شوقە'], ['house', 'House / خانوو'], ['land', 'Land / زەوی'], ['shop', 'Shop / دووکان'], ['office', 'Office / ئۆفیس']] }, { k: 'city' }, { k: 'address' }, { k: 'area_m2', label: 'm²', type: 'number' }, { k: 'rooms', type: 'number' }, { k: 'price', type: 'money' }, { k: 'rent', type: 'money' }, { k: 'currency', type: 'select', opts: curs }, { k: 'owner', label: 'Owner' }, { k: 'status', type: 'select', opts: [['available', '✓ Available'], ['reserved', '⏳ Reserved'], ['rented', 'Rented'], ['sold', 'Sold']] }, { k: 'agent_commission_pct', label: t('commission') + ' %', type: 'number' }] },
    lease: { title: 'Leases', f: [{ k: 'name', req: 1 }, { k: 'property', label: 'Property' }, { k: 'tenant', label: t('customer') }, { k: 'phone', dir: 'ltr' }, { k: 'start', label: t('from'), type: 'date' }, { k: 'end', label: t('to'), type: 'date' }, { k: 'rent', type: 'money' }, { k: 'currency', type: 'select', opts: curs }, { k: 'deposit', type: 'money' }, { k: 'cycle', type: 'select', opts: [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']] }, { k: 'status', type: 'select', opts: [['active', t('active')], ['ended', '✕']] }] },
    tradein: { title: 'Trade-ins', f: [{ k: 'name', label: 'Device', req: 1 }, { k: 'imei', label: 'IMEI', dir: 'ltr' }, { k: 'condition', type: 'select', opts: [['A', 'A — like new'], ['B', 'B — good'], ['C', 'C — fair'], ['D', 'D — parts']] }, { k: 'customer_name', label: t('customer') }, { k: 'phone', dir: 'ltr' }, { k: 'offered', type: 'money', label: 'Offer' }, { k: 'status', type: 'select', opts: [['offered', 'Offered'], ['accepted', '✓ Accepted'], ['rejected', '✕ Rejected']] }, { k: 'note', type: 'textarea', span: 2 }] },
    prescription: { title: 'Prescriptions', f: [{ k: 'name', label: 'Patient', req: 1 }, { k: 'number', label: t('prescription_no'), dir: 'ltr' }, { k: 'doctor' }, { k: 'date', type: 'date' }, { k: 'phone', dir: 'ltr' }, { k: 'items', type: 'textarea', span: 2 }] },
    event: { title: 'Events & catering', f: [{ k: 'name', req: 1 }, { k: 'customer_name', label: t('customer') }, { k: 'phone', dir: 'ltr' }, { k: 'date', type: 'date' }, { k: 'guests', type: 'number' }, { k: 'deposit', type: 'money' }, { k: 'total', type: 'money' }, { k: 'status', type: 'select', opts: [['booked', 'Booked'], ['confirmed', '✓'], ['done', 'Done'], ['cancelled', '✕']] }, { k: 'menu', type: 'textarea', span: 2 }] },
    hawala: { title: 'Hawala / remittances', f: [{ k: 'name', label: 'Sender', req: 1 }, { k: 'receiver' }, { k: 'phone', dir: 'ltr' }, { k: 'city' }, { k: 'amount', type: 'money' }, { k: 'currency', type: 'select', opts: curs }, { k: 'fee', type: 'money', label: t('commission') }, { k: 'code', dir: 'ltr' }, { k: 'agent' }, { k: 'status', type: 'select', opts: [['pending', '⏳ Pending'], ['paid', '✓ Paid out'], ['cancelled', '✕']] }] },
    route: { title: 'Routes / van sales', f: [{ k: 'name', req: 1 }, { k: 'driver' }, { k: 'vehicle' }, { k: 'days' }, { k: 'warehouse', label: t('warehouse') }, { k: 'customers', type: 'textarea', span: 2 }] },
    delivery: { title: 'Deliveries', f: [{ k: 'name', req: 1 }, { k: 'phone', dir: 'ltr' }, { k: 'address', span: 2 }, { k: 'driver' }, { k: 'date', type: 'date' }, { k: 'cod_amount', label: 'COD', type: 'money' }, { k: 'fee', type: 'money' }, { k: 'tracking', dir: 'ltr' }, { k: 'status', type: 'select', opts: [['pending', '⏳'], ['out', '🚚 Out'], ['delivered', '✓ Delivered'], ['failed', '✕ Failed'], ['returned', '↩ Returned']] }] },
    project: { title: 'Projects', f: [{ k: 'name', req: 1 }, { k: 'customer_name', label: t('customer') }, { k: 'start', type: 'date' }, { k: 'end', type: 'date' }, { k: 'budget', type: 'money' }, { k: 'status', type: 'select', opts: [['planned', 'Planned'], ['active', t('active')], ['done', 'Done']] }, { k: 'note', type: 'textarea', span: 2 }] },
    contract: { title: 'Contracts', f: [{ k: 'name', req: 1 }, { k: 'party' }, { k: 'start', type: 'date' }, { k: 'end', type: 'date' }, { k: 'value', type: 'money' }, { k: 'note', type: 'textarea', span: 2 }] },
    rental: { title: 'Rentals', f: [{ k: 'name', label: 'Item', req: 1 }, { k: 'customer_name', label: t('customer') }, { k: 'phone', dir: 'ltr' }, { k: 'start', type: 'date' }, { k: 'end', type: 'date' }, { k: 'rate', type: 'money' }, { k: 'deposit', type: 'money' }, { k: 'status', type: 'select', opts: [['reserved', 'Reserved'], ['out', 'Out'], ['returned', '✓ Returned'], ['late', '⚠ Late']] }] },
    table: { title: 'tables', f: [{ k: 'name', req: 1 }, { k: 'seats', type: 'number' }, { k: 'area' }] },
    installment: { title: 'installments', f: [{ k: 'name', req: 1 }, { k: 'customer_name', label: t('customer') }, { k: 'total', type: 'money' }, { k: 'months', type: 'number' }, { k: 'status', type: 'select', opts: [['open', t('s_open')], ['closed', t('s_closed')]] }] },
    branch: { title: 'branch', f: [{ k: 'name', req: 1 }, { k: 'code', dir: 'ltr' }, { k: 'city' }, { k: 'address' }, { k: 'phone', dir: 'ltr' }] },
    warehouse: { title: 'warehouse', f: [{ k: 'name', req: 1 }, { k: 'code', dir: 'ltr' }, { k: 'branch_id', label: t('branch'), type: 'ref', ref: 'branch' }, { k: 'is_van', label: '🚚 Van', type: 'bool' }] },
    cashbox: { title: 'cashbox', f: [{ k: 'name', req: 1 }, { k: 'currency', type: 'select', opts: curs }, { k: 'kind', type: 'select', opts: [['cash', 'Cash / نەختینە'], ['bank', 'Bank / Card / FIB'], ['wallet', 'Wallet — ZainCash, FastPay, AsiaPay, Qi']] }, { k: 'account', type: 'select', opts: [['1100', '1100 ' + t('cash')], ['1200', '1200 Bank']] }, { k: 'branch_id', label: t('branch'), type: 'ref', ref: 'branch' }] },
  };
};
async function hydrateRefs(fields) { for (const f of fields) if (f.type === 'ref') f.items = await list(f.ref); return fields; }

export async function editEntity(entity, row = {}, after) {
  const def = ENT()[entity]; const fields = await hydrateRefs(def.f.map(f => ({ ...f })));
  const m = modal((row.id ? t('edit') : t('new')) + ' · ' + t(def.title), `<form>${formHtml(fields, row)}</form>`, { wide: fields.length > 6, foot: `${row.id ? `<button class="btn danger" id="del">${t('delete')}</button>` : ''}<button class="btn primary" id="ok">${t('save')}</button>` });
  m.$('#ok').onclick = async () => { const d = readForm(m.el, fields); if (fields.some(f => f.req && !d[f.k])) return toast(t('name') + ' *', 'warn'); try { const r = await api('save', { entity, data: { ...row, ...d } }); invalidate(entity); m.close(); toast(t('saved'), 'good'); after && after(r); } catch (e) { fail(e); } };
  m.$('#del') && (m.$('#del').onclick = async () => { if (!await confirmDlg(row.name || '')) return; try { await api('delete', { id: row.id }); invalidate(entity); m.close(); after && after(null); } catch (e) { fail(e); } });
}

async function entityView(host, [entity]) {
  const def = ENT()[entity]; if (!def) throw new Error('unknown');
  const rows = await list(entity, true);
  const cols = def.f.filter(f => f.type !== 'textarea').slice(0, 7).map(f => ({ k: f.k, label: f.label ?? t(f.k), cls: f.type === 'money' || f.type === 'number' ? 'num' : '', fmt: f.type === 'money' ? v => v ? num(v) : '' : f.type === 'bool' ? v => v ? '✓' : '' : f.type === 'select' ? v => esc((f.opts.find(o => o[0] == v) || [, v ?? ''])[1]) : f.type === 'ref' ? v => esc((f.items || []).find(x => x.id === v)?.name || '') : undefined }));
  host.innerHTML = `<div class="page-head"><h1>${esc(t(def.title))}</h1><button class="btn primary" id="add">＋ ${t('new')}</button></div><div id="tb"></div>`;
  await hydrateRefs(def.f);
  const redraw = () => entityView(host, [entity]);
  table($('#tb'), { rows, cols, csvName: entity, onRow: r => entity === 'installment' ? installmentView(r, redraw) : editEntity(entity, r, redraw) });
  $('#add').onclick = () => editEntity(entity, {}, redraw);
}
function installmentView(r, redraw) {
  const m = modal(r.name, `<p>${esc(r.customer_name)} · ${money(r.total)} · ${r.months}×</p><table class="dt"><thead><tr><th>#</th><th>${t('date')}</th><th class="num">${t('amount')}</th><th class="num">${t('paid')}</th><th></th></tr></thead><tbody>${(r.schedule || []).map((s, i) => `<tr class="${s.paid >= s.amount ? 'muted' : s.due < today() ? 'bad-t' : ''}"><td>${i + 1}</td><td>${esc(s.due)}</td><td class="num">${money(s.amount)}</td><td class="num">${money(s.paid)}</td><td>${s.paid >= s.amount ? '✓' : `<button class="btn primary sm" data-pay="${i}">${t('receive_payment')}</button>`}</td></tr>`).join('')}</tbody></table>`, { wide: true });
  m.el.onclick = async e => { const b = e.target.closest('[data-pay]'); if (!b) return; const i = +b.dataset.pay; const s = r.schedule[i];
    moneyDialog('payment_in', { party_id: r.customer_id, amount: s.amount - s.paid, account: '1350', note: r.name + ' #' + (i + 1) }, async () => { s.paid = s.amount; const done = r.schedule.every(x => x.paid >= x.amount); await api('save', { entity: 'installment', data: { id: r.id, schedule: r.schedule, status: done ? 'closed' : 'open' } }); m.close(); redraw(); }); };
}

// ---------- products ----------
function productFields() {
  const inds = S.boot.settings.industries || [];
  const extra = [...new Set(inds.flatMap(k => IND[k]?.fields || []))].map(k => PRODUCT_FIELDS[k]).filter(Boolean);
  const cats = (S.cache['category{}'] || []).map(c => [c.name, c.name]);
  return [
    { section: t('general') }, { k: 'name', req: 1, span: 2 }, { k: 'sku', dir: 'ltr' }, { k: 'barcode', dir: 'ltr' }, { k: 'category', type: cats.length ? 'select' : 'text', opts: [['', '—'], ...cats] }, { k: 'brand' }, { k: 'unit', def: 'دانە' },
    { k: 'type', label: t('ptype'), type: 'select', opts: [['stock', t('t_stock')], ['service', t('t_service')], ['recipe', t('t_recipe')], ['non_stock', t('t_non_stock')]] },
    { k: 'track', type: 'select', opts: [['none', t('track_none')], ['batch', t('track_batch')], ['serial', t('track_serial')]] },
    { section: t('price') }, { k: 'price', type: 'money', req: 1 }, ...((S.boot.settings.currencies || []).length > 1 ? [{ k: 'price_currency', label: t('price_currency'), type: 'select', def: S.boot.settings.default_price_currency || '', opts: [['', S.boot.settings.base_currency], ...(S.boot.settings.currencies || []).filter(c => c !== S.boot.settings.base_currency).map(c => [c, c])] }] : []), { k: 'wholesale_price', type: 'money' }, ...(can('cost.view') ? [{ k: 'cost', type: 'money' }] : []), { k: 'tax_pct', label: t('tax') + ' %', type: 'number' }, { k: 'min_stock', type: 'number' }, { k: 'reorder_qty', label: 'Reorder qty', type: 'number' },
    ...(extra.length ? [{ section: t('nav_industries') }, ...extra] : []),
    ...(customFields('product').length ? [{ section: t('custom_fields') }, ...customFields('product')] : []),
    { section: t('more') }, { k: 'image', span: 2, dir: 'ltr', ph: 'https://…' }, { k: 'barcodes', label: t('barcode') + ' +', dir: 'ltr', ph: 'code1, code2' }, { k: 'active', type: 'bool', def: true }, { k: 'hidden_online', label: '🛒 ✕ Online', type: 'bool' }, { k: 'description', label: t('details'), type: 'textarea', span: 2 },
  ];
}
export async function editProduct(row = { active: true, type: 'stock', track: 'none', unit: 'دانە' }, after) {
  await list('category'); const fields = productFields(); const all = await list('product');
  const recipe = [...(row.recipe || [])];
  const m = modal((row.id ? t('edit') : t('new')) + ' · ' + t('product'), `<form>${formHtml(fields, row)}</form><div id="rec" class="card pad sm"></div>`, { wide: true, foot: `${row.id ? `<button class="btn danger" id="del">${t('delete')}</button><button class="btn ghost" id="dup">⧉</button>` : ''}<button class="btn primary" id="ok">${t('save')}</button>` });
  const drawRec = () => {
    const show = m.$('[name=type]').value === 'recipe'; m.$('#rec').hidden = !show; if (!show) return;
    m.$('#rec').innerHTML = `<b>${t('recipe')}</b>${recipe.map((c, i) => `<div class="prow"><span>${esc(all.find(p => p.id === c.product_id)?.name || '?')}</span><input type="number" step="any" data-ri="${i}" value="${c.qty}"><button type="button" class="icon-btn sm" data-rrm="${i}">✕</button></div>`).join('')}<input id="rec-add" placeholder="＋ ${t('product')}">`;
    picker(m.$('#rec-add'), { source: async () => all.filter(p => p.id !== row.id && p.type !== 'recipe'), sub: p => p.unit || '', onPick: p => { recipe.push({ product_id: p.id, qty: 1 }); drawRec(); } });
  };
  m.$('[name=type]').onchange = drawRec; drawRec();
  m.$('#rec').oninput = e => { const i = e.target.dataset.ri; if (i != null) recipe[+i].qty = +e.target.value; };
  m.$('#rec').onclick = e => { const r = e.target.closest('[data-rrm]'); if (r) { recipe.splice(+r.dataset.rrm, 1); drawRec(); } };
  if (!row.id && !row.barcode) m.$('[name=barcode]').value = '2' + String(Date.now()).slice(-11);
  m.$('#ok').onclick = async () => {
    const d = readForm(m.el, fields); if (!d.name) return toast(t('name') + ' *', 'warn');
    if (d.type === 'recipe') d.recipe = recipe;
    const cat = (S.cache['category{}'] || []).find(c => c.name === d.category); if (cat) d.category_id = cat.id;
    try { const r = await api('save', { entity: 'product', data: { ...row, ...d } }); invalidate('product'); m.close(); toast(t('saved'), 'good'); after && after(r); } catch (e) { fail(e); }
  };
  m.$('#del') && (m.$('#del').onclick = async () => { if (!await confirmDlg(row.name)) return; try { const r = await api('delete', { id: row.id }); invalidate('product'); m.close(); toast(r.archived ? 'Archived' : '✓'); after && after(null); } catch (e) { fail(e); } });
  m.$('#dup') && (m.$('#dup').onclick = () => { m.close(); const c = { ...row }; delete c.id; c.name += ' (2)'; c.barcode = ''; c.sku = (c.sku || '') + '-2'; editProduct(c, after); });
}
async function productsView(host) {
  const rows = await list('product', true, { with_stock: 1 });
  host.innerHTML = `<div class="page-head"><h1>${t('products')}</h1><div class="row gap wrap">${can('products.edit') ? `<button class="btn primary" id="add">＋ ${t('new')}</button><button class="btn ghost" id="var">${t('generate_variants')}</button><button class="btn ghost" id="imp">⤒ ${t('import_csv')}</button>` : ''}<a class="btn ghost" href="#/labels">${t('labels')}</a></div></div><div id="tb"></div>`;
  const redraw = () => productsView(host);
  table($('#tb'), { rows: rows.filter(r => !r.archived), csvName: 'products', onRow: r => location.hash = '#/product/' + r.id,
    cols: [{ k: 'image', label: '', nocsv: 1, fmt: (v, r) => v ? `<img class="thumb" src="${esc(v)}" alt="">` : `<span class="thumb pimg" style="--h:${hue(r.category || r.name)}">${esc(initials(r.name))}</span>` }, { k: 'name', fmt: (v, r) => `<b>${esc(v)}</b>${r.active === false ? ' <span class="chip muted">off</span>' : ''}` }, { k: 'sku', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'barcode', fmt: v => `<span dir="ltr" class="muted">${esc(v)}</span>` }, { k: 'category' },
      { k: 'price', cls: 'num', fmt: (v, r) => r.gold_priced ? `<span class="chip gold">${esc(r.karat)}K · ${esc(r.weight_g)}g</span>` : money(v) }, ...(can('cost.view') ? [{ k: 'cost', cls: 'num', fmt: v => num(v) }] : []),
      { k: '_stock', label: t('on_hand'), cls: 'num', fmt: (v, r) => ['service', 'recipe'].includes(r.type) ? '—' : `<b class="${v <= (+r.min_stock || 0) ? 'bad-t' : ''}">${qtyf(v)}</b>` }, { k: 'track', fmt: v => v === 'serial' ? 'IMEI' : v === 'batch' ? 'EXP' : '' }] });
  $('#add') && ($('#add').onclick = () => editProduct(undefined, redraw));
  $('#var') && ($('#var').onclick = () => variantsDlg(redraw));
  $('#imp') && ($('#imp').onclick = () => importDlg('product', redraw));
}
function variantsDlg(after) {
  const m = modal(t('generate_variants'), `<div class="grid-form"><label class="fld" style="grid-column:1/-1"><span>${t('name')}</span><input id="n" placeholder="Shirt Classic"></label><label class="fld"><span>${t('sizes')}</span><input id="s" value="S, M, L, XL"></label><label class="fld"><span>${t('colors')}</span><input id="c" value="Black, White, Blue"></label><label class="fld"><span>${t('price')}</span><input id="p" type="number"></label>${can('cost.view') ? `<label class="fld"><span>${t('cost')}</span><input id="co" type="number"></label>` : ''}<label class="fld"><span>${t('category')}</span><input id="cat"></label><label class="fld"><span>${t('brand')}</span><input id="b"></label></div><p class="muted sm" id="cnt"></p>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
  const combos = () => { const s = m.$('#s').value.split(',').map(x => x.trim()).filter(Boolean), c = m.$('#c').value.split(',').map(x => x.trim()).filter(Boolean); return s.flatMap(a => (c.length ? c : ['']).map(b => [a, b])); };
  const upd = () => m.$('#cnt').textContent = combos().length + ' × ' + t('product'); m.el.oninput = upd; upd();
  m.$('#ok').onclick = async () => {
    const base = m.$('#n').value.trim(); if (!base) return; const model = base.toUpperCase().replace(/\s+/g, '-').slice(0, 12);
    const rows = combos().map(([s, c], i) => ({ name: `${base} - ${s}${c ? ' - ' + c : ''}`, model, size: s, color: c, price: +m.$('#p').value || 0, cost: +(m.$('#co')?.value || 0), category: m.$('#cat').value, brand: m.$('#b').value, type: 'stock', track: 'none', unit: 'دانە', active: true, sku: `${model}-${s}${c ? '-' + c.slice(0, 3).toUpperCase() : ''}`, barcode: '2' + String(Date.now() + i).slice(-11) }));
    try { await api('save_many', { entity: 'product', rows }); invalidate('product'); m.close(); toast(rows.length + ' ✓', 'good'); after(); } catch (e) { fail(e); }
  };
}
export function importDlg(entity, after) {
  const m = modal(t('import_csv'), `<p class="muted">CSV: name, sku, barcode, category, brand, price, wholesale_price, cost, unit, min_stock, phone, city…</p><input type="file" id="f" accept=".csv,text/csv"><button class="btn ghost sm" id="tpl">⤓ template.csv</button><div id="pv" class="muted sm"></div>`, { foot: `<button class="btn primary" id="ok" disabled>${t('save')}</button>` });
  let rows = [];
  m.$('#tpl').onclick = () => dl(entity + '-template.csv', entity === 'product' ? 'name,sku,barcode,category,brand,price,wholesale_price,cost,unit,min_stock,track\nCable USB-C,KY-1,6200000000001,Accessories,Anker,7000,6500,3000,pcs,5,none' : 'name,phone,city,address,credit_limit\nAras,07501234567,Erbil,,500000');
  m.$('#f').onchange = async e => { const txt = await e.target.files[0].text(); const lines = txt.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean); const head = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase());
    rows = lines.slice(1).map(l => { const v = parseCsvLine(l); const o = {}; head.forEach((h, i) => { o[h] = ['price', 'wholesale_price', 'cost', 'min_stock', 'credit_limit'].includes(h) ? +v[i] || 0 : (v[i] || '').trim(); }); if (entity === 'product') { o.type = o.type || 'stock'; o.track = o.track || 'none'; o.active = true; } return o; }).filter(o => o.name);
    m.$('#pv').textContent = rows.length + ' rows'; m.$('#ok').disabled = !rows.length; };
  m.$('#ok').onclick = async () => { try { for (let i = 0; i < rows.length; i += 300) await api('save_many', { entity, rows: rows.slice(i, i + 300) }); invalidate(entity); m.close(); toast(rows.length + ' ✓', 'good'); after(); } catch (e) { fail(e); } };
}
function parseCsvLine(l) { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; }

async function productView(host, [id]) {
  const p = await api('get', { id }); const d = await api('stock_detail', { product_id: id });
  const wh = w => S.boot.warehouses.find(x => x.id === w)?.name || w;
  host.innerHTML = `<div class="page-head"><div><h1>${esc(p.name)}</h1><p class="muted" dir="ltr">${esc(p.sku || '')} · ${esc(p.barcode || '')}</p></div><div class="row gap">${can('products.edit') ? `<button class="btn primary" id="ed">${t('edit')}</button>` : ''}<a class="btn ghost" href="#/labels?p=${p.id}">${t('labels')}</a></div></div>
  <div class="kpis"><div class="kpi accent"><small>${t('price')}</small><b>${money(basePriceOf(p))}</b>${p.price_currency && p.price_currency !== base() ? `<small dir="ltr">${num(p.price, 2)} ${esc(p.price_currency)}</small>` : ''}</div><div class="kpi"><small>${t('on_hand')}</small><b>${qtyf(d.onhand)} ${esc(p.unit || '')}</b></div>${d.avg_cost != null ? `<div class="kpi"><small>${t('avg_cost')}</small><b>${money(d.avg_cost)}</b></div><div class="kpi"><small>${t('value')}</small><b>${money(d.avg_cost * d.onhand)}</b></div><div class="kpi good"><small>Margin</small><b>${p.price ? num(100 * (basePriceOf(p) - d.avg_cost) / basePriceOf(p), 1) : 0}%</b></div>` : ''}</div>
  <div class="grid2"><div id="by"></div><div id="hist"></div></div>`;
  table($('#by'), { title: t('stock'), rows: d.by, searchable: false, cols: [{ k: 'warehouse_id', label: t('warehouse'), fmt: v => esc(wh(v)) }, { k: 'batch' }, { k: 'expiry', fmt: v => v ? `<span class="${v < today() ? 'bad-t' : ''}">${esc(v)}</span>` : '' }, { k: 'serial', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'q', label: t('qty'), cls: 'num', fmt: v => qtyf(v) }] });
  table($('#hist'), { title: t('history'), rows: d.history, onRow: r => r.doc_id && (location.hash = '#/doc/' + r.doc_id), cols: [{ k: 'date' }, { k: 'number', fmt: (v, r) => `<span dir="ltr">${esc(v || '')}</span> <small class="muted">${esc(docType(r.type))}</small>` }, { k: 'warehouse_id', label: t('warehouse'), fmt: v => esc(wh(v)) }, { k: 'qty', cls: 'num', fmt: v => `<b class="${v < 0 ? 'bad-t' : 'good-t'}">${v > 0 ? '+' : ''}${qtyf(v)}</b>` }, { k: 'serial', fmt: (v, r) => esc(v || r.batch || '') }] });
  $('#ed') && ($('#ed').onclick = () => editProduct(p, () => productView(host, [id])));
}

// ---------- parties ----------
async function partiesView(host, [kind = 'customer']) {
  const r = await api('report', { name: 'parties', kind });
  host.innerHTML = `<div class="page-head"><h1>${t(kind === 'supplier' ? 'suppliers' : 'customers')}</h1><div class="row gap"><button class="btn primary" id="add">＋ ${t('new')}</button><button class="btn ghost" id="imp">⤒ ${t('import_csv')}</button><a class="btn ghost" href="#/aging?kind=${kind}">${t('aging')}</a></div></div>
  <div class="kpis"><div class="kpi accent"><small>${t(kind === 'supplier' ? 'payables' : 'receivables')}</small><b>${money(r.total)}</b></div><div class="kpi"><small>#</small><b>${r.rows.length}</b></div></div><div id="tb"></div>`;
  table($('#tb'), { rows: r.rows, csvName: kind, onRow: x => location.hash = '#/party/' + x.id,
    cols: [{ k: 'name', fmt: v => `<b>${esc(v)}</b>` }, { k: 'phone', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'city' }, { k: 'balance', cls: 'num', fmt: v => `<b class="${v > 0.5 ? 'bad-t' : v < -0.5 ? 'good-t' : 'muted'}">${money(v)}</b>` }, { k: 'credit_limit', cls: 'num', fmt: v => v ? num(v) : '' }, ...(kind === 'customer' ? [{ k: 'points', cls: 'num' }] : []), { k: 'last', label: t('date') }] });
  $('#add').onclick = () => editEntity(kind, {}, () => partiesView(host, [kind]));
  $('#imp').onclick = () => importDlg(kind, () => partiesView(host, [kind]));
}
async function partyView(host, [id]) {
  const st = await api('report', { name: 'statement', party_id: id }); const p = st.party; const kind = p._entity;
  host.innerHTML = `<div class="page-head"><div><h1>${esc(p.name)}</h1><p class="muted"><span dir="ltr">${esc(p.phone || '')}</span> · ${esc(p.city || '')}${p.points ? ' · ★ ' + p.points : ''}</p></div><div class="row gap wrap">
    ${kind === 'customer' ? `<button class="btn primary" id="rcv">${t('receive_payment')}</button><a class="btn ghost" href="#/doc/new/sale?party=${id}">＋ ${t('t_sale')}</a>` : ''}${kind === 'supplier' ? `<button class="btn primary" id="pay">${t('pay_supplier')}</button><a class="btn ghost" href="#/doc/new/purchase?party=${id}">＋ ${t('t_purchase')}</a>` : ''}
    <button class="btn ghost" id="ed">${t('edit')}</button><button class="btn ghost" id="pr">⎙ ${t('statement')}</button>${p.phone ? `<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${esc(p.phone.replace(/\D/g, '').replace(/^0/, '964'))}?text=${encodeURIComponent(`${p.name}\n${t('balance')}: ${money(st.balance)}\n${S.boot.settings.company_display || ''}`)}">💬 WhatsApp</a>` : ''}</div></div>
  <div class="kpis"><div class="kpi ${st.balance > 0.5 ? 'bad' : 'good'}"><small>${t('balance')}</small><b>${money(st.balance)}</b></div>${p.credit_limit ? `<div class="kpi"><small>${t('credit_limit')}</small><b>${money(p.credit_limit)}</b></div>` : ''}</div><div id="tb"></div>`;
  const cols = [{ k: 'date' }, { k: 'number', fmt: (v, r) => `<span dir="ltr">${esc(v || '')}</span> <small class="muted">${esc(docType(r.type))}</small>` }, { k: 'memo', label: t('note') }, { k: 'debit', cls: 'num', fmt: v => +v ? num(v) : '' }, { k: 'credit', cls: 'num', fmt: v => +v ? num(v) : '' }, { k: 'balance', cls: 'num', fmt: v => `<b>${num(v)}</b>` }];
  table($('#tb'), { title: t('statement'), rows: st.rows, cols, onRow: r => r.doc_id && (location.hash = '#/doc/' + r.doc_id) });
  const again = () => partyView(host, [id]);
  $('#rcv') && ($('#rcv').onclick = () => moneyDialog('payment_in', { party_id: id }, again));
  $('#pay') && ($('#pay').onclick = () => moneyDialog('payment_out', { party_id: id }, again));
  $('#ed').onclick = () => editEntity(kind, p, again);
  $('#pr').onclick = () => printHtml(`<div class="a4"><h2>${t('statement')} — ${esc(p.name)}</h2><p>${esc(S.boot.settings.company_display || '')} · ${today()}</p>${$('.tscroll', $('#tb')).innerHTML}<h3>${t('balance')}: ${money(st.balance)}</h3></div>`);
}

// ---------- stock / batches / count / serial / labels ----------
async function stockView(host, a, params) {
  const r = await api('report', { name: 'stock' }); const whs = S.boot.warehouses;
  host.innerHTML = `<div class="page-head"><h1>${t('stock')}</h1><div class="row gap"><label class="fld check"><input type="checkbox" id="low"><span>${t('low_stock')}</span></label>${can('purchases.create') ? `<button class="btn ghost" id="po">＋ ${t('t_po')} (${t('low_stock')})</button>` : ''}</div></div>${r.total_value != null ? `<div class="kpis"><div class="kpi accent"><small>${t('value')}</small><b>${money(r.total_value)}</b></div><div class="kpi"><small>#</small><b>${r.rows.length}</b></div><div class="kpi bad"><small>${t('low_stock')}</small><b>${r.rows.filter(x => x.low).length}</b></div></div>` : ''}<div id="tb"></div>`;
  const draw = () => table($('#tb'), { rows: $('#low').checked ? r.rows.filter(x => x.low) : r.rows, csvName: 'stock', onRow: x => location.hash = '#/product/' + x.id,
    cols: [{ k: 'name', fmt: v => `<b>${esc(v)}</b>` }, { k: 'sku', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'category' }, ...whs.map(w => ({ k: 'w_' + w.id, label: w.name, cls: 'num', csv: x => x.by_warehouse[w.id] || 0, fmt: (v, x) => qtyf(x.by_warehouse[w.id] || 0) })), { k: 'qty', label: t('total'), cls: 'num', fmt: (v, x) => `<b class="${x.low ? 'bad-t' : ''}">${qtyf(v)}</b>` }, { k: 'min_stock', cls: 'num' }, ...(r.total_value != null ? [{ k: 'avg_cost', cls: 'num', fmt: v => num(v) }, { k: 'value', cls: 'num', fmt: v => num(v) }] : [])] });
  $('#low').onchange = draw; draw();
  $('#po') && ($('#po').onclick = async () => { const low = r.rows.filter(x => x.low); if (!low.length) return; const prods = await list('product'); const lines = low.map(x => { const p = prods.find(y => y.id === x.id); return { product_id: x.id, qty: Math.max(1, (+p?.reorder_qty || (+x.min_stock * 2)) - x.qty), price: +p?.cost || 0 }; });
    try { const d = await api('post', { doc: { type: 'po', lines, note: 'Auto reorder' } }); location.hash = '#/doc/' + d.id; } catch (e) { fail(e); } });
}
async function batchesView(host, a, params) {
  host.innerHTML = `<div class="page-head"><h1>${t('batches')}</h1><select id="d" class="mini">${[30, 60, 90, 180, 365, 3650].map(d => `<option value="${d}" ${d === 90 ? 'selected' : ''}>≤ ${d} ${t('days')}</option>`).join('')}</select></div><div id="tb"></div>`;
  const load = async () => { const r = await api('report', { name: 'batches', days: $('#d').value });
    table($('#tb'), { rows: r.rows, csvName: 'expiry', onRow: x => location.hash = '#/product/' + x.product_id, cols: [{ k: 'product', fmt: v => `<b>${esc(v)}</b>` }, { k: 'batch', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'expiry' }, { k: 'days_left', cls: 'num', fmt: v => `<span class="chip ${v < 0 ? 'bad' : v < 30 ? 'bad' : v < 90 ? 'warn' : 'good'}">${v}</span>` }, { k: 'qty', cls: 'num', fmt: v => qtyf(v) }, { k: 'warehouse_id', label: t('warehouse'), fmt: v => esc(S.boot.warehouses.find(w => w.id === v)?.name || '') }] }); };
  $('#d').onchange = load; await load();
}
async function countView(host) {
  const whs = S.boot.warehouses; let wh = whs[0]?.id;
  host.innerHTML = `<div class="page-head"><h1>${t('count_mode')}</h1><div class="row gap"><select id="wh" class="mini">${whs.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select><button class="btn primary" id="post">${t('post_doc')}</button></div></div><p class="muted">${t('integrity_d').split('.')[0]}.</p><input id="scan" class="search big" placeholder="${esc(t('scan_or_search'))}"><div id="tb" class="mt"></div>`;
  const counted = {};
  const load = async () => {
    const r = await api('report', { name: 'stock', warehouse_id: wh }); const prods = await list('product', true);
    const rows = r.rows.filter(x => prods.find(p => p.id === x.id)?.track !== 'serial').map(x => ({ ...x, sys: x.by_warehouse[wh] || 0 }));
    $('#tb').innerHTML = `<div class="card"><table class="dt"><thead><tr><th>${t('product')}</th><th class="num">${t('system_qty')}</th><th class="num">${t('counted_qty')}</th><th class="num">${t('difference')}</th></tr></thead><tbody>${rows.map(x => `<tr data-id="${x.id}" data-bc="${esc(x.barcode)}"><td>${esc(x.name)}<br><small class="muted" dir="ltr">${esc(x.sku)}</small></td><td class="num">${qtyf(x.sys)}</td><td class="num"><input type="number" step="any" class="n" data-c value="${counted[x.id] ?? ''}"></td><td class="num" data-d></td></tr>`).join('')}</tbody></table></div>`;
    const upd = tr => { const x = rows.find(y => y.id === tr.dataset.id); const v = tr.querySelector('[data-c]').value; const d = v === '' ? null : +v - x.sys; tr.querySelector('[data-d]').innerHTML = d == null ? '' : `<b class="${d < 0 ? 'bad-t' : d > 0 ? 'warn-t' : 'good-t'}">${d > 0 ? '+' : ''}${qtyf(d)}</b>`; counted[x.id] = v === '' ? undefined : +v; };
    $('#tb').oninput = e => { const tr = e.target.closest('tr[data-id]'); tr && upd(tr); };
    $('#scan').onkeydown = e => { if (e.key !== 'Enter') return; const tr = $(`tr[data-bc="${CSS.escape(e.target.value.trim())}"]`); if (tr) { const i = tr.querySelector('[data-c]'); i.value = (+i.value || 0) + 1; upd(tr); tr.scrollIntoView({ block: 'center' }); tr.classList.add('flash'); setTimeout(() => tr.classList.remove('flash'), 600); } e.target.value = ''; };
    $('#post').onclick = async () => {
      const lines = rows.filter(x => counted[x.id] != null && Math.abs(counted[x.id] - x.sys) > 0.0001).map(x => ({ product_id: x.id, qty: counted[x.id] - x.sys, reason: 'count' }));
      if (!lines.length) return toast('✓', 'good');
      try { const d = await api('post', { doc: { type: 'adjustment', warehouse_id: wh, reason: 'count', lines, client_uuid: uuid() } }); toast('✓ ' + d.number, 'good'); location.hash = '#/doc/' + d.id; } catch (e) { fail(e); }
    };
  };
  $('#wh').onchange = e => { wh = e.target.value; load(); }; await load();
}
async function serialView(host, a, params) {
  host.innerHTML = `<div class="page-head"><h1>${t('serial_lookup')}</h1></div><div class="card pad"><input id="s" class="search big" dir="ltr" placeholder="IMEI / Serial" value="${esc(params.s || '')}" autofocus></div><div id="out"></div>`;
  const go = async () => { const v = $('#s').value.trim(); if (!v) return; const r = await api('serial_lookup', { serial: v }); const sale = [...r.rows].reverse().find(x => x.type === 'sale' && x.qty < 0);
    const prods = await list('product'); const p = r.rows[0] && prods.find(x => x.id === r.rows[0].product_id); const wEnd = sale && p?.warranty_months ? new Date(new Date(sale.date).getTime() + p.warranty_months * 2629800000).toISOString().slice(0, 10) : null;
    $('#out').innerHTML = r.rows.length ? `<div class="kpis"><div class="kpi ${r.in_stock ? 'good' : 'accent'}"><small>${t('state')}</small><b>${r.in_stock ? t('in_stock') : t('sold')}</b></div><div class="kpi"><small>${t('product')}</small><b>${esc(r.rows[0].product)}</b></div>${wEnd ? `<div class="kpi ${wEnd >= today() ? 'good' : 'bad'}"><small>${t('warranty_until')}</small><b>${wEnd}</b></div>` : ''}${sale?.party ? `<div class="kpi"><small>${t('customer')}</small><b>${esc(sale.party)}</b></div>` : ''}</div>
      <div class="card pad"><ol class="timeline">${r.rows.map(x => `<li><a href="#/doc/${x.doc_id}"><b dir="ltr">${esc(x.number)}</b></a> · ${esc(docType(x.type))} · ${esc(x.date)} · <b class="${x.qty < 0 ? 'bad-t' : 'good-t'}">${x.qty > 0 ? '+' : ''}${x.qty}</b> ${x.party ? '· ' + esc(x.party) : ''}</li>`).join('')}</ol></div>` : `<div class="card pad muted">${t('empty')}</div>`; };
  $('#s').onkeydown = e => e.key === 'Enter' && go(); if (params.s) go();
}
async function labelsView(host, a, params) {
  const prods = await list('product'); const pick = [];
  if (params.p) { const p = prods.find(x => x.id === params.p); p && pick.push({ p, n: 1 }); }
  host.innerHTML = `<div class="page-head"><h1>${t('labels')}</h1><button class="btn primary" id="print">⎙ ${t('print')}</button></div><div class="card pad"><input id="add" placeholder="＋ ${esc(t('product'))}"><div id="list" class="mt"></div><label class="fld check"><input type="checkbox" id="showp" checked><span>${t('price')}</span></label></div><div class="labels-preview" id="pv"></div>`;
  const draw = () => { $('#list').innerHTML = pick.map((x, i) => `<div class="prow"><span>${esc(x.p.name)}</span><input type="number" min="1" data-i="${i}" value="${x.n}"><button class="icon-btn sm" data-rm="${i}">✕</button></div>`).join(''); $('#pv').innerHTML = html(); };
  const html = () => pick.flatMap(x => Array(x.n).fill(x.p)).map(p => `<div class="lbl"><b>${esc(p.name)}</b>${barcodeSVG(p.barcode || p.sku || p.id, 30)}<span dir="ltr">${esc(p.barcode || p.sku)}</span>${$('#showp')?.checked !== false ? `<b class="lp">${money(basePriceOf(p))}</b>` : ''}</div>`).join('');
  picker($('#add'), { source: async () => prods, sub: p => p.barcode || '', onPick: p => { pick.push({ p, n: 1 }); $('#add').value = ''; draw(); } });
  $('#list').oninput = e => { const i = e.target.dataset.i; if (i != null) { pick[+i].n = Math.max(1, +e.target.value); $('#pv').innerHTML = html(); } };
  $('#list').onclick = e => { const r = e.target.closest('[data-rm]'); if (r) { pick.splice(+r.dataset.rm, 1); draw(); } };
  $('#showp').onchange = draw;
  $('#print').onclick = () => printHtml(`<div class="labels-sheet">${html()}</div>`);
  draw();
}

// ---------- CRM pipeline & campaigns ----------
async function kanbanView(host, [entity = 'lead']) {
  const stages = [['new', t('s_new')], ['contacted', '☎ Contacted'], ['proposal', t('t_quote')], ['won', '✓ Won'], ['lost', '✕ Lost']];
  const rows = await list(entity, true);
  host.innerHTML = `<div class="page-head"><h1>${t('leads')}</h1><button class="btn primary" id="add">＋ ${t('new')}</button></div><div class="kanban">${stages.map(([k, l]) => { const items = rows.filter(r => (r.stage || 'new') === k); return `<div class="kcol" data-stage="${k}"><h4>${esc(l)} <span class="chip muted">${items.length}</span><small>${money(items.reduce((a, r) => a + (+r.value || 0), 0))}</small></h4>${items.map(r => `<div class="kcard" draggable="true" data-id="${r.id}"><b>${esc(r.name)}</b><small>${money(r.value || 0)} · ${esc(r.source || '')}</small>${r.phone ? `<a dir="ltr" href="https://wa.me/${esc(r.phone.replace(/\D/g, '').replace(/^0/, '964'))}" target="_blank" rel="noopener">💬 ${esc(r.phone)}</a>` : ''}</div>`).join('')}</div>`; }).join('')}</div>`;
  const redraw = () => kanbanView(host, [entity]);
  $('#add').onclick = () => editEntity(entity, { stage: 'new' }, redraw);
  host.querySelectorAll('.kcard').forEach(c => { c.ondragstart = e => e.dataTransfer.setData('id', c.dataset.id); c.onclick = e => { if (e.target.closest('a')) return; editEntity(entity, rows.find(r => r.id === c.dataset.id), redraw); }; });
  host.querySelectorAll('.kcol').forEach(col => { col.ondragover = e => { e.preventDefault(); col.classList.add('over'); }; col.ondragleave = () => col.classList.remove('over'); col.ondrop = async e => { e.preventDefault(); await api('save', { entity, data: { id: e.dataTransfer.getData('id'), stage: col.dataset.stage } }); invalidate(entity); redraw(); }; });
}
async function campaignsView(host) {
  const [custs, bal] = await Promise.all([list('customer', true), api('report', { name: 'parties', kind: 'customer' })]);
  const balance = Object.fromEntries(bal.rows.map(r => [r.id, r.balance]));
  const cities = [...new Set(custs.map(c => c.city).filter(Boolean))];
  host.innerHTML = `<div class="page-head"><h1>💬 ${t('campaigns')}</h1></div><div class="card pad"><div class="grid-form">
    <label class="fld"><span>${t('city')}</span><select id="c"><option value="">${t('all')}</option>${cities.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
    <label class="fld"><span>${t('segment')}</span><select id="seg"><option value="all">${t('all')}</option><option value="debt">${t('receivables')} > 0</option><option value="bday">🎂 ${t('month')}</option><option value="vip">VIP / ${t('wholesale')}</option><option value="inactive">60+ ${t('days')}</option></select></label>
    <label class="fld" style="grid-column:1/-1"><span>${t('message')} — {name}, {balance}, {points}</span><textarea id="msg" rows="3">سڵاو {name} 🌷 داشکاندنی تایبەت بۆ تۆ لە ${esc(S.boot.settings.company_display || '')}!</textarea></label></div></div><div id="tb"></div>`;
  const draw = () => {
    const seg = $('#seg').value, city = $('#c').value, m = String(new Date().getMonth() + 1).padStart(2, '0');
    const rows = custs.filter(c => c.phone && !c.walk_in && (!city || c.city === city) && (seg === 'all' || (seg === 'debt' && balance[c.id] > 0) || (seg === 'bday' && (c.birthday || '').slice(5, 7) === m) || (seg === 'vip' && ['vip', 'wholesale'].includes(c.group)) || (seg === 'inactive' && (!c.last_purchase || c.last_purchase < new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)))));
    const msg = c => $('#msg').value.replaceAll('{name}', c.name).replaceAll('{balance}', money(balance[c.id] || 0)).replaceAll('{points}', c.points || 0);
    table($('#tb'), { rows, csvName: 'campaign', cols: [{ k: 'name' }, { k: 'phone', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'city' }, { k: 'id', label: t('send'), nocsv: 1, fmt: (v, c) => `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://wa.me/${esc(c.phone.replace(/\D/g, '').replace(/^0/, '964'))}?text=${encodeURIComponent(msg(c))}">💬 ${t('send')}</a>` }] });
  };
  host.querySelectorAll('select,textarea').forEach(e => e.oninput = draw); draw();
}

// ---------- HR ----------
async function attendanceView(host) {
  const [emps, att] = await Promise.all([list('employee', true), list('attendance', true)]);
  const d = today(); const tod = att.filter(a => a.date === d);
  host.innerHTML = `<div class="page-head"><h1>${t('attendance')} · ${d}</h1></div><div class="att-grid">${emps.filter(e => e.status !== 'left').map(e => { const a = tod.find(x => x.employee_id === e.id); return `<div class="card pad att"><b>${esc(e.name)}</b><small class="muted">${esc(e.position || '')}</small><div>${a?.in ? `⏵ ${esc(a.in)}` : ''} ${a?.out ? ` · ⏹ ${esc(a.out)}` : ''}</div>${!a ? `<button class="btn primary sm" data-in="${e.id}">${t('check_in')}</button>` : !a.out ? `<button class="btn ghost sm" data-out="${a.id}">${t('check_out')}</button>` : '✓'}</div>`; }).join('')}</div><div id="tb" class="mt"></div>`;
  const hm = () => new Date().toTimeString().slice(0, 5);
  host.onclick = async e => { const i = e.target.closest('[data-in]'), o = e.target.closest('[data-out]');
    if (i) { const emp = emps.find(x => x.id === i.dataset.in); await api('save', { entity: 'attendance', data: { name: emp.name + ' ' + d, employee_id: emp.id, employee: emp.name, date: d, in: hm(), late: hm() > (S.boot.settings.work_start || '09:00') } }); invalidate('attendance'); attendanceView(host); }
    if (o) { await api('save', { entity: 'attendance', data: { id: o.dataset.out, out: hm() } }); invalidate('attendance'); attendanceView(host); } };
  table($('#tb'), { title: t('history'), rows: att.sort((a, b) => (b.date + b.in).localeCompare(a.date + a.in)).slice(0, 500), cols: [{ k: 'date' }, { k: 'employee', label: t('employees') }, { k: 'in', label: t('check_in') }, { k: 'out', label: t('check_out') }, { k: 'late', label: '⚠', fmt: v => v ? '<span class="chip warn">late</span>' : '' }] });
}
async function payrollView(host) {
  const emps = (await list('employee', true)).filter(e => e.status !== 'left');
  const month = today().slice(0, 7);
  host.innerHTML = `<div class="page-head"><h1>${t('payroll')}</h1><div class="row gap"><input type="month" id="m" value="${month}" class="mini"><button class="btn primary" id="post">${t('run_payroll')}</button><a class="btn ghost" href="#/rep/pl">${t('pl')}</a></div></div>
  <div class="card"><table class="dt"><thead><tr><th>${t('employees')}</th><th class="num">${t('salary')}</th><th class="num">${t('allowances')}</th><th class="num">${t('commission')}</th><th class="num">${t('deductions')}</th><th class="num">${t('advance')}</th><th class="num">${t('total')}</th><th></th></tr></thead><tbody>${emps.map(e => `<tr data-id="${e.id}"><td><b>${esc(e.name)}</b><br><small class="muted">${esc(e.position || '')}</small></td><td><input class="n" data-f="salary" type="number" value="${+e.salary || 0}"></td><td><input class="n" data-f="allow" type="number" value="${+e.allowances || 0}"></td><td><input class="n" data-f="comm" type="number" value="0"></td><td><input class="n" data-f="ded" type="number" value="0"></td><td><input class="n" data-f="adv" type="number" value="0"></td><td class="num" data-net></td><td><button class="btn ghost sm" data-paye="${e.id}">${t('pay_salaries')}</button></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="6">${t('total')}</td><td class="num"><b id="sum"></b></td><td></td></tr></tfoot></table></div>`;
  const calc = () => { let s = 0; $$('tr[data-id]', host).forEach(tr => { const g = f => +tr.querySelector(`[data-f=${f}]`).value || 0; const n = g('salary') + g('allow') + g('comm') - g('ded') - g('adv'); tr.querySelector('[data-net]').textContent = num(n); s += n; }); $('#sum').textContent = money(s); };
  host.oninput = calc; calc();
  $('#post').onclick = async () => { const lines = $$('tr[data-id]', host).map(tr => { const e = emps.find(x => x.id === tr.dataset.id); const g = f => +tr.querySelector(`[data-f=${f}]`).value || 0; return { employee_id: e.id, name: e.name, amount: g('salary') + g('allow') + g('comm') - g('ded') - g('adv'), salary: g('salary'), allowances: g('allow'), commission: g('comm'), deductions: g('ded'), advance: g('adv') }; }).filter(l => l.amount > 0);
    try { const d = await api('post', { doc: { type: 'payroll', month: $('#m').value, lines, note: t('payroll') + ' ' + $('#m').value, client_uuid: 'payroll-' + S.boot.company + '-' + $('#m').value } }); toast(d.duplicate ? '⚠ ' + d.number : '✓ ' + d.number, d.duplicate ? 'warn' : 'good'); location.hash = '#/doc/' + d.id; } catch (e) { fail(e); } };
  host.onclick = e => { const b = e.target.closest('[data-paye]'); if (!b) return; const tr = b.closest('tr'); moneyDialog('payment_out', { party_id: b.dataset.paye, account: '2400', amount: +tr.querySelector('[data-net]').textContent.replace(/[^\d.]/g, ''), note: t('payroll') + ' ' + $('#m').value }, () => toast('✓', 'good')); };
}
