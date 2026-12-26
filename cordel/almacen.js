/* Memoria del equipo: el estado va en localStorage; textos, relatos e imágenes van en IndexedDB. */
const CLAVE = 'cordel.estado';
export const AJUSTES = { temas: [], letra: 'literata', tam: 19, alto: 1.62, luz: 'negro', justif: false, vibrar: true, meta: 10, vel: 1, prov: 'groq', claves: {}, modelo: {} };
const VACIO = () => ({ v: 1, leidos: {}, guardados: {}, prog: {}, dias: {}, extra: {}, mochila: { auto: true, n: 0, ids: {} }, aj: { ...AJUSTES }, inicio: Date.now() });

function cargar() {
  try { const x = JSON.parse(localStorage.getItem(CLAVE)); if (x?.v) { const b = VACIO(); return { ...b, ...x, mochila: { ...b.mochila, ...x.mochila }, aj: { ...AJUSTES, ...x.aj } }; } } catch { /* estado ilegible: se empieza de nuevo */ }
  return VACIO();
}
export const S = cargar();
let reloj;
export function guardar(ya) {
  clearTimeout(reloj);
  const f = () => { try { localStorage.setItem(CLAVE, JSON.stringify(S)); } catch (e) { console.warn('No se pudo guardar', e); } };
  ya ? f() : reloj = setTimeout(f, 250);
}
addEventListener('pagehide', () => guardar(true));
document.addEventListener('visibilitychange', () => document.hidden && guardar(true));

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
export function racha() { let n = 0, i = cumple(S.dias[dia()]) ? 0 : 1; while (cumple(S.dias[haceDias(i)])) { n++; i++; } return n; }

export function respaldo() { const { claves, ...aj } = S.aj; return JSON.stringify({ app: 'cordel', fecha: new Date().toISOString(), estado: { ...S, aj, mochila: { ...S.mochila, ids: {} } } }); }
export function restaurar(txt) {
  const j = JSON.parse(txt); if (j.app !== 'cordel' || !j.estado?.v) throw new Error('Ese archivo no es un respaldo de Cordel.');
  const { claves } = S.aj, ids = S.mochila.ids;
  Object.assign(S, j.estado); S.aj = { ...AJUSTES, ...j.estado.aj, claves }; S.mochila = { ...j.estado.mochila, ids }; guardar(true);
}
