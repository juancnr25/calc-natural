/* Colección propia: cada archivo de selva/*.md es una lectura. Para agregar tu versión, copia uno y cambia el texto.
   Uso suelto: node coleccion.mjs CARPETA   (agrega la colección al catalogo.json de esa carpeta) */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { palabras, minutos } from '../cordel/extractor.js';
import { TEMAS as VISTAS } from '../cordel/grabados.js';

const AQUI = path.join(import.meta.dirname, 'selva');
const WEB = 'https://github.com/juancnr25/calc-natural/blob/main/cordel-recolector/selva/';

export function leerMd(txt) {
  const m = txt.replace(/\r/g, '').match(/^---\n([\s\S]*?)\n---\n([\s\S]+)$/); if (!m) throw new Error('falta la cabecera entre líneas ---');
  const c = { fuentes: [] };
  for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i < 1) continue; const k = l.slice(0, i).trim(), v = l.slice(i + 1).trim(); if (k === 'fuente') { const [t, u] = v.split(' | ').map(x => x.trim()); c.fuentes.push(/^https:\/\//.test(u || '') ? { t, u } : { t }); } else c[k] = v; }
  for (const k of ['titulo', 'temas', 'resumen']) if (!c[k]) throw new Error('falta “' + k + '” en la cabecera');
  c.temas = c.temas.split(',').map(x => x.trim()).filter(Boolean); const raro = c.temas.find(t => !VISTAS[t]); if (raro) throw new Error(`el tema “${raro}” no existe`);
  const marcas = x => x.replace(/\*\*(.+?)\*\*/g, '\u0004$1\u0005').replace(/\*([^*]+)\*/g, '\u0002$1\u0003');
  c.b = m[2].split(/\n\s*\n/).map(x => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).map(x => /^##+ /.test(x) ? ['h', 2, x.replace(/^#+\s*/, '')] : x.startsWith('> ') ? ['q', marcas(x.slice(2))] : ['p', marcas(x)]);
  return c;
}
/** Devuelve { lecturas: [{ it, b }], errores } con la fecha de ingreso que ya tuvieran en el catálogo. */
export async function coleccion(mapa, hoy) {
  const lecturas = [], errores = [];
  for (const f of (await fs.readdir(AQUI)).filter(x => /^[a-z0-9-]+\.md$/.test(x)).sort()) try {
    const txt = await fs.readFile(path.join(AQUI, f), 'utf8'), c = leerMd(txt), id = 'a-' + f.slice(0, -3);
    const it = { id, f: 'a', t: c.titulo, k: c.temas, d: c.resumen, u: WEB + f, m: minutos(palabras(c.b)), n: mapa.get(id)?.n || hoy, rev: createHash('sha1').update(txt).digest('hex').slice(0, 8), fu: c.fuentes };
    if (c.dibujo) it.g = c.dibujo; if (c.autor) it.a = c.autor;
    lecturas.push({ it, b: c.b });
  } catch (e) { errores.push(`${f}: ${e.message}`); }
  return { lecturas, errores };
}
export async function guardarColeccion(mapa, hoy, salida) {
  const { lecturas, errores } = await coleccion(mapa, hoy);
  for (const [id, x] of mapa) if (x.f === 'a' && !lecturas.some(l => l.it.id === id)) mapa.delete(id);
  await fs.mkdir(path.join(salida, 'textos'), { recursive: true });
  for (const { it, b } of lecturas) { mapa.set(it.id, it); await fs.writeFile(path.join(salida, 'textos', it.id + '.json'), JSON.stringify({ id: it.id, t: it.t, u: it.u, f: 'a', rev: it.rev, b })); }
  return { lecturas: lecturas.length, errores };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.resolve(process.argv[2] || '.'), cat = JSON.parse(await fs.readFile(path.join(dir, 'catalogo.json'), 'utf8')), mapa = new Map(cat.items.map(x => [x.id, x]));
  const r = await guardarColeccion(mapa, new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10), dir);
  cat.items = [...mapa.values()]; await fs.writeFile(path.join(dir, 'catalogo.json'), JSON.stringify(cat)); console.log(r); if (r.errores.length) process.exitCode = 1;
}
