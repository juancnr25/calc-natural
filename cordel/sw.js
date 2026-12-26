/* Cordel. Sube la versión en cada publicación junto con VERSION en app.js. */
const CACHE = 'cordel-v1.0.0', IMGS = 'cordel-imgs';
const ASSETS = ['./', './index.html', './estilo.css', './app.js', './almacen.js', './datos.js', './extractor.js', './grabados.js', './voz.js', './ia.js', './manifest.webmanifest',
  './fonts/grenze-gotisch.woff2', './fonts/grenze-t.woff2', './fonts/literata.woff2', './fonts/literata-italic.woff2', './fonts/inter.woff2', './fonts/jetbrains-mono.woff2',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './datos/catalogo.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cordel-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url);
  if (/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname) && r.mode === 'cors' && r.destination === 'image') { // portadas ya vistas, disponibles sin señal
    e.respondWith(caches.open(IMGS).then(async c => { const h = await c.match(r); if (h) return h; const x = await fetch(r); if (x.ok) { await c.put(r, x.clone()); if (Math.random() < .05) { const k = await c.keys(); for (const y of k.slice(0, Math.max(0, k.length - 400))) await c.delete(y); } } return x; }));
    return;
  }
  if (u.origin !== location.origin) return;
  const clave = r.mode === 'navigate' ? './index.html' : r;
  e.respondWith(caches.open(CACHE).then(c => c.match(clave, { ignoreSearch: true })).then(h => h || fetch(r)));
});
