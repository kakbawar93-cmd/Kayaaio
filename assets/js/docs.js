// Kaya 21 — business documents: lists, editor (sales/purchases/returns/transfers/adjustments/quotes/orders), A4 print, void, convert
import { S, t, api, $, $$, esc, money, num, qtyf, can, list, invalidate, modal, toast, fail, uuid, rateOf, base, picker, printHtml, barcodeSVG, today, monthStart, table, statusChip, docType, confirmDlg, promptDlg, basePriceOf, waPhone, waFill } from './core.js';
import { printReceipt, goldPrice } from './pos.js';

export const routes = { docs: docsView, doc: docRoute };

const GROUPS = {
  sales: ['sale'], quotes: ['quote'], orders: ['order', 'kot'], returns: ['sale_return', 'purchase_return'], purchases: ['purchase', 'opening_stock'], po: ['po'],
  transfers: ['transfer', 'adjustment'], money: ['payment_in', 'payment_out', 'expense', 'cash_in', 'cash_out', 'cash_transfer', 'fx_deal', 'journal', 'payroll'], all: [],
};
const NEW_FOR = { sales: 'sale', quotes: 'quote', orders: 'order', returns: 'sale_return', purchases: 'purchase', po: 'po', transfers: 'transfer' };

async function docsView(host, [g = 'all'], params) {
  const types = GROUPS[g] || [];
  const st = { from: params.from || (g === 'all' && params.q ? '2000-01-01' : monthStart()), to: params.to || today(), q: params.q || '', type: '' };
  host.innerHTML = `<div class="page-head"><h1>${t({ sales: 'invoices', quotes: 'quotes', orders: 'orders', returns: 'returns', purchases: 'purchase_invoices', po: 'pos_orders', transfers: 'transfers', money: 'expenses', all: 'recent_docs' }[g] || 'recent_docs')}</h1>
    <div class="row gap wrap">${NEW_FOR[g] ? `<a class="btn primary" href="#/doc/new/${NEW_FOR[g]}">＋ ${docType(NEW_FOR[g])}</a>` : ''}${g === 'transfers' ? `<a class="btn ghost" href="#/count">＋ ${t('t_adjustment')}</a>` : ''}${g === 'returns' ? `<a class="btn ghost" href="#/doc/new/purchase_return">＋ ${t('t_purchase_return')}</a>` : ''}${g === 'purchases' ? `<a class="btn ghost" href="#/doc/new/opening_stock">＋ ${t('t_opening_stock')}</a>` : ''}</div></div>
  <div class="filters card pad sm"><label class="fld"><span>${t('from')}</span><input type="date" id="f-from" value="${st.from}"></label><label class="fld"><span>${t('to')}</span><input type="date" id="f-to" value="${st.to}"></label>
    ${types.length > 1 ? `<label class="fld"><span>${t('type')}</span><select id="f-type"><option value="">${t('all')}</option>${types.map(x => `<option value="${x}">${docType(x)}</option>`).join('')}</select></label>` : ''}
    <label class="fld grow"><span>${t('search')}</span><input id="f-q" value="${esc(st.q)}" placeholder="INV-000123 / ${t('customer')}"></label><button class="btn ghost" id="f-go">⌕</button></div><div id="tb"></div>`;
  const load = async () => {
    const rows = await api('docs', { types: ($('#f-type')?.value || types.join(',')), from: $('#f-from').value, to: $('#f-to').value, q: $('#f-q').value });
    const sum = rows.filter(r => r.status !== 'void').reduce((a, r) => a + (+r.total_base || 0), 0);
    table($('#tb'), { rows, onRow: r => location.hash = '#/doc/' + r.id, csvName: g,
      cols: [{ k: 'number', fmt: (v, r) => `<b dir="ltr">${esc(v)}</b>${r.table ? ` <span class="chip info">🍽 ${esc(r.table)}</span>` : ''}` }, { k: 'date' }, { k: 'type', fmt: v => esc(docType(v)) }, { k: 'party_name', label: t('customer') + ' / ' + t('supplier') },
        { k: 'total', cls: 'num', fmt: (v, r) => money(v, r.currency) }, { k: 'status', fmt: v => statusChip(v) }, { k: 'user_name', label: t('user') }],
      footer: `<tr><td colspan="4">${t('total')} (${base()})</td><td class="num"><b>${money(sum)}</b></td><td colspan="2"></td></tr>` });
  };
  $('#f-go').onclick = load; $('#f-q').onkeydown = e => e.key === 'Enter' && load(); ['f-from', 'f-to', 'f-type'].forEach(id => $('#' + id) && ($('#' + id).onchange = load));
  await load();
}

async function docRoute(host, args, params) {
  if (args[0] === 'new') return editor(host, args[1], params);
  return docView(host, args[0]);
}

// ---------- view ----------
async function docView(host, id) {
  const d = await api('doc', { id }); const data = d.data; const cur = d.currency;
  const sales = ['sale', 'quote', 'order', 'sale_return', 'kot'].includes(d.type);
  const party = data.party_name || '';
  const acc = c => { const a = S.boot.accounts.find(x => x.code === c); return a ? `${c} · ${S.lang === 'en' ? a.name_en : a.name}` : c; };
  host.innerHTML = `<div class="page-head"><div><h1>${esc(docType(d.type))} <span dir="ltr">${esc(d.number)}</span></h1><p class="muted">${esc(d.date)} · ${esc(data.user_name || '')} ${statusChip(d.status)}</p></div>
    <div class="row gap wrap">
      <button class="btn ghost" id="p-a4">⎙ A4</button>${['sale', 'sale_return', 'payment_in'].includes(d.type) ? `<button class="btn ghost" id="p-rc">🧾 ${t('receipt')}</button>` : ''}
      <button class="btn ghost" id="wa">💬 ${t('share_wa')}</button>
      ${d.type === 'sale' && d.status !== 'void' && can('pos.return') || d.type === 'sale' && can('sales.create') && d.status !== 'void' ? `<a class="btn ghost" href="#/doc/new/sale_return?from=${d.id}">↩ ${t('make_return')}</a>` : ''}
      ${d.type === 'purchase' && can('purchases.create') && d.status !== 'void' ? `<a class="btn ghost" href="#/doc/new/purchase_return?from=${d.id}">↩ ${t('make_return')}</a>` : ''}
      ${['quote', 'order'].includes(d.type) && d.status === 'open' ? `<a class="btn primary" href="#/doc/new/sale?from=${d.id}">→ ${t('convert_invoice')}</a>` : ''}
      ${d.type === 'po' && d.status === 'open' ? `<a class="btn primary" href="#/doc/new/purchase?from=${d.id}">→ ${t('t_purchase')}</a>` : ''}
      ${!['quote', 'order', 'po', 'kot', 'void'].includes(d.type) && d.status !== 'void' && (can('pos.void') || can('accounting.journal')) ? `<button class="btn danger" id="void">⊘ ${t('void')}</button>` : ''}
      ${['quote', 'order', 'po'].includes(d.type) && d.status === 'open' ? `<button class="btn ghost" id="close">✓ ${t('s_closed')}</button>` : ''}</div></div>
  <div class="card pad doc-sheet" id="sheet">${docSheet(d)}</div>
  ${d.journal?.length ? `<details class="card pad"><summary><b>${t('journal_lines')}</b></summary><table class="dt"><thead><tr><th>${t('account')}</th><th class="num">${t('debit')}</th><th class="num">${t('credit')}</th><th>${t('currency')}</th><th>${t('note')}</th></tr></thead><tbody>${d.journal.map(j => `<tr><td>${esc(acc(j.account))}</td><td class="num">${+j.debit ? num(j.debit, 2) : ''}</td><td class="num">${+j.credit ? num(j.credit, 2) : ''}</td><td>${j.currency && j.currency !== base() ? `${num(j.fx_amount, 2)} ${esc(j.currency)} @${num(j.rate, 2)}` : ''}</td><td class="muted">${esc(j.memo)}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td class="num"><b>${num(d.journal.reduce((a, j) => a + +j.debit, 0), 2)}</b></td><td class="num"><b>${num(d.journal.reduce((a, j) => a + +j.credit, 0), 2)}</b></td><td colspan="2"></td></tr></tfoot></table></details>` : ''}
  ${data.void_reason ? `<div class="card pad err-box">⊘ ${esc(data.void_by)} · ${esc(data.void_at)} — ${esc(data.void_reason)}</div>` : ''}`;
  $('#p-a4').onclick = () => printHtml(`<div class="a4">${docSheet(d, true)}</div>`);
  $('#p-rc') && ($('#p-rc').onclick = () => printReceipt(d));
  $('#wa').onclick = () => { const tpl = S.boot.settings.wa_invoice; const txt = tpl ? waFill(tpl, { name: data.party_name || d.party_name || '', number: d.number, total: money(d.total, cur), company: S.boot.settings.company_display || '', phone: S.boot.settings.phone || '', date: d.date, balance: '' }) : `${S.boot.settings.company_display || ''}\n${docType(d.type)} ${d.number}\n${d.date}\n${(data.lines || []).map(l => `• ${l.name} × ${qtyf(l.qty)} = ${num(l.total ?? l.qty * l.price)}`).join('\n')}\n${t('total')}: ${money(d.total, cur)}`; const ph = (data.party_phone || '').replace(/\D/g, '').replace(/^0/, '964'); window.open(`https://wa.me/${ph}?text=${encodeURIComponent(txt)}`, '_blank'); };
  $('#void') && ($('#void').onclick = async () => { const r = await promptDlg(t('void'), t('void_reason')); if (r == null) return; try { await api('void', { id: d.id, reason: r }); toast('✓', 'good'); invalidate('product'); docView(host, id); } catch (e) { fail(e); } });
  $('#close') && ($('#close').onclick = async () => { await api('doc_status', { id: d.id, status: 'closed' }); docView(host, id); });
}
export function docSheet(d, printing = false) {
  const s = S.boot.settings; const data = d.data; const cur = d.currency; const co = S.boot.companies.find(c => c.id === S.boot.company);
  const money2 = v => money(v, cur);
  const lines = data.lines || [];
  const showPrice = !['transfer', 'adjustment'].includes(d.type);
  return `<div class="sheet-head"><div class="sheet-brand">${s.logo ? `<img class="sheet-logo" src="${esc(s.logo)}" alt="">` : ''}<div><h2>${esc(s.company_display || co?.name || '')}</h2><div class="muted">${esc(s.address || '')} ${s.phone ? '· <span dir="ltr">' + esc(s.phone) + '</span>' : ''}</div></div></div><div class="sheet-no"><b>${esc(docType(d.type))}</b><div dir="ltr">${esc(d.number)}</div><div>${esc(d.date)}</div>${printing ? barcodeSVG(d.number, 28) : ''}</div></div>
  <div class="sheet-meta">${data.party_name ? `<div><small>${t('customer')} / ${t('supplier')}</small><b>${esc(data.party_name)}</b></div>` : ''}${d.currency !== base() ? `<div><small>${t('rate')}</small><b>1 ${esc(cur)} = ${num(d.rate, 2)} ${esc(base())}</b></div>` : ''}${data.table ? `<div><small>${t('tables')}</small><b>${esc(data.table)}</b></div>` : ''}${data.cashbox ? `<div><small>${t('cashbox')}</small><b>${esc(data.cashbox)}</b></div>` : ''}${data.account ? `<div><small>${t('account')}</small><b>${esc(data.account)}</b></div>` : ''}${data.from ? `<div><small>${t('from')}</small><b>${esc(data.from)} → ${esc(data.to)}</b></div>` : ''}${data.side ? `<div><small>${t('type')}</small><b>${t(data.side)} · ${t('realized')}: ${money(data.profit_base)}</b></div>` : ''}${data.prescription ? `<div><small>℞</small><b>${esc(data.prescription)}</b></div>` : ''}</div>
  ${lines.length ? `<table class="dt sheet-lines"><thead><tr><th>#</th><th>${t('product')}</th><th class="num">${t('qty')}</th>${showPrice ? `<th class="num">${t('price')}</th><th class="num">${t('discount')}</th><th class="num">${t('total')}</th>` : `<th>${t('reason')}</th>`}</tr></thead><tbody>
    ${lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.name)}${l.serials?.length ? `<div class="muted sm" dir="ltr">${esc(l.serials.join(', '))}</div>` : ''}${l.batch ? `<div class="muted sm">${t('batch')}: ${esc(l.batch)} ${l.expiry ? '· ' + esc(l.expiry) : ''}</div>` : ''}${l.note ? `<div class="muted sm">✎ ${esc(l.note)}</div>` : ''}${l.karat ? `<div class="muted sm">${esc(l.karat)}K · ${esc(l.weight_g)}g</div>` : ''}</td><td class="num">${qtyf(l.qty)}${l.unit ? ' ' + esc(l.unit) : ''}</td>${showPrice ? `<td class="num">${num(l.price, cur === 'IQD' ? 0 : 2)}</td><td class="num">${l.discount ? l.discount + '%' : ''}</td><td class="num">${num(l.total ?? l.qty * l.price, cur === 'IQD' ? 0 : 2)}</td>` : `<td>${esc(l.reason || '')}</td>`}</tr>`).join('')}</tbody></table>` : ''}
  <div class="sheet-tot">${data.coupon_name ? `<div><span>${t('coupon')}</span><b>${esc(data.coupon_name)}</b></div>` : ''}${data.service_charge ? `<div><span>${t('service_charge')}</span><b>${money2(data.service_charge)}</b></div>` : ''}${(data.landed || []).map(l => `<div><span>${esc(l.label)}</span><b>${money(l.amount)}</b></div>`).join('')}
    <div class="grand"><span>${t('total')}</span><b>${money2(d.total)}</b></div>${cur !== base() ? `<div><span>${base()}</span><b>${money(d.total_base)}</b></div>` : ''}
    ${(data.payments || []).map(p => `<div><span>${esc(p.cashbox)}</span><b>${money(p.amount, p.currency)}</b></div>`).join('')}${data.change_base ? `<div><span>${t('change')}</span><b>${money(data.change_base)}</b></div>` : ''}
    ${['unpaid', 'partial'].includes(d.status) ? `<div class="bad-t"><span>${t('remaining')}</span><b>${money(d.total_base - (d.paid_base - (data.change_base || 0)))}</b></div>` : ''}</div>
  ${data.note ? `<p class="muted">✎ ${esc(data.note)}</p>` : ''}${s.invoice_terms && ['sale', 'quote', 'order', 'purchase', 'po'].includes(d.type) ? `<div class="terms"><b>${t('invoice_terms')}</b><p>${esc(s.invoice_terms).replace(/\n/g, '<br>')}</p></div>` : ''}${printing ? `<div class="sheet-sign"><span>${t('user')}: ${esc(data.user_name || '')}</span><span>${t('customer')} ✍ ____________</span></div><p class="muted sm center">${esc(s.receipt_footer || '')} · Kaya POS & ERP 21</p>` : ''}`;
}

// ---------- editor ----------
const PARTY = { sale: 'customer', quote: 'customer', order: 'customer', sale_return: 'customer', purchase: 'supplier', po: 'supplier', purchase_return: 'supplier' };
async function editor(host, type, params) {
  const b = S.boot; const kind = PARTY[type];
  const isPurch = ['purchase', 'po', 'opening_stock', 'purchase_return'].includes(type);
  const products = await list('product', true, { with_stock: 1 });
  const parties = kind ? await list(kind) : [];
  const st = { party: null, currency: base(), rate: 1, wh: b.warehouses[0]?.id, wh2: b.warehouses[1]?.id || '', lines: [], payments: [], landed: [], note: '', date: today(), ref_id: null };
  if (params.from) {
    const src = await api('doc', { id: params.from });
    st.ref_id = src.id; st.currency = src.currency; st.rate = src.rate; st.wh = src.warehouse_id || st.wh; st.note = src.data.note || '';
    st.party = parties.find(p => p.id === src.party_id) || null;
    st.lines = (src.data.lines || []).filter(l => l.product_id).map(l => ({ product_id: l.product_id, name: l.name, qty: l.qty, price: l.price, discount: l.discount || 0, serials: (l.serials || []).join(', '), batch: l.batch || '', expiry: l.expiry || '' }));
  }
  if (params.party) st.party = parties.find(p => p.id === params.party) || null;
  host.innerHTML = `<div class="page-head"><h1>＋ ${esc(docType(type))}</h1><div class="row gap"><a class="btn ghost" href="javascript:history.back()">${t('cancel')}</a><button class="btn primary" id="post">${['quote', 'order', 'po'].includes(type) ? t('save') : t('post_doc')} ✓</button></div></div>
  <div class="card pad"><div class="grid-form">
    ${kind ? `<label class="fld"><span>${t(kind)}</span><input id="e-party" value="${esc(st.party?.name || '')}" autocomplete="off" placeholder="${esc(t('search'))}"></label>` : ''}
    <label class="fld"><span>${t('date')}</span><input type="date" id="e-date" value="${st.date}"></label>
    ${type === 'transfer' ? `<label class="fld"><span>${t('from_wh')}</span><select id="e-wh">${b.warehouses.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select></label><label class="fld"><span>${t('to_wh')}</span><select id="e-wh2">${b.warehouses.map(w => `<option value="${w.id}" ${w.id === st.wh2 ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label>`
      : `<label class="fld"><span>${t('warehouse')}</span><select id="e-wh">${b.warehouses.map(w => `<option value="${w.id}" ${w.id === st.wh ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label>`}
    ${!['transfer', 'adjustment', 'opening_stock'].includes(type) ? `<label class="fld"><span>${t('currency')}</span><select id="e-cur">${b.settings.currencies.map(c => `<option ${c === st.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label class="fld"><span>${t('rate')}</span><input type="number" step="any" id="e-rate" value="${st.rate}" ${st.currency === base() ? 'disabled' : ''}></label>` : ''}
    ${type === 'adjustment' ? `<label class="fld"><span>${t('reason')}</span><select id="e-reason"><option>count</option><option>damage</option><option>loss</option><option>spoilage</option><option>expired</option><option>gift</option><option>internal use</option></select></label>` : ''}
    <label class="fld" style="grid-column:1/-1"><span>${t('note')}</span><input id="e-note" value="${esc(st.note)}"></label></div></div>
  <div class="card pad"><div class="card-h"><h3>${t('lines')}</h3><input id="e-add" class="search" placeholder="＋ ${esc(t('scan_or_search'))}" autocomplete="off"></div><div class="tscroll"><table class="dt edit-lines"><thead><tr><th>${t('product')}</th><th class="num">${t('qty')}</th>${type !== 'transfer' && type !== 'adjustment' ? `<th class="num">${isPurch ? t('cost') : t('price')}</th><th class="num">${t('discount')} %</th>` : ''}${isPurch && type !== 'purchase_return' ? `<th>${t('batch')}</th><th>${t('expiry')}</th>` : ''}<th>${t('serials')}</th>${type === 'purchase' ? `<th class="num">${t('sell_price')}</th>` : ''}<th class="num">${t('total')}</th><th></th></tr></thead><tbody id="e-lines"></tbody></table></div></div>
  ${type === 'purchase' ? `<div class="card pad"><div class="card-h"><h3>${t('landed')}</h3><button class="btn ghost sm" id="add-landed">＋</button></div><div id="e-landed"></div></div>` : ''}
  ${['sale', 'purchase', 'sale_return'].includes(type) ? `<div class="card pad"><div class="card-h"><h3>${t('payments')}</h3><div class="row gap wrap">${b.cashboxes.map(x => `<button class="btn ghost sm" data-addpay="${x.id}">＋ ${esc(x.name)}</button>`).join('')}</div></div><div id="e-pays"></div></div>` : ''}
  <div class="card pad totals-bar" id="e-tot"></div>`;
  const P = id => products.find(p => p.id === id);
  const drawLines = () => {
    $('#e-lines').innerHTML = st.lines.map((l, i) => { const p = P(l.product_id) || {}; return `<tr data-i="${i}"><td><b>${esc(l.name)}</b><div class="muted sm">${esc(p.sku || '')} · ${t('on_hand')}: ${qtyf(p._stock)}</div></td><td><input class="n" data-f="qty" type="number" step="any" value="${l.qty}"></td>
      ${type !== 'transfer' && type !== 'adjustment' ? `<td><input class="n" data-f="price" type="number" step="any" value="${l.price}"></td><td><input class="n s" data-f="discount" type="number" step="any" value="${l.discount || 0}"></td>` : ''}
      ${isPurch && type !== 'purchase_return' ? `<td><input data-f="batch" value="${esc(l.batch || '')}" ${p.track === 'batch' ? '' : 'disabled'} dir="ltr"></td><td><input data-f="expiry" type="date" value="${esc(l.expiry || '')}" ${p.track === 'batch' ? '' : 'disabled'}></td>` : ''}
      <td><input data-f="serials" value="${esc(l.serials || '')}" ${p.track === 'serial' ? '' : 'disabled'} dir="ltr" placeholder="${p.track === 'serial' ? 'IMEI1, IMEI2' : ''}"></td>${type === 'purchase' ? `<td><input class="n" data-f="sell_price" type="number" step="any" value="${l.sell_price ?? ''}" placeholder="${p.price || ''}"></td>` : ''}
      <td class="num">${num(l.qty * (l.price || 0) * (1 - (l.discount || 0) / 100), 2)}</td><td><button class="icon-btn sm" data-rm>✕</button></td></tr>`; }).join('') || `<tr><td colspan="9" class="empty">${t('cart_empty')}</td></tr>`;
    drawTot();
  };
  const drawPays = () => { const e = $('#e-pays'); if (!e) return; e.innerHTML = st.payments.map((p, i) => { const bx = b.cashboxes.find(x => x.id === p.cashbox_id); return `<div class="prow"><b>${esc(bx.name)}</b><input type="number" step="any" data-pi="${i}" value="${p.amount}" dir="ltr"><small class="muted">${bx.currency}</small><button class="icon-btn sm" data-prm="${i}">✕</button></div>`; }).join(''); drawTot(); };
  const drawLanded = () => { const e = $('#e-landed'); if (!e) return; e.innerHTML = st.landed.map((l, i) => `<div class="prow"><input data-li="${i}" data-lf="label" value="${esc(l.label)}" placeholder="${t('name')}"><input type="number" step="any" data-li="${i}" data-lf="amount" value="${l.amount}" placeholder="${base()}"><button class="icon-btn sm" data-lrm="${i}">✕</button></div>`).join(''); };
  const sumDoc = () => st.lines.reduce((a, l) => a + l.qty * (l.price || 0) * (1 - (l.discount || 0) / 100), 0);
  const drawTot = () => {
    const tot = sumDoc(); const paid = st.payments.reduce((a, p) => { const bx = b.cashboxes.find(x => x.id === p.cashbox_id); return a + p.amount * (bx.currency === base() ? 1 : rateOf(bx.currency)); }, 0);
    $('#e-tot').innerHTML = `<div><small>${t('total')}</small><b>${money(tot, st.currency)}</b></div>${st.currency !== base() ? `<div><small>${base()}</small><b>${money(tot * st.rate)}</b></div>` : ''}${st.payments.length ? `<div><small>${t('paid')}</small><b>${money(paid)}</b></div><div><small>${t('remaining')}</small><b class="${tot * st.rate - paid > 0.5 ? 'bad-t' : 'good-t'}">${money(tot * st.rate - paid)}</b></div>` : ''}`;
  };
  const addProd = p => {
    const price = isPurch ? (can('cost.view') ? +p.cost || 0 : 0) : p.gold_priced ? goldPrice(p) : (st.party?.price_list === 'wholesale' && +p.wholesale_price ? basePriceOf(p, 'wholesale_price') : basePriceOf(p));
    st.lines.push({ product_id: p.id, name: p.name, qty: 1, price: st.currency === base() ? price : Math.round(price / st.rate * 100) / 100, discount: 0, serials: '', batch: '', expiry: '' }); drawLines();
  };
  picker($('#e-add'), { source: async () => products.filter(p => !p.archived), sub: p => `${p.sku || ''} · ${money(p.price)} · ${qtyf(p._stock)}`, onPick: p => { addProd(p); $('#e-add').value = ''; } });
  $('#e-add').addEventListener('keydown', e => { if (e.key === 'Enter') { const p = products.find(x => x.barcode === e.target.value.trim() || x.sku === e.target.value.trim()); if (p) { addProd(p); e.target.value = ''; } } });
  kind && picker($('#e-party'), { source: async () => parties, sub: x => x.phone || '', onPick: x => { st.party = x; $('#e-party').value = x.name; } });
  $('#e-cur') && ($('#e-cur').onchange = e => { st.currency = e.target.value; st.rate = rateOf(st.currency) || 1; $('#e-rate').value = st.rate; $('#e-rate').disabled = st.currency === base(); drawTot(); });
  $('#e-rate') && ($('#e-rate').oninput = e => { st.rate = +e.target.value || 1; drawTot(); });
  $('#e-lines').addEventListener('input', e => { const tr = e.target.closest('tr[data-i]'); if (!tr || !e.target.dataset.f) return; const l = st.lines[+tr.dataset.i]; const f = e.target.dataset.f; l[f] = ['qty', 'price', 'discount', 'sell_price'].includes(f) ? (e.target.value === '' ? null : +e.target.value) : e.target.value;
    if (f === 'serials') { const n = e.target.value.split(/[,\n]/).map(s => s.trim()).filter(Boolean).length; if (n) { l.qty = n; tr.querySelector('[data-f=qty]').value = n; } }
    tr.lastElementChild.previousElementSibling.textContent = num(l.qty * (l.price || 0) * (1 - (l.discount || 0) / 100), 2); drawTot(); });
  $('#e-lines').addEventListener('click', e => { if (e.target.closest('[data-rm]')) { st.lines.splice(+e.target.closest('tr').dataset.i, 1); drawLines(); } });
  $$('[data-addpay]').forEach(btn => btn.onclick = () => { const bx = b.cashboxes.find(x => x.id === btn.dataset.addpay); const rem = sumDoc() * st.rate - st.payments.reduce((a, p) => a + p.amount * (b.cashboxes.find(x => x.id === p.cashbox_id).currency === base() ? 1 : rateOf(b.cashboxes.find(x => x.id === p.cashbox_id).currency)), 0); st.payments.push({ cashbox_id: bx.id, amount: Math.max(0, Math.round((bx.currency === base() ? rem : rem / rateOf(bx.currency)) * 100) / 100) }); drawPays(); });
  $('#e-pays')?.addEventListener('input', e => { const i = e.target.dataset.pi; if (i != null) { st.payments[+i].amount = +e.target.value || 0; drawTot(); } });
  $('#e-pays')?.addEventListener('click', e => { const r = e.target.closest('[data-prm]'); if (r) { st.payments.splice(+r.dataset.prm, 1); drawPays(); } });
  $('#add-landed') && ($('#add-landed').onclick = () => { st.landed.push({ label: '', amount: 0 }); drawLanded(); });
  $('#e-landed')?.addEventListener('input', e => { const i = e.target.dataset.li; if (i != null) st.landed[+i][e.target.dataset.lf] = e.target.dataset.lf === 'amount' ? +e.target.value : e.target.value; });
  $('#e-landed')?.addEventListener('click', e => { const r = e.target.closest('[data-lrm]'); if (r) { st.landed.splice(+r.dataset.lrm, 1); drawLanded(); } });
  drawLines(); drawPays(); drawLanded();
  $('#post').onclick = async () => {
    if (!st.lines.length) return toast(t('cart_empty'), 'warn');
    const doc = { type, client_uuid: uuid(), date: $('#e-date').value, warehouse_id: $('#e-wh').value, party_id: st.party?.id || null, currency: st.currency, rate: st.rate, note: $('#e-note').value, ref_id: st.ref_id,
      lines: st.lines.map(l => ({ product_id: l.product_id, name: l.name, qty: type === 'adjustment' ? l.qty : Math.abs(l.qty), price: l.price || 0, discount: l.discount || 0, batch: l.batch || undefined, expiry: l.expiry || undefined, sell_price: l.sell_price || undefined, reason: $('#e-reason')?.value, serials: String(l.serials || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean) })),
      payments: st.payments.filter(p => p.amount > 0), landed: st.landed.filter(l => l.amount > 0) };
    if (type === 'transfer') { doc.from_warehouse_id = $('#e-wh').value; doc.to_warehouse_id = $('#e-wh2').value; }
    if (type === 'adjustment') doc.reason = $('#e-reason').value;
    try {
      const r = await api('post', { doc });
      if (st.ref_id && ['sale', 'purchase'].includes(type)) api('doc_status', { id: st.ref_id, status: 'converted' }).catch(() => {});
      invalidate('product'); toast('✓ ' + r.number, 'good'); location.hash = '#/doc/' + r.id;
    } catch (e) { fail(e); }
  };
}
