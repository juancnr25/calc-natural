/* Ayudas para leer y crear XML de Office sin depender del prefijo de cada espacio de nombres. */
export const NS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
};
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const EMU = 9525; // unidades de Office por píxel a 96 ppp
export const leer = t => new DOMParser().parseFromString(t, 'application/xml');
export const escribir = d => { const t = new XMLSerializer().serializeToString(d); return t.startsWith('<?xml') ? t : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + t; };
export const nom = n => n.localName;
export function hijo(n, ...ns) { if (!n) return null; for (let c = n.firstElementChild; c; c = c.nextElementSibling) if (ns.includes(c.localName)) return c; return null; }
export function hijos(n, ...ns) { const o = []; if (n) for (let c = n.firstElementChild; c; c = c.nextElementSibling) if (!ns.length || ns.includes(c.localName)) o.push(c); return o; }
export function ruta(n, r) { for (const x of r.split('/')) { n = hijo(n, x); if (!n) return null; } return n; }
export const at = (n, k) => (n && n.hasAttribute(k) ? n.getAttribute(k) : null);
export const num = (n, k, d = 0) => { const v = at(n, k); if (v === null || v === '') return d; const x = parseFloat(v); return Number.isFinite(x) ? (/%$/.test(v) ? x * 1000 : x) : d; };
export const si = (n, k, d = false) => { const v = at(n, k); return v === null ? d : v === '1' || v === 'true' || v === 'on'; };
export const rid = (n, k = 'embed') => (n && (n.getAttributeNS(NS.r, k) || n.getAttribute('r:' + k))) || null;
export const todos = (n, l) => (n ? [...n.getElementsByTagNameNS('*', l)] : []);
/* Los bloques AlternateContent traen un respaldo que cualquier lector entiende. */
export function reales(n) {
  const o = [];
  for (const c of hijos(n)) {
    if (c.localName !== 'AlternateContent') { o.push(c); continue; }
    const f = hijo(c, 'Fallback'), k = hijos(f); o.push(...(k.length ? k : hijos(hijo(c, 'Choice'))));
  }
  return o;
}
const RAIZ = `xmlns:a="${NS.a}" xmlns:p="${NS.p}" xmlns:r="${NS.r}"`;
export function trozo(doc, x) { const d = leer(`<raiz ${RAIZ}>${x}</raiz>`); return doc.importNode(d.documentElement.firstElementChild, true); }
export const escXml = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function resolver(base, destino) {
  if (destino.startsWith('/')) return destino.slice(1);
  const p = base.split('/').slice(0, -1);
  for (const x of destino.split('/')) { if (x === '..') p.pop(); else if (x !== '.' && x !== '') p.push(x); }
  return p.join('/');
}
export const relDe = p => { const i = p.lastIndexOf('/'); return p.slice(0, i + 1) + '_rels/' + p.slice(i + 1) + '.rels'; };
export function relativa(desde, hasta) { const a = desde.split('/').slice(0, -1), b = hasta.split('/'); while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); } return '../'.repeat(a.length) + b.join('/'); }
export const relsVacias = () => leer(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL}"/>`);
export function nuevaRel(doc, tipo, destino, externo) {
  const usados = new Set(hijos(doc.documentElement).map(x => x.getAttribute('Id'))); let i = 1; while (usados.has('rId' + i)) i++;
  const e = doc.createElementNS(REL, 'Relationship'); e.setAttribute('Id', 'rId' + i); e.setAttribute('Type', tipo.startsWith('http') ? tipo : NS.r + '/' + tipo); e.setAttribute('Target', destino); if (externo) e.setAttribute('TargetMode', 'External');
  doc.documentElement.appendChild(e); return 'rId' + i;
}
