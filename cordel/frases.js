/* Subrayado: guarda la posición de cada tramo por párrafo y lo vuelve a pintar al abrir la lectura. */
const medida = (n, nodo, off) => { const g = document.createRange(); g.selectNodeContents(n); g.setEnd(nodo, off); return g.toString().length; };

/** Convierte la selección en tramos [párrafo, desde, hasta, texto]. */
export function tramos(cuerpo, rango) {
  const r = [];
  for (const n of cuerpo.children) {
    if (n.dataset.b === undefined || n.tagName === 'FIGURE' || !rango.intersectsNode(n)) continue;
    const t = n.textContent; let a = n.contains(rango.startContainer) ? medida(n, rango.startContainer, rango.startOffset) : 0, z = n.contains(rango.endContainer) ? medida(n, rango.endContainer, rango.endOffset) : t.length;
    while (a < z && /\s/.test(t[a])) a++; while (z > a && /\s/.test(t[z - 1])) z--;
    if (z > a) r.push([+n.dataset.b, a, z, t.slice(a, z)]);
  }
  return r;
}
export const textoFrase = f => f.p.map(x => x[3]).join('\n');

function envolver(n, a, z, id, nota) {
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), toca = []; let pos = 0;
  while (w.nextNode()) { const t = w.currentNode, l = t.data.length, i = Math.max(a - pos, 0), f = Math.min(z - pos, l); if (f > i) toca.push([t, i, f]); pos += l; if (pos >= z) break; }
  for (const [t, i, f] of toca.reverse()) { const r = document.createRange(), m = document.createElement('mark'); r.setStart(t, i); r.setEnd(t, f); m.dataset.frase = id; if (nota) m.className = 'nota'; r.surroundContents(m); }
}
export function pintarFrases(cuerpo, frases) {
  cuerpo.querySelectorAll('mark[data-frase]').forEach(m => { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); });
  for (const [id, f] of frases) for (const [b, a, z, x] of f.p) {
    let n = cuerpo.querySelector(`[data-b="${b}"]`), i = a;
    if (!n || n.textContent.slice(a, z) !== x) { n = [...cuerpo.children].find(e => e.textContent.includes(x)); if (!n) continue; i = n.textContent.indexOf(x); } // el texto cambió desde que lo subrayaste
    envolver(n, i, i + x.length, id, f.n);
  }
}
