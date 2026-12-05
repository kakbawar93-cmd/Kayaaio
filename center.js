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
  cancelled: 'هەڵوەشێنرایەوە', not_linked: 'ئەم هەژمارە بە هیچ بەکارهێنەرێک نەبەستراوە'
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
  if (m.owner) out.push(providerCard());
  $('#root').innerHTML = out.join('');
  wire();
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
