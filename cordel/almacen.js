/* Memoria del equipo: el estado va en localStorage; textos, relatos e imágenes van en IndexedDB. */
const CLAVE = 'cordel.estado';
export const AJUSTES = { temas: [], letra: 'literata', tam: 19, alto: 1.62, luz: 'negro', justif: false, vibrar: true, meta: 10, vel: 1, prov: 'groq', claves: {}, modelo: {}, aviso: { on: false, min: 1260 } };
const VACIO = () => ({ v: 1, dev: Math.random().toString(36).slice(2, 10), leidos: {}, guardados: {}, prog: {}, dias: {}, extra: {}, frases: {}, borr: {}, otros: {}, ajT: 0, mochila: { auto: true, n: 0, ids: {} }, aj: { ...AJUSTES }, inicio: Date.now() });

function cargar() {
  try { const x = JSON.parse(localStorage.getItem(CLAVE)); if (x?.v) { const b = VACIO(); return { ...b, ...x, mochila: { ...b.mochila, ...x.mochila }, aj: { ...AJUSTES, ...x.aj, aviso: { ...AJUSTES.aviso, ...x.aj?.aviso } } }; } } catch { /* estado ilegible: se empieza de nuevo */ }
  return VACIO();
}
export const S = cargar();
let reloj, oyente;
/** f() se llama cuando algo cambia en este equipo, para programar la sincronización. */
export const alCambiar = f => { oyente = f; };
export function guardar(ya, callado) {
  clearTimeout(reloj); if (!callado) oyente?.();
  const f = () => { try { localStorage.setItem(CLAVE, JSON.stringify(S)); } catch (e) { console.warn('No se pudo guardar', e); } };
  ya ? f() : reloj = setTimeout(f, 250);
}
addEventListener('pagehide', () => guardar(true, true));
document.addEventListener('visibilitychange', () => document.hidden && guardar(true, true));

let bd;
const abrir = () => bd ||= new Promise((ok, mal) => {
  const r = indexedDB.open('cordel', 1);
  r.onupgradeneeded = () => { for (const n of ['textos', 'imgs', 'kv']) r.result.createObjectStore(n); };
  r.onsuccess = () => { r.result.onclose = () => bd = null; ok(r.result); }; r.onerror = () => { bd = null; mal(r.error); };
});
const op = async (n, modo, f) => { const d = await abrir(); return new Promise((ok, mal) => { const t = d.transaction(n, modo), r = f(t.objectStore(n)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => mal(t.error); }); };
export const db = {
  leer: (n, k) => op(n, 'readonly', s => s.get(k)).catch(() => undefined),
  poner: (n, k, v) => op(n, 'readwrite', s => s.put(v, k)),
  quitar: (n, k) => op(n, 'readwrite', s => s.delete(k)).catch(() => {}),
  claves: n => op(n, 'readonly', s => s.getAllKeys()).then(x => x || []).catch(() => [])
};

/* ---- días de lectura ---- */
export const dia = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const haceDias = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return dia(d); };
export const hoy = () => S.dias[dia()] ||= { s: 0, n: 0 };
export const cumple = d => !!d && (d.s >= S.aj.meta * 60 || d.n > 0);
/** Suma de ese día en todos tus equipos. */
export function delDia(k) { let r; for (const d of [S.dias, ...Object.values(S.otros).map(o => o.d)]) if (d?.[k]) { r ||= { s: 0, n: 0 }; r.s += d[k].s; r.n += d[k].n; } return r; }
export function racha() { let n = 0, i = cumple(delDia(dia())) ? 0 : 1; while (cumple(delDia(haceDias(i)))) { n++; i++; } return n; }
/** Quita una entrada y deja constancia, para que la sincronización no la traiga de vuelta. */
export function borrar(campo, id) { delete S[campo][id]; S.borr[`${{ leidos: 'l', guardados: 'g', frases: 'f' }[campo]}:${id}`] = Date.now(); }

export function respaldo() { const { claves, ...aj } = S.aj; return JSON.stringify({ app: 'cordel', fecha: new Date().toISOString(), estado: { ...S, aj, mochila: { ...S.mochila, ids: {} } } }); }
export function restaurar(txt) {
  const j = JSON.parse(txt); if (j.app !== 'cordel' || !j.estado?.v) throw new Error('Ese archivo no es un respaldo de Cordel.');
  const { claves, aviso } = S.aj, ids = S.mochila.ids, dev = S.dev;
  const suyo = j.estado.dev && j.estado.dev !== dev, e = suyo ? { ...j.estado, dias: S.dias, otros: { ...j.estado.otros, [j.estado.dev]: { n: 'Respaldo', d: j.estado.dias } } } : j.estado; // un respaldo de otro equipo no se mezcla con los minutos de este
  if (suyo) delete e.otros[dev];
  Object.assign(S, VACIO(), e, { dev }); S.aj = { ...AJUSTES, ...j.estado.aj, claves, aviso }; S.mochila = { ...j.estado.mochila, ids }; guardar(true);
}
