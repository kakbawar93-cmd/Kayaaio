import { S, t, api, esc, money, num, can, barChart, hbars, docType, statusChip, qtyf } from './core.js';
import { IND, indName } from './industry.js';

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
  const kpi = (k, v, sub = '', cls = '') => `<div class="kpi ${cls}"><small>${t(k)}</small><b>${v}</b>${sub ? `<span class="muted sm">${sub}</span>` : ''}</div>`;
  const cashBase = d.cash.cashboxes.reduce((a, c) => a + (c.currency === b.settings.base_currency ? c.balance : 0), 0);
  host.innerHTML = `<div class="page-head"><div><h1>${t('welcome')}، ${esc(b.user.name)}</h1><p class="muted">${esc(b.companies.find(c => c.id === b.company)?.name || '')} · ${new Date().toLocaleDateString(S.lang === 'en' ? 'en-GB' : 'ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
    <div class="row gap wrap">${can('pos.sell') ? `<a class="btn primary" href="#/pos">⌁ ${t('nav_pos')}</a>` : ''}${can('sales.create') ? `<a class="btn ghost" href="#/doc/new/sale">＋ ${t('t_sale')}</a>` : ''}${can('purchases.create') ? `<a class="btn ghost" href="#/doc/new/purchase">＋ ${t('t_purchase')}</a>` : ''}${can('cash.manage') ? `<a class="btn ghost" href="#/cash?do=expense">＋ ${t('t_expense')}</a>` : ''}</div></div>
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
