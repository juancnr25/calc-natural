const CACHE = 'regla-ar-v3.3';
const ARCHIVOS = ['./', 'index.html', 'estilo.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'js/app.js', 'js/geometria.js', 'js/croquis.js', 'js/almacen.js', 'js/motor-nativo.js', 'js/motor-xr.js', 'js/trazos-gl.js', 'js/informe.js', 'js/redaccion.js', 'js/ia.js', 'js/pdf.js', 'js/docx.js',
  'fonts/b612-latin-400-normal.woff2', 'fonts/b612-latin-700-normal.woff2', 'fonts/b612-cota-400.woff2', 'fonts/b612-cota-700.woff2'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('regla-ar-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // la red primero para no quedarse con una versión vieja; sin señal responde la copia guardada
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(() => no(new Error('lento')), 3000))]);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? c.match('index.html') : Response.error());
    }
  })());
});
