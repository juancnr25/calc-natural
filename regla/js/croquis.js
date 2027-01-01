/* Dibuja una medición como plano acotado en SVG: líneas de extensión, remates a 45° y cifra sobre la cota. */
import { LINEALES, resta, unidad, punto, cruz, largo, textoLongitud, textoArea, junta } from './geometria.js';

const f1 = (n) => n.toFixed(1);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Pasa los vértices 3D a un plano 2D con el primer lado horizontal y abajo. */
function aplanar(m) {
  const v = m.verts;
  if (m.figura === 'altura') return [[0, 0], [0, -(m.desnivel || m.total)]];
  if (m.figura === 'distancia' || m.figura === 'nivel') {
    const h = Math.max(m.horizontal || 0, 1e-6), dy = m.desnivel || 0;
    return m.figura === 'nivel' ? [[0, 0], [h, 0]] : [[0, 0], [h, -dy]];
  }
  if (m.figura === 'ruta') {
    const x = v.map((p) => p[0]), z = v.map((p) => p[2]), y = v.map((p) => p[1]);
    const rango = (a) => Math.max(...a) - Math.min(...a);
    return rango(y) > Math.max(rango(x), rango(z)) ? v.map((p) => [Math.hypot(p[0], p[2]), -p[1]]) : v.map((p) => [p[0], p[2]]);
  }
  const u = unidad(resta(v[1], v[0]));
  let n = [0, 0, 0];
  for (let i = 0; i < v.length; i++) n = [0, 1, 2].map((k) => n[k] + cruz(v[i], v[(i + 1) % v.length])[k]);
  const w = largo(n) ? unidad(cruz(unidad(n), u)) : [0, 1, 0];
  return v.map((p) => { const d = resta(p, v[0]); return [punto(d, u), -punto(d, w)]; });
}

/** Punto interior más alejado de los lados, para que la cifra del área no caiga sobre una cota en figuras con entrantes. */
function interior(p, respaldo) {
  const x = p.map((q) => q[0]), y = p.map((q) => q[1]), x0 = Math.min(...x), y0 = Math.min(...y), N = 24;
  let mejor = respaldo, dm = -1;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const q = [x0 + (Math.max(...x) - x0) * i / N, y0 + (Math.max(...y) - y0) * j / N];
    let dentro = false, d = Infinity;
    for (let k = 0; k < p.length; k++) {
      const a = p[k], b = p[(k + 1) % p.length], v = [b[0] - a[0], b[1] - a[1]];
      if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < v[0] * (q[1] - a[1]) / v[1] + a[0]) dentro = !dentro;
      const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * v[0] + (q[1] - a[1]) * v[1]) / (v[0] * v[0] + v[1] * v[1] || 1)));
      d = Math.min(d, Math.hypot(q[0] - a[0] - v[0] * t, q[1] - a[1] - v[1] * t));
    }
    if (dentro && d > dm + 0.01) { dm = d; mejor = q; }
  }
  return mejor;
}

export function croquis(m, { ancho = 353, alto = 240, unidad: un = 'auto', cotas = true, clase = '' } = {}) {
  const lineal = LINEALES.includes(m.figura), cerrada = !lineal && m.verts.length > 2;
  let p = aplanar(m);
  const mx = cotas ? 58 : 6, my = cotas ? 46 : 6;
  const caja = (q) => { const x = q.map((a) => a[0]), y = q.map((a) => a[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  let [x0, y0, x1, y1] = caja(p);
  const e = Math.min((ancho - 2 * mx) / Math.max(x1 - x0, 1e-3), (alto - 2 * my) / Math.max(y1 - y0, 1e-3));
  p = p.map(([x, y]) => [ancho / 2 + (x - (x0 + x1) / 2) * e, alto / 2 + (y - (y0 + y1) / 2) * e]);
  const medio = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
  const s = [];
  const camino = p.map((q, i) => (i ? 'L' : 'M') + f1(q[0]) + ' ' + f1(q[1])).join('') + (cerrada ? 'Z' : '');
  s.push(`<path d="${camino}" class="cq-forma${cerrada ? ' cq-llena' : ''}"/>`);

  const giro = (() => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a < 0 ? -1 : 1; })();
  const cota = (a, b, texto, lado = null, aux = false) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 2) return;
    let n = [dy / l, -dx / l];
    if (cerrada) n = [n[0] * giro, n[1] * giro]; // hacia afuera del contorno
    else if (lado) { if (punto([...n, 0], [...lado, 0]) < 0) n = [-n[0], -n[1]]; } else if (n[1] < 0) n = [-n[0], -n[1]];
    const d = 21, A = [a[0] + n[0] * d, a[1] + n[1] * d], B = [b[0] + n[0] * d, b[1] + n[1] * d], c = aux ? 'cq-aux' : 'cq-cota';
    for (const [q, Q] of [[a, A], [b, B]]) s.push(`<path class="cq-ext" d="M${f1(q[0] + n[0] * 5)} ${f1(q[1] + n[1] * 5)}L${f1(Q[0] + n[0] * 5)} ${f1(Q[1] + n[1] * 5)}"/>`);
    const corto = l < texto.length * 8 + 16, hueco = corto ? 0 : (texto.length * 7.6 + 12) / l / 2; // la línea se corta donde va la cifra
    const en = (k) => `${f1(A[0] + (B[0] - A[0]) * k)} ${f1(A[1] + (B[1] - A[1]) * k)}`;
    s.push(`<path class="${c}" d="M${en(0)}L${en(0.5 - hueco)}M${en(0.5 + hueco)}L${en(1)}"/>`);
    const t = [(dx / l + n[0]) * 4, (dy / l + n[1]) * 4];
    for (const Q of [A, B]) s.push(`<path class="${c} cq-remate" d="M${f1(Q[0] - t[0])} ${f1(Q[1] - t[1])}L${f1(Q[0] + t[0])} ${f1(Q[1] + t[1])}"/>`);
    let g = Math.atan2(dy, dx) * 180 / Math.PI;
    if (g > 89.5) g -= 180; if (g < -90.5) g += 180; // se lee desde abajo o desde la derecha
    const lejos = corto ? 15 : 0;
    const medioTexto = corto ? texto.length * 4 + 4 : 0;
    const X = Math.max(medioTexto, Math.min(ancho - medioTexto, (A[0] + B[0]) / 2 + n[0] * (corto && Math.abs(n[0]) > 0.7 ? medioTexto + 6 : lejos))), Y = (A[1] + B[1]) / 2 + n[1] * lejos;
    s.push(`<text class="cq-num${aux ? ' cq-numaux' : ''}" x="${f1(X)}" y="${f1(Y)}" transform="rotate(${f1(corto ? 0 : g)} ${f1(X)} ${f1(Y)})" dy=".35em">${esc(texto)}</text>`);
  };
  const L = (x) => junta(textoLongitud(x, un));
  if (cotas) {
    if (m.figura === 'distancia') {
      cota(p[0], p[1], L(m.total), Math.abs(m.desnivel) > 0.03 * m.total ? [0, -1] : null);
      if (Math.abs(m.desnivel) > 0.03 * m.total && m.horizontal > 0.03 * m.total) {
        const bajo = p[0][1] > p[1][1] ? [p[1][0], p[0][1]] : [p[0][0], p[1][1]];
        s.push(`<path class="cq-guia" d="M${f1(p[0][0])} ${f1(p[0][1])}L${f1(bajo[0])} ${f1(bajo[1])}L${f1(p[1][0])} ${f1(p[1][1])}"/>`);
        const [q0, q1] = bajo[1] === p[0][1] ? [p[0], p[1]] : [p[1], p[0]];
        cota(q0, bajo, L(m.horizontal), [0, 1], true);
        cota(bajo, q1, L(Math.abs(m.desnivel)), [Math.sign(bajo[0] - q0[0]) || 1, 0], true);
      }
    } else if (m.figura === 'altura') {
      const y = Math.max(p[0][1], p[1][1]), x = p[0][0];
      let d = `M${x - 46} ${f1(y)}H${x + 46}`;
      for (let i = -40; i <= 40; i += 10) d += `M${x + i} ${f1(y)}l-6 7`;
      s.push(`<path class="cq-ext" d="${d}"/>`);
      cota(p[0], p[1], L(m.total), [1, 0]);
    } else if (m.figura === 'ruta') {
      for (let i = 0; i + 1 < p.length; i++) {
        const X = (p[i][0] + p[i + 1][0]) / 2, Y = (p[i][1] + p[i + 1][1]) / 2;
        s.push(`<text class="cq-num" x="${f1(X)}" y="${f1(Y)}" dy=".35em">${esc(L(m.lados[i]))}</text>`);
      }
    } else if (lineal) cota(p[0], p[1], L(m.total));
    else {
      const unicos = ['rectangulo', 'cuadrado', 'rombo'].includes(m.figura) ? 2 : p.length;
      for (let i = 0; i < unicos; i++) cota(p[i], p[(i + 1) % p.length], L(m.lados[i]));
      const c = m.figura === 'poligono' ? interior(p, medio) : medio;
      s.push(`<text class="cq-area" x="${f1(c[0])}" y="${f1(c[1])}" dy=".35em">${esc(junta(textoArea(m.area, un)))}</text>`);
    }
  }
  for (const q of p) s.push(`<circle class="cq-punto" cx="${f1(q[0])}" cy="${f1(q[1])}" r="${cotas ? 3 : 2.4}"/>`);
  return `<svg class="croquis ${clase}" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Croquis acotado">${s.join('')}</svg>`;
}
