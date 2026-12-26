import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { extraer, resumen, sinMarcas, palabras } from '../../cordel/extractor.js';
const de = h => extraer(parseHTML(`<!doctype html><html><body><div class="mw-parser-output">${h}</div></body></html>`).document.querySelector('.mw-parser-output'));

test('limpia referencias, tablas y secciones de cierre', () => {
  const b = de(`<div class="hatnote">Para otros usos</div><table class="infobox"><tr><td>x</td></tr></table>
  <p>La <b>Santa Compaña</b> (en gallego, <i lang="gl">Santa Compaña</i>) es una procesión<sup id="cite_ref-1" class="reference"><a href="#c">[1]</a></sup>​ de ánimas de 3 km<sup>2</sup> .</p>
  <figure typeof="mw:File/Thumb"><a href="/wiki/Archivo:Santa%20Compa%C3%B1a.jpg" class="mw-file-description"><img src="//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/S.jpg/250px-S.jpg" width="250" height="180"></a><figcaption>Una <a href="#">procesión</a></figcaption></figure>
  <div class="mw-heading mw-heading2"><h2 id="Origen">Origen</h2><span class="mw-editsection">[editar]</span></div><p>Texto del origen.</p><ul><li>Uno</li><li>Dos <a href="#">enlace</a></li></ul>
  <div class="mw-heading mw-heading2"><h2>Véase también</h2></div><ul><li>Otra</li></ul>
  <div class="mw-heading mw-heading2"><h2>En la cultura</h2></div><div class="mw-heading mw-heading3"><h3>Cine</h3></div><p>Hay películas.</p>
  <div class="mw-heading mw-heading2"><h2>Referencias</h2></div><div class="reflist"><ol class="references"><li>r</li></ol></div>`);
  assert.deepEqual(b.map(x => x[0]), ['p', 'i', 'h', 'p', 'l', 'h', 'h', 'p']);
  assert.equal(sinMarcas(b[0][1]), 'La Santa Compaña (en gallego, Santa Compaña) es una procesión de ánimas de 3 km².');
  assert.equal(b[1][5], 'https://commons.wikimedia.org/wiki/File:Santa%20Compa%C3%B1a.jpg');
  assert.equal(b[1][4], 'Una procesión');
  assert.equal(resumen(b), 'La Santa Compaña es una procesión de ánimas de 3 km².');
});
test('Wikisource: prosa envuelta, versos y encabezado', () => {
  const b = de(`<div id="headerContainer"><p>Autor</p></div><div class="prose"><p>La noche de difuntos me despertó.</p><p>—¿Quién es? —dijo.<br>Nadie.</p></div><div class="poem"><p>Uno<br>dos</p></div><span><p>Dentro de span.</p></span>Texto suelto <i>al final</i>.`);
  assert.deepEqual(b.map(x => x[0]), ['p', 'p', 'v', 'p', 'p']);
  assert.equal(b[2][1], 'Uno\ndos'); assert.equal(sinMarcas(b[4][1]), 'Texto suelto al final.');
  assert.ok(palabras(b) > 10);
});
test('quita el título repetido aunque antes venga una lámina, y repone la capital dibujada', () => {
  const b = de(`<figure><a href="/wiki/Archivo:A.jpg"><img src="https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/A.jpg/250px-A.jpg?utm_source=x" width="250" height="200"></a></figure><p><b>EL MONTE DE LAS ÁNIMAS</b></p><p><span style="float:left"><img alt="L" src="//upload.wikimedia.org/x.png"></span>a noche de difuntos me despertó no sé a qué hora el doble de las campanas.</p>`);
  assert.deepEqual(b.map(x => x[0]), ['i', 'p']); assert.ok(b[1][1].startsWith('La noche')); assert.equal(b[0][1], 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/A.jpg/250px-A.jpg');
});
