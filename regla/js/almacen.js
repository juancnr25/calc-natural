/* Mediciones y ajustes guardados en el equipo. */
const DB = 'regla-ar', TIENDA = 'mediciones';
let abierta;
function abrir() {
  abierta ??= new Promise((si, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TIENDA, { keyPath: 'id' });
    r.onsuccess = () => si(r.result);
    r.onerror = () => { abierta = undefined; no(r.error); };
  });
  return abierta;
}
async function op(modo, f) {
  const db = await abrir();
  return new Promise((si, no) => {
    const t = db.transaction(TIENDA, modo), q = f(t.objectStore(TIENDA));
    t.oncomplete = () => si(q.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const Mediciones = {
  todas: async () => (await op('readonly', (s) => s.getAll())).sort((a, b) => b.fecha - a.fecha),
  una: (id) => op('readonly', (s) => s.get(id)),
  guardar: (m) => op('readwrite', (s) => s.put(m)),
  borrar: (id) => op('readwrite', (s) => s.delete(id))
};

const CLAVE = 'regla-ar.ajustes';
const PREDETERMINADOS = { unidad: 'auto', muestras: 14, vibrar: true, volumen: true, fotoAlGuardar: true, girarFoto: false, figura: 'distancia', cinta: [], conteo: {} };
export function leerAjustes() {
  try { return { ...PREDETERMINADOS, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return { ...PREDETERMINADOS }; }
}
export function guardarAjustes(a) { try { localStorage.setItem(CLAVE, JSON.stringify(a)); } catch { /* sin espacio: sigue en memoria */ } }
