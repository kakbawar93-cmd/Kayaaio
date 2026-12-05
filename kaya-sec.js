/*! Kaya Security Layer for the app shell · © 2024-2026 KayaPC Team · https://www.kayapc.org
 * 1) asks for the two-step code when a password login needs it
 * 2) adds "Continue with Google / Facebook / Apple" under the login form
 * 3) adds a "Security" link next to Log out */
(() => {
  if (window.__kayaSec) return; window.__kayaSec = 1;
  const NAMES = { google: 'Google', facebook: 'Facebook', apple: 'Apple' };
  const ICON = { google: 'G', facebook: 'f', apple: '' };
  const css = document.createElement('style');
  css.textContent = `.ksec-sso{margin-top:14px;display:flex;flex-direction:column;gap:8px}
  .ksec-or{display:flex;align-items:center;gap:10px;opacity:.7;font-size:13px}.ksec-or:before,.ksec-or:after{content:"";flex:1;height:1px;background:currentColor;opacity:.3}
  .ksec-b{display:flex;align-items:center;justify-content:center;gap:10px;min-height:44px;border-radius:12px;font-weight:800;text-decoration:none;border:1px solid #ddd;background:#fff;color:#111}
  .ksec-b.facebook{background:#1877f2;border-color:#1877f2;color:#fff}.ksec-b.apple{background:#000;border-color:#000;color:#fff}
  .ksec-b i{font-style:normal;font-weight:900;font-size:18px}
  .ksec-ov{position:fixed;inset:0;background:#000a;z-index:99999;display:grid;place-items:center;padding:16px}
  .ksec-m{background:#fff;color:#111;border-radius:18px;padding:22px;width:min(380px,100%);text-align:center;box-shadow:0 20px 60px #0008;font-family:inherit}
  .ksec-m input{width:100%;font-size:28px;letter-spacing:10px;text-align:center;direction:ltr;padding:10px;border:1px solid #ccc;border-radius:12px;margin:12px 0;font-weight:800}
  .ksec-m .e{color:#c81e2b;font-weight:800;min-height:1.4em}.ksec-m .r{display:flex;gap:8px}
  .ksec-m button{flex:1;min-height:44px;border-radius:12px;border:1px solid #ddd;background:#f3f3f3;font:inherit;font-weight:800;cursor:pointer}
  .ksec-m button.p{background:#e11d2e;border-color:#e11d2e;color:#fff}`;
  document.head.appendChild(css);

  /* ---- 1) two-step code during password login ---- */
  function askOtp(err) {
    return new Promise(res => {
      const ov = document.createElement('div'); ov.className = 'ksec-ov'; ov.dir = 'rtl';
      ov.innerHTML = `<form class="ksec-m"><div style="font-size:34px">🔐</div><b>دوو-هەنگاوی · Two-step verification</b>
        <p style="margin:6px 0 0;opacity:.75">کۆدی ٦ ژمارەیی لە ئەپی Authenticator بنووسە، یان کۆدێکی یەدەگ</p>
        <input inputmode="numeric" autocomplete="one-time-code" maxlength="11" placeholder="000000"><div class="e">${err ? 'کۆدەکە هەڵەیە — دووبارە هەوڵ بدەرەوە' : ''}</div>
        <div class="r"><button type="button" data-c>پاشگەزبوونەوە</button><button class="p">چوونەژوورەوە</button></div></form>`;
      document.body.appendChild(ov);
      const inp = ov.querySelector('input'); setTimeout(() => inp.focus(), 30);
      const done = v => { ov.remove(); res(v); };
      ov.querySelector('[data-c]').onclick = () => done(null);
      ov.querySelector('form').onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (v) done(v); };
    });
  }
  const origFetch = window.fetch.bind(window);
  /* ---- 0) business-type editions: load the right edition for the open business ---- */
  const EDITIONS = { pharmacy: 'pharma' };
  function edition(boot) {
    try {
      const ind = boot && boot.settings && boot.settings.primary_industry || '';
      const want = EDITIONS[ind] ? ind : '', cur = localStorage.getItem('kaya_ed') || '';
      if (want !== cur) {
        if (want) localStorage.setItem('kaya_ed', want); else localStorage.removeItem('kaya_ed');
        const id = localStorage.getItem('kaya_ident') || 'kaya';
        if (want && id === 'kaya') localStorage.setItem('kaya_ident', EDITIONS[want]);
        if (!want && Object.values(EDITIONS).includes(id)) localStorage.setItem('kaya_ident', 'kaya');
      }
      if ((window.__kayaEd || '') !== want && sessionStorage.getItem('kaya_ed_once') !== want + '|' + (boot.company || '')) {
        sessionStorage.setItem('kaya_ed_once', want + '|' + (boot.company || ''));
        setTimeout(() => location.reload(), 50);
      }
    } catch {}
  }
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (/api\/index\.php\?r=boot(&|$)/.test(url)) {
      const res = await origFetch(input, init);
      res.clone().json().then(j => j && j.ok && edition(j.data)).catch(() => {});
      return res;
    }
    if (!/api\/index\.php\?r=login(&|$)/.test(url) || !init || typeof init.body !== 'string') return origFetch(input, init);
    let res = await origFetch(input, init);
    let j; try { j = await res.clone().json(); } catch { return res; }
    if (!j || j.error !== 'mfa_required') return res;
    let body; try { body = JSON.parse(init.body); } catch { return res; }
    let bad = false;
    for (;;) {
      const code = await askOtp(bad);
      if (code === null) return res;
      const r2 = await origFetch(url, { ...init, body: JSON.stringify({ ...body, otp: code }) });
      let j2; try { j2 = await r2.clone().json(); } catch { return r2; }
      if (j2 && j2.error === 'mfa_invalid') { bad = true; continue; }
      return r2;
    }
  };

  /* ---- 2) social sign-in buttons on the login screen ---- */
  let providers = null;
  const getProviders = () => providers || (providers = origFetch('sec/api.php?a=providers', { method: 'POST', cache: 'no-store' })
    .then(r => r.json()).then(j => (j.data && j.data.providers) || []).catch(() => []));
  async function addButtons() {
    if (localStorage.getItem('kaya_token')) return;
    const pw = document.querySelector('input[type=password]');
    if (!pw || document.querySelector('.ksec-sso')) return;
    const box = pw.closest('form') || pw.closest('.card,.login,.auth,.panel') || pw.parentElement;
    if (!box || box.querySelector('.ksec-sso')) return;
    const list = await getProviders();
    if (!list.length || document.querySelector('.ksec-sso')) return;
    const d = document.createElement('div'); d.className = 'ksec-sso';
    d.innerHTML = `<div class="ksec-or">یان · or</div>` + list.map(p => `<a class="ksec-b ${p}" href="sec/api.php?a=start&p=${p}"><i>${ICON[p]}</i>بەردەوامبە لەگەڵ ${NAMES[p]}</a>`).join('');
    box.appendChild(d);
  }

  /* ---- 3) "Security" link beside Log out ---- */
  const OUT = /^(\W*)(چوونەدەرەوە|دەرچوون|چوونە دەرەوە|تسجيل الخروج|خروج|Log ?out|Sign ?out)\s*$/i;
  function addLink() {
    if (!localStorage.getItem('kaya_token') || document.querySelector('.ksec-link')) return;
    const el = [...document.querySelectorAll('button,a,[role=menuitem],li')].find(x => x.children.length <= 3 && OUT.test((x.textContent || '').trim()));
    if (!el) return;
    const a = document.createElement('a'); a.className = (el.className || '') + ' ksec-link'; a.href = 'sec/'; a.textContent = '🔐 پاراستن و چوونەژوورەوە';
    a.style.textDecoration = 'none';
    el.parentNode.insertBefore(a, el);
  }

  let t = 0;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { addButtons(); addLink(); }, 250); }).observe(document.documentElement, { childList: true, subtree: true });
  addButtons(); addLink();
})();
