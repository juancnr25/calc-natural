/* Recolector de Cordel. Corre en GitHub Actions y deja en SALIDA:
   catalogo.json          lista de lecturas (título, resumen, tema, imagen, minutos)
   textos/<id>.json       texto completo, solo de fuentes libres (Wikipedia CC BY-SA, Wikisource)
   informe.json           qué entró, qué falló y por qué */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseHTML } from 'linkedom';
import { extraer, palabras, minutos, resumen, recortar, limpiar, FOTO, VERSION_EXTRACTOR } from '../cordel/extractor.js';
import { TEMAS, CUENTOS, PENSANTE, NOMBRES } from './fuentes.mjs';

const SALIDA = path.resolve(process.env.SALIDA || './salida');
const POR_CATEGORIA = +process.env.POR_CATEGORIA || 10;   // en la primera pasada
const NUEVOS_POR_DIA = +process.env.NUEVOS_POR_DIA || 14; // en cada pasada diaria
const VERSION = 3; // al subirla, el catálogo se rehace desde cero
const TOPE = 2400, TOPE_PENSANTE = 900, FRAGMENTO = 170;
const AGENTE = 'CordelLector/1.0 (https://github.com/juancnr25/calc-natural; lector personal)';
const HOY = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); // fecha de Lima

const espera = ms => new Promise(r => setTimeout(r, ms));
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 10);
const leer = async (f, d) => { try { return JSON.parse(await fs.readFile(path.join(SALIDA, f), 'utf8')); } catch { return d; } };
const escribir = (f, x) => fs.writeFile(path.join(SALIDA, f), JSON.stringify(x));
const informe = { fecha: HOY, wikipedia: { nuevos: 0, hallados: [], faltan: [], cortos: [], errores: [] }, wikisource: { nuevos: 0, faltan: [], cortos: [], errores: [] }, pensante: { nuevos: 0, paginas: 0, errores: [] } };

async function bajar(url, { intentos = 3, tipo = 'json' } = {}) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': AGENTE, 'accept-language': 'es' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 429 || r.status >= 500) { ultimo = new Error('HTTP ' + r.status); await espera((+r.headers.get('retry-after') || 5 * (i + 1)) * 1000); continue; }
      if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return tipo === 'json' ? await r.json() : await r.text();
    } catch (e) { if (e.status) throw e; ultimo = e; await espera(2000 * (i + 1)); }
  }
  throw ultimo;
}
async function api(sitio, p) {
  for (let i = 0; ; i++) {
    const j = await bajar(`https://es.${sitio}.org/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...p }));
    if (!j.error) return j;
    if (j.error.code !== 'maxlag' || i > 5) throw new Error(j.error.info || j.error.code);
    await espera(5000 * (i + 1)); // los servidores piden esperar
  }
}

/* ---------- Wikipedia y Wikisource ---------- */
const RUIDO_TITULO = /^(Anexo|Portal|Plantilla|Categoría):|\((película|serie|telenovela|miniserie|álbum|canción|sencillo|banda|grupo|novela|videojuego|libro|manga|anime|episodio|programa|desambiguación|músic|cantante|futbolista|actor|actriz|cómic|personaje|cuento|franquicia|luchador)[^)]*\)|suicid|violaci|masacre|aokigahara|aborto|abuso ritual|adrenocromo|jenkem|niños de la guerra|primera intervención|^blondi$|yavin|hurtado|menstruaci|problema del mal|american horror|snuff|frank cuesta|restauracionismo|apostas[ií]a|strigiformes|tecolote|^animación$|planificación inversa/i;
const RUIDO_DESC = /\b(película|serie de televisión|telenovela|videojuego|álbum|canción|sencillo|episodio|novela|historieta|banda|programa de televisión|página de desambiguación|libro|manga|anime|personaje de|luchador|futbolista|actriz|actor)\b/i;

async function fichas(sitio, titulos) {
  const res = [], faltan = [];
  for (let i = 0; i < titulos.length; i += 50) {
    // la API reparte imágenes y visitas en varias entregas: se siguen todas y se juntan por página
    const juntas = new Map(); let cont = {};
    for (let v = 0; v < 12 && cont; v++) {
      const j = await api(sitio, { action: 'query', titles: titulos.slice(i, i + 50).join('|'), redirects: '1', prop: 'info|pageimages|pageprops|description|pageviews', piprop: 'thumbnail|name', pithumbsize: '960', pilimit: '50', pvipdays: '30', ppprop: 'disambiguation', ...cont });
      for (const p of j.query?.pages || []) { const a = juntas.get(p.title); juntas.set(p.title, a ? { ...a, ...p, pageviews: { ...a.pageviews, ...p.pageviews } } : p); }
      cont = j.continue; await espera(200);
    }
    for (const p of juntas.values()) (p.missing || p.invalid || p.pageprops?.disambiguation !== undefined) ? faltan.push(p.title) : res.push(p);
  }
  return { res, faltan };
}
async function deCategoria(sitio, cat, tope = 200) {
  const j = await api(sitio, { action: 'query', generator: 'categorymembers', gcmtitle: 'Categoría:' + cat, gcmtype: 'page', gcmnamespace: '0', gcmlimit: String(tope), prop: 'info|description' });
  await espera(250);
  return (j.query?.pages || []).filter(p => !RUIDO_TITULO.test(p.title) && !RUIDO_DESC.test(p.description || '') && p.length > 4500).map(p => p.title);
}
const vistas = p => Object.values(p.pageviews || {}).reduce((a, b) => a + (b || 0), 0);

async function texto(sitio, p) {
  const j = await api(sitio, { action: 'parse', pageid: String(p.pageid), prop: 'text|revid', disableeditsection: '1', disabletoc: '1' });
  const { document } = parseHTML(`<!doctype html><html><body>${j.parse.text}</body></html>`);
  return extraer(document.querySelector('.mw-parser-output') || document.body);
}

let previo = await leer('catalogo.json', { items: [], cursor: {} });
if (previo.version !== VERSION) previo = { items: [], cursor: {} };
const mapa = new Map(previo.items.map(x => [x.id, x]));
const primera = previo.items.length < 50;
await fs.mkdir(path.join(SALIDA, 'textos'), { recursive: true });

const nombre = (sitio, t) => NOMBRES[t] || (sitio === 'wikisource' ? t.split('/').pop().replace(/\s*\((?!Más)[^)]*\)$/, '') : t.replace(/\s*\([^)]*\)$/, ''));

async function agregar(sitio, f, p, temas, autor, minPalabras) {
  const id = f + p.pageid, rep = sitio === 'wikipedia' ? informe.wikipedia : informe.wikisource, ant = mapa.get(id);
  if (ant) { for (const t of temas) if (!ant.k.includes(t)) ant.k.push(t); }
  if (ant && ant.rev === p.lastrevid && ant.x === VERSION_EXTRACTOR) { ant.v = vistas(p) || ant.v; return true; }
  try {
    const b = await texto(sitio, p); await espera(220);
    const n = palabras(b);
    if (n < minPalabras) { rep.cortos.push(`${p.title} (${n})`); mapa.delete(id); return false; }
    const img = (p.thumbnail?.source || '').split('?')[0];
    const it = { id, f, t: nombre(sitio, p.title), k: ant?.k || [...temas], d: resumen(b), u: `https://es.${sitio}.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, m: minutos(n), v: vistas(p), n: ant?.n || HOY, rev: p.lastrevid, x: VERSION_EXTRACTOR };
    if (autor) it.a = autor;
    if (FOTO.test(img) && !/\.svg/i.test(img)) { it.i = img; it.if = p.pageimage; it.iw = p.thumbnail.width; it.ih = p.thumbnail.height; }
    mapa.set(id, it);
    await escribir(`textos/${id}.json`, { id, t: it.t, a: it.a, u: it.u, f, b });
    if (!ant) rep.nuevos++;
    return true;
  } catch (e) { rep.errores.push(`${p.title}: ${e.message}`); return !!ant; }
}

const llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Un título que cambió de nombre: vale el primer resultado que contenga todas sus palabras. */
async function parecido(t) {
  const limpio = t.replace(/\([^)]*\)/g, '').trim(), pal = llano(limpio).split(' ').filter(x => x.length > 3); if (pal.length < 2) return null;
  try {
    const j = await api('wikipedia', { action: 'query', list: 'search', srsearch: `intitle:${pal.join(' intitle:')}`, srlimit: '5', srnamespace: '0' }); await espera(200);
    const c = (j.query?.search || []).find(x => pal.every(w => llano(x.title).includes(w)) && !RUIDO_TITULO.test(x.title) && x.title.length < limpio.length + 26);
    return c ? (await fichas('wikipedia', [c.title])).res[0] || null : null;
  } catch { return null; }
}

async function wikipedia() {
  const enCategorias = new Map();
  for (const [tema, def] of Object.entries(TEMAS)) {
    const { res, faltan } = await fichas('wikipedia', [...new Set(def.articulos)]);
    for (const t of faltan) { const x = await parecido(t); if (x && !res.some(p => p.pageid === x.pageid)) { res.push(x); informe.wikipedia.hallados.push(`${t} = ${x.title}`); } else if (!x) informe.wikipedia.faltan.push(`${tema}: ${t}`); }
    for (const p of res) if (!RUIDO_TITULO.test(p.title)) await agregar('wikipedia', 'w', p, [tema], '', 200);
    for (const c of [...def.categorias, ...(primera ? [] : def.diarias || [])]) {
      try {
        const ts = await deCategoria('wikipedia', c);
        if (!ts.length) { informe.wikipedia.faltan.push(`${tema}: Categoría:${c}`); continue; }
        const f = (await fichas('wikipedia', ts)).res.sort((a, b) => vistas(b) - vistas(a));
        if (primera) for (const p of f.slice(0, POR_CATEGORIA)) await agregar('wikipedia', 'w', p, [tema], '', 450);
        for (const p of f) { const x = enCategorias.get(p.pageid) || { p, temas: new Set() }; x.temas.add(tema); enCategorias.set(p.pageid, x); }
      } catch (e) { informe.wikipedia.errores.push(`Categoría:${c}: ${e.message}`); }
    }
    console.log(`${tema}: ${[...mapa.values()].filter(x => x.k.includes(tema)).length} lecturas`);
  }
  // cada día entran las más leídas que todavía no estaban, repartidas entre temas
  if (!primera && mapa.size < TOPE) {
    const libres = [...enCategorias.values()].filter(x => !mapa.has('w' + x.p.pageid)).sort((a, b) => vistas(b.p) - vistas(a.p));
    const cupo = {}; let n = 0;
    for (const x of libres) {
      if (n >= NUEVOS_POR_DIA) break;
      const t = [...x.temas][0]; if ((cupo[t] || 0) >= 2) continue;
      if (await agregar('wikipedia', 'w', x.p, [...x.temas], '', 450)) { cupo[t] = (cupo[t] || 0) + 1; n++; }
    }
  }
}

async function wikisource() {
  const autor = new Map(), titulos = [];
  for (const [c, a] of CUENTOS.categorias) {
    try { const ts = await deCategoria('wikisource', c); if (!ts.length) informe.wikisource.faltan.push('Categoría:' + c); for (const t of ts) { titulos.push(t); if (a) autor.set(t, a); } }
    catch (e) { informe.wikisource.errores.push(`Categoría:${c}: ${e.message}`); }
  }
  const { res, faltan } = await fichas('wikisource', [...new Set(titulos)]);
  const vistos = new Set();
  for (const p of res) { vistos.add(p.pageid); const a = autor.get(p.title); await agregar('wikisource', 's', p, temasCuento(a), a, 500); }
  informe.wikisource.faltan.push(...faltan);
  for (const [t, a] of CUENTOS.titulos) {
    try {
      // el buscador resuelve títulos con sufijo, como "El beso (Bécquer)" o "Tradiciones peruanas/El encapuchado"
      const ap = a.split(' ').pop();
      const j = await api('wikisource', { action: 'query', generator: 'search', gsrsearch: `intitle:"${t}" "${ap}"`, gsrlimit: '6', gsrnamespace: '0', prop: 'info' });
      await espera(200);
      const pelado = s => llano(s.split('/').pop().replace(/\([^)]*\)/g, ''));
      const c = (j.query?.pages || []).filter(p => pelado(p.title) === llano(t)).sort((x, y) => y.length - x.length)[0];
      if (!c) { informe.wikisource.faltan.push(`${t} (${a})`); continue; }
      if (vistos.has(c.pageid)) { const it = mapa.get('s' + c.pageid); if (it && !it.a) it.a = a; continue; }
      vistos.add(c.pageid);
      const f = (await fichas('wikisource', [c.title])).res[0]; if (f) await agregar('wikisource', 's', f, temasCuento(a), a, 500);
    } catch (e) { informe.wikisource.errores.push(`${t}: ${e.message}`); }
  }
}
const temasCuento = a => ['Ricardo Palma', 'Clemente Palma', 'Abraham Valdelomar'].includes(a) ? ['cuentos', 'peru'] : ['cuentos'];

/* ---------- El Pensante: título, fragmento y enlace ---------- */
async function reglas() {
  const t = await bajar(PENSANTE.base + '/robots.txt', { tipo: 'texto' });
  const no = []; let mio = false;
  for (const l of t.split('\n')) {
    const m = l.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (!m) continue;
    if (/user-agent/i.test(m[1])) mio = m[2] === '*'; else if (mio && /^disallow$/i.test(m[1]) && m[2]) no.push(new RegExp('^' + m[2].replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*/g, '.*')));
  }
  return ruta => !no.some(r => r.test(ruta));
}
const FANTASMAL = /fantasm|espectr|embrujad|encantad|aparicion|poltergeist|esp[ií]ritus?\b|demonio|exorcis|ouija|maldit|maldici|ánimas|sobrenatural/i;

function tarjetas(html) {
  const { document } = parseHTML(html), vistos = new Map();
  for (const a of document.querySelectorAll('h1 a, h2 a, h3 a, h4 a, article a[rel="bookmark"], .entry-title a')) {
    let u; try { u = new URL(a.getAttribute('href'), PENSANTE.base); } catch { continue; }
    if (u.hostname.replace(/^www\./, '') !== 'elpensante.com' || !/^\/[a-z0-9-]{6,}\/?$/i.test(u.pathname) || /^\/(category|tag|page|author|aviso-legal|contacto|politica)/.test(u.pathname)) continue;
    const t = limpiar(a.textContent || a.getAttribute('title') || ''); if (t.length < 8 || vistos.has(u.pathname)) continue;
    let caja = a.closest('article, .post, .hentry, li') || a.parentElement?.parentElement, frag = '';
    const ps = caja ? [...caja.querySelectorAll('.entry-summary, .entry-content, .excerpt, .post-excerpt, p')].map(x => limpiar(x.textContent)).filter(x => x.length > 40 && x !== t) : [];
    if (ps.length) frag = recortar(ps[0].replace(/^Introducción:?\s*/i, '').replace(/\s*(\[…\]|\[\.\.\.\]|Leer más.*|Seguir leyendo.*)$/i, ''), FRAGMENTO);
    vistos.set(u.pathname, { u: PENSANTE.base + u.pathname.replace(/\/?$/, '/'), t, d: frag });
  }
  return [...vistos.values()];
}

async function pensante() {
  for (const [r, t, d, k] of PENSANTE.elegidos) { const u = `${PENSANTE.base}/${r}/`, id = 'e' + hash(u); if (!mapa.has(id)) { mapa.set(id, { id, f: 'e', t, k, d, u, n: HOY }); informe.pensante.nuevos++; } }
  let puede; try { puede = await reglas(); } catch (e) { informe.pensante.errores.push('robots.txt: ' + e.message + '. No se consulta el sitio.'); return; }
  previo.cursor ||= {};
  for (const [sec, tema] of Object.entries(PENSANTE.secciones)) {
    const cur = previo.cursor[sec] || 1;
    const paginas = cur === 1 ? [1, 2, 3, 4] : [1, cur + 1];
    for (const n of paginas) {
      const ruta = `/category/${sec}/` + (n > 1 ? `page/${n}/` : '');
      if (!puede(ruta)) { informe.pensante.errores.push(ruta + ' no permitido por robots.txt'); break; }
      try {
        const html = await bajar(PENSANTE.base + ruta, { tipo: 'texto', intentos: 2 }), ts = tarjetas(html); informe.pensante.paginas++;
        if (!ts.length) { informe.pensante.errores.push(`${ruta}: sin titulares (${html.length} caracteres)`); break; }
        for (const x of ts) {
          const id = 'e' + hash(x.u), ant = mapa.get(id), k = FANTASMAL.test(x.t) ? ['fantasmas', tema] : [tema];
          if (ant) { for (const t of k) if (!ant.k.includes(t)) ant.k.push(t); continue; }
          if ([...mapa.values()].filter(i => i.f === 'e').length >= TOPE_PENSANTE) continue;
          mapa.set(id, { id, f: 'e', t: x.t, k, d: x.d, u: x.u, n: HOY }); informe.pensante.nuevos++;
        }
        if (n > 1) previo.cursor[sec] = Math.max(previo.cursor[sec] || 1, n);
      } catch (e) { informe.pensante.errores.push(`${ruta}: ${e.message}`); if (e.status === 403) return; break; }
      await espera(3500); // una página cada 3,5 s para no cargar el sitio
    }
  }
}

console.time('total');
await wikipedia().catch(e => informe.wikipedia.errores.push('general: ' + e.stack));
await wikisource().catch(e => informe.wikisource.errores.push('general: ' + e.stack));
await pensante().catch(e => informe.pensante.errores.push('general: ' + e.stack));

// ¿las fotos responden y se pueden guardar sin conexión?
for (const [n, re] of [['miniatura', /thumb\.wikimedia/], ['original', /upload\.wikimedia/]]) {
  const x = [...mapa.values()].find(i => re.test(i.i || '')); if (!x) continue;
  for (const u of [x.i, x.i.replace(/\/\d+px-([^/]+)$/, '/330px-$1')]) try { const r = await fetch(u, { headers: { 'user-agent': AGENTE, origin: 'https://juancnr25.github.io' } }); (informe.fotos ||= []).push(`${n}: HTTP ${r.status}, CORS ${r.headers.get('access-control-allow-origin')}, ${r.headers.get('content-type')}, ${u}`); } catch (e) { (informe.fotos ||= []).push(`${n}: ${e.message}`); }
}

// el orden dentro del catálogo alterna temas para que cualquier recorte salga variado
const items = [...mapa.values()].sort((a, b) => (b.n > a.n) - (b.n < a.n) || (b.v || 0) - (a.v || 0));
if (items.length < 50) { console.error(JSON.stringify(informe, null, 1)); throw new Error('El catálogo salió casi vacío: no se publica.'); }
await escribir('catalogo.json', { version: VERSION, generado: new Date().toISOString(), cursor: previo.cursor, items });
await fs.writeFile(path.join(SALIDA, 'informe.json'), JSON.stringify({ ...informe, total: items.length, porFuente: Object.fromEntries(['w', 's', 'e'].map(f => [f, items.filter(i => i.f === f).length])) }, null, 1));
// textos que ya no están en el catálogo
for (const f of await fs.readdir(path.join(SALIDA, 'textos'))) if (!mapa.has(f.replace('.json', ''))) await fs.unlink(path.join(SALIDA, 'textos', f));
console.timeEnd('total');
console.log(await fs.readFile(path.join(SALIDA, 'informe.json'), 'utf8'));
