/*! Kaya Super Admin · activation codes & customer accounts · © 2024-2026 KayaPC Team · https://www.kayapc.org */
const IND = {
  retail: 'فرۆشگا · Retail', supermarket: 'سوپەرمارکێت', minimarket: 'مارکێت', pharmacy: 'دەرمانخانە · Pharmacy', clinic: 'کلینیک', clothing: 'جلوبەرگ · Clothing', shoes: 'پێڵاو',
  restaurant: 'چێشتخانە · Restaurant', cafe: 'کافێ', bakery: 'نانەواخانە', gold: 'زێڕنگری · Gold', jewelry: 'زێڕنگری · Jewelry', heating: 'شۆفاژ · Heating', electronics: 'ئەلیکترۆنیات',
  mobile: 'مۆبایل', exchange: 'ئاڵوگۆڕی دراو', wholesale: 'جوملە · Wholesale', auto: 'پارچەی ئۆتۆمبێل', autoparts: 'پارچەی ئۆتۆمبێل', hardware: 'کەرەستەی بیناسازی', cosmetics: 'جوانکاری',
  books: 'کتێبخانە', furniture: 'کەلوپەلی ناوماڵ', salon: 'ئارایشتگا', hotel: 'هۆتێل', services: 'خزمەتگوزاری', distribution: 'دابەشکردن', restaurant_cafe: 'چێشتخانە و کافێ'
};
const PLANS = [
  { id: 'demo', icon: '🧪', name: 'تاقیکردنەوە', en: 'Demo', days: 1 },
  { id: 'trial', icon: '⏱', name: 'هەفتەیەک', en: 'Trial', days: 7 },
  { id: 'monthly', icon: '📅', name: 'مانگانە', en: 'Monthly', days: 30 },
  { id: 'yearly', icon: '⭐', name: 'ساڵانە', en: 'Yearly', days: 365 },
  { id: 'lifetime', icon: '♾', name: 'هەمیشەیی', en: 'Lifetime', days: 0 },
  { id: 'custom', icon: '✎', name: 'دیاریکراو', en: 'Custom', days: 14 }
];
const STATUS = { ready: ['ئامادە', ''], used: ['بەکارهات', 'me'], expired: ['بەسەرچوو', 'off'], revoked: ['هەڵوەشا', 'off'] };

export function mount(root, { api, esc, flash, ago, errText }) {
  let meta = { industries: [], stats: {} }, codes = [], accts = [], plan = PLANS[1], cf = 'all', af = 'all', cq = '', aq = '';
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const ind = k => IND[k] || k || 'هەڵبژاردن لەلایەن کڕیار';
  const daysTxt = d => +d === 0 ? '∞ هەمیشەیی' : d + ' ڕۆژ';
  const link = c => location.origin + '/sec/login.html?code=' + encodeURIComponent(c);
  const shareTxt = (c, r = {}) => `سڵاو${r.label ? ' ' + r.label : ''} 👋\nکۆدی چالاککردنی Kaya POS & ERP 21:\n\n${c}\n\n${r.days !== undefined ? 'ماوە: ' + daysTxt(r.days) + '\n' : ''}بۆ دەستپێکردن ئەم بەستەرە بکەرەوە و بە Google بچۆ ژوورەوە:\n${link(c)}\n\nKayaPC · 0770 123 2180`;
  const wa = (phone, txt) => 'https://wa.me/' + (phone ? String(phone).replace(/\D/g, '').replace(/^0/, '964') : '') + '?text=' + encodeURIComponent(txt);
  const left = s => { if (!s) return '∞'; const d = Math.ceil((new Date(s.replace(' ', 'T') + 'Z') - Date.now()) / 864e5); return d > 0 ? d + ' ڕۆژ ماوە' : 'بەسەرچوو'; };
  const copy = t => navigator.clipboard?.writeText(t).then(() => flash('✓ کۆپی کرا', 'info'));

  root.innerHTML = `
  <div class="card adm"><div class="adm-h"><h2>👑 بەڕێوەبردنی کڕیاران <span class="en">Super Admin</span></h2><button class="btn sm ghost" data-refresh>↻</button></div>
    <div class="stats" id="stats"></div></div>
  <div class="card adm"><h2>🎟 دروستکردنی کۆدی چالاککردن <span class="en">New activation code</span></h2>
    <p class="d">کڕیار بەستەرەکە دەکاتەوە، بە Google دەچێتە ژوورەوە و کاری تایبەتی خۆی (جیا لە کاری تۆ) بۆ دروست دەبێت.</p>
    <div class="lbl">١. جۆری بەشداری</div><div class="plans" id="plans">${PLANS.map(p => `<button class="plan${p.id === plan.id ? ' on' : ''}" data-plan="${p.id}"><i>${p.icon}</i><b>${p.name}</b><small>${p.en}${p.days ? ' · ' + p.days + 'd' : ''}</small></button>`).join('')}</div>
    <label class="f" id="customDays" style="display:none"><span>ژمارەی ڕۆژ</span><input type="number" id="days" min="1" max="3650" value="14"></label>
    <div class="lbl">٢. کڕیار</div>
    <div class="g2"><label class="f"><span>ناوی کڕیار / دووکان</span><input id="lab" placeholder="Ali Market"></label>
      <label class="f"><span>ژمارەی واتسئاپ (ئارەزوومەندانە)</span><input id="ph" class="ltr" inputmode="tel" placeholder="0750 123 4567"></label></div>
    <label class="f"><span>جۆری کار — دیزاین و تایبەتمەندییەکان بەپێی ئەمە دەگۆڕێن</span><select id="ind" class="sel"></select></label>
    <details class="adv"><summary>⚙️ ڕێکخستنی زیاتر</summary>
      <div class="g3"><label class="f"><span>چەند کەس بەکاری بهێنن</span><input type="number" id="uses" min="1" max="500" value="1"></label>
        <label class="f"><span>چەند کۆد</span><input type="number" id="cnt" min="1" max="50" value="1"></label>
        <label class="f"><span>کۆد بەسەردەچێت دوای (ڕۆژ)</span><input type="number" id="vd" min="0" max="365" value="0" placeholder="0 = نا"></label></div>
      <label class="f"><span>تێبینی (تەنها بۆ تۆ)</span><input id="note" placeholder="پارەی داوە · ٢٥ هەزار"></label>
      <label class="sw"><input type="checkbox" id="demo" checked> داتای نموونە (Demo) بۆ تاقیکردنەوە دروست بکە</label></details>
    <button class="btn pri big" id="gen">✨ دروستکردنی کۆد</button>
    <div id="made"></div></div>
  <div class="card adm"><h2>📋 کۆدەکان <span class="en">Codes</span></h2>
    <div class="tools"><input id="cq" placeholder="🔍 گەڕان: ناو، ژمارە، کۆد…"><div class="chips" id="cf">${[['all', 'هەموو'], ['ready', 'ئامادە'], ['used', 'بەکارهات'], ['expired', 'بەسەرچوو'], ['revoked', 'هەڵوەشا']].map(([k, n]) => `<button class="chip${k === cf ? ' on' : ''}" data-cf="${k}">${n}</button>`).join('')}</div></div>
    <div class="list" id="codes"><p class="d">…</p></div></div>
  <div class="card adm"><h2>🏪 هەژمارەکانی کڕیار <span class="en">Customer accounts</span></h2>
    <div class="tools"><input id="aq" placeholder="🔍 گەڕان: دووکان، ئیمەیڵ…"><div class="chips" id="af">${[['all', 'هەموو'], ['active', 'چالاک'], ['soon', 'نزیکە بەسەرچێت'], ['expired', 'بەسەرچوو'], ['off', 'ڕاگیراو']].map(([k, n]) => `<button class="chip${k === af ? ' on' : ''}" data-af="${k}">${n}</button>`).join('')}</div></div>
    <div class="list" id="accts"><p class="d">…</p></div></div>`;

  function stats() {
    const s = meta.stats || {};
    $('#stats').innerHTML = [['🎟', s.codes_ready, 'کۆدی ئامادە'], ['🏪', s.accounts, 'کۆی کڕیار'], ['✅', s.active, 'چالاک'], ['⏳', s.expiring, 'لە ٣ ڕۆژدا تەواو دەبێت'], ['⛔', s.expired, 'بەسەرچوو'], ['🆕', s.week, 'ئەم هەفتەیە']]
      .map(([i, n, t]) => `<div class="stat"><i>${i}</i><b>${n ?? 0}</b><small>${t}</small></div>`).join('');
  }
  function renderCodes() {
    const q = cq.toLowerCase();
    const rows = codes.filter(c => (cf === 'all' || c.status === cf) && (!q || [c.code, c.label, c.phone, c.note, c.hint].join(' ').toLowerCase().includes(q)));
    $('#codes').innerHTML = rows.length ? rows.map(c => {
      const [sn, sc] = STATUS[c.status];
      return `<div class="code-row"><div class="cr-main"><div class="cr-top"><b>${esc(c.label || 'بێ ناو')}</b><span class="pill ${sc}">${sn}</span></div>
        <div class="cr-code ltr" data-reveal="${esc(c.id)}">${c.code ? esc(c.code.replace(/^(KAYA-)(\w{4})-(\w{4})/, '$1••••-••••')) : '…' + esc(c.hint)}</div>
        <small>${daysTxt(c.days)} · ${esc(ind(c.industry))} · 👤 ${c.uses}/${c.max_uses}${c.demo ? ' · Demo' : ''}${c.phone ? ' · <span dir="ltr">' + esc(c.phone) + '</span>' : ''} · ${esc(ago(c.created_at))}${c.note ? '<br>📝 ' + esc(c.note) : ''}</small></div>
        <div class="cr-act">${c.code && c.status === 'ready' ? `<button class="ib" title="کۆپی" data-ccopy="${esc(c.id)}">⧉</button><a class="ib wa" title="واتسئاپ" target="_blank" rel="noopener" href="${wa(c.phone, shareTxt(c.code, c))}">✆</a>` : ''}
          <details class="menu"><summary class="ib">⋯</summary><div>
            ${c.status === 'revoked' ? `<button data-cact="restore" data-id="${esc(c.id)}">↺ گەڕاندنەوە</button>` : `<button data-cact="revoke" data-id="${esc(c.id)}">⛔ هەڵوەشاندنەوە</button>`}
            <button data-cact="more_uses" data-id="${esc(c.id)}">＋ یەک جاری تر</button>
            ${c.uses ? '' : `<button data-cact="delete" data-id="${esc(c.id)}" class="bad">🗑 سڕینەوە</button>`}</div></details></div></div>`;
    }).join('') : '<p class="d">هیچ کۆدێک نییە.</p>';
    $$('[data-reveal]').forEach(el => el.onclick = () => { const c = codes.find(x => x.id === el.dataset.reveal); if (c && c.code) el.textContent = c.code; });
    $$('[data-ccopy]').forEach(b => b.onclick = () => { const c = codes.find(x => x.id === b.dataset.ccopy); copy(shareTxt(c.code, c)); });
    $$('[data-cact]').forEach(b => b.onclick = async () => {
      const a = b.dataset.cact; if ((a === 'revoke' || a === 'delete') && !confirm(a === 'delete' ? 'ئەم کۆدە بسڕدرێتەوە؟' : 'ئەم کۆدە هەڵبوەشێنرێتەوە؟')) return;
      try { await api('code_update', { id: b.dataset.id, action: a, n: 1 }); await load(); } catch (e) { flash(errText(e), 'bad'); } });
  }
  function renderAccts() {
    const q = aq.toLowerCase(), now = new Date().toISOString().replace('T', ' ').slice(0, 19), soon = new Date(Date.now() + 3 * 864e5).toISOString().replace('T', ' ').slice(0, 19);
    const st = a => !+a.active ? 'off' : a.account_expires && a.account_expires < now ? 'expired' : a.account_expires && a.account_expires < soon ? 'soon' : 'active';
    const rows = accts.filter(a => (af === 'all' || st(a) === af) && (!q || [a.business, a.email, a.username, a.code_label, a.phone].join(' ').toLowerCase().includes(q)));
    $('#accts').innerHTML = rows.length ? rows.map(a => { const s = st(a), pill = { active: ['چالاک', ''], soon: ['نزیکە', 'off'], expired: ['بەسەرچوو', 'off'], off: ['ڕاگیراو', 'off'] }[s];
      return `<div class="code-row"><div class="cr-main"><div class="cr-top"><b>${esc(a.business)}</b><span class="pill ${pill[1]}">${pill[0]}</span></div>
        <small><span dir="ltr">${esc(a.email || a.username)}</span> · ${esc(ind(a.industry))} · ⏳ ${esc(left(a.account_expires))} · 👥 ${a.team} · ${a.last_login ? 'دوایین: ' + esc(ago(a.last_login)) : 'هێشتا نەچووەتە ژوورەوە'}</small></div>
        <div class="cr-act">${a.phone ? `<a class="ib wa" target="_blank" rel="noopener" href="${wa(a.phone, 'سڵاو ' + a.business + ' 👋\nKayaPC · Kaya POS & ERP 21')}">✆</a>` : ''}
          <details class="menu"><summary class="ib">⋯</summary><div>
            <button data-aact="extend" data-d="7" data-id="${esc(a.user_id)}">＋٧ ڕۆژ</button><button data-aact="extend" data-d="30" data-id="${esc(a.user_id)}">＋١ مانگ</button>
            <button data-aact="extend" data-d="365" data-id="${esc(a.user_id)}">＋١ ساڵ</button><button data-aact="permanent" data-id="${esc(a.user_id)}">♾ هەمیشەیی</button>
            ${+a.active ? `<button class="bad" data-aact="disable" data-id="${esc(a.user_id)}">⛔ ڕاگرتن</button>` : `<button data-aact="enable" data-id="${esc(a.user_id)}">✅ چالاککردن</button>`}</div></details></div></div>`; }).join('') : '<p class="d">هیچ هەژمارێک نییە.</p>';
    $$('[data-aact]').forEach(b => b.onclick = async () => {
      if (b.dataset.aact === 'disable' && !confirm('ئەم کڕیارە و هەموو کارمەندەکانی ڕابگیرێن؟')) return;
      try { await api('account_update', { id: b.dataset.id, action: b.dataset.aact, days: +b.dataset.d || 30 }); flash('✓ نوێکرایەوە'); await load(); } catch (e) { flash(errText(e), 'bad'); } });
  }
  async function load() {
    try { [meta, codes, accts] = await Promise.all([api('admin_meta'), api('codes_list'), api('accounts_list')]); } catch (e) { flash(errText(e), 'bad'); return; }
    const sel = $('#ind'), cur = sel.value;
    sel.innerHTML = `<option value="">— با کڕیار خۆی هەڵبژێرێت (Retail) —</option>` + meta.industries.map(k => `<option value="${esc(k)}">${esc(ind(k))}</option>`).join('');
    sel.value = cur; stats(); renderCodes(); renderAccts();
  }

  $$('[data-plan]').forEach(b => b.onclick = () => { plan = PLANS.find(p => p.id === b.dataset.plan); $$('[data-plan]').forEach(x => x.classList.toggle('on', x === b)); $('#customDays').style.display = plan.id === 'custom' ? '' : 'none'; $('#demo').checked = plan.id !== 'lifetime' && plan.id !== 'yearly' ? true : $('#demo').checked; });
  $('[data-refresh]').onclick = load;
  $('#cq').oninput = e => { cq = e.target.value; renderCodes(); };
  $('#aq').oninput = e => { aq = e.target.value; renderAccts(); };
  $$('[data-cf]').forEach(b => b.onclick = () => { cf = b.dataset.cf; $$('[data-cf]').forEach(x => x.classList.toggle('on', x === b)); renderCodes(); });
  $$('[data-af]').forEach(b => b.onclick = () => { af = b.dataset.af; $$('[data-af]').forEach(x => x.classList.toggle('on', x === b)); renderAccts(); });
  $('#gen').onclick = async () => {
    const b = $('#gen'); b.disabled = true;
    const days = plan.id === 'custom' ? Math.max(1, +$('#days').value || 14) : plan.days;
    const req = { plan: plan.id, days, label: $('#lab').value.trim(), phone: $('#ph').value.trim(), industry: $('#ind').value, max_uses: +$('#uses').value || 1, count: +$('#cnt').value || 1,
      valid_days: +$('#vd').value || 0, note: $('#note').value.trim(), no_demo: !$('#demo').checked };
    try {
      const r = await api('code_create', req);
      $('#made').innerHTML = `<div class="msg ok">✓ ${r.codes.length} کۆد دروست کرا</div>` + r.codes.map(x => `<div class="newcode"><div class="nc-code ltr">${esc(x.code)}</div>
        <div class="row"><button class="btn sm" data-ncopy="${esc(x.code)}">⧉ کۆپی</button><a class="btn sm wa-btn" target="_blank" rel="noopener" href="${wa(req.phone, shareTxt(x.code, { ...req, days }))}">✆ ناردن بە واتسئاپ</a>
        <button class="btn sm" data-nlink="${esc(x.code)}">🔗 بەستەر</button><button class="btn sm" data-nqr="${esc(x.code)}">▦ QR</button></div><div class="qrbox"></div></div>`).join('');
      $$('[data-ncopy]').forEach(x => x.onclick = () => copy(shareTxt(x.dataset.ncopy, { ...req, days })));
      $$('[data-nlink]').forEach(x => x.onclick = () => copy(link(x.dataset.nlink)));
      $$('[data-nqr]').forEach(x => x.onclick = async () => { const box = x.closest('.newcode').querySelector('.qrbox');
        try { const { default: qrcode } = await import('../assets/js/kx-qr.js'); const q = qrcode(0, 'M'); q.addData(link(x.dataset.nqr)); q.make(); box.innerHTML = `<div class="qr">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>`; } catch { box.textContent = link(x.dataset.nqr); } });
      $('#lab').value = $('#ph').value = $('#note').value = '';
      await load();
    } catch (e) { flash(errText(e), 'bad'); }
    b.disabled = false;
  };
  load();
}
