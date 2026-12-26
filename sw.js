// Sube la versión en cada publicación para que los teléfonos descarguen lo nuevo
const CACHE = 'calc-natural-v3';
const MATHJS = 'https://cdn.jsdelivr.net/npm/mathjs@12.4.2/lib/browser/math.js';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './icon-maskable-512.png', './apple-touch-icon.png', MATHJS];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('calc-natural') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Cuadernillo, Cordel y las demás carpetas son otras apps: aquí solo se atiende la raíz
  if (url.origin === location.origin && url.pathname.slice(new URL(self.registration.scope).pathname.length).includes('/')) return;
  if (url.origin !== location.origin && req.url !== MATHJS) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return r;
  })));
});
