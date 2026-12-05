/*! Kaya social sign-in hand-off · © KayaPC */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NAMES = { google: 'Google', facebook: 'Facebook', apple: 'Apple' }, ICON = { google: 'G', facebook: 'f', apple: '' };
const ERR = {
  not_linked: 'ئەم هەژمارە بە هیچ بەکارهێنەرێک نەبەستراوە. سەرەتا بە وشەی نهێنی بچۆ ژوورەوە، پاشان لە «پاراستن و چوونەژوورەوە» هەژمارەکەت ببەستە.',
  cancelled: 'چوونەژوورەوە هەڵوەشێنرایەوە.', provider_off: 'ئەم ڕێگایە چالاک نییە.', too_many_attempts: 'هەوڵی زۆر درا — ١٠ خولەک چاوەڕێ بکە.',
  sso_state_invalid: 'کاتی چوونەژوورەوە بەسەرچوو یان لە وێبگەڕێکی تر کرایەوە. دووبارە هەوڵ بدەرەوە.', user_disabled: 'ئەم هەژمارە ناچالاک کراوە.',
  sso_email_unverified: 'ئیمەیڵی ئەم هەژمارە پشتڕاست نەکراوەتەوە.', mfa_invalid: 'کۆدەکە هەڵەیە', sso_code_invalid: 'کاتەکە بەسەرچوو، دووبارە هەوڵ بدەرەوە.',
  network: 'ئینتەرنێت نییە', code_invalid: 'کۆدەکە هەڵەیە، بەکارهاتووە یان هەڵوەشێنراوەتەوە.', account_expired: 'ماوەی هەژمارەکەت تەواو بووە. پەیوەندی بە KayaPC بکە: 0770 123 2180',
  identity_taken: 'ئەم هەژمارە پێشتر چالاک کراوە — بە Google بچۆ ژوورەوە.'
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
const qcode = new URLSearchParams(location.search).get('code');
if (qcode) { try { sessionStorage.setItem('kaya_code', qcode); } catch {} }
const savedCode = (() => { try { return sessionStorage.getItem('kaya_code') || ''; } catch { return ''; } })();
history.replaceState(null, '', location.pathname); // keep codes out of history
if (h.get('h')) {
  post('redeem', { code: h.get('h') }).then(enter).catch(e => buttons(`<div class="msg bad">${esc(msg(e))}</div>`));
} else if (h.get('p')) {
  const ticket = h.get('p'), email = h.get('e') || '';
  $('#st').innerHTML = `<div class="msg info">👋 بەخێربێیت${email ? ' <span dir="ltr">' + esc(email) + '</span>' : ''}</div>
    <p style="margin:6px 0">بۆ دروستکردنی کاری خۆت، <b>کۆدی چالاککردن</b> بنووسە کە لە KayaPC وەرتگرتووە.</p>
    <form id="f"><label class="f" style="text-align:start"><span>ناوی کار / دووکان</span><input id="biz" placeholder="Ali Market" maxlength="80"></label>
    <label class="f" style="text-align:start"><span>کۆدی چالاککردن</span><input id="code" class="ltr" autocapitalize="characters" placeholder="KAYA-XXXX-XXXX-XXXX" value="${esc(savedCode)}" style="letter-spacing:2px;font-weight:800;text-align:center"></label>
    <div id="e"></div><button class="btn pri" style="width:100%;justify-content:center;margin-top:8px">چالاککردن و دەستپێکردن</button></form>
    <p class="d" style="margin-top:14px">کۆدت نییە؟ پەیوەندی بکە: <a href="https://wa.me/9647701232180" dir="ltr">0770 123 2180</a><br>هەژمارت هەیە؟ <a href="../">بە وشەی نهێنی بچۆ ژوورەوە</a> و لە «پاراستن» Google ببەستە.</p>`;
  $('#f').onsubmit = async ev => {
    ev.preventDefault(); const btn = ev.submitter || $('#f button'); btn.disabled = true; btn.textContent = 'چاوەڕوان بە… کارەکەت دروست دەکرێت';
    try { const t = await post('activate', { ticket, code: $('#code').value, business: $('#biz').value }); try { sessionStorage.removeItem('kaya_code'); } catch {} enter(t); }
    catch (e) { $('#e').innerHTML = `<div class="msg bad">${esc(msg(e))}</div>`; btn.disabled = false; btn.textContent = 'چالاککردن و دەستپێکردن'; if (e === 'sso_code_invalid') setTimeout(() => buttons(), 1800); }
  };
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
  buttons(h.get('err') ? `<div class="msg bad">${esc(msg(h.get('err')))}${why}</div>` : (savedCode ? `<div class="msg ok">🎟 کۆدی چالاککردنت ئامادەیە<br><b dir="ltr">${esc(savedCode)}</b><br><small>بە Google بچۆ ژوورەوە بۆ دەستپێکردن</small></div>` : ''));
}
