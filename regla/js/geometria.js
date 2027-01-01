/* Geometría de las figuras. Todo en metros, con Y hacia arriba.
   Geo.java repite este archivo en el APK: los dos pasan los mismos casos de pruebas/casos.json. */

export const FIGURAS = {
  distancia:  { nombre: 'Distancia',  min: 2, max: 2,  explica: 'Dos puntos en línea recta' },
  altura:     { nombre: 'Altura',     min: 2, max: 2,  explica: 'Base y tope, a plomo' },
  nivel:      { nombre: 'A nivel',    min: 2, max: 2,  explica: 'Separación horizontal, sin el desnivel' },
  ruta:       { nombre: 'Ruta',       min: 2, max: 40, explica: 'Suma de tramos' },
  triangulo:  { nombre: 'Triángulo',  min: 3, max: 3,  explica: 'Tres vértices' },
  rectangulo: { nombre: 'Rectángulo', min: 3, max: 3,  explica: 'Un lado y el ancho' },
  cuadrado:   { nombre: 'Cuadrado',   min: 3, max: 3,  explica: 'Un lado y hacia dónde' },
  rombo:      { nombre: 'Rombo',      min: 3, max: 3,  explica: 'Un lado y la inclinación' },
  poligono:   { nombre: 'Polígono',   min: 3, max: 40, explica: 'Los vértices que necesites' }
};
export const LINEALES = ['distancia', 'altura', 'nivel', 'ruta'];

export const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const por = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const largo = (a) => Math.hypot(a[0], a[1], a[2]);
export const unidad = (a) => { const l = largo(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const dist = (a, b) => largo(resta(a, b));
export const centro = (v) => por(v.reduce(suma, [0, 0, 0]), 1 / v.length);

/** Lleva a plomo o a nivel una normal que se desvía menos de 6 grados. */
export function enderezar(n) {
  const u = unidad(n);
  if (Math.abs(u[1]) > 0.9945) return [0, Math.sign(u[1]), 0];
  if (Math.abs(u[1]) < 0.1045) return unidad([u[0], 0, u[2]]);
  return u;
}

/** Normal de la superficie, perpendicular al lado P0-P1. */
function normalDeLado(p0, p1, normal) {
  const s = unidad(resta(p1, p0));
  let n = resta(normal, por(s, punto(normal, s)));
  if (largo(n) < 0.05) { // el lado coincide con la normal: usa cualquier perpendicular
    const eje = Math.abs(s[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    n = resta(eje, por(s, punto(eje, s)));
  }
  return unidad(n);
}

export function areaDe(v) {
  let acc = [0, 0, 0];
  for (let i = 1; i + 1 < v.length; i++) acc = suma(acc, cruz(resta(v[i], v[0]), resta(v[i + 1], v[0])));
  return largo(acc) / 2;
}

function anguloEn(a, b, c) {
  const u = unidad(resta(a, b)), w = unidad(resta(c, b));
  return Math.acos(Math.max(-1, Math.min(1, punto(u, w)))) * 180 / Math.PI;
}

/** Mayor separación de los vértices respecto a su plano medio. */
function desvioDelPlano(v) {
  if (v.length < 4) return 0;
  let n = [0, 0, 0];
  for (let i = 0; i < v.length; i++) n = suma(n, cruz(v[i], v[(i + 1) % v.length]));
  n = unidad(n);
  const c = centro(v);
  return Math.max(...v.map((p) => Math.abs(punto(resta(p, c), n))));
}

/**
 * Arma la figura a partir de los puntos fijados (y el cursor, si se agrega al final).
 * Devuelve { verts, cerrada, lados:[m], total, area, diagonales, angulos, desnivel, horizontal, desvio }.
 */
export function resolver(figura, pts, normal = [0, 1, 0], cerrada = false) {
  const r = { verts: [], cerrada: false, lados: [], total: 0, area: 0, diagonales: [], angulos: [], desnivel: 0, horizontal: 0, desvio: 0 };
  const P = pts;
  if (!P.length) return r;
  const dos = P.length >= 2, tres = P.length >= 3;

  if (figura === 'distancia') r.verts = P.slice(0, 2);
  else if (figura === 'altura') r.verts = dos ? [P[0], [P[0][0], P[1][1], P[0][2]]] : [P[0]];
  else if (figura === 'nivel') r.verts = dos ? [P[0], [P[1][0], P[0][1], P[1][2]]] : [P[0]];
  else if (figura === 'ruta') r.verts = P.slice();
  else if (figura === 'triangulo') { r.verts = P.slice(0, 3); r.cerrada = tres; }
  else if (figura === 'poligono') { r.verts = P.slice(); r.cerrada = cerrada && tres; }
  else {
    const L = dos ? dist(P[0], P[1]) : 0;
    if (!tres || L < 1e-4) r.verts = P.slice(0, 2);
    else {
      const [p0, p1, p2] = P;
      const lado = resta(p1, p0), n = normalDeLado(p0, p1, normal);
      const perp = unidad(cruz(n, lado));
      let v;
      if (figura === 'rombo') {
        let d = resta(p2, p1); d = resta(d, por(n, punto(d, n)));
        v = largo(d) < 1e-4 ? por(perp, L) : por(unidad(d), L);
      } else {
        const w = punto(resta(p2, p1), perp);
        v = por(perp, figura === 'cuadrado' ? (w < 0 ? -L : L) : w);
      }
      r.verts = [p0, p1, suma(p1, v), suma(p0, v)];
      r.cerrada = true;
      r.diagonales = [dist(r.verts[0], r.verts[2]), dist(r.verts[1], r.verts[3])];
    }
  }

  const v = r.verts, tramos = r.cerrada ? v.length : v.length - 1;
  for (let i = 0; i < tramos; i++) r.lados.push(dist(v[i], v[(i + 1) % v.length]));
  r.total = r.lados.reduce((a, b) => a + b, 0);
  if (r.cerrada) {
    r.area = areaDe(v);
    r.angulos = v.map((p, i) => anguloEn(v[(i + v.length - 1) % v.length], p, v[(i + 1) % v.length]));
    if (figura === 'poligono') r.desvio = desvioDelPlano(v);
  }
  if (dos && v.length >= 2) {
    const a = P[0], b = figura === 'ruta' ? P[P.length - 1] : P[1];
    r.desnivel = b[1] - a[1];
    r.horizontal = Math.hypot(b[0] - a[0], b[2] - a[2]);
  }
  return r;
}

/** Punto donde el rayo corta un plano, o null si casi son paralelos. */
export function cortePlano(rayo, p, n, minimo = 0.06, lejos = 15) {
  const den = punto(rayo.d, n);
  if (Math.abs(den) < minimo) return null;
  const s = punto(resta(p, rayo.o), n) / den;
  return s > 0.05 && s < lejos ? suma(rayo.o, por(rayo.d, s)) : null;
}

/** Punto de la vertical que pasa por p más cercano al rayo de la cámara. */
export function corteVertical(rayo, p, lejos = 30) {
  const b = rayo.d[1], den = 1 - b * b;
  if (den < 0.02) return null; // mirando casi a plomo no hay referencia
  const w = resta(p, rayo.o), dw = punto(rayo.d, w);
  const t = (b * dw - w[1]) / den, s = dw + t * b;
  return s > 0.05 && Math.abs(t) < lejos ? [p[0], p[1] + t, p[2]] : null;
}

/**
 * Decide a qué punto apunta la cámara según la figura y lo ya fijado.
 * toque = { p, n, tipo } de la superficie detectada, o null. Devuelve { p, n, tipo, cierra } o null.
 */
export function apuntar(figura, pts, normal, rayo, toque) {
  const k = pts.length;
  if (k === 1 && figura === 'altura') {
    const p = corteVertical(rayo, pts[0]);
    return p && { p, n: normal, tipo: 'plomada' };
  }
  if (k === 2 && ['rectangulo', 'cuadrado', 'rombo'].includes(figura)) {
    const n = normalDeLado(pts[0], pts[1], normal), p = cortePlano(rayo, pts[0], n);
    if (p) return { p, n, tipo: 'plano' };
  }
  if (figura === 'poligono' && k >= 3) { // imán al primer vértice para cerrar
    const w = resta(pts[0], rayo.o), s = punto(w, rayo.d);
    if (s > 0 && largo(resta(w, por(rayo.d, s))) < 0.015 + 0.02 * s) return { p: pts[0], n: normal, tipo: 'cierre', cierra: true };
  }
  if (toque) return toque;
  if (k >= 1) { // la superficie detectada aún no llega hasta ahí: prolonga la del primer punto
    const p = cortePlano(rayo, pts[0], normal, 0.1, 12);
    if (p) return { p, n: normal, tipo: 'prolongado' };
  }
  return null;
}

/** Margen estimado de un punto: temblor de la muestra, distancia a la cámara y tipo de superficie. */
const POR_TIPO = { plano: 0.006, plomada: 0.008, cierre: 0.006, prolongado: 0.015, profundidad: 0.015, punto: 0.02 };
export const margenPunto = (sigma, lejos, tipo) => Math.hypot(0.003, 2 * sigma, (POR_TIPO[tipo] ?? 0.02) * lejos);
/** Margen de una longitud: los dos extremos más el error de escala del equipo. */
export const margenTramo = (e1, e2, longitud, escala) => Math.hypot(e1, e2, escala * longitud);

/** Margen de un área a partir del margen del contorno, repartido entre sus lados. */
export const margenArea = (lados, margen) => margen / Math.sqrt(lados.length) * Math.sqrt(lados.reduce((a, l) => a + l * l, 0) / 2);

/* ---------- Unidades ---------- */
export function textoLongitud(m, unidadSel = 'auto') {
  const a = Math.abs(m), s = m < 0 ? '-' : '';
  if (unidadSel === 'pie') {
    let pulg = Math.round(a / 0.0254 * 2) / 2;
    const pies = Math.floor(pulg / 12); pulg -= pies * 12;
    return { n: s + (pies ? pies + "' " : '') + pulg.toFixed(pulg % 1 ? 1 : 0), u: '"' };
  }
  if (unidadSel === 'pulg') return { n: textoPulgadas(m).slice(0, -1), u: '"' };
  if (unidadSel === 'cm' || (unidadSel === 'auto' && Math.round(a * 1000) < 1000)) return { n: s + (a * 100).toFixed(1), u: 'cm' };
  return { n: s + a.toFixed(2), u: 'm' };
}
/** Pulgadas con fracciones de 1/8, como las marca una cinta métrica. */
export function textoPulgadas(m) {
  const n = Math.round(Math.abs(m) / 0.0254 * 8), e = Math.floor(n / 8), f = ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'][n % 8];
  return (m < 0 && n ? '-' : '') + (e || !f ? e : '') + (e && f ? ' ' : '') + f + '"';
}
export function textoArea(m2, unidadSel = 'auto') {
  if (unidadSel === 'pie') return { n: (m2 / 0.09290304).toFixed(1), u: 'pie²' };
  if (unidadSel === 'pulg') return { n: (m2 / 0.00064516).toFixed(0), u: 'pulg²' };
  if (unidadSel === 'cm' || (unidadSel === 'auto' && m2 < 0.1)) return { n: (m2 * 1e4).toFixed(0), u: 'cm²' };
  return { n: m2.toFixed(2), u: 'm²' };
}
export const junta = (t) => t.u === '"' ? t.n + t.u : t.n + ' ' + t.u;

/* ---------- Calibración contra cinta ---------- */
/** muestras = [{ m: medido sin corregir, r: real }]. Ajuste por mínimos cuadrados que pasa por cero. */
export function calibrar(muestras) {
  const S = muestras.filter((x) => x.m > 0 && x.r > 0);
  if (!S.length) return { factor: 1, error: 0.01, n: 0 };
  const factor = S.reduce((a, x) => a + x.m * x.r, 0) / S.reduce((a, x) => a + x.m * x.m, 0);
  const rms = Math.sqrt(S.reduce((a, x) => a + ((x.m * factor - x.r) / x.r) ** 2, 0) / S.length);
  // con una o dos muestras el residuo engaña: no baja de 0.7 %
  return { factor, error: Math.max(rms, S.length < 3 ? 0.007 : 0.003), n: S.length };
}
