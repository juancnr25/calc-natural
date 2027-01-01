// node --test regla/pruebas/geometria.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../js/geometria.js';

const casos = JSON.parse(readFileSync(new URL('./casos.json', import.meta.url)));
const cerca = (a, b, que, tol = 2e-4) => {
  const A = [].concat(a), B = [].concat(b);
  assert.equal(A.length, B.length, `${que}: ${A} / ${B}`);
  A.forEach((x, i) => assert.ok(Math.abs(x - B[i]) <= tol * Math.max(1, Math.abs(B[i])), `${que}[${i}]: ${x} en vez de ${B[i]}`));
};
for (const c of casos.figuras) test(c.nombre, () => {
  const r = G.resolver(c.figura, c.pts, c.normal, !!c.cerrada);
  for (const k of ['lados', 'total', 'area', 'desnivel', 'horizontal', 'diagonales', 'angulos', 'desvio']) if (k in c) cerca(r[k], c[k], k);
});
for (const c of casos.apuntar) test(c.nombre, () => {
  const r = G.apuntar(c.figura, c.pts, [0, 1, 0], { o: c.rayo.o, d: G.unidad(c.rayo.d) }, null);
  if (!c.p) return assert.equal(r, null);
  cerca(r.p, c.p, 'p', 1e-3); assert.equal(r.tipo, c.tipo);
});
test('textos', () => {
  for (const c of casos.pulgadas) assert.equal(G.textoPulgadas(c.m), c.t);
  for (const c of casos.textos) assert.equal(G.junta(G.textoLongitud(c.m, c.u)), c.t);
  for (const c of casos.areas) assert.equal(G.junta(G.textoArea(c.m2, c.u)), c.t);
});
test('calibrar', () => {
  const r = G.calibrar([{ m: 2, r: 2.02 }, { m: 5, r: 5.05 }, { m: 8, r: 8.08 }]);
  cerca(r.factor, 1.01, 'factor'); assert.equal(r.n, 3); assert.equal(r.error, 0.003);
  assert.equal(G.calibrar([]).factor, 1);
});
test('una normal casi a plomo se endereza y una inclinada no', () => {
  cerca(G.enderezar([0.05, 0.99, 0.02]), [0, 1, 0], 'piso');
  const rampa = G.enderezar([0.3, 0.95, 0]); assert.ok(rampa[0] > 0.25);
});
