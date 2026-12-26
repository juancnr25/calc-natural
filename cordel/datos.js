/* Catálogo y textos. El recolector los publica cada madrugada en la rama cordel-datos. */
import { extraer, palabras, minutos, resumen } from './extractor.js';
import { S, db, guardar, dia } from './almacen.js';
import { TEMAS, azar, semilla, temaDe } from './grabados.js';

const RAMA = 'juancnr25/calc-natural';
const CRUDO = `https://raw.githubusercontent.com/${RAMA}/cordel-datos/`;
const CDN = `https://cdn.jsdelivr.net/gh/${RAMA}@cordel-datos/`;
export const FUENTES = { w: 'Wikipedia', s: 'Wikisource', e: 'El Pensante', h: 'Relato con IA', a: 'Colección Cordel' };

export let items = [], porId = new Map(), generado = '', relatos = null;
/** El APK trae todos los textos adentro: estas lecturas no necesitan señal. */
export const incluidas = new Set();
const APK = !!window.AndroidCordel;
const plazo = ms => AbortSignal.timeout(ms);
const json = async (u, ms = 12000) => { const r = await fetch(u, { signal: plazo(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

function usar(c) { items = c.items; generado = c.generado; relatos = c.relatos || null; porId = new Map(items.map(x => [x.id, x])); }
export const item = id => porId.get(id) || S.extra[id];

/** Muestra lo que haya en el equipo y luego busca novedades. avisar(true) si llegó un catálogo más nuevo. */
export async function iniciar(avisar) {
  if (APK) try { const c = await json('./datos/catalogo.json'); for (const i of c.items) if (i.f !== 'e') incluidas.add(i.id); usar(c); } catch { /* APK sin lecturas incluidas */ }
  const local = await db.leer('kv', 'catalogo');
  if (local?.items?.length && local.generado > generado) usar(local);
  else if (!items.length) try { usar(await json('./datos/catalogo.json')); } catch { /* sin semilla: se espera a la red */ }
  const red = (async () => {
    for (const u of [CRUDO, CDN]) try {
      const c = await json(u + 'catalogo.json', 20000);
      if (c.items?.length && c.generado > generado) { await db.poner('kv', 'catalogo', c).catch(() => {}); usar(c); avisar?.(true); return; }
      avisar?.(false); return;
    } catch { /* siguiente origen */ }
    avisar?.(false);
  })();
  if (!items.length) await red;
}

/* ---- textos ---- */
const sitio = it => it.f === 's' ? 'wikisource' : 'wikipedia';
async function enVivo(it) {
  const q = new URLSearchParams({ action: 'parse', format: 'json', formatversion: '2', origin: '*', prop: 'text', disableeditsection: '1', disabletoc: '1', redirects: '1' });
  if (/^[ws]\d+$/.test(it.id)) { q.set('pageid', it.id.slice(1)); q.delete('redirects'); } else q.set('page', it.t);
  const j = await json(`https://es.${sitio(it)}.org/w/api.php?${q}`, 20000); if (j.error) throw new Error(j.error.info);
  const d = new DOMParser().parseFromString(j.parse.text, 'text/html');
  return extraer(d.querySelector('.mw-parser-output') || d.body);
}
export async function texto(it, guardarlo = true) {
  const g = await db.leer('textos', it.id), vigente = x => it.f !== 'a' || !it.rev || x.rev === it.rev; // la colección propia se corrige: se busca la última versión
  if (g?.b?.length && (vigente(g) || !navigator.onLine)) return g.b;
  let x, viejo = g?.b?.length ? g : null;
  if (it.f !== 'r') {
    const cdn = () => json(`${CDN}textos/${it.id}.json`), crudo = () => json(`${CRUDO}textos/${it.id}.json`), adentro = () => json(`./datos/textos/${it.id}.json`), vivo = async () => ({ b: await enVivo(it) }), wiki = it.f === 'w' || it.f === 's';
    const orden = !porId.has(it.id) ? (wiki ? [vivo] : []) : it.f === 'a' ? [crudo, cdn, adentro] : wiki ? [cdn, crudo, adentro, vivo] : [cdn, crudo, adentro];
    if (orden.includes(adentro) && (!navigator.onLine || incluidas.has(it.id))) orden.unshift(...orden.splice(orden.indexOf(adentro), 1)); // primero lo que ya está en el equipo
    for (const f of orden) try { const y = await f(); if (!y.b?.length) continue; if (vigente(y)) { x = y; break; } viejo ||= y; } catch { /* siguiente origen */ }
  }
  x ||= viejo; if (!x) throw new Error(navigator.onLine ? 'No se pudo traer el texto. Prueba de nuevo en un momento.' : 'Esta lectura no está en tu mochila y ahora no tienes conexión.');
  if (guardarlo) db.poner('textos', it.id, { b: x.b, rev: x.rev, uso: Date.now() }).catch(() => {});
  return x.b;
}
/** Borra textos abiertos hace tiempo que no están guardados ni en la mochila. */
export async function limpiarTextos(max = 150) {
  const ids = (await db.claves('textos')).filter(id => !S.mochila.ids[id] && !S.guardados[id] && !String(id).startsWith('r') && !(S.prog[id]?.p > .02));
  if (ids.length > max) for (const id of ids.slice(0, ids.length - max)) await db.quitar('textos', id);
}

/* ---- búsqueda ---- */
export const llano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function buscar(q) {
  const p = llano(q).split(/\s+/).filter(x => x.length > 1); if (!p.length) return [];
  const r = [];
  for (const it of [...items, ...Object.values(S.extra)]) {
    const t = llano(it.t), a = llano(it.a), d = llano(it.d); let pts = 0;
    for (const w of p) { const x = t.startsWith(w) ? 6 : t.includes(w) ? 4 : a.includes(w) ? 3 : d.includes(w) ? 1 : 0; if (!x) { pts = 0; break; } pts += x; }
    if (pts) r.push([pts + Math.min(1, (it.v || 0) / 1e5), it]);
  }
  return r.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
export async function buscarWikipedia(q, n = 12) {
  const j = await json('https://es.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search', gsrsearch: q, gsrlimit: String(n), gsrnamespace: '0', prop: 'pageimages|extracts|info', piprop: 'thumbnail|name', pithumbsize: '960', pilimit: '50', exintro: '1', explaintext: '1', exsentences: '2', exlimit: '20' }), 15000);
  return (j.query?.pages || []).sort((a, b) => a.index - b.index).map(p => {
    const ya = porId.get('w' + p.pageid); if (ya) return ya;
    const it = { id: 'w' + p.pageid, f: 'w', t: p.title, k: [tantea(p.title + ' ' + (p.extract || ''))], d: resumen([['p', p.extract || '']]), u: 'https://es.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')), m: Math.max(1, Math.round(p.length / 2600)) };
    if (p.thumbnail && !/\.svg/i.test(p.thumbnail.source)) { it.i = p.thumbnail.source; it.if = p.pageimage; it.iw = p.thumbnail.width; it.ih = p.thumbnail.height; }
    return it;
  });
}
const PISTAS = [['fantasmas', /fantasm|espectr|embruj|encantad|poltergeist|médium|exorcis/i], ['ovnis', /ovni|extraterrestre|platillo|ufolog/i], ['peru', /per[uú]|inca\b|amaz[oó]n|iquitos|andin/i], ['leyendas', /leyenda|mitolog|folclore|dios |diosa|criatura/i], ['misterios', /misteri|desaparec|enigma|maldici/i],
  ['animales', /especie|animal|mam[ií]fero|ave |pez|reptil|insecto/i], ['civilizaciones', /imperio|civilizaci|antigu|arqueol|cultura/i], ['ciencia', /f[ií]sica|qu[ií]mic|estrella|planeta|universo|teor[ií]a|biolog/i], ['personajes', /\(\w+[^)]*\d{3,4}|naci[oó]|fue un|fue una/i]];
const tantea = t => PISTAS.find(([, r]) => r.test(t))?.[0] || 'curiosidades';

/** Guarda la ficha de una lectura que no está en el catálogo, para reencontrarla después. */
export function recordar(it) { if (!porId.has(it.id) && !S.extra[it.id]) { S.extra[it.id] = it; guardar(); } }
export function ajustarMinutos(it, b) { const m = minutos(palabras(b)); if (S.extra[it.id] && S.extra[it.id].m !== m) { S.extra[it.id].m = m; guardar(); } return m; }

/* ---- qué mostrar ---- */
export const temasElegidos = todos => S.aj.temas.length ? todos.filter(t => S.aj.temas.includes(t)) : todos;
export function gusto() { // temas que terminas con más frecuencia
  const g = {}; for (const id of Object.keys(S.leidos)) for (const t of item(id)?.k || []) g[t] = (g[t] || 0) + 1; return g;
}
/** Orden al azar pero estable durante el día; lo no leído va primero y El Pensante se intercala. */
export function mezclar(lista, sal, n = 14) {
  const puntos = it => { const r = azar(sal + it.id)(); return (S.leidos[it.id] ? 2 : 0) + (S.prog[it.id]?.p > .03 ? .5 : 0) + r - (it.i ? .12 : 0) - Math.min(.25, Math.log10((it.v || 1) + 1) / 24); };
  const o = lista.map(it => [puntos(it), it]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const libres = o.filter(i => i.f !== 'e'), citas = o.filter(i => i.f === 'e'), r = [];
  while (r.length < n && (libres.length || citas.length)) r.push((r.length % 4 === 3 && citas.length ? citas : libres.length ? libres : citas).shift());
  return r;
}
export const esNoche = () => { const h = new Date().getHours(); return h >= 18 || h < 5; };
export function lecturaDelDia(temas, sal, noche = esNoche()) {
  const g = gusto();
  const c = items.filter(i => i.f !== 'e' && !S.leidos[i.id] && i.k.some(t => temas.includes(t)) && (i.m >= 3 || i.f === 'a') && i.m <= 35 && (i.i || i.g || i.f === 's'));
  let mejor, max = -1;
  for (const i of c) { const t = i.k.find(k => temas.includes(k)); let p = azar(sal + i.id)() * (1 + Math.min(.4, (g[t] || 0) * .05)); if (i.f === 'h' || i.f === 'a') p *= 1.3; if (noche && ['selva', 'fantasmas', 'cuentos', 'misterios', 'leyendas'].includes(t)) p *= 1.25; if (p > max) { max = p; mejor = i; } }
  return mejor;
}
/** Lecturas de las próximas noches para el aviso; coinciden con la portada de Hoy. */
export function agenda(n) {
  const temas = temasElegidos(Object.keys(TEMAS)), r = [];
  for (let i = 0; i < n; i++) { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + i); const f = dia(d), it = lecturaDelDia(temas, f, true); if (it) r.push({ f, id: it.id, t: it.t, d: (it.d || '').slice(0, 150) }); }
  return r;
}
export function parecidas(it, n = 6) {
  const pal = new Set(llano(it.t + ' ' + it.d).split(/[^a-zñ]+/).filter(x => x.length > 5));
  return items.filter(x => x.id !== it.id && !S.leidos[x.id] && x.k.some(k => it.k.includes(k)))
    .map(x => [llano(x.t + ' ' + x.d).split(/[^a-zñ]+/).filter(w => pal.has(w)).length + (it.a && it.a === x.a ? 1.5 : 0) + (x.f !== 'e' ? .6 : 0) + (semilla(it.id + x.id) % 100) / 100, x])
    .sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
}

/* ---- imágenes ---- */
export const miniatura = (u, w) => { const m = u?.match(/\/(\d+)px-[^/]+$/); return m && +m[1] > w ? u.replace(/\/\d+px-([^/]+)$/, `/${w}px-$1`) : u; };
const urls = new Map();
export async function imagenLocal(id) { if (urls.has(id)) return urls.get(id); const b = await db.leer('imgs', id); const u = b ? URL.createObjectURL(b) : ''; if (u) urls.set(id, u); return u; }

/* ---- mochila: lecturas completas para cuando no hay señal ---- */
export function candidatas(n, temas) {
  const sal = 'mochila' + new Date().toDateString(), porTema = temas.map(t => mezclar(items.filter(i => i.f !== 'e' && i.k.includes(t) && !S.leidos[i.id] && !S.mochila.ids[i.id]), sal + t, 60)), r = [], ya = new Set();
  for (let i = 0; r.length < n && i < 60; i++) for (const l of porTema) { const x = l[i]; if (x && !ya.has(x.id) && r.length < n) { ya.add(x.id); r.push(x); } }
  return r;
}
export async function empacar(it) {
  const b = await texto(it); let peso = new Blob([JSON.stringify(b)]).size;
  if (it.i) try { const r = await fetch(miniatura(it.i, 500), { mode: 'cors', signal: plazo(15000) }); if (r.ok) { const bl = await r.blob(); await db.poner('imgs', it.id, bl); peso += bl.size; } } catch { /* la lectura vale igual sin foto */ }
  S.mochila.ids[it.id] = peso; guardar(); return peso;
}
export async function desempacar(id) { delete S.mochila.ids[id]; guardar(); await db.quitar('imgs', id); if (!S.guardados[id]) await db.quitar('textos', id); }
