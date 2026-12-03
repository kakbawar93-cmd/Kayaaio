// Kaya 21 service worker: app shell offline; API is never cached (POS queues sales locally instead)
const V = 'kaya21-v21.3.0';
const SHELL = ['./', 'index.html', 'assets/css/app.css?v=21.3.0', 'assets/js/main.js?v=21.3.0', 'assets/js/core.js', 'assets/js/i18n.js', 'assets/js/pos.js', 'assets/js/docs.js', 'assets/js/masters.js', 'assets/js/finance.js', 'assets/js/industry.js', 'assets/js/admin.js', 'assets/js/dashboard.js', 'assets/js/extras.js', 'assets/js/icons.js', 'assets/css/themes.css?v=21.3.0', 'assets/css/family.css?v=21.3.0', 'assets/fonts/zain-arabic-400-normal.woff2', 'assets/fonts/zain-arabic-700-normal.woff2', 'assets/img/icon.svg', 'assets/fonts/vazirmatn-arabic-400-normal.woff2', 'assets/fonts/vazirmatn-arabic-700-normal.woff2', 'assets/fonts/vazirmatn-latin-400-normal.woff2', 'assets/fonts/vazirmatn-latin-700-normal.woff2', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request, u.origin === location.origin ? { cache: 'no-cache' } : {}).then(r => { if (r.ok && u.origin === location.origin) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: u.origin === location.origin }).then(r => r || caches.match('index.html'))));
});
