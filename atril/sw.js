/* Atril sin conexión. Sube la versión en cada publicación junto con VERSION en js/app.js. */
const CACHE = 'atril-v1.0.2';
const N = ['', 'index.html', 'estilo.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'ejemplo/guia.pptx',
  ...['app', 'util', 'iconos', 'almacen', 'biblioteca', 'escenario', 'rejilla', 'editor', 'operaciones', 'pdfdoc', 'enlace', 'receptor', 'pptx/xml', 'pptx/colores', 'pptx/formas', 'pptx/preset', 'pptx/texto', 'pptx/graficos', 'pptx/paquete', 'pptx/edicion', 'pptx/notas'].map(x => `js/${x}.js`),
  ...['fflate', 'pdf-lib', 'qrcode', 'pdfjs/pdf.min', 'pdfjs/pdf.worker.min'].map(x => `lib/${x}.js`), ...['openjpeg', 'jbig2', 'qcms_bg'].map(x => `lib/pdfjs/wasm/${x}.wasm`),
  ...['FoxitDingbats', 'FoxitFixed', 'FoxitFixedBold', 'FoxitSerif', 'FoxitSerifBold', 'FoxitSerifItalic', 'FoxitSerifBoldItalic', 'FoxitSymbol'].map(x => `lib/pdfjs/standard_fonts/${x}.pfb`), ...['Regular', 'Bold', 'Italic', 'BoldItalic'].map(x => `lib/pdfjs/standard_fonts/LiberationSans-${x}.ttf`),
  'fonts/archivo.woff2', ...['carlito', 'caladea'].flatMap(f => ['regular', 'bold', 'italic', 'bolditalic'].map(v => `fonts/${f}-${v}.woff2`))].map(x => './' + x);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(N.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('message', e => { if (e.data === 'ya') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('atril-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  const clave = r.mode === 'navigate' ? './index.html' : r;
  e.respondWith(caches.open(CACHE).then(async c => { const h = await c.match(clave, { ignoreSearch: true }); if (h) return h; const x = await fetch(r); if (x.ok && r.mode !== 'navigate') c.put(r, x.clone()); return x; })); // los módulos poco usados (EMF) se guardan la primera vez
});
