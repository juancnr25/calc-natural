/* Mediciones, informes y ajustes guardados en el equipo. */
const DB = 'regla-ar';
let abierta;
function abrir() {
  abierta ??= new Promise((si, no) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => { for (const t of ['mediciones', 'informes']) if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t, { keyPath: 'id' }); };
    r.onsuccess = () => si(r.result);
    r.onerror = () => { abierta = undefined; no(r.error); };
  });
  return abierta;
}
async function op(tienda, modo, f) {
  const db = await abrir();
  return new Promise((si, no) => {
    const t = db.transaction(tienda, modo), q = f(t.objectStore(tienda));
    t.oncomplete = () => si(q.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
const repositorio = (tienda) => ({
  todas: async () => (await op(tienda, 'readonly', (s) => s.getAll())).sort((a, b) => b.fecha - a.fecha),
  una: (id) => op(tienda, 'readonly', (s) => s.get(id)),
  guardar: (m) => op(tienda, 'readwrite', (s) => s.put(m)),
  borrar: (id) => op(tienda, 'readwrite', (s) => s.delete(id))
});
export const Mediciones = repositorio('mediciones'), Informes = repositorio('informes');

const CLAVE = 'regla-ar.ajustes';
const PREDETERMINADOS = { unidad: 'auto', pulgadas: false, muestras: 14, vibrar: true, volumen: true, fotoAlGuardar: true, girarFoto: false, iman: true, lupa: true, figura: 'distancia', cinta: [], conteo: {},
  ia: { prov: 'groq', claves: {}, modelo: {} }, quien: { autor: '', cargo: '', empresa: '' } };
export function leerAjustes() {
  // desde la 3.3 las pulgadas se eligen como unidad
  try { return { ...PREDETERMINADOS, ...JSON.parse(localStorage.getItem(CLAVE) || '{}'), pulgadas: false }; } catch { return { ...PREDETERMINADOS }; }
}
export function guardarAjustes(a) { try { localStorage.setItem(CLAVE, JSON.stringify(a)); } catch { /* sin espacio: sigue en memoria */ } }
