/* Atril sin conexión. Sube la versión en cada publicación junto con VERSION en js/app.js. */
const CACHE = 'atril-v1.3.0';
const N = ['', 'index.html', 'estilo.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'ejemplo/guia.pptx',
  ...['app', 'util', 'iconos', 'almacen', 'biblioteca', 'escenario', 'rejilla', 'editor', 'operaciones', 'pdfdoc', 'enlace', 'receptor', 'html', 'puente', 'instalar', 'pptx/xml', 'pptx/colores', 'pptx/formas', 'pptx/preset', 'pptx/texto', 'pptx/graficos', 'pptx/paquete', 'pptx/edicion', 'pptx/notas'].map(x => `js/${x}.js`),
  ...['fflate', 'pdf-lib', 'qrcode', 'pdfjs/pdf.min', 'pdfjs/pdf.worker.min'].map(x => `lib/${x}.js`), ...['openjpeg', 'jbig2', 'qcms_bg'].map(x => `lib/pdfjs/wasm/${x}.wasm`),
  ...['FoxitDingbats', 'FoxitFixed', 'FoxitFixedBold', 'FoxitSerif', 'FoxitSerifBold', 'FoxitSerifItalic', 'FoxitSerifBoldItalic', 'FoxitSymbol'].map(x => `lib/pdfjs/standard_fonts/${x}.pfb`), ...['Regular', 'Bold', 'Italic', 'BoldItalic'].map(x => `lib/pdfjs/standard_fonts/LiberationSans-${x}.ttf`),
  'fonts/archivo.woff2', ...['carlito', 'caladea'].flatMap(f => ['regular', 'bold', 'italic', 'bolditalic'].map(v => `fonts/${f}-${v}.woff2`))].map(x => './' + x);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(N.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('message', e => {
  if (e.data === 'ya') return self.skipWaiting(); const m = e.data; if (m && m.t === 'traer') e.waitUntil((async () => { let o = null; try { const r = await fetch(m.u, { mode: 'cors', credentials: 'omit' }); if (r.ok) o = { b: new Uint8Array(await r.arrayBuffer()), tipo: r.headers.get('content-type') || '', u: r.url }; } catch { /* sin permiso o sin señal */ } e.ports[0].postMessage(o); })());
});

/* Presentaciones HTML: salen de IndexedDB con el puente al inicio y una política que las aísla de tus otras apps y archivos. */
const leer = (almacen, k) => new Promise(ok => { const r = indexedDB.open('atril'); r.onerror = () => ok(null); r.onsuccess = () => { const d = r.result; try { const q = d.transaction(almacen).objectStore(almacen).get(k); q.onsuccess = () => { ok(q.result ?? null); d.close(); }; q.onerror = () => { ok(null); d.close(); }; } catch { ok(null); d.close(); } }; });
const AISLADO = 'sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock';
async function presentacion(id) {
  const cab = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': AISLADO, 'referrer-policy': 'no-referrer' }; const b = await leer('archivos', id); if (!b) return new Response('<!DOCTYPE html><p style="font:20px sans-serif;padding:40px">La presentación ya no está en este equipo.', { status: 404, headers: cab });
  const t = new TextDecoder().decode(b), c = await caches.open(CACHE), pu = await (await c.match('./js/puente.js') || await fetch('./js/puente.js')).text(), mem = (await leer('cambios', id))?.mem || {}; const js = `<script>window.__atrilMem=${JSON.stringify(mem).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '')};${pu}</` + 'script>'; const m = /<head(\s[^>]*)?>/i.exec(t) || /<html(\s[^>]*)?>/i.exec(t) || /<!doctype[^>]*>/i.exec(t); const i = m && m.index < 20000 ? m.index + m[0].length : 0; return new Response(t.slice(0, i) + js + t.slice(i), { headers: cab });
}
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('atril-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return; const raiz = new URL('./h/', self.registration.scope).pathname; if (u.pathname.startsWith(raiz)) { e.respondWith(presentacion(decodeURIComponent(u.pathname.slice(raiz.length)))); return; }
  const clave = r.mode === 'navigate' ? './index.html' : r;
  e.respondWith(caches.open(CACHE).then(async c => { const h = await c.match(clave, { ignoreSearch: true }); if (h) return h; const x = await fetch(r); if (x.ok && r.mode !== 'navigate') c.put(r, x.clone()); return x; })); // los módulos poco usados (EMF) se guardan la primera vez
});
