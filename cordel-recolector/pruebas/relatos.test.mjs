import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { leerMd, coleccion } from '../coleccion.mjs';
import { DIBUJO } from '../../cordel/grabados.js';

const parrafo = 'La casa quedó en silencio y nadie quiso volver a entrar esa noche porque todos habían oído los pasos en la escalera. ';
const fuente = [['p', '\u0004Borley\u0005 fue una rectoría de Essex construida en 1862. Harry Price la estudió en 1929. ' + parrafo.repeat(12)], ['h', 2, 'Incendio'], ['p', 'Ardió en 1939 con 23 habitaciones. ' + parrafo.repeat(12)]];
const bueno = `La rectoría que ardió dos veces\n\nEn 1929, el investigador Harry Price cruzó la puerta. ${parrafo.repeat(10)}\n\n## Los pasos\n\n${parrafo.repeat(8)}\n\n## El fuego\n\nEn 1939 ardieron las 23 habitaciones. ${parrafo.repeat(8)}\n\n## Qué está comprobado y qué es leyenda\n\nEl incendio consta.\n\nLos pasos, no.`;
const malo = bueno.replace('1929', '1931');
const cat = () => new Map([
  ['w1', { id: 'w1', f: 'w', t: 'Rectoría de Borley', k: ['fantasmas'], d: 'Casa', u: 'https://es.wikipedia.org/wiki/B', m: 9, v: 900, i: 'https://thumb.wikimedia.org/x/960px-a.jpg', if: 'a.jpg', iw: 9, ih: 9 }],
  ['w2', { id: 'w2', f: 'w', t: 'Pulpo', k: ['animales'], d: '', u: 'x', m: 9, v: 100, i: 'x' }], ['w3', { id: 'w3', f: 'w', t: 'Sin foto', k: ['ovnis'], d: '', u: 'x', m: 9 }],
  ['w4', { id: 'w4', f: 'w', t: 'Marte', k: ['ciencia'], d: '', u: 'x', m: 9, v: 100, i: 'x' }], ['w5', { id: 'w5', f: 'w', t: 'Otro pulpo', k: ['animales'], d: '', u: 'x', m: 9, v: 100, i: 'x' }]]);
async function conGroq(responde, f, revision = () => 'OK') {
  const pide = [], revisa = []; const s = http.createServer((q, r) => { let c = ''; q.on('data', d => c += d); q.on('end', () => { const j = JSON.parse(c); pide.push(j); const rev = /^Eres verificador/.test(j.messages[0].content); if (rev) pide.pop(), revisa.push(j); const [st, x, h] = rev ? [200, revision(j)] : responde(pide.length, j); r.writeHead(st, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(st === 200 ? { choices: [{ message: { content: x } }] } : { error: { message: x } })); }); });
  await new Promise(ok => s.listen(0, ok)); process.env.GROQ_URL = `http://localhost:${s.address().port}/`; process.env.GROQ_PAUSA = '0'; process.env.GROQ_API_KEY = 'prueba';
  const m = await import('../relatos.mjs?' + s.address().port); try { await f(m, pide, revisa); } finally { s.close(); delete process.env.GROQ_API_KEY; }
}
const correr = async (m, mapa, porDia = 3) => { const textos = {}; const inf = await m.relatos({ mapa, hoy: '2026-12-27', porDia, leerTexto: async () => fuente, guardarTexto: async (id, x) => { textos[id] = x; } }); return { inf, textos }; };

test('la colección tiene todo lo que la app necesita', async () => {
  const { lecturas, errores } = await coleccion(new Map(), '2026-12-26'); assert.deepEqual(errores, []); assert.ok(lecturas.length >= 12);
  for (const { it, b } of lecturas) { assert.ok(DIBUJO[it.g], it.id + ' sin dibujo'); assert.ok(it.fu.length && it.fu.every(x => x.t), it.id); assert.equal(it.k[0], 'selva'); assert.ok(b.some(x => x[0] === 'h' && /comprobado/.test(x[2])), it.id); assert.ok(!JSON.stringify(b).includes('*'), it.id + ' con asteriscos sueltos'); }
  assert.throws(() => leerMd('---\ntitulo: X\ntemas: inventado\nresumen: r\n---\nHola'), /no existe/);
});
test('escribe tres relatos de temas distintos, con uno de noche, y no repite el día', async () => {
  await conGroq(() => [200, bueno], async (m, pide) => {
    const mapa = cat(), { inf, textos } = await correr(m, mapa); assert.equal(inf.nuevos.length, 3); assert.equal(pide.length, 3);
    const h = [...mapa.values()].filter(x => x.f === 'h'); assert.ok(h.some(x => x.o === 'w1')); assert.equal(new Set(h.map(x => x.k[0])).size, 3); assert.ok(!mapa.has('h3'), 'sin foto no entra');
    assert.equal(mapa.get('h1').t, 'La rectoría que ardió dos veces'); assert.equal(mapa.get('h1').if, 'a.jpg'); assert.ok(textos.h1.b.length > 6);
    assert.equal((await correr(m, mapa)).inf.nota, 'los de hoy ya estaban');
  });
});
test('una cifra inventada obliga a reescribir y, si insiste, se descarta', async () => {
  await conGroq(n => [200, n === 1 ? malo : bueno], async (m, pide, revisa) => { const { inf } = await correr(m, cat(), 1); assert.equal(inf.nuevos.length, 1); assert.equal(pide.length, 2); assert.match(pide[1].messages.at(-1).content, /1931/); assert.match(revisa[0].messages[1].content, /corrígelos: 1931/); });
  await conGroq(() => [200, malo], async m => { const { inf } = await correr(m, cat(), 1); assert.equal(inf.nuevos.length, 0); assert.match(inf.descartados[0], /1931/); });
});
test('detecta nombres propios que no están en la fuente', async () => {
  await conGroq(() => [200, bueno], async m => { const a = m.ajenos({ b: [['p', 'En la casa, Harry Price habló con Eduardo Quispe sobre la Iglesia.']] }, 'Harry Price visitó la iglesia'); assert.deepEqual(a.nombres, ['Eduardo', 'Quispe']); });
});
test('clave rechazada, límite del día y clave ausente', async () => {
  await conGroq(() => [401, 'bad key'], async (m, pide) => { const { inf } = await correr(m, cat()); assert.match(inf.error, /rechazó la clave/); assert.equal(pide.length, 1); });
  await conGroq(() => [429, 'Rate limit in organization `org_01abc` on tokens per day', { 'retry-after': '4000' }], async m => { const { inf } = await correr(m, cat()); assert.match(inf.error, /límite/); assert.doesNotMatch(inf.detalle, /org_/); });
  await conGroq((n, j) => j.model === 'openai/gpt-oss-120b' ? [404, 'model not found'] : [200, bueno], async m => { const mapa = cat(); await correr(m, mapa, 1); assert.equal(mapa.get('h1').mo, 'openai/gpt-oss-20b'); });
  const m = await import('../relatos.mjs?sin'); assert.equal((await correr(m, cat())).inf.clave, false);
});
test('la segunda revisión corrige, borra lo inventado y deja constancia', async () => {
  const conEscena = bueno.replace('En 1929,', 'Bajo un cielo gris, un monje con capa de terciopelo abrió la puerta. En 1929,').replace('En 1939 ardieron', 'En 1939 el jardinero quemó');
  await conGroq(() => [200, conEscena], async (m, pide, revisa) => {
    const mapa = cat(), { inf, textos } = await correr(m, mapa, 1), t = JSON.stringify(Object.values(textos)[0].b); assert.equal(inf.nuevos.length, 1); assert.doesNotMatch(t, /terciopelo|jardinero/); assert.match(t, /Harry Price/); assert.match(t, /En 1939 ardió la casa/);
    assert.equal(inf.correcciones[0].cambios.length, 2); assert.equal(revisa.length, 2); assert.equal(revisa[0].reasoning_effort, 'medium'); const vistas = revisa.map(r => r.messages[1].content.split('<relato>')[1].match(/^\d+(?=\.)/gm).map(Number)).flat(); assert.deepEqual(vistas, vistas.map((_, i) => i + 1), 'cada oración se revisa una vez');
  }, j => { const l = j.messages[1].content.split('\n'), de = (r, x) => { const o = l.find(y => r.test(y)); return o ? [`${o.split('.')[0]} | ${x}`] : []; }; return [...de(/terciopelo/, 'BORRAR'), ...de(/jardinero/, 'En 1939 ardió la casa con sus 23 habitaciones.')].join('\n') || 'OK'; });
  await conGroq(() => [200, bueno], async m => { const { inf } = await correr(m, cat(), 1); assert.equal(inf.nuevos.length, 0); assert.match(inf.descartados[0], /resultado claro/); }, () => 'Me parece bien');
  await conGroq(() => [200, bueno], async m => { const { inf } = await correr(m, cat(), 1); assert.equal(inf.nuevos.length, 0); assert.match(inf.descartados[0], /rechazó/); }, () => Array.from({ length: 60 }, (_, i) => `${i + 1} | BORRAR`).join('\n'));
});
test('retira los relatos hechos con reglas anteriores', async () => {
  await conGroq(() => [200, bueno], async m => { const mapa = cat(); mapa.set('h9', { id: 'h9', f: 'h', t: 'Viejo', o: 'w9', n: '2026-12-27', k: ['ovnis'] }); const { inf } = await correr(m, mapa, 1); assert.deepEqual(inf.retirados, ['Viejo']); assert.ok(!mapa.has('h9')); assert.equal(inf.nuevos.length, 1); });
});
test('parte bien las oraciones con iniciales y citas', async () => {
  const m = await import('../relatos.mjs?partir'); assert.deepEqual(m.numerar([['p', 'Lo escribió J. R. R. Tolkien en 1937. “Era tarde.” Después calló. ¿Y luego?']])[0].map(x => x.t), ['Lo escribió J. R. R. Tolkien en 1937.', '“Era tarde.”', 'Después calló.', '¿Y luego?']);
});
