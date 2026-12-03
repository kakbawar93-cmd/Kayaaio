// Kaya 21 — 22 industry packages on one shared engine: config, hubs, jobs/repairs board, kitchen display, gold desk, PC builder
import { S, t, api, $, $$, esc, money, num, qtyf, can, list, invalidate, modal, toast, fail, base, formHtml, readForm, today, uuid, printHtml, barcodeSVG, table, statusChip, LANGS, basePriceOf } from './core.js';

const L = (ckb, kmr, ar, en) => [ckb, kmr, ar, en];
export const IND = {
  mobile: { icon: '📱', n: L('مۆبایل و ئێکسسوار', 'مۆبایل و ئێکسسوار', 'الهواتف والإكسسوارات', 'Mobile shop'), fields: ['brand', 'model', 'storage', 'color', 'condition', 'imei2', 'warranty_months'], tools: ['pos', 'serial', 'jobs:repair', 'e:tradein', 'e:installment', 'labels', 'warranty'] },
  computer: { icon: '💻', n: L('کۆمپیوتەر و ئەلیکترۆنیات', 'کۆمپیوتەر و ئەلیکترۆنیات', 'الكمبيوتر والإلكترونيات', 'Computers & electronics'), fields: ['brand', 'model', 'cpu', 'gpu', 'ram', 'storage', 'condition', 'warranty_months'], tools: ['pcbuilder', 'serial', 'jobs:repair', 'quotes', 'labels'] },
  supermarket: { icon: '🛒', n: L('سوپەرمارکێت و خواردەمەنی', 'سوپەرمارکێت', 'سوبرماركت وبقالة', 'Supermarket & grocery'), fields: ['plu', 'scale', 'department', 'aisle'], tools: ['pos', 'scale', 'batches', 'count', 'promotions', 'stock', 'waste'] },
  retail: { icon: '🏪', n: L('فرۆشگای گشتی', 'فرۆشگەها گشتی', 'تجزئة عامة', 'General retail'), fields: ['brand', 'color', 'size'], tools: ['pos', 'labels', 'promotions', 'transfers', 'stock', 'campaigns'] },
  clothing: { icon: '👕', n: L('جلوبەرگ و پێڵاو', 'جل و پێلاڤ', 'ملابس وأحذية', 'Clothing & footwear'), fields: ['model', 'size', 'color', 'season', 'collection', 'material'], tools: ['pos', 'matrix', 'labels', 'returns', 'promotions'] },
  cosmetics: { icon: '💄', n: L('جوانکاری و مەکیاج', 'جوانکاری', 'مستحضرات التجميل', 'Cosmetics & beauty'), fields: ['brand', 'shade', 'volume', 'ingredients', 'skin_type'], tools: ['pos', 'batches', 'promotions', 'campaigns', 'catalog'] },
  pharmacy: { icon: '💊', n: L('دەرمانخانە و پێداویستی پزیشکی', 'دەرمانخانە', 'صيدلية ومستلزمات طبية', 'Pharmacy & medical'), fields: ['generic_name', 'active_ingredient', 'strength', 'dosage_form', 'rx_required', 'storage_temp'], tools: ['pos', 'batches', 'e:prescription', 'recall', 'stock'] },
  exchange: { icon: '💱', n: L('ئاڵوگۆڕی دراو و حەواڵە', 'گوهۆڕینا دراڤی', 'صرافة وحوالات', 'Currency exchange'), fields: [], tools: ['fx', 'e:hawala', 'cash', 'tv', 'integrity'] },
  vape: { icon: '💨', n: L('ڤەیپ و ئێکسسوار', 'ڤەیپ', 'فيب وإكسسوارات', 'Vape & accessories'), fields: ['brand', 'model', 'flavor', 'nicotine_mg', 'age_restricted'], tools: ['pos', 'batches', 'stock', 'count'] },
  realestate: { icon: '🏢', n: L('خانووبەرە', 'خانی و زەوی', 'العقارات', 'Real estate'), fields: [], tools: ['e:property', 'e:lease', 'e:installment', 'leads', 'e:contract'] },
  automotive: { icon: '🚗', n: L('ئۆتۆمبێل و پارچە', 'ترومبێل و پارچە', 'السيارات وقطع الغيار', 'Automotive & spare parts'), fields: ['oem_no', 'alt_no', 'compat', 'brand'], tools: ['compat', 'e:vehicle', 'jobs:service', 'e:installment', 'pos'] },
  furniture: { icon: '🛋️', n: L('کەلوپەلی ناوماڵ', 'کەلوپەلێن مالێ', 'الأثاث والمنزل', 'Furniture & home'), fields: ['material', 'dimensions', 'color'], tools: ['jobs:custom', 'e:delivery', 'jobs:installation', 'e:installment', 'quotes'] },
  construction: { icon: '🧱', n: L('کەرەستەی بیناسازی', 'کەرەستێن ئاڤاکرنێ', 'مواد البناء', 'Construction materials'), fields: ['unit_alt', 'unit_factor', 'weight_kg'], tools: ['quotes', 'e:delivery', 'e:project', 'parties', 'stock'] },
  appliances: { icon: '🔌', n: L('کارەبایی و ئامێری ناوماڵ', 'ئامیرێن کارەبێ', 'الأجهزة الكهربائية', 'Electrical & appliances'), fields: ['brand', 'model', 'warranty_months', 'energy'], tools: ['serial', 'jobs:installation', 'jobs:repair', 'e:installment', 'e:delivery'] },
  gold: { icon: '💍', n: L('زێڕ و خشڵ', 'زێڕ و خشل', 'الذهب والمجوهرات', 'Gold & jewellery'), fields: ['karat', 'weight_g', 'making_type', 'making_charge', 'stone_value', 'gold_priced', 'certificate'], tools: ['golddesk', 'serial', 'jobs:repair', 'pos'] },
  bookshop: { icon: '📚', n: L('کتێبخانە و قرتاسیە', 'پەرتووکخانە', 'مكتبة وقرطاسية', 'Bookshop & stationery'), fields: ['isbn', 'author', 'publisher', 'edition'], tools: ['pos', 'quotes', 'labels', 'import'] },
  restaurant: { icon: '🍽️', n: L('چێشتخانە و کافێ', 'خوارنگەه و کافێ', 'مطعم ومقهى', 'Restaurant & café'), fields: ['station', 'modifiers'], tools: ['pos', 'kds', 'e:table', 'recipes', 'waste'] },
  wholesale: { icon: '🚚', n: L('کۆفرۆشی و دابەشکردن', 'کۆفروتن', 'الجملة والتوزيع', 'Wholesale & distribution'), fields: ['pack_size', 'brand'], tools: ['e:route', 'parties', 'aging', 'transfers', 'po'] },
  printing: { icon: '🖨️', n: L('چاپ و ڕیکلام', 'چاپ و ڕیکلام', 'الطباعة والإعلان', 'Printing & advertising'), fields: ['paper', 'finish'], tools: ['jobs:print', 'quotes', 'recipes', 'campaigns'] },
  online: { icon: '🌐', n: L('فرۆشگای ئۆنلاین', 'فرۆشگەها ئۆنلاین', 'متجر إلكتروني', 'Online store'), fields: ['hidden_online'], tools: ['catalog', 'orders', 'e:delivery', 'campaigns', 'promotions'] },
  hospitality: { icon: '🎉', n: L('میوانداری و کاتەرینگ', 'میڤانداری', 'الضيافة والتموين', 'Hospitality & catering'), fields: [], tools: ['e:event', 'quotes', 'kds', 'recipes'] },
  service: { icon: '🛠️', n: L('خزمەتگوزاری و چاککردنەوە', 'خزمەت و چێکرن', 'الخدمات والصيانة', 'Service & repair'), fields: ['open_price'], tools: ['jobs:repair', 'jobs:service', 'e:contract', 'serial', 'e:ticket'] },
};
export const indName = k => (IND[k]?.n || [k])[LANGS.findIndex(l => l.code === S.lang)] || IND[k]?.n[3] || k;

export const PRODUCT_FIELDS = {
  brand: { k: 'brand' }, model: { k: 'model', label: 'Model / مۆدێل' }, storage: { k: 'storage', label: 'Storage' }, color: { k: 'color', label: t('colors') }, size: { k: 'size', label: t('sizes') },
  condition: { k: 'condition', label: 'Condition', type: 'select', opts: [['new', 'New / نوێ'], ['used', 'Used / بەکارهاتوو'], ['refurbished', 'Refurbished']] }, imei2: { k: 'imei2', label: 'Dual SIM IMEI2', type: 'bool' },
  warranty_months: { k: 'warranty_months', label: 'Warranty (months)', type: 'number' }, cpu: { k: 'cpu', label: 'CPU' }, gpu: { k: 'gpu', label: 'GPU' }, ram: { k: 'ram', label: 'RAM' },
  plu: { k: 'plu', label: 'PLU (scale code)', dir: 'ltr' }, scale: { k: 'scale', label: '⚖ Sold by weight', type: 'bool' }, department: { k: 'department', label: 'Department' }, aisle: { k: 'aisle', label: 'Aisle / shelf' },
  season: { k: 'season', label: 'Season' }, collection: { k: 'collection', label: 'Collection' }, material: { k: 'material', label: 'Material' }, shade: { k: 'shade', label: 'Shade' }, volume: { k: 'volume', label: 'Size / ml' },
  ingredients: { k: 'ingredients', label: 'Ingredients', type: 'textarea', span: 2 }, skin_type: { k: 'skin_type', label: 'Skin type / concern' },
  generic_name: { k: 'generic_name', label: 'Generic name' }, active_ingredient: { k: 'active_ingredient', label: 'Active ingredient' }, strength: { k: 'strength', label: 'Strength' },
  dosage_form: { k: 'dosage_form', label: 'Dosage form', type: 'select', opts: [['Tablet', 'Tablet'], ['Capsule', 'Capsule'], ['Syrup', 'Syrup'], ['Injection', 'Injection'], ['Cream', 'Cream'], ['Drops', 'Drops'], ['Other', 'Other']] },
  rx_required: { k: 'rx_required', label: '℞ Prescription required', type: 'bool' }, storage_temp: { k: 'storage_temp', label: 'Storage temp' },
  flavor: { k: 'flavor', label: 'Flavor' }, nicotine_mg: { k: 'nicotine_mg', label: 'Nicotine mg', type: 'number' }, age_restricted: { k: 'age_restricted', label: '🔞 18+ only', type: 'bool' },
  oem_no: { k: 'oem_no', label: 'OEM no.', dir: 'ltr' }, alt_no: { k: 'alt_no', label: 'Alternative nos.', dir: 'ltr' }, compat: { k: 'compat', label: 'Fits vehicles (model/year)', type: 'textarea', span: 2 },
  dimensions: { k: 'dimensions', label: 'Dimensions' }, unit_alt: { k: 'unit_alt', label: 'Bulk unit (ton, box…)' }, unit_factor: { k: 'unit_factor', label: 'Units per bulk unit', type: 'number' }, weight_kg: { k: 'weight_kg', label: 'Weight kg', type: 'number' }, energy: { k: 'energy', label: 'Energy class' },
  karat: { k: 'karat', label: 'Karat', type: 'select', opts: [['24', '24K'], ['22', '22K'], ['21', '21K'], ['18', '18K']] }, weight_g: { k: 'weight_g', label: 'Weight (g)', type: 'number' },
  making_type: { k: 'making_type', label: 'Making charge type', type: 'select', opts: [['per_g', 'Per gram'], ['fixed', 'Fixed']] }, making_charge: { k: 'making_charge', label: 'Making charge', type: 'money' }, stone_value: { k: 'stone_value', label: 'Stones value', type: 'money' },
  gold_priced: { k: 'gold_priced', label: '💍 Price from daily gold rate', type: 'bool' }, certificate: { k: 'certificate', label: 'Certificate no.' },
  isbn: { k: 'isbn', label: 'ISBN', dir: 'ltr' }, author: { k: 'author', label: 'Author' }, publisher: { k: 'publisher', label: 'Publisher' }, edition: { k: 'edition', label: 'Edition' },
  station: { k: 'station', label: 'Kitchen station', type: 'select', opts: [['kitchen', 'Kitchen'], ['bar', 'Bar / drinks'], ['grill', 'Grill'], ['dessert', 'Dessert']] }, modifiers: { k: 'modifiers', label: 'Modifiers (comma)', ph: 'Extra cheese, No onion' },
  pack_size: { k: 'pack_size', label: 'Pack size', type: 'number' }, paper: { k: 'paper', label: 'Paper / material' }, finish: { k: 'finish', label: 'Finish' }, hidden_online: { k: 'hidden_online', label: 'Hide online', type: 'bool' },
  open_price: { k: 'open_price', label: 'Open price (enter at sale)', type: 'bool' },
};

const TOOLS = {
  pos: ['⌁', 'nav_pos', '#/pos'], serial: ['🔎', 'serial_lookup', '#/serial'], labels: ['▥', 'labels', '#/labels'], batches: ['⏳', 'batches', '#/batches'], count: ['☑', 'adjustments', '#/count'],
  stock: ['▦', 'stock', '#/stock'], promotions: ['🏷', 'promotions', '#/e/promotion'], transfers: ['⇄', 'transfers', '#/docs/transfers'], campaigns: ['💬', 'campaigns', '#/campaigns'], returns: ['↩', 'returns', '#/docs/returns'],
  matrix: ['▤', 'generate_variants', '#/products'], fx: ['💱', 'fx', '#/fx'], cash: ['💵', 'cash', '#/cash'], tv: ['📺', 'rate_board', '#/fx'], integrity: ['✓', 'integrity', '#/integrity'], quotes: ['✎', 'quotes', '#/docs/quotes'],
  leads: ['◎', 'leads', '#/kanban/lead'], kds: ['🍳', 'kds', '#/kds'], recipes: ['⚗', 'recipe', '#/products'], parties: ['☺', 'customers', '#/parties/customer'], aging: ['⌛', 'aging', '#/aging'], po: ['↙', 'pos_orders', '#/docs/po'],
  orders: ['🛍', 'orders', '#/docs/orders'], import: ['⤒', 'import_csv', '#/products'], waste: ['🗑', 't_adjustment', '#/doc/new/adjustment'], scale: ['⚖', 'scale', '#/admin/settings'], recall: ['⚠', 'serial_lookup', '#/batches?days=3650'],
  warranty: ['🛡', 'warranty_until', '#/serial'], compat: ['🔩', 'search', '#/ind/automotive?compat=1'], pcbuilder: ['🧩', 'PC builder', null], golddesk: ['💍', 'gold_rates', null], catalog: ['🌐', 'open_catalog', null],
};
export const routes = { ind: indView, jobs: jobsView, kds: kdsView };

async function indView(host, [key], params) {
  const ind = IND[key]; if (!ind) throw new Error('unknown industry');
  const tools = ind.tools.map(tk => { const [kind, arg] = tk.split(':'); if (kind === 'e') return ['◇', arg, '#/e/' + arg]; if (kind === 'jobs') return ['🛠', t('jobs') + ' · ' + arg, '#/jobs?kind=' + arg]; return TOOLS[tk] ? [TOOLS[tk][0], TOOLS[tk][1], TOOLS[tk][2], tk] : null; }).filter(Boolean);
  host.innerHTML = `<div class="page-head"><h1>${ind.icon} ${esc(indName(key))}</h1><span class="chip info">${t('nav_industries')}</span></div>
  <div class="tool-grid">${tools.map(([i, l, href, k]) => href ? `<a class="tool" href="${href}"><span>${i}</span>${esc(t(l))}</a>` : `<button class="tool" data-tool="${k}"><span>${i}</span>${esc(t(l))}</button>`).join('')}</div><div id="ind-body"></div>`;
  $$('[data-tool]').forEach(b => b.onclick = () => ({ pcbuilder, golddesk, catalog })[b.dataset.tool]?.());
  const body = $('#ind-body');
  if (key === 'gold') golddesk(body);
  if (key === 'automotive' || params.compat) compatSearch(body);
  if (key === 'online') catalog(body);
  if (key === 'pharmacy' || key === 'supermarket' || key === 'cosmetics') { const r = await api('report', { name: 'batches', days: 90 }); const h = document.createElement('div'); body.appendChild(h); table(h, { title: '⏳ ' + t('expiring'), rows: r.rows, cols: [{ k: 'product' }, { k: 'batch' }, { k: 'expiry' }, { k: 'days_left', cls: 'num', fmt: v => `<span class="chip ${v < 30 ? 'bad' : 'warn'}">${v}</span>` }, { k: 'qty', cls: 'num', fmt: v => qtyf(v) }] }); }
  if (['mobile', 'computer', 'appliances', 'service', 'automotive', 'printing', 'furniture'].includes(key)) { const jobs = (await list('job', true)).filter(j => !['delivered', 'cancelled'].includes(j.status)); const h = document.createElement('div'); body.appendChild(h); table(h, { title: '🛠 ' + t('open_jobs'), rows: jobs, onRow: () => location.hash = '#/jobs', cols: [{ k: 'title' }, { k: 'customer_name', label: t('customer') }, { k: 'status', fmt: v => `<span class="chip info">${esc(JOB_ST.find(s => s[0] === v)?.[1] || v)}</span>` }, { k: 'estimate', cls: 'num', fmt: v => money(v || 0) }] }); }
  if (key === 'realestate') { const props = await list('property', true); const h = document.createElement('div'); body.appendChild(h); table(h, { title: '🏢 Properties', rows: props, cols: [{ k: 'name' }, { k: 'city' }, { k: 'area_m2', label: 'm²', cls: 'num' }, { k: 'price', cls: 'num', fmt: (v, r) => money(v, r.currency) }, { k: 'rent', cls: 'num', fmt: (v, r) => money(v, r.currency) }, { k: 'status' }] }); }
}

// ---------- jobs board (repairs, service, installation, printing, custom orders) ----------
const JOB_ST = [['received', '📥 Received / وەرگیرا'], ['diagnosing', '🔍 Diagnosing / پشکنین'], ['waiting_approval', '⏳ Waiting approval / چاوەڕێی ڕەزامەندی'], ['in_progress', '🛠 In progress / لە کاردایە'], ['ready', '✓ Ready / ئامادەیە'], ['delivered', '📦 Delivered / ڕادەستکرا']];
const jobFields = (emps) => [{ k: 'kind', label: t('kind'), type: 'select', opts: [['repair', 'Repair / چاککردنەوە'], ['service', 'Service / خزمەت'], ['installation', 'Installation / دامەزراندن'], ['print', 'Print job / چاپ'], ['custom', 'Custom order / داواکاری تایبەت']] },
  { k: 'title', label: t('title'), req: 1 }, { k: 'customer_name', label: t('customer') }, { k: 'phone', dir: 'ltr' }, { k: 'device', label: 'Device / item' }, { k: 'serial', label: 'IMEI / Serial', dir: 'ltr' },
  { k: 'problem', label: 'Problem / spec', type: 'textarea', span: 2 }, { k: 'technician', label: 'Technician', type: 'select', opts: [['', '—'], ...emps.map(e => [e.name, e.name])] }, { k: 'status', type: 'select', opts: JOB_ST },
  { k: 'estimate', label: 'Estimate', type: 'money' }, { k: 'deposit', label: t('down_payment'), type: 'money' }, { k: 'due', label: 'Due', type: 'date' }, { k: 'parts', label: 'Parts used', type: 'textarea', span: 2 }];
async function jobsView(host, a, params) {
  const [jobs, emps] = await Promise.all([list('job', true), list('employee').catch(() => [])]);
  const kind = params.kind || '';
  const rows = jobs.filter(j => !kind || j.kind === kind);
  host.innerHTML = `<div class="page-head"><h1>🛠 ${t('jobs')}${kind ? ' · ' + esc(kind) : ''}</h1><button class="btn primary" id="add">＋ ${t('new')}</button></div><div class="kanban">${JOB_ST.map(([k, l]) => { const it = rows.filter(j => (j.status || 'received') === k); return `<div class="kcol" data-st="${k}"><h4>${esc(l)} <span class="chip muted">${it.length}</span></h4>${it.map(j => `<div class="kcard" draggable="true" data-id="${j.id}"><b>${esc(j.title)}</b><small>${esc(j.customer_name || '')} ${j.phone ? '· ' + esc(j.phone) : ''}</small><small>${[j.technician, j.estimate ? money(j.estimate) : '', j.due ? '⏰ ' + j.due : ''].filter(Boolean).map(esc).join(' · ')}</small></div>`).join('')}</div>`; }).join('')}</div>`;
  const redraw = () => jobsView(host, a, params);
  const edit = j => {
    const f = jobFields(emps);
    const m = modal(j.id ? j.title : t('new'), `<form>${formHtml(f, j)}</form>`, { wide: true, foot: `${j.id ? `<button class="btn ghost" id="tk">⎙ Ticket</button>${j.phone ? `<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${esc(j.phone.replace(/\D/g, '').replace(/^0/, '964'))}?text=${encodeURIComponent(`${j.title}: ${JOB_ST.find(s => s[0] === j.status)?.[1] || ''}`)}">💬</a>` : ''}${can('pos.sell') && j.status !== 'delivered' ? `<button class="btn ghost" id="inv">🧾 ${t('invoice')}</button>` : ''}` : ''}<button class="btn primary" id="ok">${t('save')}</button>` });
    m.$('#ok').onclick = async () => { const d = readForm(m.el, f); try { await api('save', { entity: 'job', data: { ...j, ...d, received_at: j.received_at || today(), no: j.no || 'J' + Date.now().toString().slice(-6) } }); invalidate('job'); m.close(); redraw(); } catch (e) { fail(e); } };
    m.$('#tk') && (m.$('#tk').onclick = () => printHtml(`<div class="rcpt"><div class="r-c"><b class="r-name">${esc(S.boot.settings.company_display || '')}</b><div>${esc(j.kind)} · ${esc(j.no || '')}</div></div><p><b>${esc(j.title)}</b></p><p>${t('customer')}: ${esc(j.customer_name || '')} ${esc(j.phone || '')}</p><p>Device: ${esc(j.device || '')} <span dir="ltr">${esc(j.serial || '')}</span></p><p>${esc(j.problem || '')}</p><p>Estimate: ${money(j.estimate || 0)} · ${t('down_payment')}: ${money(j.deposit || 0)}</p><p>${esc(j.received_at || '')}</p><div class="r-c">${barcodeSVG(j.no || j.id.slice(-8), 30)}</div></div>`, { receipt: true }));
    m.$('#inv') && (m.$('#inv').onclick = () => { m.close(); invoiceJob(j, redraw); });
  };
  $('#add').onclick = () => edit({ kind: kind || 'repair', status: 'received' });
  host.querySelectorAll('.kcard').forEach(c => { c.ondragstart = e => e.dataTransfer.setData('id', c.dataset.id); c.onclick = () => edit(jobs.find(j => j.id === c.dataset.id)); });
  host.querySelectorAll('.kcol').forEach(col => { col.ondragover = e => { e.preventDefault(); col.classList.add('over'); }; col.ondragleave = () => col.classList.remove('over'); col.ondrop = async e => { e.preventDefault(); await api('save', { entity: 'job', data: { id: e.dataTransfer.getData('id'), status: col.dataset.st } }); invalidate('job'); redraw(); }; });
}
async function invoiceJob(j, after) {
  let svc = (await list('product', true)).find(p => p.service_job);
  if (!svc) { svc = await api('save', { entity: 'product', data: { name: 'خزمەتگوزاری / Service', type: 'service', track: 'none', price: 0, open_price: true, service_job: true, active: true, unit: 'job' } }); invalidate('product'); }
  const custs = await list('customer'); const c = custs.find(x => x.name === j.customer_name || (j.phone && x.phone === j.phone));
  const boxes = S.boot.cashboxes;
  const m = modal(t('invoice') + ' · ' + j.title, `<div class="grid-form"><label class="fld"><span>${t('amount')}</span><input id="a" type="number" value="${(+j.estimate || 0)}"></label><label class="fld"><span>${t('cashbox')}</span><select id="b">${boxes.filter(x => x.currency === base()).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label><label class="fld"><span>${t('paid')}</span><input id="p" type="number" value="${(+j.estimate || 0)}"></label></div>${!c ? `<p class="muted sm">${t('err_customer_required_for_credit')}</p>` : ''}`, { foot: `<button class="btn primary" id="ok">${t('complete_sale')}</button>` });
  m.$('#ok').onclick = async () => {
    try { const d = await api('post', { doc: { type: 'sale', client_uuid: uuid(), party_id: c?.id || null, lines: [{ product_id: svc.id, qty: 1, price: +m.$('#a').value, note: j.title + (j.serial ? ' · ' + j.serial : '') }], payments: +m.$('#p').value ? [{ cashbox_id: m.$('#b').value, amount: +m.$('#p').value }] : [], note: 'Job ' + (j.no || '') } });
      await api('save', { entity: 'job', data: { id: j.id, status: 'delivered', doc_id: d.id, invoiced: d.number } }); invalidate('job'); m.close(); toast('✓ ' + d.number, 'good'); after(); }
    catch (e) { fail(e); }
  };
}

// ---------- kitchen display ----------
async function kdsView(host) {
  const draw = async () => {
    if (!document.body.contains(host) || !location.hash.startsWith('#/kds')) return clearInterval(iv);
    const rows = await api('docs', { types: 'kot', status: 'new,preparing,ready', from: today().slice(0, 8) + '01' });
    const col = (st, label) => `<div class="kcol kds-col"><h4>${label} <span class="chip muted">${rows.filter(r => r.status === st).length}</span></h4>${rows.filter(r => r.status === st).map(r => { const mins = Math.round((Date.now() - Date.parse(r.created_at.replace(' ', 'T') + 'Z')) / 6e4); return `<div class="kds-t ${mins > 20 ? 'late' : ''}"><div class="row between"><b>🍽 ${esc(r.table || '—')}</b><span>${mins}′</span></div><ul>${(r.lines || []).map(l => `<li><b>${qtyf(l.qty)}×</b> ${esc(l.name)}${l.note ? `<em>${esc(l.note)}</em>` : ''}</li>`).join('')}</ul>${r.note ? `<p class="muted">✎ ${esc(r.note)}</p>` : ''}<button class="btn ${st === 'ready' ? 'ghost' : 'primary'} block" data-bump="${r.id}" data-next="${{ new: 'preparing', preparing: 'ready', ready: 'served' }[st]}">${{ new: t('s_preparing'), preparing: t('s_ready'), ready: t('s_served') }[st]} →</button></div>`; }).join('')}</div>`;
    host.innerHTML = `<div class="page-head"><h1>🍳 ${t('kds')}</h1><span class="muted sm">⟳ 10s</span></div><div class="kanban kds">${col('new', t('s_new'))}${col('preparing', t('s_preparing'))}${col('ready', t('s_ready'))}</div>`;
    host.querySelectorAll('[data-bump]').forEach(b => b.onclick = async () => { await api('doc_status', { id: b.dataset.bump, status: b.dataset.next }); draw(); });
  };
  const iv = setInterval(draw, 10000); await draw();
}

// ---------- gold desk ----------
function golddesk(host) {
  host = host || $('#ind-body'); const s = S.boot.settings; const r = s.gold_rates || {};
  const box = document.createElement('div'); box.className = 'grid2'; host.prepend(box);
  box.innerHTML = `<div class="card pad"><h3>💍 ${t('gold_rates')} (${base()})</h3><div class="grid-form">${['24', '22', '21', '18'].map(k => `<label class="fld"><span>${k}K</span><input type="number" data-k="${k}" value="${r[k] || 0}" ${can('admin.settings') ? '' : 'disabled'}></label>`).join('')}</div>${can('admin.settings') ? `<button class="btn primary" id="gr-save">${t('save')}</button>` : ''}</div>
  <div class="card pad"><h3>⚖ Calculator · Buy-back / کڕینەوە</h3><div class="grid-form"><label class="fld"><span>Karat</span><select id="gk">${['24', '22', '21', '18'].map(k => `<option ${k === '21' ? 'selected' : ''}>${k}</option>`).join('')}</select></label><label class="fld"><span>g</span><input id="gw" type="number" step="0.01" value="1"></label><label class="fld"><span>Making / g</span><input id="gm" type="number" value="0"></label><label class="fld"><span>Buy-back %</span><input id="gb" type="number" value="95"></label></div><div class="fx-eq" id="geq"></div>${can('purchases.create') ? `<button class="btn ghost" id="gbuy">↙ Buy old gold (cash)</button>` : ''}</div>`;
  const calc = () => { const rate = +$(`[data-k="${$('#gk').value}"]`, box).value; const w = +$('#gw').value; const sell = w * (rate + +$('#gm').value); const buy = w * rate * (+$('#gb').value / 100); $('#geq').innerHTML = `<b>${t('sell')}: ${money(sell)}</b><small>${t('buy')}: ${money(buy)}</small>`; return buy; };
  box.oninput = calc; calc();
  $('#gr-save', box) && ($('#gr-save', box).onclick = async () => { const g = {}; $$('[data-k]', box).forEach(i => g[i.dataset.k] = +i.value); try { await api('settings_save', { data: { gold_rates: g } }); S.boot.settings.gold_rates = g; invalidate('product'); toast(t('saved'), 'good'); } catch (e) { fail(e); } });
  $('#gbuy', box) && ($('#gbuy', box).onclick = async () => {
    const k = $('#gk').value, w = +$('#gw').value, amt = Math.round(calc()); if (!w) return;
    let p = (await list('product', true)).find(x => x.old_gold === k);
    if (!p) { p = await api('save', { entity: 'product', data: { name: `Old gold ${k}K (g) / زێڕی کۆن`, type: 'stock', track: 'none', unit: 'g', price: 0, old_gold: k, active: false } }); invalidate('product'); }
    const cash = S.boot.cashboxes.find(x => x.currency === base() && (x.kind || 'cash') === 'cash');
    try { const d = await api('post', { doc: { type: 'purchase', client_uuid: uuid(), lines: [{ product_id: p.id, qty: w, price: amt / w }], payments: [{ cashbox_id: cash.id, amount: amt }], note: 'Gold buy-back ' + k + 'K' } }); toast('✓ ' + d.number, 'good'); location.hash = '#/doc/' + d.id; } catch (e) { fail(e); }
  });
}

// ---------- PC builder → quotation ----------
async function pcbuilder() {
  const prods = await list('product', true, { with_stock: 1 });
  const slots = ['CPU', 'Motherboard', 'RAM', 'GPU', 'SSD / HDD', 'PSU', 'Case', 'Cooler', 'Monitor', 'Keyboard / Mouse'];
  const pick = {};
  const m = modal('🧩 PC builder', `<div class="stack">${slots.map(s => `<label class="fld"><span>${s}</span><select data-slot="${s}"><option value="">—</option>${prods.filter(p => ['stock', 'non_stock'].includes(p.type || 'stock')).map(p => `<option value="${p.id}">${esc(p.name)} · ${money(basePriceOf(p))} · ${qtyf(p._stock)}</option>`).join('')}</select></label>`).join('')}<label class="fld"><span>Assembly / labour</span><input id="lab" type="number" value="0"></label><div class="fx-eq" id="tot"></div></div>`, { wide: true, foot: `<button class="btn primary" id="q">→ ${t('t_quote')}</button>` });
  const tot = () => { let s = +m.$('#lab').value || 0; m.$$('[data-slot]').forEach(x => { const p = prods.find(y => y.id === x.value); if (p) { s += basePriceOf(p); pick[x.dataset.slot] = p; } else delete pick[x.dataset.slot]; }); m.$('#tot').innerHTML = `<b>${money(s)}</b>`; };
  m.el.onchange = tot; m.el.oninput = tot; tot();
  m.$('#q').onclick = async () => { const lines = Object.entries(pick).map(([s, p]) => ({ product_id: p.id, name: s + ': ' + p.name, qty: 1, price: basePriceOf(p) })); if (+m.$('#lab').value) lines.push({ name: 'Assembly / labour', qty: 1, price: +m.$('#lab').value });
    try { const d = await api('post', { doc: { type: 'quote', lines, note: 'PC build' } }); m.close(); location.hash = '#/doc/' + d.id; } catch (e) { fail(e); } };
}

// ---------- parts compatibility search ----------
async function compatSearch(host) {
  const box = document.createElement('div'); box.className = 'card pad'; host.appendChild(box);
  box.innerHTML = `<h3>🔩 Parts finder — model / year / OEM</h3><input class="search big" id="cq" placeholder="Toyota Camry 2018 / 04465-33450"><div id="cr"></div>`;
  const prods = await list('product', true, { with_stock: 1 });
  $('#cq', box).oninput = e => { const q = e.target.value.toLowerCase().split(/\s+/).filter(Boolean); const r = q.length ? prods.filter(p => q.every(w => ((p.compat || '') + ' ' + (p.oem_no || '') + ' ' + (p.alt_no || '') + ' ' + p.name).toLowerCase().includes(w))) : [];
    $('#cr', box).innerHTML = r.slice(0, 30).map(p => `<a class="row between pad sm" href="#/product/${p.id}"><span><b>${esc(p.name)}</b> <small class="muted" dir="ltr">${esc(p.oem_no || '')}</small></span><span>${money(basePriceOf(p))} · ${qtyf(p._stock)}</span></a>`).join(''); };
}

// ---------- public catalog (for Diva-style online stores) ----------
function catalog(host) {
  const url = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}api/index.php?r=public_catalog&company=${S.boot.company}`;
  const on = !!S.boot.settings.public_catalog;
  const box = document.createElement('div'); box.className = 'card pad'; (host || $('#ind-body')).prepend(box);
  box.innerHTML = `<h3>🌐 ${t('public_catalog')}</h3><p class="muted">JSON: name, category, brand, price, image, in_stock — connect store.kayapc.org or any website.</p><div class="row gap wrap"><code dir="ltr" class="code">${esc(url)}</code><span class="chip ${on ? 'good' : 'muted'}">${on ? t('active') : 'off'}</span>${can('admin.settings') ? `<button class="btn ghost sm" id="tg">${on ? '✕' : '✓'}</button>` : ''}<a class="btn ghost sm" href="${esc(url)}" target="_blank" rel="noopener">${t('open')}</a></div>`;
  $('#tg', box) && ($('#tg', box).onclick = async () => { await api('settings_save', { data: { public_catalog: !on } }); S.boot.settings.public_catalog = !on; box.remove(); catalog(host); });
}
