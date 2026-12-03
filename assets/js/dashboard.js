import { S, t, api, esc, money, num, can, barChart, hbars, docType, statusChip, qtyf } from './core.js';
import { IND, indName } from './industry.js';
import { ic } from './icons.js';

export const routes = { dash };

function gettingStarted(st) {
  if (!st || localStorage.getItem('kaya_gs_hide') || !can('admin.settings')) return '';
  const items = [['branding', st.branding, '🎨', 'gs_brand', '#/admin/settings'], ['products', st.products > 0, '▦', 'gs_products', '#/products'], ['customers', st.customers > 0, '☺', 'gs_customers', '#/parties/customer'],
    ['rates', st.rates > 0, '💱', 'gs_rates', '#/fx'], ['users', st.users > 1, '👥', 'gs_users', '#/admin/users'], ['sales', st.sales > 0, '⌁', 'gs_sale', '#/pos'], ['passes', st.passes > 0, '🎟', 'gs_pass', '#/admin/passes']];
  const done = items.filter(i => i[1]).length;
  if (done === items.length) return '';
  return `<div class="card pad gs"><div class="card-h"><h3>🚀 ${t('gs_title')} <span class="chip info">${done}/${items.length}</span></h3><button class="icon-btn sm" onclick="localStorage.setItem('kaya_gs_hide','1');this.closest('.gs').remove()">✕</button></div><div class="gs-bar"><i style="width:${done / items.length * 100}%"></i></div><div class="gs-list">${items.map(([k, ok, i, label, href]) => `<a class="gs-i ${ok ? 'ok' : ''}" href="${href}"><span>${ok ? '✓' : i}</span>${esc(t(label))}</a>`).join('')}</div></div>`;
}
async function dash(host) {
  const d = await api('report', { name: 'dashboard' });
  const b = S.boot; const inds = (b.settings.industries || []).filter(k => IND[k]);
  const KI = { today_sales: ['banknote', 'grad'], month_sales: ['chart-column', ''], gross_profit: ['trending-up', 'good'], net_profit: ['circle-dollar-sign', 'good'], receivables: ['hand-coins', 'warn'], payables: ['truck', 'info'], cash_positions: ['wallet', ''], open_jobs: ['wrench', 'info'] };
  const kpi = (k, v, sub = '', cls = '') => `<div class="kpi ${cls === 'accent' ? '' : cls}"><span class="tile ${cls === 'bad' ? 'bad' : KI[k]?.[1] || ''}">${ic(KI[k]?.[0] || 'layers')}</span><small>${t(k)}</small><b>${v}</b>${sub ? `<span class="muted sm">${sub}</span>` : ''}</div>`;
  const cashBase = d.cash.cashboxes.reduce((a, c) => a + (c.currency === b.settings.base_currency ? c.balance : 0), 0);
  host.innerHTML = `<section class="hero"><h1>${t('welcome')}، ${esc(b.user.name)} 👋</h1><p>${esc(b.companies.find(c => c.id === b.company)?.name || '')} · ${new Date().toLocaleDateString(S.lang === 'en' ? 'en-GB' : 'ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <div class="hero-stat"><div><small>${t('today_sales')}</small><b>${money(d.today)}</b></div><div><small>${t('month_sales')}</small><b>${money(d.month)}</b></div>${d.gross_profit != null ? `<div><small>${t('gross_profit')}</small><b>${money(d.gross_profit)}</b></div>` : ''}</div>
    <div class="row gap wrap">${can('pos.sell') ? `<a class="btn primary" href="#/pos">${ic('scan-barcode')} ${t('nav_pos')}</a>` : ''}${can('sales.create') ? `<a class="btn ghost" href="#/doc/new/sale">${ic('plus')} ${t('t_sale')}</a>` : ''}${can('purchases.create') ? `<a class="btn ghost" href="#/doc/new/purchase">${ic('truck')} ${t('t_purchase')}</a>` : ''}${can('cash.manage') ? `<a class="btn ghost" href="#/cash?do=expense">${ic('receipt-text')} ${t('t_expense')}</a>` : ''}${can('cash.manage') ? `<a class="btn ghost" href="#/cash?do=payment_in">${ic('hand-coins')} ${t('receive_payment')}</a>` : ''}</div></section>
  ${gettingStarted(d.setup)}
  <div class="kpis">${kpi('today_sales', money(d.today), '', 'accent')}${kpi('month_sales', money(d.month), num(d.invoices_month) + ' ' + t('invoices'))}
    ${d.gross_profit != null ? kpi('gross_profit', money(d.gross_profit), '', d.gross_profit >= 0 ? 'good' : 'bad') : ''}${d.net_profit != null ? kpi('net_profit', money(d.net_profit), '', d.net_profit >= 0 ? 'good' : 'bad') : ''}
    ${kpi('receivables', money(d.ar))}${kpi('payables', money(d.ap))}${kpi('cash_positions', money(cashBase))}${kpi('open_jobs', num(d.open_jobs))}</div>
  <div class="grid2">
    <div class="card pad"><div class="card-h"><h3>${t('last14')}</h3></div>${barChart(d.series)}</div>
    <div class="card pad"><div class="card-h"><h3>✦ ${t('insights')}</h3></div>${d.insights.length ? `<ul class="insights">${d.insights.map(i => `<li class="${i.level}">${esc(t(i.key, { n: num(i.n, i.key === 'ins_trend' ? 1 : 0) }))}</li>`).join('')}</ul>` : `<p class="muted">${t('empty')}</p>`}
      <div class="card-h mt"><h3>${t('cash_positions')}</h3></div><div class="cash-chips">${d.cash.cashboxes.map(c => `<div class="cchip"><small>${esc(c.name)}</small><b>${money(c.balance, c.currency)}</b></div>`).join('')}</div></div>
  </div>
  <div class="grid3">
    <div class="card pad"><div class="card-h"><h3>${t('top_products')}</h3><a href="#/rep/sales" class="sm">${t('more')} →</a></div>${hbars(Object.fromEntries(d.top.map(p => [p.name, p.revenue])), v => money(v))}</div>
    <div class="card pad"><div class="card-h"><h3>⚠ ${t('low_stock')} <span class="chip warn">${d.low_count}</span></h3><a href="#/stock" class="sm">${t('more')} →</a></div>${d.low_stock.length ? `<ul class="mini-list">${d.low_stock.map(p => `<li><span>${esc(p.name)}</span><b class="bad-t">${qtyf(p.qty)}</b></li>`).join('')}</ul>` : `<p class="muted">✓</p>`}
      <div class="card-h mt"><h3>⏳ ${t('expiring')} <span class="chip warn">${d.expiring_count}</span></h3><a href="#/batches" class="sm">${t('more')} →</a></div>${d.expiring.length ? `<ul class="mini-list">${d.expiring.map(x => `<li><span>${esc(x.product)} <small class="muted">${esc(x.batch)}</small></span><b class="${x.days_left < 30 ? 'bad-t' : 'warn-t'}">${x.days_left}d</b></li>`).join('')}</ul>` : `<p class="muted">✓</p>`}</div>
    <div class="card pad"><div class="card-h"><h3>${t('recent_docs')}</h3><a href="#/docs/all" class="sm">${t('more')} →</a></div><ul class="mini-list">${d.recent.map(r => `<li><a href="#/doc/${r.id}"><b>${esc(r.number)}</b> <small class="muted">${esc(docType(r.type))} · <bdi class="d">${esc(r.date)}</bdi></small></a><span>${money(r.total, r.currency)} ${statusChip(r.status)}</span></li>`).join('')}</ul></div>
  </div>
  ${inds.length ? `<div class="card pad"><div class="card-h"><h3>⬡ ${t('nav_industries')}</h3></div><div class="ind-grid">${inds.map(k => `<a class="ind-pick on" href="#/ind/${k}"><span>${IND[k].icon}</span>${esc(indName(k))}</a>`).join('')}</div></div>` : ''}`;
}
