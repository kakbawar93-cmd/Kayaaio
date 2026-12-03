// Kaya 21 — finance: cash & banks, receipts/payments/expenses, FX desk, chart of accounts, journal, ledger, statements, integrity
import { S, t, api, $, $$, esc, money, num, can, list, modal, toast, fail, base, table, today, monthStart, uuid, rateOf, barChart, hbars, picker, docType, printHtml, waPhone, waFill } from './core.js';
import { ic } from './icons.js';

export const routes = { cash: cashView, fx: fxView, coa: coaView, journal: journalView, ledger: ledgerView, rep: repView, aging: agingView, integrity: integrityView, debts: debtsView };

const accName = c => { const a = S.boot.accounts.find(x => x.code === c); return a ? `${c} · ${S.lang === 'en' ? a.name_en : a.name}` : c; };
const accOpts = (types, sel) => S.boot.accounts.filter(a => !types || types.includes(a.type)).map(a => `<option value="${a.code}" ${a.code === sel ? 'selected' : ''}>${esc(accName(a.code))}</option>`).join('');

export async function moneyDialog(type, preset = {}, after) {
  const b = S.boot; const party = preset.party_id ? await api('get', { id: preset.party_id }).catch(() => null) : null;
  const accTypes = { payment_in: ['asset', 'income', 'liability'], payment_out: ['liability', 'expense', 'asset'], expense: ['expense'], cash_in: ['equity', 'liability', 'income'], cash_out: ['equity', 'liability', 'expense'] }[type];
  const defAcc = preset.account || { payment_in: '1300', payment_out: '2100', expense: '6900', cash_in: '3100', cash_out: '3100' }[type];
  const kind = type === 'payment_in' ? 'customer' : 'supplier';
  const body = type === 'cash_transfer' ? `<div class="grid-form"><label class="fld"><span>${t('from')}</span><select id="a">${b.cashboxes.map(x => `<option value="${x.id}">${esc(x.name)} (${x.currency})</option>`).join('')}</select></label><label class="fld"><span>${t('to')}</span><select id="b">${b.cashboxes.map((x, i) => `<option value="${x.id}" ${i === 1 ? 'selected' : ''}>${esc(x.name)} (${x.currency})</option>`).join('')}</select></label><label class="fld"><span>${t('amount')}</span><input id="amt" type="number" step="any"></label><label class="fld"><span>${t('amount')} → (${t('to')})</span><input id="amt2" type="number" step="any" placeholder="="></label><label class="fld" style="grid-column:1/-1"><span>${t('note')}</span><input id="note"></label></div>`
    : `<div class="grid-form">${['payment_in', 'payment_out'].includes(type) ? `<label class="fld" style="grid-column:1/-1"><span>${t(kind)} / ${t('employees')}</span><input id="party" value="${esc(party?.name || '')}" autocomplete="off"></label>` : ''}
      <label class="fld"><span>${t('cashbox')}</span><select id="box">${b.cashboxes.map(x => `<option value="${x.id}">${esc(x.name)} (${x.currency})</option>`).join('')}</select></label>
      <label class="fld"><span>${t('amount')}</span><input id="amt" type="number" step="any" value="${preset.amount || ''}" autofocus></label>
      <label class="fld"><span>${t('account')}</span><select id="acc">${accOpts(accTypes, defAcc)}</select></label><label class="fld"><span>${t('date')}</span><input id="date" type="date" value="${today()}"></label>
      <label class="fld" style="grid-column:1/-1"><span>${t('note')}</span><input id="note" value="${esc(preset.note || '')}"></label><p class="muted sm" id="eq" style="grid-column:1/-1"></p></div>`;
  const m = modal(docType(type), body, { foot: `<button class="btn primary" id="ok">${t('post_doc')} ✓</button>` });
  let partyId = preset.party_id || null;
  if (m.$('#party')) { const src = async () => [...await list(kind), ...(type === 'payment_out' ? await list('employee').catch(() => []) : [])]; picker(m.$('#party'), { source: src, sub: x => x.phone || '', onPick: x => { partyId = x.id; m.$('#party').value = x.name; if (x.position !== undefined && type === 'payment_out') m.$('#acc').value = '2400'; } }); }
  const eq = () => { const bx = b.cashboxes.find(x => x.id === m.$('#box')?.value); if (bx && bx.currency !== base() && m.$('#eq')) m.$('#eq').textContent = `≈ ${money((+m.$('#amt').value || 0) * rateOf(bx.currency))} @ ${num(rateOf(bx.currency))}`; else if (m.$('#eq')) m.$('#eq').textContent = ''; };
  m.el.oninput = eq; eq();
  m.$('#ok').onclick = async () => {
    const doc = type === 'cash_transfer' ? { type, from_cashbox_id: m.$('#a').value, to_cashbox_id: m.$('#b').value, amount: +m.$('#amt').value, to_amount: +m.$('#amt2').value || undefined, note: m.$('#note').value, client_uuid: uuid() }
      : { type, party_id: partyId, cashbox_id: m.$('#box').value, amount: +m.$('#amt').value, account: m.$('#acc').value, date: m.$('#date').value, note: m.$('#note').value, client_uuid: uuid() };
    try { const d = await api('post', { doc }); m.close(); toast('✓ ' + d.number, 'good'); after ? after(d) : (location.hash = '#/doc/' + d.id); } catch (e) { fail(e); }
  };
}

async function cashView(host, a, params) {
  const r = await api('report', { name: 'cash' });
  host.innerHTML = `<div class="page-head"><h1>${t('cash')}</h1><div class="row gap wrap">${can('cash.manage') ? ['payment_in', 'payment_out', 'expense', 'cash_in', 'cash_out', 'cash_transfer'].map(x => `<button class="btn ${x === 'payment_in' ? 'primary' : 'ghost'}" data-do="${x}">＋ ${docType(x)}</button>`).join('') : ''}${can('admin.settings') ? `<a class="btn ghost" href="#/e/cashbox">⚙ ${t('cashbox')}</a>` : ''}</div></div>
  <div class="cash-cards">${r.cashboxes.map(c => `<div class="card pad cbox ${c.kind}"><small>${esc(c.kind === 'wallet' ? '📱' : c.kind === 'bank' ? '🏦' : '💵')} ${esc(c.name)}</small><b>${money(c.balance, c.currency)}</b>${c.currency !== base() ? `<span class="muted sm">≈ ${money(c.balance * rateOf(c.currency))}</span>` : ''}</div>`).join('')}</div>
  ${r.positions.length ? `<div id="pos"></div>` : ''}<div id="moves"></div>`;
  if (r.positions.length) table($('#pos'), { title: t('fx') + ' — ' + t('position'), searchable: false, rows: r.positions, cols: [{ k: 'currency' }, { k: 'qty', label: t('position'), cls: 'num', fmt: v => num(v, 2) }, { k: 'avg_rate', label: t('avg_cost'), cls: 'num', fmt: v => num(v, 2) }, { k: 'market_rate', cls: 'num', fmt: v => num(v, 2) }, { k: 'unrealized', cls: 'num', fmt: v => `<b class="${v >= 0 ? 'good-t' : 'bad-t'}">${money(v)}</b>` }] });
  const docs = await api('docs', { types: 'payment_in,payment_out,expense,cash_in,cash_out,cash_transfer,fx_deal', from: monthStart(), to: today() });
  table($('#moves'), { title: t('recent_docs'), rows: docs, onRow: d => location.hash = '#/doc/' + d.id, cols: [{ k: 'number', fmt: v => `<b dir="ltr">${esc(v)}</b>` }, { k: 'date' }, { k: 'type', fmt: v => esc(docType(v)) }, { k: 'party_name', label: t('customer') }, { k: 'note' }, { k: 'total', cls: 'num', fmt: (v, d) => money(v, d.currency) }] });
  $$('[data-do]').forEach(b => b.onclick = () => moneyDialog(b.dataset.do, {}, () => cashView(host)));
  if (params.do) moneyDialog(params.do, {}, () => { location.hash = '#/cash'; });
}

async function fxView(host) {
  const b = S.boot; const hist = await api('fx_history'); const r = await api('report', { name: 'cash' });
  const board = b.settings.fx_board || {}; const curs = b.settings.currencies.filter(c => c !== base());
  host.innerHTML = `<div class="page-head"><h1>⇄ ${t('fx')}</h1>${can('fx.manage') ? `<button class="btn primary" id="rate">＋ ${t('rate')}</button>` : ''}</div>
  <div class="fx-board card pad"><h3>${t('rate_board')} · ${today()}</h3><div class="fxb">${curs.map(c => `<div class="fxc"><b>${c}</b><div><small>${t('buy')}</small><span>${num(board[c]?.buy || b.rates[c] || 0, 2)}</span></div><div><small>${t('sell')}</small><span>${num(board[c]?.sell || b.rates[c] || 0, 2)}</span></div><div><small>${t('rate')}</small><span>${num(b.rates[c] || 0, 2)}</span></div></div>`).join('')}</div><button class="btn ghost sm" id="tv">⛶ TV</button></div>
  ${can('fx.manage') ? `<div class="card pad"><h3>${t('t_fx_deal')}</h3><div class="grid-form">
    <div class="seg"><button class="on" data-side="buy">${t('buy')}</button><button data-side="sell">${t('sell')}</button></div>
    <label class="fld"><span>${t('currency')}</span><select id="fc">${b.cashboxes.filter(x => x.currency !== base()).map(x => `<option value="${x.id}" data-c="${x.currency}">${esc(x.name)} (${x.currency})</option>`).join('')}</select></label>
    <label class="fld"><span>${t('cashbox')} (${base()})</span><select id="bc">${b.cashboxes.filter(x => x.currency === base()).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
    <label class="fld"><span>${t('amount')}</span><input id="amt" type="number" step="any"></label><label class="fld"><span>${t('deal_rate')}</span><input id="dr" type="number" step="any"></label><label class="fld"><span>${t('commission')} (${base()})</span><input id="com" type="number" step="any" value="0"></label>
    <label class="fld"><span>${t('customer')} (ID)</span><input id="cust" autocomplete="off"></label><div class="fx-eq" id="eq"></div></div><button class="btn primary" id="deal">${t('post_doc')} ✓</button></div>` : ''}
  <div class="grid2"><div id="h"></div><div id="d"></div></div>`;
  $('#tv').onclick = () => { const w = window.open('', '_blank'); w.document.write(`<html dir="${document.dir}"><head><title>Rates</title><style>body{background:#111;color:#fff;font:600 4vw Vazirmatn,system-ui;margin:0;padding:3vw}table{width:100%;border-collapse:collapse}td,th{padding:1.2vw;border-bottom:1px solid #333;text-align:center}th{color:#d08a4a}</style></head><body><h2>${esc(b.settings.company_display || '')} · ${today()}</h2><table><tr><th></th><th>${t('buy')}</th><th>${t('sell')}</th></tr>${curs.map(c => `<tr><td>${c}</td><td>${num(board[c]?.buy || b.rates[c] || 0, 2)}</td><td>${num(board[c]?.sell || b.rates[c] || 0, 2)}</td></tr>`).join('')}</table></body></html>`); };
  let side = 'buy', custId = null;
  const setRate = () => { const c = $('#fc')?.selectedOptions[0]?.dataset.c; if (c && $('#dr')) $('#dr').value = side === 'buy' ? (board[c]?.buy || b.rates[c] || '') : (board[c]?.sell || b.rates[c] || ''); eq(); };
  const eq = () => { if (!$('#eq')) return; const c = $('#fc').selectedOptions[0]?.dataset.c; const pos = r.positions.find(p => p.currency === c); const v = (+$('#amt').value || 0) * (+$('#dr').value || 0); $('#eq').innerHTML = `<b>${money(v)}</b>${side === 'sell' && pos ? `<small>${t('realized')}: ${money((+$('#amt').value || 0) * ((+$('#dr').value || 0) - pos.avg_rate))} · ${t('avg_cost')} ${num(pos.avg_rate, 2)}</small>` : ''}`; };
  $$('[data-side]').forEach(x => x.onclick = () => { side = x.dataset.side; $$('[data-side]').forEach(y => y.classList.toggle('on', y === x)); setRate(); });
  if ($('#fc')) { $('#fc').onchange = setRate; $('#amt').oninput = eq; $('#dr').oninput = eq; setRate();
    picker($('#cust'), { source: () => list('customer'), sub: x => x.national_id || x.phone || '', onPick: x => { custId = x.id; $('#cust').value = x.name; } });
    $('#deal').onclick = async () => { try { const d = await api('post', { doc: { type: 'fx_deal', side, fx_cashbox_id: $('#fc').value, base_cashbox_id: $('#bc').value, amount: +$('#amt').value, deal_rate: +$('#dr').value, commission: +$('#com').value || 0, party_id: custId, client_uuid: uuid() } }); toast('✓ ' + d.number + (d.data.profit_base ? ' · ' + money(d.data.profit_base) : ''), 'good'); fxView(host); } catch (e) { fail(e); } }; }
  $('#rate') && ($('#rate').onclick = () => {
    const m = modal(t('rate'), `<div class="grid-form"><label class="fld"><span>${t('currency')}</span><input id="c" value="USD" dir="ltr"></label><label class="fld"><span>${t('rate')} (1 = ? ${base()})</span><input id="r" type="number" step="any"></label><label class="fld"><span>${t('buy')}</span><input id="bu" type="number" step="any"></label><label class="fld"><span>${t('sell')}</span><input id="se" type="number" step="any"></label><label class="fld"><span>${t('date')}</span><input id="d" type="date" value="${today()}"></label></div>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
    m.$('#r').oninput = e => { m.$('#bu').value ||= e.target.value; m.$('#se').value ||= e.target.value; };
    m.$('#ok').onclick = async () => { try { await api('fx_save', { currency: m.$('#c').value, rate: +m.$('#r').value, buy: +m.$('#bu').value || +m.$('#r').value, sell: +m.$('#se').value || +m.$('#r').value, date: m.$('#d').value }); m.close(); S.boot = await api('boot'); fxView(host); } catch (e) { fail(e); } };
  });
  table($('#h'), { title: t('history'), rows: hist, cols: [{ k: 'date' }, { k: 'currency' }, { k: 'rate', cls: 'num', fmt: v => num(v, 2) }, { k: 'buy', cls: 'num', fmt: v => num(v, 2) }, { k: 'sell', cls: 'num', fmt: v => num(v, 2) }] });
  const deals = await api('docs', { types: 'fx_deal', from: monthStart(), to: today() });
  table($('#d'), { title: t('t_fx_deal'), rows: deals, onRow: d => location.hash = '#/doc/' + d.id, cols: [{ k: 'number', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, { k: 'date' }, { k: 'currency' }, { k: 'total', cls: 'num', fmt: (v, d) => money(v, d.currency) }, { k: 'total_base', label: base(), cls: 'num', fmt: v => num(v) }] });
}

async function coaView(host) {
  const tb = await api('report', { name: 'trial_balance', from: '1900-01-01', to: today() }); const bal = Object.fromEntries(tb.rows.map(r => [r.account, r.closing]));
  host.innerHTML = `<div class="page-head"><h1>${t('coa')}</h1>${can('accounting.journal') ? `<button class="btn primary" id="add">＋ ${t('account')}</button>` : ''}</div><div id="tb"></div>`;
  table($('#tb'), { rows: S.boot.accounts, onRow: a => location.hash = `#/ledger?account=${a.code}`, cols: [{ k: 'code', fmt: (v, a) => `<b style="padding-inline-start:${a.parent ? 18 : 0}px">${esc(v)}</b>` }, { k: 'name', fmt: (v, a) => esc(S.lang === 'en' ? a.name_en : v) }, { k: 'type', fmt: v => esc(t({ asset: 'assets', liability: 'liabilities', equity: 'equity', income: 'income', expense: 'expense' }[v])) }, { k: 'parent' }, { k: 'bal', label: t('balance'), cls: 'num', fmt: (v, a) => bal[a.code] ? num(bal[a.code], 2) : '' }] });
  $('#add') && ($('#add').onclick = () => { const m = modal(t('account'), `<div class="grid-form"><label class="fld"><span>${t('code')}</span><input id="c" dir="ltr"></label><label class="fld"><span>${t('type')}</span><select id="ty">${['asset', 'liability', 'equity', 'income', 'expense'].map(x => `<option value="${x}">${t({ asset: 'assets', liability: 'liabilities', equity: 'equity', income: 'income', expense: 'expense' }[x])}</option>`).join('')}</select></label><label class="fld"><span>${t('name')}</span><input id="n"></label><label class="fld"><span>English</span><input id="ne" dir="ltr"></label><label class="fld"><span>${t('parent')}</span><input id="p" dir="ltr"></label></div>`, { foot: `<button class="btn primary" id="ok">${t('save')}</button>` });
    m.$('#ok').onclick = async () => { try { await api('account_save', { code: m.$('#c').value, name: m.$('#n').value, name_en: m.$('#ne').value, type: m.$('#ty').value, parent: m.$('#p').value }); S.boot = await api('boot'); m.close(); coaView(host); } catch (e) { fail(e); } }; });
}
async function journalView(host) {
  const lines = [{ account: '', debit: 0, credit: 0, memo: '' }, { account: '', debit: 0, credit: 0, memo: '' }];
  host.innerHTML = `<div class="page-head"><h1>${t('journal')}</h1><button class="btn primary" id="post">${t('post_doc')} ✓</button></div><div class="card pad"><div class="grid-form"><label class="fld"><span>${t('date')}</span><input type="date" id="d" value="${today()}"></label><label class="fld" style="grid-column: span 2"><span>${t('note')}</span><input id="n"></label></div><table class="dt"><thead><tr><th>${t('account')}</th><th class="num">${t('debit')}</th><th class="num">${t('credit')}</th><th>${t('note')}</th><th></th></tr></thead><tbody id="jl"></tbody><tfoot><tr><td><button class="btn ghost sm" id="add">＋</button></td><td class="num" id="sd"></td><td class="num" id="sc"></td><td id="bal" colspan="2"></td></tr></tfoot></table></div>`;
  const draw = () => { $('#jl').innerHTML = lines.map((l, i) => `<tr data-i="${i}"><td><select data-f="account"><option value="">—</option>${accOpts(null, l.account)}</select></td><td><input class="n" type="number" step="any" data-f="debit" value="${l.debit || ''}"></td><td><input class="n" type="number" step="any" data-f="credit" value="${l.credit || ''}"></td><td><input data-f="memo" value="${esc(l.memo)}"></td><td><button class="icon-btn sm" data-rm>✕</button></td></tr>`).join(''); sum(); };
  const sum = () => { const d = lines.reduce((a, l) => a + (+l.debit || 0), 0), c = lines.reduce((a, l) => a + (+l.credit || 0), 0); $('#sd').textContent = num(d, 2); $('#sc').textContent = num(c, 2); $('#bal').innerHTML = Math.abs(d - c) < 0.01 && d > 0 ? `<span class="good-t">${t('balanced')}</span>` : `<span class="bad-t">${t('unbalanced')} ${num(d - c, 2)}</span>`; };
  $('#jl').oninput = $('#jl').onchange = e => { const tr = e.target.closest('tr'); if (!tr) return; lines[+tr.dataset.i][e.target.dataset.f] = ['debit', 'credit'].includes(e.target.dataset.f) ? +e.target.value : e.target.value; sum(); };
  $('#jl').onclick = e => { if (e.target.closest('[data-rm]')) { lines.splice(+e.target.closest('tr').dataset.i, 1); draw(); } };
  $('#add').onclick = () => { lines.push({ account: '', debit: 0, credit: 0, memo: '' }); draw(); };
  $('#post').onclick = async () => { try { const d = await api('post', { doc: { type: 'journal', date: $('#d').value, note: $('#n').value, lines: lines.filter(l => l.account && (l.debit || l.credit)), client_uuid: uuid() } }); location.hash = '#/doc/' + d.id; } catch (e) { fail(e); } };
  draw();
}
async function ledgerView(host, a, params) {
  host.innerHTML = `<div class="page-head"><h1>${t('ledger')}</h1></div><div class="filters card pad sm"><label class="fld grow"><span>${t('account')}</span><select id="acc">${accOpts(null, params.account || '1100')}</select></label><label class="fld"><span>${t('from')}</span><input type="date" id="f" value="${monthStart()}"></label><label class="fld"><span>${t('to')}</span><input type="date" id="to" value="${today()}"></label></div><div id="k"></div><div id="tb"></div>`;
  const load = async () => { const r = await api('report', { name: 'ledger', account: $('#acc').value, from: $('#f').value, to: $('#to').value });
    $('#k').innerHTML = `<div class="kpis"><div class="kpi"><small>${t('opening')}</small><b>${num(r.opening, 2)}</b></div><div class="kpi accent"><small>${t('closing')}</small><b>${num(r.closing, 2)}</b></div></div>`;
    table($('#tb'), { rows: r.rows, onRow: x => x.doc_id && (location.hash = '#/doc/' + x.doc_id), csvName: 'ledger-' + $('#acc').value, cols: [{ k: 'date' }, { k: 'number', fmt: (v, x) => `<span dir="ltr">${esc(v || '')}</span> <small class="muted">${esc(docType(x.type))}</small>` }, { k: 'memo', label: t('note') }, { k: 'fx_amount', label: t('currency'), fmt: (v, x) => x.currency && x.currency !== base() ? `${num(v, 2)} ${esc(x.currency)}` : '' }, { k: 'debit', cls: 'num', fmt: v => +v ? num(v, 2) : '' }, { k: 'credit', cls: 'num', fmt: v => +v ? num(v, 2) : '' }, { k: 'balance', cls: 'num', fmt: v => `<b>${num(v, 2)}</b>` }] }); };
  host.querySelectorAll('select,input').forEach(e => e.onchange = load); await load();
}

async function repView(host, [name = 'pl']) {
  const titles = { trial_balance: 'trial_balance', pl: 'pl', balance_sheet: 'balance_sheet', sales: 'sales_analytics' };
  host.innerHTML = `<div class="page-head"><h1>${t(titles[name] || name)}</h1><div class="row gap"><button class="btn ghost" id="pr">⎙ ${t('print')}</button></div></div><div class="filters card pad sm">${name !== 'balance_sheet' ? `<label class="fld"><span>${t('from')}</span><input type="date" id="f" value="${name === 'trial_balance' ? today().slice(0, 4) + '-01-01' : monthStart()}"></label>` : ''}<label class="fld"><span>${t('to')}</span><input type="date" id="to" value="${today()}"></label><div class="seg sm">${[['m', t('month')], ['y', 'YTD'], ['a', t('all')]].map(([k, l]) => `<button data-q="${k}">${l}</button>`).join('')}</div></div><div id="out"></div>`;
  const load = async () => {
    const p = { name, from: $('#f')?.value, to: $('#to').value }; const r = await api('report', p); const out = $('#out');
    if (name === 'trial_balance') {
      table(out, { rows: r.rows, csvName: 'trial-balance', onRow: x => location.hash = '#/ledger?account=' + x.account, cols: [{ k: 'account', label: t('code') }, { k: 'name', fmt: (v, x) => esc(S.lang === 'en' ? x.name_en : v) }, { k: 'opening', cls: 'num', fmt: v => num(v, 2) }, { k: 'debit', cls: 'num', fmt: v => num(v, 2) }, { k: 'credit', cls: 'num', fmt: v => num(v, 2) }, { k: 'closing', cls: 'num', fmt: v => `<b>${num(v, 2)}</b>` }],
        footer: `<tr><td colspan="3">${r.balanced ? `<span class="good-t">${t('balanced')}</span>` : `<span class="bad-t">${t('unbalanced')}</span>`}</td><td class="num"><b>${num(r.total_debit, 2)}</b></td><td class="num"><b>${num(r.total_credit, 2)}</b></td><td></td></tr>` });
    } else if (name === 'pl') {
      const sec = (title, rows, total) => `<div class="card pad"><h3>${title}</h3><table class="dt">${rows.map(x => `<tr class="click" onclick="location.hash='#/ledger?account=${x.account}'"><td>${esc(x.account)} · ${esc(S.lang === 'en' ? x.name_en : x.name)}</td><td class="num">${money(x.amount)}</td></tr>`).join('')}<tfoot><tr><td><b>${t('total')}</b></td><td class="num"><b>${money(total)}</b></td></tr></tfoot></table></div>`;
      out.innerHTML = `<div class="kpis"><div class="kpi"><small>${t('income')}</small><b>${money(r.total_income)}</b></div><div class="kpi"><small>${t('gross_profit')}</small><b>${money(r.gross_profit)}</b></div><div class="kpi ${r.net_profit >= 0 ? 'good' : 'bad'}"><small>${t('net_profit')}</small><b>${money(r.net_profit)}</b></div><div class="kpi"><small>Margin</small><b>${num(r.margin_pct, 1)}%</b></div></div><div class="grid2">${sec(t('income'), r.income, r.total_income)}${sec(t('expense'), r.expenses, r.total_expense)}</div>`;
    } else if (name === 'balance_sheet') {
      const sec = (k, title) => `<div class="card pad"><h3>${title}</h3><table class="dt">${r.sections[k].map(x => `<tr><td>${esc(x.account)} · ${esc(S.lang === 'en' ? x.name_en : x.name)}</td><td class="num">${money(x.amount)}</td></tr>`).join('')}<tfoot><tr><td><b>${t('total')}</b></td><td class="num"><b>${money(r.totals[k])}</b></td></tr></tfoot></table></div>`;
      out.innerHTML = `<p>${r.balanced ? `<span class="chip good">${t('balanced')}</span>` : `<span class="chip bad">${t('unbalanced')}</span>`} ${t('assets')} = ${t('liabilities')} + ${t('equity')}</p><div class="grid2">${sec('asset', t('assets'))}<div>${sec('liability', t('liabilities'))}${sec('equity', t('equity'))}</div></div>`;
    } else if (name === 'sales') {
      out.innerHTML = `<div class="kpis"><div class="kpi accent"><small>${t('total')}</small><b>${money(r.revenue)}</b></div>${r.profit != null ? `<div class="kpi"><small>${t('cost')}</small><b>${money(r.cost)}</b></div><div class="kpi good"><small>${t('gross_profit')}</small><b>${money(r.profit)}</b></div>` : ''}<div class="kpi"><small>#</small><b>${r.invoices}</b></div></div>
        <div class="grid2"><div class="card pad"><h3>${t('date')}</h3>${barChart(r.by_day)}</div><div class="card pad"><h3>${t('category')}</h3>${hbars(r.by_category, v => money(v))}</div><div class="card pad"><h3>${t('user')}</h3>${hbars(r.by_user, v => money(v))}</div><div class="card pad"><h3>${t('payments')}</h3>${hbars(r.by_payment, v => money(v))}</div></div><div id="bp"></div>`;
      table($('#bp'), { title: t('products'), rows: r.by_product, csvName: 'sales-by-product', cols: [{ k: 'name' }, { k: 'qty', cls: 'num', fmt: v => num(v, 2) }, { k: 'revenue', label: t('total'), cls: 'num', fmt: v => money(v) }, ...(r.profit != null ? [{ k: 'cost', cls: 'num', fmt: v => num(v) }, { k: 'profit', label: t('gross_profit'), cls: 'num', fmt: v => `<b class="${v >= 0 ? 'good-t' : 'bad-t'}">${num(v)}</b>` }, { k: 'margin', label: '%', cls: 'num', fmt: v => num(v, 1) }] : [])] });
    }
  };
  $$('[data-q]').forEach(b => b.onclick = () => { const q = b.dataset.q; if ($('#f')) $('#f').value = q === 'm' ? monthStart() : q === 'y' ? today().slice(0, 4) + '-01-01' : '2000-01-01'; $('#to').value = today(); load(); });
  host.querySelectorAll('.filters input').forEach(e => e.onchange = load);
  $('#pr').onclick = () => printHtml(`<div class="a4"><h2>${esc(t(titles[name] || name))}</h2><p>${esc(S.boot.settings.company_display || '')} · ${$('#f')?.value || ''} → ${$('#to').value}</p>${$('#out').innerHTML}</div>`);
  await load();
}
async function agingView(host, a, params) {
  const kind = params.kind === 'supplier' ? 'supplier' : 'customer';
  const r = await api('report', { name: 'aging', kind });
  host.innerHTML = `<div class="page-head"><h1>${t('aging')} — ${t(kind === 'supplier' ? 'suppliers' : 'customers')}</h1><div class="seg"><a class="${kind === 'customer' ? 'on' : ''}" href="#/aging?kind=customer">${t('customers')}</a><a class="${kind === 'supplier' ? 'on' : ''}" href="#/aging?kind=supplier">${t('suppliers')}</a></div></div><div id="tb"></div>`;
  const tot = k => r.rows.reduce((s, x) => s + x.buckets[k], 0);
  table($('#tb'), { rows: r.rows, csvName: 'aging-' + kind, onRow: x => location.hash = '#/party/' + x.party_id, cols: [{ k: 'name' }, { k: 'phone', fmt: v => `<span dir="ltr">${esc(v)}</span>` }, ...[['0_30', '0–30'], ['31_60', '31–60'], ['61_90', '61–90'], ['90p', '90+']].map(([k, l]) => ({ k: 'b' + k, label: l, cls: 'num', csv: x => x.buckets[k], fmt: (v, x) => x.buckets[k] ? `<span class="${k === '90p' ? 'bad-t' : ''}">${num(x.buckets[k])}</span>` : '' })), { k: 'total', cls: 'num', fmt: v => `<b>${num(v)}</b>` }],
    footer: `<tr><td colspan="2">${t('total')}</td>${['0_30', '31_60', '61_90', '90p'].map(k => `<td class="num">${num(tot(k))}</td>`).join('')}<td class="num"><b>${money(r.rows.reduce((s, x) => s + x.total, 0))}</b></td></tr>` });
}
async function integrityView(host) {
  const r = await api('report', { name: 'integrity' });
  host.innerHTML = `<div class="page-head"><h1>${t('integrity')}</h1><span class="chip ${r.ok ? 'good' : 'bad'}">${r.ok ? '✓ OK' : '✗'}</span></div><p class="muted">${t('integrity_d')}</p><div class="card"><table class="dt">${r.checks.map(c => `<tr><td>${c.ok ? '<span class="good-t">✓</span>' : '<span class="bad-t">✗</span>'}</td><td>${esc(t(c.key))}</td><td class="num muted" dir="ltr">${esc(c.detail)}</td></tr>`).join('')}</table></div>`;
}

// ---------- debt centre (قەرز) — the most-used screen in Kurdish shops ----------
async function debtsView(host, a, params) {
  const kind = params.kind === 'supplier' ? 'supplier' : 'customer';
  const [cu, su] = await Promise.all([api('report', { name: 'aging', kind: 'customer' }), api('report', { name: 'aging', kind: 'supplier' })]);
  const r = kind === 'customer' ? cu : su; const sum = x => x.rows.reduce((s, y) => s + y.total, 0);
  const tpl = S.boot.settings.wa_debt || 'سڵاو {name} 🌷\nقەرزی ماوەت لای {company}: {balance}\nسوپاس 🙏';
  const msg = x => waFill(tpl, { name: x.name, balance: money(x.total), company: S.boot.settings.company_display || '', phone: S.boot.settings.phone || '', date: today(), total: money(x.total), number: '' });
  host.innerHTML = `<div class="page-head"><div><h1>${ic('hand-coins')} ${t('debts')}</h1><p class="muted">${t('debts_d')}</p></div><div class="seg"><a class="${kind === 'customer' ? 'on' : ''}" href="#/debts?kind=customer">${t('they_owe')}</a><a class="${kind === 'supplier' ? 'on' : ''}" href="#/debts?kind=supplier">${t('we_owe')}</a></div></div>
  <div class="kpis"><div class="kpi accent"><small>${t('they_owe')} · ${cu.rows.length}</small><b>${money(sum(cu))}</b></div><div class="kpi bad"><small>${t('we_owe')} · ${su.rows.length}</small><b>${money(sum(su))}</b></div>
    <div class="kpi"><small>90+ ${t('days')}</small><b>${money(cu.rows.reduce((s, x) => s + x.buckets['90p'], 0))}</b></div><div class="kpi ${sum(cu) - sum(su) >= 0 ? 'good' : 'bad'}"><small>${t('balance')}</small><b>${money(sum(cu) - sum(su))}</b></div></div>
  <div class="debt-tools"><input id="dq" placeholder="🔍 ${t('search')}…"><select id="ds"><option value="total">${t('total')} ↓</option><option value="old">${t('oldest_days')} ↓</option><option value="name">${t('name')}</option></select>${kind === 'customer' ? `<button class="btn ghost" id="rall">${ic('message-circle')} ${t('remind_all')}</button>` : ''}</div>
  <div id="dl" class="debt-list"></div>`;
  const draw = () => {
    const q = $('#dq').value.trim().toLowerCase(), so = $('#ds').value;
    const rows = r.rows.filter(x => !q || (x.name + ' ' + x.phone).toLowerCase().includes(q)).sort((a2, b) => so === 'name' ? a2.name.localeCompare(b.name) : so === 'old' ? b.oldest_days - a2.oldest_days : b.total - a2.total);
    $('#dl').innerHTML = rows.length ? rows.map(x => { const over = x.credit_limit > 0 && x.total > x.credit_limit; const age = x.oldest_days; return `<div class="debt-row card"><a class="grow" href="#/party/${x.party_id}" style="min-width:0"><b>${esc(x.name)}</b> ${over ? `<span class="chip bad">${t('over_limit')}</span>` : ''}<small class="muted" dir="ltr">${esc(x.phone || '')}</small><div class="age-bar">${['0_30', '31_60', '61_90', '90p'].map(k => x.buckets[k] ? `<i class="b${k}" style="flex:${x.buckets[k]}" title="${k}: ${num(x.buckets[k])}"></i>` : '').join('')}</div></a>
      <div class="debt-amt"><b class="${kind === 'customer' ? 'bad-t' : ''}">${money(x.total)}</b><small class="${age > 90 ? 'bad-t' : age > 30 ? 'warn-t' : 'muted'}">⏱ ${age} ${t('days')}</small></div>
      <div class="row gap">${kind === 'customer' && x.phone ? `<a class="icon-btn" title="${t('remind')}" target="_blank" rel="noopener" href="https://wa.me/${waPhone(x.phone)}?text=${encodeURIComponent(msg(x))}">${ic('message-circle')}</a>` : ''}${x.phone ? `<a class="icon-btn" href="tel:${esc(x.phone)}" title="${t('phone')}">${ic('phone')}</a>` : ''}<button class="btn primary sm" data-pay="${x.party_id}" data-amt="${x.total}">${kind === 'customer' ? t('receive_payment') : t('pay_supplier')}</button></div></div>`; }).join('') : `<div class="empty-state card pad">✓ ${t('empty')}</div>`;
  };
  $('#dq').oninput = draw; $('#ds').onchange = draw; draw();
  host.onclick = e => { const b = e.target.closest('[data-pay]'); if (b) moneyDialog(kind === 'customer' ? 'payment_in' : 'payment_out', { party_id: b.dataset.pay, amount: +b.dataset.amt }, () => debtsView(host, a, params)); };
  $('#rall') && ($('#rall').onclick = () => { const withPh = r.rows.filter(x => x.phone); if (!withPh.length) return toast(t('empty'), 'warn'); const mm = modal(t('remind_all') + ` (${withPh.length})`, `<div class="stack">${withPh.map(x => `<a class="row between card pad sm" target="_blank" rel="noopener" href="https://wa.me/${waPhone(x.phone)}?text=${encodeURIComponent(msg(x))}"><span><b>${esc(x.name)}</b> <small class="muted" dir="ltr">${esc(x.phone)}</small></span><span>${money(x.total)} ${ic('message-circle')}</span></a>`).join('')}</div>`); mm.el.addEventListener('click', e2 => { const l = e2.target.closest('a'); if (l) l.style.opacity = .45; }); });
}
