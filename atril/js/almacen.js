/* Todo queda en este equipo: archivos, cambios, trazos y miniaturas en IndexedDB. */
import { Pptx } from './pptx/edicion.js';
import { cargarFuentes } from './pptx/texto.js';
import { id, retrasar } from './util.js';
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let bd; const db = () => bd || (bd = new Promise((ok, no) => { const r = indexedDB.open('atril', 1); r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('docs', { keyPath: 'id' }); for (const s of ['archivos', 'cambios', 'tinta', 'minis']) d.createObjectStore(s); }; r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); r.result.onclose = () => { bd = null; }; ok(r.result); }; r.onerror = () => no(r.error); }));
async function t(s, m, f) { const d = await db(); const x = d.transaction(s, m), o = f(x.objectStore(s)); const v = o instanceof IDBRequest ? await req(o) : o; if (m === 'readwrite') await new Promise((ok, no) => { x.oncomplete = ok; x.onerror = () => no(x.error); x.onabort = () => no(x.error || new Error('sin espacio')); }); return v; }
export const leer = (s, k) => t(s, 'readonly', o => o.get(k)); export const poner = (s, v, k) => t(s, 'readwrite', o => (k === undefined ? o.put(v) : o.put(v, k))); export const quitar = (s, k) => t(s, 'readwrite', o => o.delete(k));
export const lista = async () => (await t('docs', 'readonly', o => o.getAll())).sort((a, b) => (b.abierto || b.creado) - (a.abierto || a.creado));
export const persistir = () => navigator.storage?.persist?.().catch(() => {}); export const espacio = async () => { try { return await navigator.storage.estimate(); } catch { return null; } };
export const tipoDe = b => (b[0] === 0x25 && b[1] === 0x50 ? 'pdf' : b[0] === 0x50 && b[1] === 0x4b ? 'pptx' : b[0] === 0xd0 && b[1] === 0xcf ? 'ppt' : new TextDecoder('latin1').decode(b.subarray(0, 1024)).includes('%PDF-') ? 'pdf' : null);

export async function construir(bytes, tipo, op = {}) { if (tipo === 'pptx') { await cargarFuentes(); return new Pptx(bytes, op.cambios); } const { Pdf } = await import('./pdfdoc.js'); return Pdf.abrir(bytes, op); }
export async function importar(bytes, nombre, clave) {
  const tipo = tipoDe(bytes); if (tipo === 'ppt') throw new Error('Este archivo es .ppt antiguo o tiene contraseña. Ábrelo en PowerPoint y guárdalo como .pptx sin contraseña.'); if (!tipo) throw new Error('Atril abre PDF, PowerPoint (.pptx) e imágenes.'); const copia = tipo === 'pdf' ? bytes.slice() : bytes; const doc = await construir(copia, tipo, { clave }); if (!doc.n) throw new Error('La presentación no tiene láminas.');
  const z = doc.tam(0); const r = { id: id(), nombre: nombre.replace(/\.[^.]+$/, ''), tipo, creado: Date.now(), abierto: Date.now(), n: doc.n, pag: 0, ratio: z.w / z.h, peso: bytes.length }; try { await poner('archivos', bytes.buffer.byteLength === bytes.length ? bytes.buffer : bytes.slice().buffer, r.id); await poner('docs', r); } catch (e) { quitar('archivos', r.id).catch(() => {}); throw new Error('No queda espacio en el iPad para guardar este archivo.'); } await mini(r.id, doc, 0); doc.cerrar(); return r;
}
export async function mini(k, doc, i, ancho = 900) { const { w, h } = doc.tam(i), s = Math.min(ancho / w, ancho / h), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s); await doc.pintar(c.getContext('2d'), i, { s }); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)); c.width = 0; await poner('minis', await b.arrayBuffer(), k); }
export async function urlMini(k) { const b = await leer('minis', k); return b ? URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })) : null; }
export async function borrar(k) { const c = await leer('cambios', k); for (const x of c?.extra || []) await quitar('archivos', x); for (const s of ['docs', 'archivos', 'cambios', 'tinta', 'minis']) await quitar(s, k); }

/* Documento abierto con guardado automático. */
export async function abrir(k, clave) {
  const r = await leer('docs', k), b = await leer('archivos', k); if (!r || !b) throw new Error('El archivo ya no está en este equipo.'); const c = await leer('cambios', k); const bytes = async x => new Uint8Array((await leer('archivos', x)).slice(0));
  let doc; if (r.tipo === 'pptx') doc = await construir(new Uint8Array(b), 'pptx', { cambios: c?.partes }); else { const f0 = () => bytes(k); const extra = (c?.extra || []).map(x => { const f = () => bytes(x); f.k = x; return f; }); doc = await construir(new Uint8Array(b), 'pdf', { leer: f0, clave, estado: c ? { pags: c.pags, medios: c.medios, fuentes: extra } : null }); }
  const A = { r, doc, tinta: (await leer('tinta', k)) || {}, clave }; let sucio = false, sucioT = false;
  const guardar = async () => { if (sucio) { sucio = false; r.editado = true; r.n = doc.n; if (r.tipo === 'pptx') await poner('cambios', { partes: doc.volcar() }, k); else await poner('cambios', { pags: JSON.parse(JSON.stringify(doc.pags)), medios: doc.medios, extra: doc.fuentes.slice(1).map(f => f.k) }, k); A.miniVieja = true; } if (sucioT) { sucioT = false; await poner('tinta', A.tinta, k); } await poner('docs', r); };
  const luego = retrasar(() => guardar().catch(e => { A.alFallar?.(e); }), 700); A.guardar = async () => { luego.ya; await guardar(); }; doc.alCambiar = () => { sucio = true; luego(); A.alCambiar?.(); }; A.tocarTinta = () => { sucioT = true; luego(); }; A.tocar = () => luego(); r.abierto = Date.now(); r.pag = Math.min(r.pag || 0, doc.n - 1); await poner('docs', r);
  A.agregarArchivo = async b2 => { const x = k + ':' + id(); await poner('archivos', b2.slice().buffer, x); const f = () => bytes(x); f.k = x; return f; };
  A.cerrar = async () => { await A.guardar().catch(() => {}); if (A.miniVieja) await mini(k, doc, 0).catch(() => {}); doc.cerrar(); }; return A;
}
