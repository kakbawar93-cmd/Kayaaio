/*! Kaya Security Center · © 2024-2026 KayaPC Team · https://www.kayapc.org */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TOKEN = localStorage.getItem('kaya_token') || '';
const NAMES = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
const ICON = { google: 'G', facebook: 'f', apple: '' };
const ERR = {
  mfa_invalid: 'کۆدەکە هەڵەیە یان کاتی بەسەرچووە', too_many_attempts: 'هەوڵی زۆر درا — ١٠ خولەک چاوەڕێ بکە',
  identity_taken: 'ئەم هەژمارە پێشتر بە بەکارهێنەرێکی تر بەستراوە', provider_off: 'ئەم ڕێگایە هێشتا چالاک نەکراوە',
  permission_denied: 'دەسەڵاتت نییە', session_expired: 'کاتی چوونەژوورەوە تەواو بوو', session_invalid: 'دووبارە بچۆ ژوورەوە',
  network: 'ئینتەرنێت نییە', mfa_already_on: 'پێشتر چالاک کراوە', sso_exchange_failed: 'پەیوەندی بە دابینکەرەوە سەرکەوتوو نەبوو',
  cancelled: 'هەڵوەشێنرایەوە', not_linked: 'ئەم هەژمارە بە هیچ بەکارهێنەرێک نەبەستراوە',
  username_taken: 'ئەم ناوی بەکارهێنەرە پێشتر هەیە', username_invalid: 'ناوی بەکارهێنەر: ٣-٣٢ پیتی ئینگلیزی/ژمارە', password_too_short: 'وشەی نهێنی کورتە (لانیکەم ١٠)',
  password_needs_mix: 'وشەی نهێنی پیت و ژمارە تێدا بێت', password_common: 'وشەی نهێنی زۆر ئاسانە', account_expired: 'ماوەی هەژمار تەواو بووە', code_in_use: 'ئەم کۆدە بەکارهاتووە، تەنها دەتوانیت هەڵیبوەشێنیتەوە', bad_action: 'هەڵە'
};
const errText = e => ERR[(e && (e.code || e.message)) || ''] || ((e && (e.code || e.message)) || 'هەڵە').replaceAll('_', ' ');

async function api(a, body = {}) {
  let r;
  try {
    r = await fetch('api.php?a=' + a, { method: 'POST', cache: 'no-store', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN, 'X-Kaya-Token': TOKEN } : {}) }, body: JSON.stringify(body) });
  } catch { throw { code: 'network' }; }
  let j = {}; try { j = await r.json(); } catch {}
  if (!j.ok) throw { code: j.error || 'server_error' };
  return j.data;
}
function flash(text, kind = 'ok') { $('#flash').innerHTML = `<div class="msg ${kind}">${esc(text)}</div>`; scrollTo({ top: 0, behavior: 'smooth' }); }
function ago(s) { if (!s) return '—'; const d = new Date(s.replace(' ', 'T') + 'Z'); return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }); }
function device(ua) {
  ua = ua || ''; const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''; return os + (br ? ' · ' + br : '');
}

let ME = null;
async function load() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('linked')) flash(`✓ هەژماری ${NAMES[h.get('linked')] || ''} بەسترا — ئێستا دەتوانیت پێی بچیتە ژوورەوە`);
  if (h.get('err')) flash(errText({ code: h.get('err') }), 'bad');
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (!TOKEN) {
    $('#root').innerHTML = `<div class="card center"><h2>سەرەتا بچۆ ژوورەوە</h2><p class="d">بۆ کردنەوەی ئەم بەشە دەبێت لە سیستەمەکەدا چووبیتە ژوورەوە.<br><small>Please sign in to Kaya first.</small></p><a class="btn pri" href="../">چوونەژوورەوە</a></div>`;
    return;
  }
  try { ME = await api('me'); } catch (e) {
    if (['session_expired', 'session_invalid', 'auth_required', 'user_disabled'].includes(e.code)) { localStorage.removeItem('kaya_token'); location.replace('../'); return; }
    $('#root').innerHTML = `<div class="card"><div class="msg bad">${esc(errText(e))}</div></div>`; return;
  }
  render();
}

function render() {
  const m = ME; const out = [];
  const plan = m.member && m.member.kind === 'tenant' ? m.member : null;
  out.push(`<div class="card"><div class="row"><div class="grow"><b style="font-size:18px">${esc(m.user.name)}</b><br><small style="color:var(--mut)">${esc(m.user.username)} · ${esc(m.role_name || m.user.role_id)}</small></div>
    ${m.owner ? '<span class="pill">👑 Super Admin</span>' : ''}${plan ? `<span class="pill ${plan.account_expires ? 'off' : ''}">${plan.account_expires ? '⏳ تا ' + esc(ago(plan.account_expires)) : '∞ هەمیشەیی'}</span>` : ''}</div>
    ${plan ? `<p class="d" style="margin:10px 0 0">کاری خۆت: <b>${esc(plan.business)}</b> — هەموو شتێک لە ناو کارەکەی خۆت بەکاربهێنە (فرۆشتن، کۆگا، حساب، ڕاپۆرت…). داتای نموونەش (Demo) جیاوازە و دەتوانیت لە سیستەمدا لە نێوانیاندا بگۆڕیت.</p>` : ''}</div>`);
  if (m.owner && !m.installed) out.push(`<div class="card" style="border-color:#e11d2e"><h2>⚡ نوێکردنەوەی پاراستن <span class="en">Install</span></h2>
    <p class="d">یەک جار دایبگرە: دوو-هەنگاوی (2FA) بۆ چوونەژوورەوە، دوگمەکانی Google/Facebook/Apple لە پەڕەی چوونەژوورەوە، سەردێڕی پاراستنی وێبگەڕ، و پەڕەکانی تایبەتمەندی و مەرجەکان. پێش گۆڕین کۆپییەکی پاشەکەوت دروست دەکرێت.</p>
    <button class="btn pri" id="install">دامەزراندنی نوێکردنەوە</button></div>`);
  // two-step verification
  out.push(`<div class="card"><h2>🔐 دوو-هەنگاوی <span class="en">Two-step verification</span></h2>
    <p class="d">جگە لە وشەی نهێنی، کۆدێکی ٦ ژمارەیی لە ئەپی Google Authenticator یان Microsoft Authenticator داوا دەکرێت. ئەگەر وشەی نهێنییەکەت دزرا، کەس ناتوانێت بچێتە ژوورەوە.</p>
    <div id="mfa">${m.mfa.enabled
      ? `<div class="row"><span class="pill">چالاکە · ON</span><small style="color:var(--mut)">کۆدی یەدەگ: ${m.mfa.backup_left} ماوە</small></div>
         <details><summary>ناچالاککردن</summary><label class="f"><span>وشەی نهێنی</span><input type="password" id="dpw" autocomplete="current-password"></label>
         <label class="f"><span>کۆدی ئەپ یان کۆدی یەدەگ</span><input id="dotp" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="11"></label>
         <button class="btn bad" id="mfaoff">ناچالاککردنی 2FA</button></details>`
      : `<div class="row"><span class="pill off">ناچالاکە · OFF</span><button class="btn pri" id="mfastart">چالاککردن</button></div>`}</div></div>`);
  // connected accounts
  const linked = m.identities.map(i => `<div class="item"><div class="prov ${i.provider}">${ICON[i.provider]}</div><div class="grow"><b>${NAMES[i.provider]}</b><small>${esc(i.email || i.name || '—')}</small></div>
    <button class="btn sm ghost bad" data-unlink="${esc(i.id)}">لابردن</button></div>`).join('');
  const can = m.providers.filter(p => !m.identities.some(i => i.provider === p));
  out.push(`<div class="card"><h2>🔗 هەژمارە بەستراوەکان <span class="en">Connected accounts</span></h2>
    <p class="d">هەژماری Google، Facebook یان Apple ببەستە بۆ ئەوەی بە یەک کرتە بچیتە ژوورەوە. تەنها ئەو هەژمارانەی لێرە بەستراون دەتوانن بچنە ژوورەوە.</p>
    <div class="list">${linked || '<p class="d">هیچ هەژمارێک نەبەستراوە.</p>'}</div>
    <div class="row" style="margin-top:10px">${can.map(p => `<button class="btn" data-link="${p}"><span class="prov ${p}" style="width:26px;height:26px">${ICON[p]}</span>بەستنی ${NAMES[p]}</button>`).join('')}
    ${m.providers.length ? '' : `<p class="d">${m.owner ? 'لە خوارەوە Google / Facebook / Apple ڕێکبخە.' : 'خاوەنی سیستەم هێشتا ئەم ڕێگایانەی چالاک نەکردووە.'}</p>`}</div></div>`);
  // devices
  out.push(`<div class="card"><h2>📱 ئامێرە چالاکەکان <span class="en">Active devices</span></h2>
    <p class="d">ئەو ئامێرانەی ئێستا بە هەژمارەکەتەوە چوونەتە ژوورەوە. ئەگەر ئامێرێکت نەناسییەوە، دەریبکە و وشەی نهێنی بگۆڕە.</p>
    <div class="list">${m.sessions.map(s => `<div class="item"><div class="grow"><b>${esc(device(s.ua))} ${s.current ? '<span class="pill me">ئەم ئامێرە</span>' : ''}</b>
      <small>${esc(s.ip)} · ${esc(ago(s.last_seen))}</small></div>${s.current ? '' : `<button class="btn sm ghost bad" data-end="${esc(s.id)}">دەرکردن</button>`}</div>`).join('')}</div>
    ${m.sessions.length > 1 ? '<div class="row" style="margin-top:10px"><button class="btn bad" data-end="others">دەرکردنی هەموو ئامێرەکانی تر</button></div>' : ''}</div>`);
  if (plan) out.push(teamCard());
  if (m.owner) out.push('<div id="adminui"></div>', providerCard());
  $('#root').innerHTML = out.join('');
  wire();
}

function teamCard() {
  return `<div class="card"><h2>👥 تیمەکەم <span class="en">My team</span></h2>
  <p class="d">کارمەند زیاد بکە بۆ کارەکەت: <b>بەڕێوەبەر</b> هەموو شتێک دەکات، <b>کاشێر</b> تەنها فرۆشتن و کڕیار و بینینی کۆگا. هەموویان تەنها کارەکەی تۆ دەبینن.</p>
  <div class="list" id="team"><p class="d">…</p></div>
  <details style="margin-top:10px"><summary>➕ زیادکردنی کارمەند</summary>
    <label class="f"><span>ناو</span><input id="tn"></label>
    <label class="f"><span>ناوی بەکارهێنەر (ئینگلیزی)</span><input id="tu" class="ltr" autocapitalize="off" placeholder="ali.cashier"></label>
    <label class="f"><span>وشەی نهێنی (لانیکەم ١٠، پیت + ژمارە)</span><input id="tp" class="ltr" type="text" autocomplete="new-password"></label>
    <div class="row"><label class="sw"><input type="radio" name="tr" value="k_cashier" checked> کاشێر · Cashier</label><label class="sw"><input type="radio" name="tr" value="k_tenant"> بەڕێوەبەر · Admin</label></div>
    <button class="btn pri" id="tadd">زیادکردن</button></details></div>`;
}
function codesCard() {
  return `<div class="card" style="border-color:#7a5b0c"><h2>🎟 کۆدی چالاککردن <span class="en">Activation codes</span></h2>
  <p class="d">کەسێک بە Google دەچێتە ژوورەوە، کۆدەکە دەنووسێت و کاری تایبەتی خۆی (+ داتای نموونە) بۆ دروست دەبێت — بە تەواوی جیا لە کارەکەی تۆ. کۆد تەنها یەک جار نیشان دەدرێت.</p>
  <div class="row">
    <label class="f" style="flex:1;min-width:140px"><span>ناونیشان (بۆ نموونە ناوی کڕیار)</span><input id="cl" placeholder="Demo · Ali Market"></label>
    <label class="f" style="width:120px"><span>ماوە</span><select id="cd" style="width:100%;font:inherit;color:var(--tx);background:#0f0809;border:1px solid var(--line);border-radius:12px;padding:10px">
      <option value="1">١ ڕۆژ</option><option value="3">٣ ڕۆژ</option><option value="7" selected>٧ ڕۆژ</option><option value="30">٣٠ ڕۆژ</option><option value="90">٣ مانگ</option><option value="365">١ ساڵ</option><option value="0">هەمیشەیی</option></select></label>
    <label class="f" style="width:90px"><span>جار</span><input id="cu" type="number" min="1" max="500" value="1"></label>
    <label class="f" style="width:90px"><span>ژمارە</span><input id="cn" type="number" min="1" max="20" value="1"></label></div>
  <label class="sw"><input type="checkbox" id="cdemo" checked> داتای نموونە (Demo) دروست بکە</label>
  <button class="btn pri" id="cgen">دروستکردنی کۆد</button><div id="cnew"></div>
  <div class="list" id="codes" style="margin-top:12px"></div></div>`;
}
function accountsCard() {
  return `<div class="card"><h2>🏪 هەژمارەکانی کڕیار <span class="en">Customer accounts</span></h2>
  <p class="d">هەموو ئەو کەسانەی بە کۆد چالاک کراون. دەتوانیت ماوەیان درێژ بکەیتەوە، هەمیشەیی بکەیت، یان ڕایبگریت.</p><div class="list" id="accts"><p class="d">…</p></div></div>`;
}
const DAYS = d => +d === 0 ? 'هەمیشەیی' : d + ' ڕۆژ';
async function loadOwnerLists() {
  try {
    const codes = await api('codes_list');
    $('#codes').innerHTML = codes.length ? codes.map(c => `<div class="item"><div class="grow"><b>…${esc(c.hint)} · ${esc(c.label || '—')}</b><small>${DAYS(c.days)} · ${c.uses}/${c.max_uses} · ${+c.demo ? 'Demo ✓' : 'بێ Demo'} · ${esc(ago(c.created_at))}</small></div>
      ${+c.revoked ? '<span class="pill off">REVOKED</span>' : (+c.uses >= +c.max_uses ? '<span class="pill me">USED</span>' : `<button class="btn sm ghost bad" data-crev="${esc(c.id)}">هەڵوەشاندنەوە</button>`)}</div>`).join('') : '<p class="d">هیچ کۆدێک نییە.</p>';
    const ac = await api('accounts_list');
    $('#accts').innerHTML = ac.length ? ac.map(a => { const exp = a.account_expires && a.account_expires < new Date().toISOString().replace('T', ' ').slice(0, 19);
      return `<div class="item" style="flex-wrap:wrap"><div class="grow"><b>${esc(a.business)} ${+a.active ? '' : '<span class="pill off">OFF</span>'}${exp ? '<span class="pill off">EXPIRED</span>' : ''}</b>
      <small>${esc(a.email || a.username)} · ${a.account_expires ? 'تا ' + esc(ago(a.account_expires)) : '∞'} · 👥 ${a.team} · ${esc(ago(a.created_at))}</small></div>
      <div class="row"><button class="btn sm" data-acc="extend" data-id="${esc(a.user_id)}">+٣٠ ڕۆژ</button><button class="btn sm" data-acc="permanent" data-id="${esc(a.user_id)}">∞</button>
      ${+a.active ? `<button class="btn sm ghost bad" data-acc="disable" data-id="${esc(a.user_id)}">ڕاگرتن</button>` : `<button class="btn sm" data-acc="enable" data-id="${esc(a.user_id)}">چالاککردن</button>`}</div></div>`; }).join('') : '<p class="d">هێشتا کەس نییە.</p>';
    document.querySelectorAll('[data-crev]').forEach(b => b.onclick = async () => { if (!confirm('ئەم کۆدە هەڵبوەشێنرێتەوە؟')) return; await api('code_revoke', { id: b.dataset.crev }); loadOwnerLists(); });
    document.querySelectorAll('[data-acc]').forEach(b => b.onclick = async () => { if (b.dataset.acc === 'disable' && !confirm('ئەم هەژمارە و تیمەکەی ڕابگیرێن؟')) return;
      try { await api('account_update', { id: b.dataset.id, action: b.dataset.acc, days: 30 }); flash('✓'); loadOwnerLists(); } catch (e) { flash(errText(e), 'bad'); } });
  } catch (e) { flash(errText(e), 'bad'); }
}
async function loadTeam() {
  try {
    const t = await api('team_list');
    $('#team').innerHTML = t.length ? t.map(u => `<div class="item"><div class="grow"><b>${esc(u.name)} ${+u.active ? '' : '<span class="pill off">OFF</span>'}</b><small>${esc(u.username)} · ${u.role_id === 'k_cashier' ? 'کاشێر' : 'بەڕێوەبەر'}</small></div>
      <button class="btn sm ghost ${+u.active ? 'bad' : ''}" data-tog="${esc(u.id)}" data-a="${+u.active ? 0 : 1}" data-r="${esc(u.role_id)}" data-n="${esc(u.name)}">${+u.active ? 'ڕاگرتن' : 'چالاککردن'}</button></div>`).join('') : '<p class="d">هێشتا کارمەند نییە.</p>';
    document.querySelectorAll('[data-tog]').forEach(b => b.onclick = async () => { try { await api('team_save', { id: b.dataset.tog, active: +b.dataset.a, role: b.dataset.r, name: b.dataset.n }); loadTeam(); } catch (e) { flash(errText(e), 'bad'); } });
  } catch (e) { flash(errText(e), 'bad'); }
}

function providerCard() {
  const r = ME.redirects;
  return `<div class="card"><h2>⚙️ ڕێکخستنی چوونەژوورەوە بە تۆڕەکان <span class="en">Sign-in providers (owner)</span></h2>
  <p class="d">ئەم ناونیشانانە کۆپی بکە و لە Google Cloud / Meta / Apple دایبنێ. نهێنییەکان بە شێوەی شفرەکراو (AES-256) هەڵدەگیرێن و هەرگیز نیشان نادرێنەوە.</p>
  <div class="list" style="margin-bottom:10px">${['google','facebook','apple'].map(p => { const m = (ME.status || {})[p] || []; return `<div class="item"><div class="prov ${p}">${ICON[p]}</div><div class="grow"><b>${NAMES[p]}</b><small style="white-space:normal">${m.length ? 'کەم ماوە / missing: ' + esc(m.join(', ')) : 'ئامادەیە · Ready'}</small></div><span class="pill ${m.length ? 'off' : ''}">${m.length ? 'OFF' : 'ON'}</span></div>`; }).join('')}</div>
  <div id="cfg"><button class="btn" id="cfgload">کردنەوەی ڕێکخستن</button></div>
  <template id="cfgtpl">
    <details open><summary><span class="prov">G</span>Google</summary>
      <div class="sw"><input type="checkbox" data-k="google.disabled" id="ge"><label for="ge">ڕاگرتن (Switch off)</label></div>
      <label class="f"><span>Authorized redirect URI — لە Google Cloud دابنێ</span><div class="copy" data-copy>${esc(r.google)}</div></label>
      <label class="f"><span>Authorized JavaScript origin</span><div class="copy" data-copy>${esc(location.origin)}</div></label>
      <label class="f"><span>Client ID</span><input class="ltr" data-k="google.client_id" placeholder="xxxx.apps.googleusercontent.com"></label>
      <label class="f"><span>Client secret</span><input class="ltr" type="password" data-k="google.client_secret" placeholder="GOCSPX-…" autocomplete="off"></label>
    </details>
    <details><summary><span class="prov facebook">f</span>Facebook</summary>
      <div class="sw"><input type="checkbox" data-k="facebook.disabled" id="fe"><label for="fe">ڕاگرتن (Switch off)</label></div>
      <label class="f"><span>Valid OAuth Redirect URI</span><div class="copy" data-copy>${esc(r.facebook)}</div></label>
      <label class="f"><span>Data Deletion Request URL</span><div class="copy" data-copy>${esc(ME.fb_delete_url)}</div></label>
      <label class="f"><span>App ID</span><input class="ltr" data-k="facebook.app_id"></label>
      <label class="f"><span>App secret</span><input class="ltr" type="password" data-k="facebook.app_secret" autocomplete="off"></label>
    </details>
    <details><summary><span class="prov apple"></span>Apple</summary>
      <div class="sw"><input type="checkbox" data-k="apple.disabled" id="ae"><label for="ae">ڕاگرتن (Switch off)</label></div>
      <label class="f"><span>Return URL</span><div class="copy" data-copy>${esc(r.apple)}</div></label>
      <label class="f"><span>Domain</span><div class="copy" data-copy>${esc(location.host)}</div></label>
      <label class="f"><span>Services ID (client_id)</span><input class="ltr" data-k="apple.services_id" placeholder="org.kayapc.aio.web"></label>
      <label class="f"><span>Team ID</span><input class="ltr" data-k="apple.team_id"></label>
      <label class="f"><span>Key ID</span><input class="ltr" data-k="apple.key_id"></label>
      <label class="f"><span>Private key (.p8)</span><textarea data-k="apple.private_key" placeholder="-----BEGIN PRIVATE KEY-----"></textarea></label>
    </details>
    <div class="row" style="margin-top:10px"><button class="btn pri" id="cfgsave">پاشەکەوتکردن</button></div>
  </template></div>`;
}

function wire() {
  const on = (sel, fn) => document.querySelectorAll(sel).forEach(el => el.onclick = () => fn(el));
  on('#install', async b => { b.disabled = true; try { const r = await api('install'); flash('✓ نوێکردنەوەکە دامەزرا · Backup: ' + r.backup); ME = await api('me'); render(); } catch (e) { flash(errText(e), 'bad'); b.disabled = false; } });
  on('[data-link]', async b => { b.disabled = true; try { const r = await api('link_start', { provider: b.dataset.link }); location.href = r.url; } catch (e) { flash(errText(e), 'bad'); b.disabled = false; } });
  on('[data-unlink]', async b => { if (!confirm('ئەم هەژمارە لاببرێت؟')) return; try { await api('unlink', { id: b.dataset.unlink }); flash('✓ لابرا'); ME = await api('me'); render(); } catch (e) { flash(errText(e), 'bad'); } });
  on('[data-end]', async b => { try { await api('session_end', { id: b.dataset.end }); flash('✓ ئامێرەکە دەرکرا'); ME = await api('me'); render(); } catch (e) { flash(errText(e), 'bad'); } });
  on('#mfastart', mfaStart);
  on('#mfaoff', async b => { try { await api('mfa_disable', { password: $('#dpw').value, otp: $('#dotp').value }); flash('2FA ناچالاک کرا', 'info'); ME = await api('me'); render(); } catch (e) { flash(errText(e), 'bad'); } });
  on('#cfgload', cfgLoad);
  on('#cgen', async b => { b.disabled = true;
    try { const r = await api('code_create', { label: $('#cl').value, days: +$('#cd').value, max_uses: +$('#cu').value, count: +$('#cn').value, no_demo: !$('#cdemo').checked });
      $('#cnew').innerHTML = `<div class="msg ok">✓ کۆدەکان — ئێستا کۆپییان بکە، دووبارە نیشان نادرێنەوە:</div><div class="codes">${r.codes.map(c => `<span>${esc(c)}</span>`).join('')}</div>
        <div class="row" style="margin-top:8px"><button class="btn" id="ccp">کۆپیکردن</button><a class="btn" id="cwa" target="_blank" rel="noopener">ناردن بە واتسئاپ</a></div>`;
      const txt = `کۆدی چالاککردنی Kaya POS & ERP 21:\n${r.codes.join('\n')}\n\n1) بڕۆ بۆ ${location.origin}\n2) کرتە لە «بەردەوامبە لەگەڵ Google» بکە\n3) کۆدەکە بنووسە`;
      $('#ccp').onclick = () => navigator.clipboard?.writeText(txt).then(() => flash('کۆپی کرا'));
      $('#cwa').href = 'https://wa.me/?text=' + encodeURIComponent(txt);
      loadOwnerLists();
    } catch (e) { flash(errText(e), 'bad'); } b.disabled = false; });
  on('#tadd', async b => { const role = (document.querySelector('[name=tr]:checked') || {}).value;
    try { await api('team_save', { name: $('#tn').value, username: $('#tu').value, password: $('#tp').value, role }); flash('✓ زیاد کرا — بە ناوی بەکارهێنەر و وشەی نهێنی دەچێتە ژوورەوە'); $('#tn').value = $('#tu').value = $('#tp').value = ''; loadTeam(); }
    catch (e) { flash(errText(e), 'bad'); } });
  if (ME.owner) import('./admin-ui.js?v=1.3.0').then(x => x.mount($('#adminui'), { api, esc, flash, ago, errText })).catch(e => flash('admin-ui: ' + e.message, 'bad'));
  if (ME.member && ME.member.kind === 'tenant') loadTeam();
}

async function mfaStart(b) {
  b.disabled = true;
  let r; try { r = await api('mfa_begin'); } catch (e) { flash(errText(e), 'bad'); b.disabled = false; return; }
  let qr = '';
  try { const { default: qrcode } = await import('../assets/js/kx-qr.js'); const q = qrcode(0, 'M'); q.addData(r.uri); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch {}
  $('#mfa').innerHTML = `<ol style="padding-inline-start:20px;margin:0">
    <li>ئەپی <b>Google Authenticator</b> یان <b>Microsoft Authenticator</b> دابەزێنە.</li>
    <li>کرتە لە + بکە و ئەم QR کۆدە سکان بکە:${qr ? `<div class="qr">${qr}</div>` : ''}
      <small style="color:var(--mut)">یان ئەم کلیلە بنووسە:</small><div class="copy" data-copy>${esc(r.secret)}</div></li>
    <li>کۆدە ٦ ژمارەییەکەی ناو ئەپەکە لێرە بنووسە:</li></ol>
    <input id="otp" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" style="margin:8px 0">
    <button class="btn pri" id="mfaok">پشتڕاستکردنەوە و چالاککردن</button>`;
  wireCopy(); $('#otp').focus();
  $('#mfaok').onclick = async () => {
    try {
      const x = await api('mfa_enable', { otp: $('#otp').value });
      $('#mfa').innerHTML = `<div class="msg ok">✓ 2FA چالاک کرا. ئامێرەکانی تر دەرکران.</div>
        <p><b>کۆدە یەدەگەکان</b> — بیاننووسەوە و لە شوێنێکی پارێزراو هەڵیانبگرە. هەر کۆدێک یەک جار کار دەکات ئەگەر مۆبایلەکەت ون بوو:</p>
        <div class="codes">${x.backup_codes.map(c => `<span>${esc(c)}</span>`).join('')}</div>
        <div class="row" style="margin-top:10px"><button class="btn" id="cpc">کۆپیکردن</button><button class="btn pri" id="donec">نووسیمنەوە ✓</button></div>`;
      $('#cpc').onclick = () => navigator.clipboard?.writeText(x.backup_codes.join('\n')).then(() => flash('کۆپی کرا'));
      $('#donec').onclick = async () => { ME = await api('me'); render(); };
    } catch (e) { flash(errText(e), 'bad'); }
  };
}

async function cfgLoad() {
  let c; try { c = await api('config_get'); } catch (e) { flash(errText(e), 'bad'); return; }
  $('#cfg').innerHTML = $('#cfgtpl').innerHTML;
  document.querySelectorAll('#cfg [data-k]').forEach(el => {
    const [p, f] = el.dataset.k.split('.'); const v = (c[p] || {})[f];
    if (el.type === 'checkbox') el.checked = !!v; else if (v) { if (el.type === 'password' || el.tagName === 'TEXTAREA') el.placeholder = String(v); else el.value = v; }
  });
  wireCopy();
  $('#cfgsave').onclick = async () => {
    const body = {};
    document.querySelectorAll('#cfg [data-k]').forEach(el => {
      const [p, f] = el.dataset.k.split('.'); body[p] = body[p] || {};
      if (el.type === 'checkbox') body[p][f] = el.checked; else if (el.value.trim() !== '' || !['password'].includes(el.type) && el.tagName !== 'TEXTAREA') body[p][f] = el.value.trim();
    });
    try { await api('config_save', body); ME = await api('me'); render(); const g = (ME.status || {}).google || []; flash(g.length ? '⚠ پاشەکەوت کرا، بەڵام Google هێشتا ناتەواوە: ' + g.join(', ') : '✓ پاشەکەوت کرا — Google ئامادەیە'); } catch (e) { flash(errText(e), 'bad'); }
  };
}
function wireCopy() { document.querySelectorAll('[data-copy]').forEach(el => el.onclick = () => navigator.clipboard?.writeText(el.textContent.trim()).then(() => flash('کۆپی کرا: ' + el.textContent.trim(), 'info'))); }

load();
