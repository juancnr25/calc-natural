// node --test regla/pruebas/redaccion.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/redaccion.js';
import { croquis } from '../js/croquis.js';
import { crearPDF } from '../js/pdf.js';

const vano = { id: 'a', nombre: 'Vano del portón', figura: 'distancia', total: 3.482, crudo: 3.482, factor: 1, margen: 0.031, desnivel: 0, horizontal: 3.482, lados: [3.482], area: 0, verts: [[0, 0, 0], [3.482, 0, 0]] };
const losa = { id: 'b', nombre: 'Losa', figura: 'rectangulo', total: 10, crudo: 10, factor: 1.004, margen: 0.04, desnivel: 0, horizontal: 3, lados: [3, 2, 3, 2], area: 6, diagonales: [3.6, 3.6], verts: [[0, 0, 0], [3, 0, 0], [3, 0, -2], [0, 0, -2]] };
const inf = (x = {}) => ({ tipo: 'verificacion', fecha: Date.UTC(2027, 0, 1, 15), lugar: 'Almacén 2', notas: 'Verificar ancho según D.S. 024-2016-EM', autor: 'JC', cargo: 'Supervisor', items: [{ m: vano, exigencia: { de: 'total', signo: 'min', limite: 3.5 } }, { m: losa }], ...x });
const clases = (t, i = inf()) => R.revisar(t, R.datosParaIA(i, 'auto'), i.notas).map((x) => x.clase + ':' + x.texto);

test('el veredicto respeta el margen', () => {
  const g = { valor: 1.19, margen: 0.02 };
  assert.equal(R.evaluar(g, { signo: 'min', limite: 1.2 }), 'dudoso');
  assert.equal(R.evaluar(g, { signo: 'min', limite: 1.0 }), 'cumple');
  assert.equal(R.evaluar(g, { signo: 'min', limite: 1.3 }), 'no');
  assert.equal(R.evaluar(g, { signo: 'max', limite: 1.3 }), 'cumple');
  assert.equal(R.evaluar(g, { signo: 'max', limite: 1.1 }), 'no');
});
test('a la IA no le llegan el nombre ni las fotos', () => {
  const t = R.datosParaIA(inf({ autor: 'Juan Carlos', empresa: 'ACME', items: [{ m: { ...vano, foto: 'regla-123.jpg' } }] }), 'auto');
  for (const x of ['Juan', 'ACME', 'Supervisor', 'regla-123']) assert.ok(!t.includes(x), x);
  assert.match(t, /3\.48 m \(margen ± 3\.1 cm\)/);
});
test('acepta las cifras de los datos, aunque cambien de unidad sin perder valor', () => {
  assert.deepEqual(clases('El vano mide 3.48 m con margen de 3.1 cm y la losa 6.00 m². Son 2 mediciones del 1 de enero de 2027.'), []);
  assert.deepEqual(clases('El vano mide 348 cm y la losa, 3.00 m × 2.00 m.'), []);
});
test('una cifra sin unidad de las notas respalda a la misma con unidad', () => {
  assert.deepEqual(clases('El mínimo es 1.20 m.', inf({ notas: 'ancho mínimo 1.20' })), []);
});
test('marca cifras inventadas, calculadas o redondeadas', () => {
  assert.deepEqual(clases('Faltan 1.8 cm para el mínimo.'), ['cifra:1.8 cm']);
  assert.deepEqual(clases('Mide casi 3.5 cm.'), ['cifra:3.5 cm']);
  assert.deepEqual(clases('El déficit es de 0.5 % y hay 14 personas.'), ['cifra:0.5 %', 'cifra:14']);
});
test('marca normas que el usuario no escribió y acepta las suyas', () => {
  assert.deepEqual(clases('Según el D.S. 024-2016-EM, se verifica el ancho.'), []);
  assert.deepEqual(clases('Según la Ley N° 29783 y la norma G.050, corresponde señalizar.').length, 2);
  assert.deepEqual(clases('Cumple con OSHA.'), ['norma:OSHA']);
  assert.deepEqual(clases('Se recomienda seguir la norma aplicable.'), []);
});
test('marca un veredicto que la app no dio', () => {
  const v = (t, r) => R.revisar(t, '', '', r).map((x) => x.clase);
  assert.deepEqual(v('El vano cumple la exigencia.', ['dudoso']), ['cumple']);
  assert.deepEqual(v('El vano cumple la exigencia.', ['cumple']), []);
  assert.deepEqual(v('El vano no cumple la exigencia.', ['cumple', undefined]), ['nocumple']);
  assert.deepEqual(v('No se puede afirmar que el vano cumple. Falta confirmar si cumple.', ['dudoso']), []);
});
test('marca lo que falta completar', () => assert.deepEqual(clases('- Designar a [completar: responsable].'), ['falta:responsable']));
test('lee la respuesta aunque el modelo cambie un poco el formato', () => {
  const r = R.leerRespuesta('**TÍTULO:** Verificación del vano\n\n## 1. Objetivo\nMedir.\n## Resultados:\nUno.\nDos.\n**Conclusiones**\n* Cumple.\n## Recomendación\n- Nada.');
  assert.equal(r.titulo, 'Verificación del vano');
  assert.deepEqual(r.textos, { objetivo: 'Medir.', resultados: 'Uno.\nDos.', conclusiones: '- Cumple.', recomendaciones: '- Nada.' });
  assert.throws(() => R.leerRespuesta('TÍTULO: x\n## Objetivo\nMedir.'));
});
test('el informe sin IA pasa su propia revisión y usa los veredictos', () => {
  for (const tipo of Object.keys(R.TIPOS)) {
    const i = inf({ tipo }), p = R.plantilla(i, 'auto');
    assert.match(p.textos.resultados, /No concluyente/);
    assert.match(p.textos.recomendaciones, /Confirmar con cinta métrica: Vano del portón/);
    assert.deepEqual(R.revisar(Object.values(p.textos).join('\n'), R.datosParaIA(i, 'auto')).filter((x) => x.clase !== 'falta'), []);
  }
});
test('el método declara la calibración real', () => {
  assert.match(R.metodo(inf({ cal: { n: 3 } })), /algunas de estas medidas/);
  assert.match(R.metodo(inf({ items: [{ m: losa }], cal: { n: 3 } })), /3 comparaciones/);
  assert.match(R.metodo(inf({ items: [{ m: vano }] })), /no estaba calibrado/);
});
test('el PDF abre con su índice correcto', () => {
  const i = { ...inf({ cal: { n: 3 } }), ...R.plantilla(inf(), 'auto') };
  const b = R.bloques(i, 'auto').map((x) => (x[0] === 'registro' ? ['registro', { foto: null, croquis: croquis(x[1].m) }, x[2]] : x));
  const pdf = crearPDF(b, { titulo: i.titulo, autor: 'JC', pieDePagina: 'Regla AR' }), s = Buffer.from(pdf).toString('latin1');
  const xref = +/startxref\n(\d+)/.exec(s)[1];
  assert.equal(s.slice(xref, xref + 4), 'xref');
  for (const [n, o] of [...s.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m, k) => [k + 1, +m[1]])) assert.ok(s.startsWith(`${n} 0 obj`, o), 'objeto ' + n);
});
