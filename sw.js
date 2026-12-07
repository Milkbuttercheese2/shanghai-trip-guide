const VER = '20261207102219';
const SHELL = 'shg-shell-' + VER, IMG = 'shg-img-v1', AUDC = 'shg-aud-v1', EXT = 'shg-ext-v1', TILES = 'shg-tile-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shg-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const timeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html')) {
      e.respondWith(timeout(fetch(req), 4000).then(r => { const c = r.clone(); caches.open(SHELL).then(ca => ca.put('./index.html', c)); return r; })
        .catch(() => caches.match('./index.html', {ignoreSearch: true})));
      return;
    }
    if (url.pathname.includes('/aud/')) {
      e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(AUDC).then(ca => ca.put(req, c)); } return r; })));
      return;
    }
    if (url.pathname.includes('/img/')) {
      e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(IMG).then(ca => ca.put(req, c)); } return r; })));
      return;
    }
    e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req)));
    return;
  }
  if (url.hostname === 'tiles.openfreemap.org') { // vector map: tiles/fonts/icons kept for offline; the tile index is refreshed when online
    if (url.pathname === '/planet') { e.respondWith(timeout(fetch(req), 4000).then(r => { const c = r.clone(); caches.open(TILES).then(ca => ca.put(req, c)); return r; }).catch(() => caches.match(req))); return; }
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(TILES).then(ca => ca.put(req, c)); } return r; })));
    return;
  }
  if (/\.is\.autonavi\.com$/.test(url.hostname)) { // map tiles: keep what was viewed so the map works offline
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const c = r.clone(); caches.open(TILES).then(ca => ca.put(req, c)); return r; })));
    return;
  }
  if (/jsdelivr\.net$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const c = r.clone(); caches.open(EXT).then(ca => ca.put(req, c)); return r; })));
  }
});
self.addEventListener('message', async e => {
  const d = e.data || {}; if (d.type !== 'precache') return;
  const src = e.source, cache = await caches.open(d.cache === 'aud' ? AUDC : IMG); const urls = d.urls || [];
  let done = 0, fail = 0; const q = urls.slice();
  const worker = async () => { while (q.length) { const u = q.shift(); try { if (!(await cache.match(u))) { const r = await fetch(u); if (r.ok) await cache.put(u, r); else fail++; } } catch (er) { fail++; } done++; if (done % 10 === 0 || done === urls.length) src.postMessage({type: 'progress', done, total: urls.length, fail}); } };
  await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
});
