import { FIGURAS, LINEALES, textoLongitud, textoArea, textoPulgadas, junta, calibrar, margenArea } from './geometria.js';
import { croquis } from './croquis.js';
import { Mediciones, Informes, leerAjustes, guardarAjustes } from './almacen.js';
import { motorNativo } from './motor-nativo.js';
import { motorXR } from './motor-xr.js';
import { informes } from './informe.js';

export const VERSION = '3.5';
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const aj = leerAjustes();
let cal = calibrar(aj.cinta);
const motor = window.AndroidRegla ? motorNativo() : motorXR((tipo, d) => Regla.nativo(tipo, d), () => aj);
const P = (m) => (aj.pulgadas && aj.unidad !== 'pie' ? textoPulgadas(m) : ''), LP = (m) => L(m) + (P(m) && ` (${P(m)})`);
const L = (m) => junta(textoLongitud(m, aj.unidad)), A = (m2) => junta(textoArea(m2, aj.unidad));
const esLineal = (f) => LINEALES.includes(f);

/* ---------- Figuras dibujadas como cotas ---------- */
const TRAZOS = {
  distancia: '<path d="M10 38L38 10"/><path class="c" d="M5 33l10 10M33 5l10 10"/>',
  altura: '<path d="M24 8v31M10 41h28"/><path class="c" d="M17 8h14M18 15l6-6 6 6"/>',
  nivel: '<path d="M8 12v24M40 24v12" stroke-dasharray="3 3"/><path class="c" d="M8 36h32M8 31v10M40 31v10"/>',
  ruta: '<path d="M7 37l10-16 13 9L41 11"/><path class="c" d="M3 34l8 6M37 8l8 6"/>',
  triangulo: '<path d="M24 9l16 25H8z"/><path class="c" d="M8 41h32M8 38v6M40 38v6"/>',
  rectangulo: '<path d="M7 12h28v20H7z"/><path class="c" d="M7 39h28M7 36v6M35 36v6M42 12v20M39 12h6M39 32h6"/>',
  cuadrado: '<path d="M9 8h24v24H9z"/><path class="c" d="M9 39h24M9 36v6M33 36v6"/>',
  rombo: '<path d="M17 10h24L31 33H7z"/><path class="c" d="M7 40h24M7 37v6M31 37v6"/>',
  poligono: '<path d="M24 7l16 11-5 17H13L8 18z"/><path class="c" d="M13 42h22M13 39v6M35 39v6"/>'
};
const tablero = (caja, alTocar) => {
  caja.innerHTML = Object.keys(FIGURAS).map((f) => `<button class="figura" data-figura="${f}"><svg viewBox="0 0 48 48" aria-hidden="true">${TRAZOS[f]}</svg>${FIGURAS[f].nombre}</button>`).join('');
  caja.addEventListener('click', (e) => { const b = e.target.closest('[data-figura]'); if (b) alTocar(b.dataset.figura); });
};

/* ---------- Navegación ---------- */
const capas = []; // pantallas y hojas abiertas sobre el inicio, con lo que hay que hacer al cerrarlas
function abrir(id, alCerrar) {
  capas.push({ id, alCerrar });
  $('#' + id).hidden = false;
  if (!motor.nativo) history.pushState({ n: capas.length }, '');
}
function cerrarUltima() {
  const c = capas.pop();
  if (!c) return false;
  $('#' + c.id).hidden = true;
  if (document.activeElement) document.activeElement.blur();
  c.alCerrar?.();
  return true;
}
/** Cierra la capa de arriba. En el navegador pasa por el historial para que el botón Atrás coincida. */
function volver() { if (motor.nativo) cerrarUltima(); else if (capas.length) history.back(); }
window.addEventListener('popstate', (e) => { const n = e.state?.n || 0; while (capas.length > n) cerrarUltima(); });
function volverAlInicio() { if (motor.nativo) while (capas.length) cerrarUltima(); else if (capas.length) history.go(-capas.length); }
/** Cierra la capa de arriba y sigue cuando ya cerró: en el navegador, volver tarda un instante. */
function volverY(f) { const c = capas.at(-1), g = c.alCerrar; c.alCerrar = () => { g?.(); setTimeout(f); }; volver(); }
const arriba = () => capas.at(-1)?.id;

let relojBrindis;
function brindis(texto, accion, alHacer, alVencer) {
  const b = $('#brindis');
  clearTimeout(relojBrindis);
  document.documentElement.style.setProperty('--sobre', $('#sobre').offsetHeight + 'px');
  b.vencer?.(); // el anterior ya no se puede deshacer
  b.innerHTML = `<span>${esc(texto)}</span>${accion ? `<button>${esc(accion)}</button>` : ''}`;
  b.vencer = alVencer;
  const fin = () => { b.classList.remove('ver'); const v = b.vencer; b.vencer = null; v?.(); };
  if (accion) b.querySelector('button').onclick = () => { b.vencer = null; clearTimeout(relojBrindis); b.classList.remove('ver'); alHacer(); };
  b.classList.add('ver');
  relojBrindis = setTimeout(fin, accion ? 5500 : Math.max(2800, texto.length * 65));
}

const vibrar = (t) => { if (aj.vibrar) motor.vibrar(t); };
document.addEventListener('pointerdown', (e) => { if (e.target.closest('button, select, .llave, .elegir label') && !e.target.closest('#fijar')) vibrar('tecla'); });
document.addEventListener('input', (e) => { if (e.target.matches('textarea, input[type=text], input[type=password]')) vibrar('tecla'); });

/* ---------- Inicio ---------- */
const fecha = (t) => new Date(t).toLocaleString('es-PE', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const principal = (m) => (esLineal(m.figura) ? textoLongitud(m.total, aj.unidad) : textoArea(m.area, aj.unidad));
const mini = (m) => (m.foto ? `<img src="${motor.urlFoto(m.foto)}" alt="" loading="lazy">` : croquis(m, { ancho: 56, alto: 56, cotas: false }));

async function pintarInicio() {
  let lista = [];
  try { lista = await Mediciones.todas(); } catch { brindis('No se pudo leer el historial de este equipo'); }
  const u = lista[0];
  if (u) {
    const [n, un] = partes(principal(u));
    $('#ultima').innerHTML = `<button data-id="${u.id}">${croquis(u, { ancho: 393, alto: 236, unidad: aj.unidad })}
      <span class="pie"><b>${esc(u.nombre)}<small>${fecha(u.fecha)}</small></b><strong>${n}<small>${un}</small></strong></span></button>`;
  } else {
    const ej = { figura: 'rectangulo', total: 10.6, area: 6.72, lados: [3.2, 2.1, 3.2, 2.1], verts: [[0, 0, 0], [3.2, 0, 0], [3.2, 0, -2.1], [0, 0, -2.1]] };
    $('#ultima').innerHTML = croquis(ej, { ancho: 393, alto: 236, unidad: aj.unidad }) + '<p>Apunta con la cámara, fija los puntos y guarda. Tu última medición queda aquí, acotada como en este ejemplo.</p>';
  }
  informe.pintarLista(lista.length > 0);
  $('#sec-guardadas').hidden = !lista.length;
  $('#cuantas').textContent = lista.length || '';
  $('#lista').innerHTML = lista.map((m) => `<button class="item" data-id="${m.id}"><span class="mini">${mini(m)}</span><div class="que"><b>${esc(m.nombre)}</b><small>${fecha(m.fecha)}</small></div><strong>${junta(principal(m))}</strong></button>`).join('');
}
$('#inicio').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) verFicha(b.dataset.id); });
tablero($('#tablero'), (f) => medirCon(f));
$$('[data-volver], [data-cerrar]').forEach((b) => b.addEventListener('click', volver));
$$('.velo:not([data-fija])').forEach((v) => v.addEventListener('click', (e) => { if (e.target === v) volver(); }));

function avisoFijo(titulo, texto, boton, alTocar) {
  const c = $('#soporte');
  c.hidden = !titulo;
  if (!titulo) return;
  c.innerHTML = `<b>${esc(titulo)}</b><p>${texto}</p>${boton ? `<button class="texto" style="padding:0">${esc(boton)}</button>` : ''}`;
  if (boton) c.querySelector('button').onclick = alTocar;
}

/* ---------- Medición ---------- */
let figura = aj.figura, E = {}, medida = null, foto = null, esperaFoto = null, abierta = false;
const PASOS = {
  distancia: ['Apunta al inicio y fija el punto', 'Apunta al final y fija el punto'],
  altura: ['Fija la base, a ras del piso', 'Sube la mira hasta el tope y fija'],
  nivel: ['Fija el primer punto', 'Fija el segundo. El desnivel no se cuenta'],
  ruta: ['Fija el inicio del recorrido', 'Fija cada quiebre del recorrido', 'Fija el siguiente quiebre o termina'],
  triangulo: ['Fija el primer vértice', 'Fija el segundo vértice', 'Fija el tercer vértice'],
  rectangulo: ['Fija una esquina', 'Fija la otra esquina del mismo lado', 'Lleva la mira hasta el ancho y fija'],
  cuadrado: ['Fija una esquina', 'Fija la otra esquina del mismo lado', 'Apunta hacia donde va el cuadrado y fija'],
  rombo: ['Fija un vértice', 'Fija el otro vértice del mismo lado', 'Mueve la mira para inclinarlo y fija'],
  poligono: ['Fija el primer vértice', 'Fija el segundo vértice', 'Fija el tercer vértice', 'Sigue fijando, o vuelve al primero para cerrar']
};
const RASTREO = {
  iniciando: 'Mueve el celular de lado a lado, despacio',
  luz: 'Falta luz. Enciende la linterna o acércate a una zona iluminada',
  rapido: 'Muévelo más despacio',
  textura: 'La superficie es muy lisa. Incluye en la imagen bordes u objetos',
  camara: 'Otra app está usando la cámara'
};

let bloqueo = null; // en el navegador, el motivo por el que no se puede medir
function medirCon(f) {
  if (bloqueo) { avisoFijo(bloqueo.titulo, bloqueo.texto); $('#inicio').scrollTop = 0; return; }
  avisoFijo();
  figura = aj.figura = f;
  guardarAjustes(aj);
  E = {}; medida = null; abierta = false;
  document.body.classList.add('midiendo');
  $('#inicio').hidden = true;
  $('#linterna').hidden = true;
  abrir('medir', () => {
    motor.parar();
    descartarFoto();
    abierta = false;
    document.body.classList.remove('midiendo');
    $('#inicio').hidden = false;
    pintarInicio();
  });
  pintarMedir();
  motor.ajustes(aj, cal);
  motor.ayudas(aj);
  $('#iman').hidden = !motor.nativo; $('#iman').setAttribute('aria-pressed', aj.iman);
  ponerVisor();
  motor.iniciar(f);
}
function ponerVisor() { const r = $('#visor').getBoundingClientRect(); document.documentElement.style.setProperty('--visor-b', innerHeight - r.bottom + 'px'); motor.visor(r); }
new ResizeObserver(() => { if (!$('#medir').hidden) ponerVisor(); }).observe($('#visor'));

const partes = (t) => (t.u === '"' ? [t.n + t.u, ''] : [t.n, t.u]); // las pulgadas van pegadas a la cifra
const dato = (k, v) => `<span>${k}<b>${v}</b></span>`;
const pendiente = (d) => (d.horizontal > 0.02 ? Math.abs(d.desnivel / d.horizontal) * 100 : 0);

function detalles(d, lista) {
  const r = [];
  if (figura === 'distancia' && Math.abs(d.desnivel) > 0.02) r.push(dato('Horizontal', L(d.horizontal)), dato('Desnivel', L(Math.abs(d.desnivel))), dato('Pendiente', pendiente(d) > 999 ? 'vertical' : pendiente(d).toFixed(0) + ' %'));
  if (figura === 'nivel' && Math.abs(d.desnivel) > 0.02) r.push(dato('Desnivel descontado', L(Math.abs(d.desnivel))));
  if (figura === 'ruta') r.push(dato(lista ? 'Tramos' : 'Tramo actual', lista ? d.lados.length : L(d.tramo)));
  if (!esLineal(figura)) {
    if (lista) {
      const pares = ['rectangulo', 'cuadrado', 'rombo'].includes(figura);
      if (figura === 'cuadrado' || figura === 'rombo') r.push(dato('Lado', L(d.lados[0])));
      else if (pares) r.push(dato('Lados', L(d.lados[0]) + ' × ' + L(d.lados[1])));
      r.push(dato('Perímetro', L(d.total)));
      if (!pares && d.lados.length <= 4) d.lados.forEach((l, i) => r.push(dato('Lado ' + (i + 1), L(l))));
    } else if (d.area > 0) r.push(dato('Área', A(d.area)), dato('Perímetro', L(d.total)));
  }
  return r.join('');
}

let firma = '';
function pintarMedir() {
  const lista = !!medida, k = E.k || 0, d = medida || E, vivo = !lista && k > 0 && E.apunta;
  const caja = $('#medir');
  caja.className = 'pantalla ' + (lista ? 'lista' : vivo ? 'vivo' : 'libre');
  let n = '', u = '', m = '', pu = '';
  if (lista) {
    const t = principal({ ...medida, figura });
    [n, u] = partes(t); m = margen({ ...medida, figura }); if (esLineal(figura)) pu = P(medida.total);
  } else if (vivo) {
    const x = esLineal(figura) ? E.total : E.tramo, t = textoLongitud(x, aj.unidad);
    pu = P(x); [n, u] = partes(t); m = E.margen ? '± ' + L(E.margen) : '';
  } else if (E.apunta && !k) {
    const t = textoLongitud(E.lejos, aj.unidad);
    [n, u] = partes(t); m = 'hasta la mira';
  }
  $('#cifra-n').textContent = n; $('#cifra-u').textContent = u; $('#cifra-m').textContent = m; $('#cifra-p').textContent = pu;
  const dv = lista || vivo ? detalles(d, lista) : '';
  if (dv !== firma) { $('#detalle-vivo').innerHTML = dv; firma = dv; }

  $('#cambiar-nombre').textContent = FIGURAS[figura].nombre;
  $('#fila-apuntar').hidden = lista; $('#fila-listo').hidden = !lista;
  $('#deshacer').disabled = !k;
  $('#fijar').classList.toggle('sin', !E.apunta);
  $('#fijar .avance').style.strokeDasharray = `${E.apunta ? Math.round((E.firme || 0) * 100) : 0} 100`;
  const fin = !lista && ((figura === 'ruta' && k >= 2) || (figura === 'poligono' && k >= 3));
  $('#terminar').hidden = !fin && !lista;
  $('#terminar').textContent = lista ? 'Medir otra vez' : figura === 'ruta' ? 'Terminar ruta' : 'Cerrar polígono';

  let msg = '', alerta = false;
  if (lista) { if (medida.desvio > 0.03) msg = `Los vértices se separan ${L(medida.desvio)} de un mismo plano. Toma el área como aproximada.`; }
  else if (!abierta) msg = 'Abriendo la cámara';
  else if (E.rastreo && E.rastreo !== 'ok') { msg = RASTREO[E.rastreo] || RASTREO.iniciando; alerta = E.rastreo !== 'iniciando'; }
  else if (!E.apunta) msg = k ? 'Apunta a una superficie' : 'Apunta a una superficie y mueve el celular de lado a lado';
  else if (!k && E.paralaje < 0.04) msg = 'Mueve el celular unos centímetros a los lados y vuelve a apuntar';
  else if (E.cierra) msg = 'Fija para cerrar el polígono';
  else msg = PASOS[figura][Math.min(k, PASOS[figura].length - 1)];
  const hayPlano = pintarPlano(lista || alerta);
  const c = $('#mensaje');
  c.hidden = hayPlano;
  if (c.textContent !== msg) c.textContent = msg;
  c.classList.toggle('alerta', alerta);
}
/* Aviso de que el punto cae en una superficie que está detrás del plano del punto anterior */
let planoVisto = 0;
function pintarPlano(oculto) {
  const p = $('#plano'), lejos = E.detras > 0.04, ahora = Date.now();
  if (oculto || !E.apunta || !E.k) { planoVisto = 0; p.hidden = true; return false; }
  if (E.mismo || lejos) {
    if (!planoVisto) vibrar('tecla');
    planoVisto = ahora;
    const t = E.mismo ? 'Sigue el plano del punto anterior' : `Este punto queda ${L(E.detras)} ${{ abajo: 'más abajo que', arriba: 'más arriba que', atras: 'por detrás de' }[E.hacia] || 'por detrás de'}l anterior`.replace('quel', 'que el');
    const b = E.mismo ? 'Tomar el fondo' : 'Igualar';
    if (p.firstChild.textContent !== t) p.firstChild.textContent = t;
    if (p.lastChild.textContent !== b) p.lastChild.textContent = b;
    p.dataset.modo = E.mismo ? 2 : 1;
  }
  p.hidden = ahora - planoVisto > 500; // la profundidad parpadea en los bordes: el aviso no
  return !p.hidden;
}
$('#plano').lastChild.onclick = () => { motor.plano(+$('#plano').dataset.modo); vibrar('toque'); };

/** El margen de un área va en la misma unidad que el área, para compararlos de un vistazo. */
const margen = (m) => {
  if (esLineal(m.figura)) return '± ' + L(m.margen);
  const e = margenArea(m.lados, m.margen);
  return '± ' + (principal(m).u === 'm²' ? Math.max(e, 0.01).toFixed(2) + ' m²' : A(e));
};

$('#salir').onclick = volver;
$('#fijar').onclick = () => { if (!medida) motor.fijar(); };
$('#deshacer').onclick = $('#deshacer2').onclick = () => motor.deshacer();
$('#terminar').onclick = () => { if (medida) otraVez(); else motor.terminar(); };
$('#foto').onclick = $('#foto2').onclick = () => pedirFoto();
$('#iman').onclick = () => {
  aj.iman = !aj.iman; guardarAjustes(aj); motor.ayudas(aj);
  $('#iman').setAttribute('aria-pressed', aj.iman);
  brindis(aj.iman ? 'Imán encendido: la mira se pega a esquinas y bordes' : 'Imán apagado: el punto va donde está la mira');
};
$('#linterna').onclick = () => motor.linterna(!E.linterna);
$('#cambiar').onclick = () => { $$('#tablero2 .figura').forEach((b) => b.setAttribute('aria-pressed', b.dataset.figura === figura)); abrir('h-figura'); };
tablero($('#tablero2'), (f) => {
  volver();
  if (f === figura && !medida) return;
  figura = aj.figura = f; guardarAjustes(aj);
  medida = null; E = { ...E, k: 0 }; descartarFoto();
  motor.figura(f);
  pintarMedir();
});
function otraVez() { medida = null; E = { ...E, k: 0 }; descartarFoto(); motor.nueva(); pintarMedir(); }

/* Foto */
function pedirFoto() { motor.foto(); }
function descartarFoto() { if (foto) motor.borrarFoto(foto); foto = null; }
function pieDeFoto() {
  const f = FIGURAS[figura].nombre, m = medida;
  const p = !m ? f : esLineal(figura) ? [L(m.total), P(m.total)].filter(Boolean).join('   ') : `${A(m.area)}  perímetro ${L(m.total)}`;
  const medidas = m && figura === 'distancia' && Math.abs(m.desnivel) > 0.02 ? `Horizontal ${L(m.horizontal)}, desnivel ${L(Math.abs(m.desnivel))}` : m && !esLineal(figura) ? `Lados ${m.lados.slice(0, figura === 'rectangulo' ? 2 : figura === 'cuadrado' || figura === 'rombo' ? 1 : 6).map(LP).join(', ')}` : '';
  return { principal: p, detalle: [[f, m && 'margen ' + margen(m), fecha(Date.now())].filter(Boolean).join(', '), medidas].filter(Boolean).join('\n') };
}

function verCaptura(d) {
  vibrar('toque');
  $('#k-imagen').src = motor.urlFoto(foto);
  $('#k-texto').textContent = (d.galeria ? 'Está en tu galería, álbum Regla AR.' : '') + (medida ? ' Si guardas la medición, queda adjunta.' : '');
  $('#k-aviso').hidden = d.cabe !== false;
  if ($('#h-captura').hidden) abrir('h-captura');
}
$('#k-compartir').onclick = () => Promise.resolve(motor.compartir(foto, medida ? resumen({ ...medida, figura, nombre: FIGURAS[figura].nombre, fecha: Date.now() }) : 'Regla AR')).catch(() => brindis('Este navegador no permite compartir'));

/* Guardar */
$('#guardar').onclick = async () => {
  if (!medida) return;
  if (aj.fotoAlGuardar && !foto) {
    $('#guardar').disabled = true;
    await new Promise((si) => { esperaFoto = si; motor.foto(); setTimeout(si, 3000); });
    esperaFoto = null;
    $('#guardar').disabled = false;
    if (!medida) return;
  }
  const t = principal({ ...medida, figura });
  $('#g-resumen').innerHTML = `<span class="mini">${mini({ ...medida, figura, foto })}</span><div><strong>${junta(t)}</strong><small>${margen(medida)}</small></div>`;
  $('#g-nombre').value = '';
  $('#g-nombre').placeholder = nombreSugerido();
  abrir('h-guardar');
};
const nombreSugerido = () => `${FIGURAS[figura].nombre} ${(aj.conteo[figura] || 0) + 1}`;
$('#form-guardar').onsubmit = async (e) => {
  e.preventDefault();
  if (!medida) return;
  const m = { ...medida, figura, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fecha: Date.now(), nombre: $('#g-nombre').value.trim() || nombreSugerido(), foto };
  try { await Mediciones.guardar(m); } catch { brindis('No se pudo guardar. Libera espacio en el celular e intenta de nuevo'); return; }
  aj.conteo = { ...aj.conteo, [figura]: (aj.conteo[figura] || 0) + 1 };
  guardarAjustes(aj);
  foto = null; // ahora pertenece a la medición guardada
  volver();
  vibrar('listo');
  brindis('Guardada: ' + m.nombre);
  otraVez();
};

/* ---------- Ficha ---------- */
let F = null;
async function verFicha(id) {
  F = await Mediciones.una(id);
  if (!F) return;
  $('#f-modos').hidden = !F.foto;
  vistaFicha(F.foto ? 'foto' : 'croquis');
  $('#f-nombre').value = F.nombre;
  const t = principal(F);
  $('#f-valor').innerHTML = `${t.n}${t.u === '"' ? '"' : `<small>${t.u}</small>`}`;
  const filas = [['Figura', FIGURAS[F.figura].nombre], ['Margen estimado', margen(F)]];
  if (esLineal(F.figura) && P(F.total)) filas.splice(1, 0, ['En pulgadas', P(F.total)]);
  if (F.figura === 'distancia' && Math.abs(F.desnivel) > 0.02) filas.push(['Horizontal', LP(F.horizontal)], ['Desnivel', LP(Math.abs(F.desnivel))], ['Pendiente', `${pendiente(F).toFixed(1)} % (${(Math.atan2(Math.abs(F.desnivel), F.horizontal) * 180 / Math.PI).toFixed(1)}°)`]);
  if (F.figura === 'nivel') filas.push(['Desnivel descontado', LP(Math.abs(F.desnivel))]);
  if (F.figura === 'ruta') F.lados.forEach((l, i) => filas.push(['Tramo ' + (i + 1), LP(l)]));
  if (!esLineal(F.figura)) {
    const par = ['rectangulo', 'cuadrado', 'rombo'].includes(F.figura);
    F.lados.slice(0, F.figura === 'rectangulo' ? 2 : par ? 1 : undefined).forEach((l, i) => filas.push([par && F.figura !== 'rectangulo' ? 'Lado' : 'Lado ' + (i + 1), LP(l)]));
    filas.push(['Perímetro', LP(F.total)]);
    if (F.figura === 'rombo') filas.push(['Diagonales', F.diagonales.map(LP).join(' y ')]);
    else if (par) filas.push(['Diagonal', LP(F.diagonales[0])]);
    if (F.angulos?.length && !['rectangulo', 'cuadrado'].includes(F.figura)) filas.push(['Ángulos', F.angulos.slice(0, F.figura === 'rombo' ? 2 : 8).map((a) => a.toFixed(0) + '°').join('  ')]);
  }
  if (Math.abs(F.factor - 1) > 1e-4) filas.push(['Corrección de escala', ((F.factor - 1) * 100).toFixed(2) + ' %']);
  filas.push(['Fecha', fecha(F.fecha)]);
  $('#f-tabla').innerHTML = filas.map(([k, v]) => `<div><dt>${k}</dt><dd${/^(Figura|Fecha)$/.test(k) ? '' : ' class="n"'}>${esc(v)}</dd></div>`).join('');
  $('#f-cinta').hidden = !esLineal(F.figura);
  abrir('ficha', () => pintarInicio());
  $('#ficha').scrollTop = 0;
}
function vistaFicha(v) {
  $('#f-vista').innerHTML = v === 'foto' ? `<img src="${motor.urlFoto(F.foto)}" alt="Foto con las medidas">` : croquis(F, { ancho: 393, alto: 320, unidad: aj.unidad });
  $$('#f-modos button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vista === v));
}
$('#f-modos').onclick = (e) => { const b = e.target.closest('button'); if (b) vistaFicha(b.dataset.vista); };
$('#f-nombre').onchange = async () => { const n = $('#f-nombre').value.trim(); if (!n) { $('#f-nombre').value = F.nombre; return; } F.nombre = n; await Mediciones.guardar(F); };
$('#f-nombre').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
$('#f-borrar').onclick = async () => {
  const m = F;
  await Mediciones.borrar(m.id);
  volver();
  brindis('Eliminada: ' + m.nombre, 'Deshacer', async () => { await Mediciones.guardar(m); pintarInicio(); }, () => liberarFoto(m.foto));
};
$('#f-informe').onclick = () => informe.abrirInforme(null, F);
/** Borra la foto si ya no la usa ninguna medición ni ningún informe. */
async function liberarFoto(f) {
  if (!f) return;
  const [a, b] = await Promise.all([Mediciones.todas(), Informes.todas()]);
  if (typeof f !== 'string' || !a.concat(...b.map((i) => i.items.map((x) => x.m))).some((m) => m.foto === f)) motor.borrarFoto(f);
}
function resumen(m) {
  const l = [`${m.nombre}: ${junta(principal(m))}${esLineal(m.figura) && P(m.total) ? ` = ${P(m.total)}` : ''} (${margen(m)})`];
  if (!esLineal(m.figura)) l.push(`Lados: ${m.lados.map(LP).join(', ')}`, `Perímetro: ${LP(m.total)}`);
  if (m.figura === 'ruta') l.push(`Tramos: ${m.lados.map(LP).join(', ')}`);
  if (m.figura === 'distancia' && Math.abs(m.desnivel) > 0.02) l.push(`Horizontal: ${LP(m.horizontal)}, desnivel: ${LP(Math.abs(m.desnivel))}`);
  return l.concat(fecha(m.fecha) + ', Regla AR').join('\n');
}
$('#f-compartir').onclick = () => Promise.resolve(motor.compartir(F.foto, resumen(F))).catch(() => brindis('Este navegador no permite compartir'));

/* Calibración */
$('#f-cinta').onclick = () => {
  $('#c-texto').textContent = `La app midió ${L(F.total)}. Escribe lo que marca la cinta en el mismo tramo.`;
  $('#c-real').value = ''; $('#c-error').hidden = true;
  abrir('h-cinta');
  $('#c-real').focus();
};
$('#form-cinta').onsubmit = (e) => {
  e.preventDefault();
  const r = parseFloat($('#c-real').value.replace(',', '.')) / 100, dif = r / F.crudo - 1;
  const falla = !(r > 0) ? 'Escribe la medida en centímetros, por ejemplo 312.5' : F.crudo < 0.5 ? 'Este tramo es muy corto para calibrar. Usa uno de 1 m o más.' : Math.abs(dif) > 0.1 ? `Hay ${Math.abs(dif * 100).toFixed(0)} % de diferencia. Revisa el dato o repite la medición.` : '';
  $('#c-error').textContent = falla; $('#c-error').hidden = !falla;
  if (falla) return;
  aj.cinta = [...aj.cinta.filter((x) => x.id !== F.id), { id: F.id, m: F.crudo, r, nombre: F.nombre }];
  cal = calibrar(aj.cinta);
  guardarAjustes(aj);
  volver();
  brindis(`Calibración actualizada con ${cal.n} ${cal.n === 1 ? 'comparación' : 'comparaciones'}`);
};
function pintarCal() {
  const c = $('#cal');
  if (!cal.n) { c.innerHTML = '<p>Mide algo de largo conocido y guárdalo. En su ficha, toca Comparar con cinta métrica. Con tres comparaciones la app corrige la escala de tu celular y muestra un margen calculado con tus propios datos.</p>'; return; }
  const pc = (x) => (x > 0 ? '+' : '') + (x * 100).toFixed(2) + ' %';
  c.innerHTML = `<div class="cuadro"><span>Corrección aplicada</span><strong>${pc(cal.factor - 1)}</strong></div>
    <div class="cuadro"><span>Error que queda</span><strong>± ${(cal.error * 100).toFixed(1)} %</strong></div>
    ${aj.cinta.map((x) => `<div class="cuadro"><span>${esc(x.nombre)}<small style="display:block;color:var(--gris)">app ${L(x.m)}, cinta ${L(x.r)}</small></span><button data-quitar="${x.id}">Quitar</button></div>`).join('')}
    ${cal.n < 3 ? `<p style="padding-top:12px">Agrega ${3 - cal.n} más, de largos distintos, para un margen confiable.</p>` : ''}`;
}
$('#cal').onclick = (e) => {
  const b = e.target.closest('[data-quitar]');
  if (!b) return;
  aj.cinta = aj.cinta.filter((x) => x.id !== b.dataset.quitar);
  cal = calibrar(aj.cinta); guardarAjustes(aj); pintarCal();
};

/* ---------- Ajustes ---------- */
$('[data-ir=ajustes]').onclick = () => { pintarAjustes(); pintarCal(); informe.pintarFila(); abrir('ajustes', () => pintarInicio()); $('#ajustes').scrollTop = 0; };
function pintarAjustes() {
  $$('.segmento[data-ajuste] button').forEach((b) => b.setAttribute('aria-pressed', String(aj[b.parentNode.dataset.ajuste]) === b.dataset.v));
  $$('.llave').forEach((c) => { c.checked = aj[c.dataset.ajuste]; });
  $$('.solo-apk').forEach((o) => { o.hidden = !motor.nativo; });
  $('#op-girar').hidden = motor.nativo;
  $('#version').textContent = `Regla AR ${motor.version || VERSION}, ${motor.nativo ? 'motor ARCore' : 'motor WebXR'}`;
}
$('#ajustes').addEventListener('click', (e) => {
  const b = e.target.closest('.segmento button');
  if (!b) return;
  const k = b.parentNode.dataset.ajuste;
  aj[k] = k === 'muestras' ? +b.dataset.v : b.dataset.v;
  guardarAjustes(aj); pintarAjustes(); pintarCal();
});
$$('.llave').forEach((c) => c.addEventListener('change', () => { aj[c.dataset.ajuste] = c.checked; guardarAjustes(aj); }));

$('#exportar').onclick = async () => {
  const n = (x) => (x ?? 0).toFixed(4), t = [['fecha', 'nombre', 'figura', 'longitud_m', 'area_m2', 'margen_m', 'lados_m', 'horizontal_m', 'desnivel_m', 'correccion', 'longitud_pulg']];
  for (const m of await Mediciones.todas()) t.push([new Date(m.fecha - new Date(m.fecha).getTimezoneOffset() * 6e4).toISOString().slice(0, 19).replace('T', ' '), m.nombre, FIGURAS[m.figura].nombre, n(m.total), n(m.area), n(m.margen), m.lados.map(n).join(' | '), n(m.horizontal), n(m.desnivel), n(m.factor), (m.total / 0.0254).toFixed(2)]);
  const csv = '\ufeff' + t.map((f) => f.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const d = await motor.guardarArchivo(`mediciones-${new Date().toLocaleDateString('sv')}.csv`, 'text/csv', csv);
  brindis(d ? `CSV guardado en ${d}` : 'No se pudo guardar el CSV');
};

/* ---------- Lo que avisa el motor ---------- */
const AVISOS = {
  sin_superficie: 'Todavía no hay una superficie bajo la mira',
  repetido: 'Ese punto ya está fijado. Mueve la mira',
  aplastada: 'Separa más la mira del primer lado',
  sin_rastreo: 'Se perdió el rastreo. Mueve el celular despacio',
  camara: 'Otra app tomó la cámara. Vuelve al inicio y mide de nuevo'
};
const FALLAS = {
  permiso: ['La cámara está bloqueada', 'Regla AR mide con la imagen de la cámara. Permite el acceso para continuar.', 'Permitir cámara', () => medirCon(figura)],
  permiso_ajustes: ['La cámara está bloqueada', 'Abre los permisos de Regla AR y activa Cámara.', 'Abrir permisos', () => motor.abrirAjustes()],
  instalar: ['Falta un componente de Google', 'La medición usa Servicios de Google Play para RA. Se instala una sola vez desde Play Store.', 'Instalar', () => medirCon(figura)],
  incompatible: ['Este celular no es compatible', 'Google no certificó este modelo para realidad aumentada con ARCore.'],
  camara: ['No se pudo abrir la cámara', 'Cierra las otras apps que la usan y vuelve a intentar.', 'Intentar de nuevo', () => medirCon(figura)]
};
const pxs = (v) => Math.max(0, v || 0).toFixed(1) + 'px';
window.Regla = {
  atras() { return cerrarUltima(); },
  pieDeFoto,
  nativo(tipo, d = {}) {
    if (tipo === 'bordes') { const s = document.documentElement.style; s.setProperty('--arriba', pxs(d.arriba)); s.setProperty('--abajo', pxs(d.abajo)); s.setProperty('--teclado', pxs(d.teclado)); if (d.teclado > 0) document.activeElement?.scrollIntoView?.({ block: 'nearest' }); return; }
    if (tipo === 'sin_app') { brindis('No hay una app que abra este archivo. Instala un lector o compártelo'); return; }
    if (tipo === 'abrir') { if (!FIGURAS[d.figura]) return; while (capas.length && arriba() !== 'medir') cerrarUltima(); if (arriba() === 'medir') { figura = d.figura; medida = null; E = { ...E, k: 0 }; motor.figura(figura); pintarMedir(); } else medirCon(d.figura); return; }
    if (tipo === 'foto') {
      if (d.error) { brindis('No se pudo sacar la foto'); esperaFoto?.(); return; }
      if ($('#medir').hidden) { motor.borrarFoto(d.archivo); return; }
      descartarFoto();
      foto = d.archivo;
      if (esperaFoto) esperaFoto(); else verCaptura(d);
      return;
    }
    if ($('#medir').hidden) return;
    if (tipo === 'abierta') { abierta = true; $('#linterna').hidden = !d.linterna; pintarMedir(); }
    else if (tipo === 'falla') { volverAlInicio(); avisoFijo(...(FALLAS[d.codigo] || FALLAS.camara)); $('#inicio').scrollTop = 0; }
    else if (tipo === 'estado') {
      if (!medida && d.completa) return; // estado viejo, de antes de empezar otra
      if (medida && !d.completa) { medida = null; descartarFoto(); } // se deshizo el último punto
      if (medida && arriba() !== 'medir') return;
      if (d.iman === 'esquina' && E.iman !== 'esquina') vibrar('tecla');
      E = d;
      $('#linterna').setAttribute('aria-pressed', !!d.linterna);
      pintarMedir();
    }
    else if (tipo === 'fijado') { vibrar('fijar'); E = { ...E, k: d.k, firme: 0 }; pintarMedir(); }
    else if (tipo === 'completa' && d.afinada) { if (medida && arriba() === 'medir') { medida = d; pintarMedir(); } } // el motor corrigió un punto con imágenes nuevas
    else if (tipo === 'completa') { medida = d; E = { ...E, completa: true }; vibrar('listo'); pintarMedir(); }
    else if (tipo === 'fin') volverAlInicio();
    else if (tipo === 'volumen') { if (arriba() === 'medir' && !medida) motor.fijar(); }
    else if (tipo === 'aviso') { vibrar('tecla'); brindis(AVISOS[d.codigo] || AVISOS.sin_rastreo); }
  }
};

const informe = informes({ $, $$, esc, aj, guardarAjustes, cal: () => cal, motor, abrir, volver, volverY, brindis, vibrar, pintarInicio, mini, fecha, liberarFoto });
pintarInicio();
motor.soporta().then((s) => { if (!s.ok) { bloqueo = s; avisoFijo(s.titulo, s.texto); } });
if (motor.nativo) motor.listo();
else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
