/*! Kaya social sign-in hand-off · © KayaPC */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NAMES = { google: 'Google', facebook: 'Facebook', apple: 'Apple' }, ICON = { google: 'G', facebook: 'f', apple: '' };
const ERR = {
  not_linked: 'ئەم هەژمارە بە هیچ بەکارهێنەرێک نەبەستراوە. سەرەتا بە وشەی نهێنی بچۆ ژوورەوە، پاشان لە «پاراستن و چوونەژوورەوە» هەژمارەکەت ببەستە.',
  cancelled: 'چوونەژوورەوە هەڵوەشێنرایەوە.', provider_off: 'ئەم ڕێگایە چالاک نییە.', too_many_attempts: 'هەوڵی زۆر درا — ١٠ خولەک چاوەڕێ بکە.',
  sso_state_invalid: 'کاتی چوونەژوورەوە بەسەرچوو یان لە وێبگەڕێکی تر کرایەوە. دووبارە هەوڵ بدەرەوە.', user_disabled: 'ئەم هەژمارە ناچالاک کراوە.',
  sso_email_unverified: 'ئیمەیڵی ئەم هەژمارە پشتڕاست نەکراوەتەوە.', mfa_invalid: 'کۆدەکە هەڵەیە', sso_code_invalid: 'کاتەکە بەسەرچوو، دووبارە هەوڵ بدەرەوە.',
  network: 'ئینتەرنێت نییە'
};
const msg = c => ERR[c] || String(c || 'هەڵە').replaceAll('_', ' ');
async function post(a, body) {
  let r; try { r = await fetch('api.php?a=' + a, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw 'network'; }
  let j = {}; try { j = await r.json(); } catch {}
  if (!j.ok) throw j.error || 'server_error'; return j.data;
}
function enter(t) { localStorage.setItem('kaya_token', t.token); location.replace('../'); }
async function buttons(note = '') {
  let p = []; try { p = (await (await fetch('api.php?a=providers', { method: 'POST' })).json()).data.providers || []; } catch {}
  $('#st').innerHTML = `${note}${p.map(x => `<a class="btn ssob ${x}" href="api.php?a=start&p=${x}"><b>${ICON[x]}</b> بەردەوامبە لەگەڵ ${NAMES[x]}</a>`).join('')}
    <a class="btn ghost" style="width:100%;justify-content:center;margin-top:8px" href="../">چوونەژوورەوە بە وشەی نهێنی</a>`;
}
const h = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, '', location.pathname); // keep codes out of history
if (h.get('h')) {
  post('redeem', { code: h.get('h') }).then(enter).catch(e => buttons(`<div class="msg bad">${esc(msg(e))}</div>`));
} else if (h.get('m')) {
  const ticket = h.get('m');
  $('#st').innerHTML = `<p>🔐 کۆدی ٦ ژمارەیی لە ئەپی Authenticator بنووسە<br><small style="color:var(--mut)">یان کۆدێکی یەدەگ</small></p>
    <form id="f"><input id="otp" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="11" autofocus placeholder="000000">
    <div id="e"></div><button class="btn pri" style="width:100%;justify-content:center;margin-top:10px">چوونەژوورەوە</button></form>`;
  $('#f').onsubmit = async ev => {
    ev.preventDefault();
    try { enter(await post('sso_mfa', { ticket, otp: $('#otp').value })); }
    catch (e) { $('#e').innerHTML = `<div class="msg bad">${esc(msg(e))}</div>`; if (e === 'sso_code_invalid') setTimeout(() => buttons(), 1500); }
  };
} else {
  const why = h.get('why') ? `<br><small style="direction:ltr;display:block;opacity:.8">${esc(h.get('why'))}</small>` : '';
  buttons(h.get('err') ? `<div class="msg bad">${esc(msg(h.get('err')))}${why}</div>` : '');
}
