/* Sincronización entre equipos. La clave no sale del equipo: con ella se calcula el nombre del casillero
   y la llave AES. Supabase solo ve texto cifrado. */
import { S, guardar } from './almacen.js';
import { exportar, fusionar, aplicar, huella } from './fusion.js';
import { rpc } from './config.js';

const DONDE = 'cordel.sync';
let C; try { C = JSON.parse(localStorage.getItem(DONDE)) || null; } catch { C = null; }
const anotar = () => C ? localStorage.setItem(DONDE, JSON.stringify(C)) : localStorage.removeItem(DONDE);
export const conectado = () => !!C?.id;
export const estado = () => C ? { at: C.at, err: C.err, equipos: [nombre(), ...Object.values(S.otros).map(o => o.n || 'Otro equipo')] } : null;

const aB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
export function nombre() { const u = navigator.userAgent; return /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? (window.AndroidCordel ? 'Android (APK)' : 'Android') : 'PC'; }

export async function derivar(clave) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('cordel-lecturas-v1'), iterations: 210000 }, base, 512));
  return { id: [...b.subarray(0, 32)].map(x => x.toString(16).padStart(2, '0')).join(''), k: aB64(b.subarray(32)) };
}
const llave = k => crypto.subtle.importKey('raw', deB64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
const pasar = async (u, f) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(f)).arrayBuffer());
export async function cifrar(doc, k) {
  let u = new TextEncoder().encode(JSON.stringify(doc)), z = 0; if (typeof CompressionStream !== 'undefined') { u = await pasar(u, new CompressionStream('gzip')); z = 1; }
  const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await llave(k), u)), r = new Uint8Array(13 + c.length);
  r[0] = z; r.set(iv, 1); r.set(c, 13); return aB64(r);
}
export async function descifrar(t, k) {
  const r = deB64(t); let u = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.subarray(1, 13) }, await llave(k), r.subarray(13)));
  if (r[0] === 1) u = await pasar(u, new DecompressionStream('gzip')); return JSON.parse(new TextDecoder().decode(u));
}

/** Devuelve 'lista' si la clave ya existía, 'nueva' si no hay casillero con esa clave. */
export async function conectar(clave, crear) {
  const d = await derivar(clave.trim()), r = await rpc('cordel_get', { p_id: d.id });
  if (!r.ok && r.err === 'no-existe' && !crear) return 'nueva';
  if (!r.ok && r.err !== 'no-existe') throw new Error('No se pudo abrir esa clave');
  C = { ...d, at: 0, err: '' }; anotar(); await sincronizar(); if (C?.err) throw new Error(C.err); return 'lista';
}
export function desconectar() { C = null; anotar(); S.otros = {}; guardar(); }

let enCurso = null;
/** true si llegó algo nuevo de otro equipo. */
export function sincronizar() { return enCurso ||= ciclo().finally(() => { enCurso = null; }); }
async function ciclo() {
  if (!C || !navigator.onLine) return false; let cambio = false;
  try {
    for (let i = 0; i < 5; i++) {
      const g = await rpc('cordel_get', { p_id: C.id }), antes = huella(exportar(S, nombre()));
      const nube = g.ok ? await descifrar(g.data, C.k) : null, junto = nube ? fusionar(exportar(S, nombre()), nube) : exportar(S, nombre()), h = huella(junto);
      if (h !== antes) { aplicar(S, junto); guardar(true, true); cambio = true; }
      if (nube && h === huella(nube)) { listo(); return cambio; }
      const p = await rpc('cordel_put', { p_id: C.id, p_base: g.ok ? g.ver : 0, p_data: await cifrar(junto, C.k), p_device: nombre() });
      if (p.ok) { listo(); return cambio; }
      if (p.err !== 'conflicto') throw new Error(p.err === 'cupo' ? 'El servidor ya tiene el máximo de claves. Usa una que ya exista.' : 'El servidor no aceptó los datos: ' + p.err);
    }
    throw new Error('Otro equipo está guardando a la vez. Se reintenta solo.');
  } catch (e) { if (C) { C.err = e.name === 'OperationError' ? 'Los datos guardados no se pueden abrir con esta clave' : /fetch|network|aborted|timed? ?out/i.test(e.message) ? 'Sin respuesta del servidor' : e.message; anotar(); } return cambio; }
}
const listo = () => { C.at = Date.now(); C.err = ''; anotar(); };
