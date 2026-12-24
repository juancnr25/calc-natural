/* Cuadernillo de apuntes · Service Worker v5 */
const CACHE = "cuadernillo-v5.0.0";
const ASSETS = ["./", "./index.html", "./app.js", "./guia.js", "./config.js", "./xlsx.full.min.js", "./manifest.webmanifest",
  "./fonts/inter.woff2", "./fonts/space-grotesk.woff2", "./fonts/jetbrains-mono.woff2",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", e => { // "reload" salta la caché HTTP: sin eso podía guardar un app.js viejo dentro de la versión nueva.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("message", e => { if (e.data === "SKIP") self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("cuadernillo-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.searchParams.has("t")) return; // comprobación de versión: directo a la red
  if (url.origin !== self.location.origin) return; // Supabase siempre directo a la red
  // Todo sale de la caché de esta versión: abre al instante aunque la señal esté colgada y nunca mezcla archivos de dos versiones.
  // Las versiones nuevas llegan cuando cambia este archivo; la app lo revisa cada vez que la abres.
  const clave = req.mode === "navigate" ? "./index.html" : req;
  e.respondWith(caches.open(CACHE).then(c => c.match(clave, { ignoreSearch: true })).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(clave, cp)); } return res; })));
});

/* ---- Notificaciones push ---- */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || "Cuadernillo de apuntes", {
      body: d.body || "", icon: "icon-192.png", badge: "icon-192.png", tag: d.tag || "cuad-diario", renotify: true,
      data: { url: d.url || "./" }
    });
    if (typeof d.badge === "number" && self.navigator && "setAppBadge" in self.navigator) {
      try { d.badge ? await self.navigator.setAppBadge(d.badge) : await self.navigator.clearAppBadge(); } catch (_) {}
    }
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) return c.focus().then(w => w.navigate ? w.navigate(target) : w);
    return self.clients.openWindow(target);
  }));
});
