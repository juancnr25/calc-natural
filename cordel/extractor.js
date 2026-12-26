/* Convierte el HTML de Wikipedia y Wikisource en bloques limpios de lectura.
   Lo usan la app (navegador) y el recolector (Node con linkedom): cualquier cambio vale para los dos.
   Si cambias el resultado, sube VERSION_EXTRACTOR para que el recolector rehaga los textos.

   Bloques:  ['p', texto]  ['h', nivel, texto]  ['l', [textos], ordenada]  ['q', texto]  ['v', verso]  ['i', src, ancho, alto, pie, ficha]
   Dentro del texto, \u0002…\u0003 marca cursiva y \u0004…\u0005 negrita. */
export const VERSION_EXTRACTOR = 7;

const FUERA = ['style', 'script', 'link', 'meta', 'table', 'audio', 'video', 'noscript', 'input', 'button',
  'sup.reference', '.reference', '.references', '.mw-references-wrap', '.reflist', '.listaref', '.mw-editsection', '.mw-cite-backlink',
  '.infobox', '.navbox', '.hatnote', '.metadata', '.noprint', '.toc', '#toc', '.mw-empty-elt', '.ambox', '.rellink', '.sistersitebox',
  '.gallery', '.mw-kartographer-maplink', '.mw-kartographer-map', '.coordinates', '#coordinates', '.geo', '.mw-indicators', '.navigation-not-searchable',
  '.ws-noexport', '.ws-header', '.ws-pagenum', '.pagenum', '.numeropagina', '#headerContainer', '.headertemplate', '.encabezado', '.licenseContainer',
  '.licencia', '.licensetpl', '.AP', '.error', '.mw-parser-output-hidden', '.plainlinks'].join(',');

const CIERRE = /^(referencias?|v[eé]ase tambi[eé]n|enlaces externos|bibliograf[ií]a.*|notas?( y referencias)?|referencias y notas|fuentes|lecturas? (adicional(es)?|recomendadas?|complementarias?)|otras lecturas|para saber m[aá]s|filmograf[ií]a|discograf[ií]a|galer[ií]a.*|citas y referencias|literatura|enlaces|obras citadas)$/i;

const SUPER = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '-': '⁻', '−': '⁻', '+': '⁺' };
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
const mapa = (t, m) => [...t].every(c => m[c]) ? [...t].map(c => m[c]).join('') : t;

/** Originales en upload., miniaturas en thumb. (Wikimedia las separó en 2026). */
export const FOTO = /^https:\/\/(upload|thumb)\.wikimedia\.org\//;

const es = (n, sel) => n.matches ? n.matches(sel) : false;
const oculto = n => /display:\s*none/i.test(n.getAttribute?.('style') || '');

function enLinea(nodo, verso) {
  let s = '';
  for (const n of nodo.childNodes) {
    if (n.nodeType === 3) { s += verso ? n.textContent.replace(/\s*\n\s*/g, ' ') : n.textContent; continue; }
    if (n.nodeType !== 1 || es(n, FUERA)) continue;
    if (oculto(n)) { const c = n.textContent.trim(); if (/^[A-ZÁÉÍÓÚÑ]$/.test(c)) s += c; continue; } // letra capital dibujada: el texto va oculto
    const t = n.tagName.toUpperCase();
    if (t === 'BR') { s += verso ? '\n' : ' '; continue; }
    if (t === 'IMG') { const c = (n.getAttribute('alt') || '').trim(); if (/^[A-ZÁÉÍÓÚÑ]$/.test(c)) s += c; continue; }
    if (t === 'FIGURE') continue;
    if (es(n, '.mwe-math-element')) {
      const f = (n.querySelector('img')?.getAttribute('alt') || '').replace(/^\{\\displaystyle\s*/, '').replace(/\}$/, '').trim();
      s += f && f.length < 26 && !/\\/.test(f) ? f : ' [fórmula] '; continue;
    }
    const d = enLinea(n, verso);
    if (!d.trim()) { s += d; continue; }
    if (t === 'SUP') s += mapa(d.trim(), SUPER);
    else if (t === 'SUB') s += mapa(d.trim(), SUB);
    else if (t === 'I' || t === 'EM') s += '\u0002' + d + '\u0003';
    else if (t === 'B' || t === 'STRONG') s += '\u0004' + d + '\u0005';
    else s += d;
  }
  return s;
}

export const sinMarcas = t => String(t).replace(/[\u0002-\u0005]/g, '');

export function limpiar(t, verso) {
  let s = t.replace(/[\u200b\u200e\u200f\u2060\ufeff\u00ad]/g, '').replace(/\u00a0|\u202f/g, ' ')
    .replace(/\[[\u0002-\u0005]*(cita requerida|¿?cu[aá]ndo\??|¿?qui[eé]n(es)?\??|¿?d[oó]nde\??|¿?cu[aá]l(es)?\??|¿?por qué\??|\d+|nota \d+|n\. \d+|[a-z])[\u0002-\u0005]*\]/gi, '')
    .replace(/https?:\/\/[^\s)]+/g, '').replace(/\{\{\{\d+\}\}\}/g, '');
  s = verso ? s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  return s.replace(/\(\s*[;,:]*\s*\)/g, '').replace(/\(\s*[;,]\s*/g, '(').replace(/ +([,.;:!?)\]»])/g, '$1').replace(/([(¿¡«]) +/g, '$1')
        .replace(/([a-záéíóúñ]{3}[.!?])(?=[A-ZÁÉÍÓÚÑ¿¡][a-záéíóúñ]*\s)/g, '$1 ').replace(/ {2,}/g, ' ').replace(/\u0002\s*\u0003|\u0004\s*\u0005/g, '').trim();
}

function figura(n) {
  const img = n.querySelector('img'); if (!img) return null;
  let src = (img.getAttribute('src') || '').split('?')[0];
  if (src.startsWith('//')) src = 'https:' + src;
  if (!FOTO.test(src)) return null;
  const w = +img.getAttribute('width') || 0, h = +img.getAttribute('height') || 0;
  if (w < 100 || h < 70) return null;
  const pie = n.querySelector('figcaption, .thumbcaption');
  const ref = n.querySelector('a[href*="Archivo:"], a[href*="File:"]')?.getAttribute('href') || '';
  const archivo = ref.split(/(?:Archivo|File):/)[1];
  return ['i', src, w, h, pie ? limpiar(enLinea(pie)) : '', archivo ? 'https://commons.wikimedia.org/wiki/File:' + archivo.split(/[?#]/)[0] : ''];
}

/** raiz: elemento que contiene el HTML devuelto por action=parse. */
export function extraer(raiz, { maxImagenes = 8 } = {}) {
  const out = []; let imgs = 0, saltar = 0, suelto = '';
  const meter = b => { soltar(); if (!saltar) out.push(b); };
  const soltar = () => { const t = limpiar(suelto); suelto = ''; if (t && !saltar && sinMarcas(t).length > 1) out.push(['p', t]); };
  const BLOQUE = /^(P|DIV|SECTION|ARTICLE|H[1-6]|UL|OL|DL|DD|DT|BLOCKQUOTE|FIGURE|CENTER|TABLE|HR|PRE|POEM|LI)$/;

  const titulo = (n, nivel) => {
    soltar();
    const t = sinMarcas(limpiar(enLinea(n))); if (!t) return;
    if (saltar && nivel <= saltar) saltar = 0;
    if (!saltar && CIERRE.test(t)) { saltar = nivel; return; }
    if (!saltar) out.push(['h', Math.min(Math.max(nivel, 2), 4), t]);
  };

  const ver = nodo => {
    for (const n of nodo.childNodes) {
      if (n.nodeType === 3) { if (n.textContent.trim() || suelto) suelto += n.textContent; continue; }
      if (n.nodeType !== 1 || es(n, FUERA) || oculto(n)) continue;
      const t = n.tagName.toUpperCase();
      if (!BLOQUE.test(t)) {
        if (t === 'BR') { if (/\n$/.test(suelto)) soltar(); else suelto += '\n'; continue; }
        // un <span> puede envolver párrafos enteros en Wikisource
        if (n.querySelector('p,div,h2,h3,ul,blockquote')) { ver(n); continue; }
        const caja = n.ownerDocument.createElement('span'); caja.appendChild(n.cloneNode(true)); suelto += enLinea(caja); continue;
      }
      soltar();
      if (/^H[1-6]$/.test(t)) { titulo(n, +t[1]); continue; }
      if (es(n, '.mw-heading')) { const h = n.querySelector('h1,h2,h3,h4,h5,h6'); if (h) titulo(h, +h.tagName[1]); continue; }
      if (t === 'FIGURE' || es(n, '.thumb')) { if (imgs < maxImagenes && !saltar) { const f = figura(n); if (f) { out.push(f); imgs++; } } continue; }
      if (es(n, '.poem') || t === 'POEM' || t === 'PRE') { const v = limpiar(enLinea(n, true), true); if (v) meter(['v', v]); continue; }
      if (t === 'P' || t === 'DD' || t === 'DT') {
        if (n.querySelector('p,div,ul,dl')) { ver(n); soltar(); continue; }
        const x = limpiar(enLinea(n)); if (sinMarcas(x).length > 1) meter(['p', x]); continue;
      }
      if (t === 'UL' || t === 'OL') {
        const li = [...n.children].filter(c => c.tagName.toUpperCase() === 'LI' && !es(c, FUERA)).map(c => limpiar(enLinea(c))).filter(x => sinMarcas(x).length > 1);
        if (li.length) meter(['l', li, t === 'OL']); continue;
      }
      if (t === 'BLOCKQUOTE' || es(n, '.cita, .quote')) { const q = limpiar(enLinea(n)); if (q) meter(['q', q]); continue; }
      ver(n); soltar();
    }
  };
  ver(raiz); soltar();
  // un título antes de cualquier texto repite el nombre de la obra
  let k; const primero = () => k = out.findIndex(b => b[0] !== 'i');
  while (primero() >= 0 && out.length > k + 1 && (out[k][0] === 'h' || (out[k][0] === 'p' && gritado(out[k][1]) && sinMarcas(out[k][1]).length < 90))) out.splice(k, 1);
  if (out[k]?.[0] === 'p') out[k][1] = out[k][1].replace(/^([A-ZÑ])\1(?=[a-záéíóú])/, '$1');
  // títulos que quedaron sin contenido debajo
  return out.filter((b, i) => b[0] === 'p' ? !/^\[fórmula\]\W*$/.test(b[1]) : b[0] !== 'h' || (out[i + 1] && !(out[i + 1][0] === 'h' && out[i + 1][1] <= b[1])));
}

const gritado = t => { const s = sinMarcas(t); return s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3}/.test(s); };

export const textoDe = b => b[0] === 'l' ? b[1].join('. ') : b[0] === 'h' ? b[2] : b[0] === 'i' ? '' : b[1];
export const palabras = bloques => bloques.reduce((n, b) => n + (sinMarcas(textoDe(b)).match(/\S+/g) || []).length, 0);
export const minutos = p => Math.max(1, Math.round(p / 210));

/** Resumen corto para la portada: primeras frases del primer párrafo, sin paréntesis. */
export function resumen(bloques, max = 230) {
  const p = bloques.find(b => b[0] === 'p' && sinMarcas(b[1]).length > 60 && !gritado(b[1])) || bloques.find(b => b[0] === 'p'); if (!p) return '';
  let t = sinMarcas(p[1]); for (let i = 0; i < 3; i++) t = t.replace(/\s*\([^()]*\)/g, '');
  return recortar(limpiar(t), max);
}
export function recortar(t, max) {
  if (t.length <= max) return t;
  const f = t.slice(0, max + 1), punto = Math.max(f.lastIndexOf('. '), f.lastIndexOf('? '), f.lastIndexOf('! '));
  if (punto > max * 0.55) return f.slice(0, punto + 1);
  return f.slice(0, f.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '') + '…';
}
