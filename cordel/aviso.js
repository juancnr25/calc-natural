/* Aviso nocturno. En el APK lo programa Android y suena sin internet; en iPhone, iPad y PC llega por push. */
import { S, guardar } from './almacen.js';
import { rpc, SUPABASE, LLAVE, VAPID } from './config.js';
import { nombre } from './sync.js';
import { agenda } from './datos.js';
const APK = window.AndroidCordel?.avisar ? window.AndroidCordel : null;
const ios = () => /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const u8 = b => { const s = (b + '='.repeat((4 - b.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };

export const minutoDe = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
export const horaDe = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

async function suscripcion(crear) {
  const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
  if (!s && crear) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(VAPID) }); return s;
}
async function subir(s) {
  const r = await rpc('cordel_aviso_poner', { p_sub: s.toJSON(), p_minuto: S.aj.aviso.min, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Lima', p_lista: agenda(40), p_device: nombre() });
  if (!r.ok) throw new Error(r.err === 'endpoint' ? 'Este navegador usa un servicio de avisos que no conozco' : 'El servidor no aceptó el aviso: ' + r.err); S.aj.aviso.subido = Date.now(); guardar();
}
export async function activar() {
  if (APK) { APK.permisoAviso(); APK.avisar(S.aj.aviso.min, JSON.stringify(agenda(40))); S.aj.aviso.on = true; guardar(); return; }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error(ios() ? 'En iPhone y iPad primero instala Cordel: en Safari toca Compartir y “Agregar a inicio”. Después activa el aviso desde el ícono nuevo.' : 'Este navegador no permite avisos. Prueba con Chrome o Edge.');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Los avisos están bloqueados. Permítelos en los ajustes del navegador o del teléfono.');
  await subir(await suscripcion(true)); S.aj.aviso.on = true; guardar();
}
export async function quitar() {
  S.aj.aviso.on = false; guardar(); if (APK) return APK.noAvisar();
  try { const s = await suscripcion(false); if (s) { await rpc('cordel_aviso_quitar', { p_endpoint: s.endpoint }); await s.unsubscribe(); } } catch { /* ya no estaba */ }
}
/** Al abrir la app se renueva la lista de próximas lecturas. */
export async function renovar(ya) {
  if (!S.aj.aviso.on) return; if (APK) return APK.avisar(S.aj.aviso.min, JSON.stringify(agenda(40)));
  if (!navigator.onLine || !ya && Date.now() - (S.aj.aviso.subido || 0) < 20 * 36e5) return;
  const s = await suscripcion(Notification.permission === 'granted'); if (s) await subir(s); else { S.aj.aviso.on = false; guardar(); }
}
export async function probar() {
  if (APK) { if (!APK.probarAviso()) throw new Error('Permite las notificaciones de Cordel en los ajustes de Android'); return; }
  const s = await suscripcion(false); if (!s) throw new Error('Activa el aviso primero');
  const r = await fetch(SUPABASE + '/functions/v1/cordel-aviso', { method: 'POST', headers: { apikey: LLAVE, 'content-type': 'application/json' }, body: JSON.stringify({ test: true, endpoint: s.endpoint }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'La prueba falló');
}
