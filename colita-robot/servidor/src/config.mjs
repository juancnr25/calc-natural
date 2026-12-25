/* Configuración y datos persistentes. Todo queda en la carpeta datos/ del teléfono. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATOS = process.env.COLITA_DATOS || path.join(raiz, 'datos');
export const WEB = path.join(raiz, 'web');
export const VERSION = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8')).version;

export const DEFECTO = {
  puerto: 8003,
  nombre: 'JC',
  sobre_ti: '',
  zona: 'America/Lima',
  claves: { groq: '', mistral: '', gemini: '', azure: '', tavily: '' },
  azure_region: 'eastus',
  /* orden en que se intenta cada proveedor; si uno falla o se queda sin cupo, pasa al siguiente */
  orden_oido: ['groq', 'mistral'],
  orden_mente: ['mistral', 'groq', 'gemini'],
  orden_voz: ['azure', 'mistral', 'gemini'],
  modelo: { mistral: 'mistral-small-latest', groq: 'openai/gpt-oss-120b', gemini: 'gemini-3.5-flash-lite' },
  voz: { azure: 'es-PE-CamilaNeural', mistral: '', gemini: 'Leda' },
  palabras_activacion: ['sophia', 'sofia', 'hey gigi', 'jarvis', 'colita'],
  saludo_al_despertar: true,
  silencio_ms: 700,
  segundos_sin_hablar: 60,
  dispositivos: {}
};

const archivo = n => path.join(DATOS, n);
const unir = (a, b) => {
  const r = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    r[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? unir(a[k], v) : v;
  }
  return r;
};

export function leerJson(nombre, defecto) {
  try { return JSON.parse(fs.readFileSync(archivo(nombre), 'utf8')); } catch (e) {
    if (e.code !== 'ENOENT') { try { fs.renameSync(archivo(nombre), archivo(nombre + '.danado')); } catch {} }
    return defecto;
  }
}
/* escribe en un temporal y renombra: si Android mata el proceso a mitad, no se pierde el archivo */
export function guardarJson(nombre, obj) {
  fs.mkdirSync(DATOS, { recursive: true, mode: 0o700 });
  const tmp = archivo(nombre + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, archivo(nombre));
}

export function cargar() {
  const c = unir(DEFECTO, leerJson('config.json', {}));
  if (!c.secreto) { c.secreto = crypto.randomBytes(32).toString('hex'); guardar(c); }
  return c;
}
export const guardar = c => guardarJson('config.json', c);

/* lo que el panel puede cambiar, con su validación */
const texto = (max) => v => typeof v === 'string' && v.length <= max ? v.trim() : undefined;
const numero = (a, b) => v => Number.isFinite(+v) && +v >= a && +v <= b ? Math.round(+v) : undefined;
const lista = (validos) => v => Array.isArray(v) && v.length && v.every(x => validos.includes(x)) ? [...new Set(v)] : undefined;
const EDITABLE = {
  nombre: texto(40), sobre_ti: texto(600), azure_region: v => /^[a-z0-9]{2,30}$/.test(v) ? v : undefined,
  silencio_ms: numero(300, 2000), segundos_sin_hablar: numero(15, 110),
  saludo_al_despertar: v => typeof v === 'boolean' ? v : undefined,
  orden_oido: lista(['groq', 'mistral']), orden_mente: lista(['groq', 'mistral', 'gemini']), orden_voz: lista(['azure', 'mistral', 'gemini'])
};
export function aplicarCambios(c, cambios) {
  const errores = [];
  for (const [k, v] of Object.entries(cambios || {})) {
    if (EDITABLE[k]) { const x = EDITABLE[k](v); if (x === undefined) errores.push(k); else c[k] = x; }
    else if (['claves', 'modelo', 'voz'].includes(k) && v && typeof v === 'object') {
      for (const [p, x] of Object.entries(v)) {
        if (!(p in DEFECTO[k]) || typeof x !== 'string' || x.length > 300 || /[\r\n]/.test(x)) { errores.push(`${k}.${p}`); continue; }
        c[k][p] = x.trim() || (k === 'claves' ? '' : DEFECTO[k][p]);
      }
    } else errores.push(k);
  }
  guardar(c);
  return errores;
}
/* al panel las claves viajan ocultas: solo se ve si existen y sus últimos 4 caracteres */
export function publica(c) {
  const claves = Object.fromEntries(Object.entries(c.claves).map(([k, v]) => [k, v ? '••••' + v.slice(-4) : '']));
  const { secreto, dispositivos, ...resto } = c;
  return { ...resto, claves };
}
