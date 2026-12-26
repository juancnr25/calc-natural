/* Cordel: lecturas de misterio, fantasmas y curiosidades. Interfaz y navegación. */
import { TEMAS, temaDe, grabado, azar, semilla } from './grabados.js';
import { S, AJUSTES, guardar, db, dia, haceDias, hoy, cumple, racha, delDia, borrar, alCambiar, respaldo, restaurar } from './almacen.js';
import * as D from './datos.js';
import { sinMarcas, textoDe, minutos, palabras } from './extractor.js';
import * as Voz from './voz.js';
import { PROVEEDORES, relatar } from './ia.js';
import * as Nube from './sync.js';
import * as Aviso from './aviso.js';
import { tramos, textoFrase, pintarFrases } from './frases.js';

export const VERSION = '1.1.3';
const $ = s => document.querySelector(s), vista = $('#vista'), hoja = $('#hoja');
const APK = window.AndroidCordel, TODOS = Object.keys(TEMAS);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const conMarcas = t => esc(t).replace(/\u0002/g, '<i>').replace(/\u0003/g, '</i>').replace(/\u0004/g, '<b>').replace(/\u0005/g, '</b>');
const num = n => n.toLocaleString('es-PE');
const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
const peso = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  hoy: ic('<path d="M2 4h20"/><path d="M5 4v15h6V4M14 4v11h6V4"/>'), explorar: ic('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21"/>'),
  azar: ic('<rect x="4" y="4" width="16" height="16"/><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01" stroke-width="2.800"/>'),
  mochila: ic('<path d="M6 21V10a6 6 0 0 1 12 0v11z"/><path d="M10 4V3h4v1M9 21v-6h6v6M9 11h6"/>'), tu: ic('<path d="M2 4h20M6 4v16M12 4v12M18 4v14"/><circle cx="6" cy="10" r="1.600" fill="currentColor"/><circle cx="6" cy="15" r="1.600" fill="currentColor"/><circle cx="12" cy="9" r="1.600" fill="currentColor"/><circle cx="18" cy="12" r="1.600" fill="currentColor"/>'),
  atras: ic('<path d="M15 5l-7 7 7 7"/>'), guardar: ic('<path d="M6 3h12v18l-6-5-6 5z"/>'), guardado: ic('<path d="M6 3h12v18l-6-5-6 5z" fill="currentColor"/>'),
  letra: ic('<path d="M3 19 8.500 5 14 19M5 14h7"/><path d="M21 19v-7"/><circle cx="18" cy="15.500" r="3.200"/>'), voz: ic('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/>'),
  pausa: ic('<path d="M8 5v14M16 5v14" stroke-width="4"/>'), sigue: ic('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'), antes: ic('<path d="M18 5l-9 7 9 7zM6 5v14"/>'), luego: ic('<path d="M6 5l9 7-9 7zM18 5v14"/>'),
  cerrar: ic('<path d="M5 5l14 14M19 5 5 19"/>'), compartir: ic('<path d="M12 15V3M8 7l4-4 4 4M5 12v9h14v-9"/>'), relato: ic('<path d="M4 20c6 0 13-4 16-16C9 5 5 11 5 17"/><path d="M4 20 14 10"/>'), fuera: ic('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'),
  frase: ic('<path d="M4 20h16M7 15l8-11 4 3-8 11-5 1z"/>'), nota: ic('<path d="M4 4h16v12H11l-5 4v-4H4z"/><path d="M8 8.500h8M8 12h5"/>'),
  otra: ic('<path d="M20 11a8 8 0 0 0-14.500-3.500L3 10M3 4v6h6M4 13a8 8 0 0 0 14.500 3.500L21 14M21 20v-6h-6"/>')
};
const vibrar = (ms = 8) => { if (S.aj.vibrar && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* sin motor */ } };
let relojAviso;
function aviso(t, accion, fn) {
  const a = $('#aviso'); a.textContent = t;
  if (accion) { const b = document.createElement('button'); b.textContent = accion; b.onclick = () => { a.classList.remove('ver'); fn(); }; a.append(b); }
  a.classList.add('ver'); clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove('ver'), accion ? 7000 : 3200);
}

/* ================= piezas ================= */
const papel = it => TEMAS[temaDe(it)].papel;
const largo = (t, n = 24) => t.length > n ? ' class="largo"' : '';
const lam = (it, w) => `<div class="lam">${it.i ? `<img src="${esc(D.miniatura(it.i, w))}" data-id="${it.id}" crossorigin="anonymous" loading="lazy" decoding="async" alt="">` : grabado(it)}</div>`;
document.addEventListener('error', async e => { // sin señal: foto guardada en la mochila o, si no hay, el grabado del tema
  const g = e.target; if (g.tagName !== 'IMG') return;
  if (g.hasAttribute('crossorigin') && navigator.onLine) { const u = g.src; g.removeAttribute('crossorigin'); g.src = ''; g.src = u; return; } // servidor sin CORS: se muestra igual, sin guardarla
  if (g.closest('figure')) { g.closest('figure').remove(); return; }
  if (!g.dataset.id) return; const it = D.item(g.dataset.id), u = !g.dataset.local && await D.imagenLocal(g.dataset.id);
  if (u) { g.dataset.local = 1; g.removeAttribute('crossorigin'); g.src = u; } else if (it && g.parentElement) g.parentElement.innerHTML = grabado(it);
}, true);

const tiempo = it => it.f === 'e' ? 'En su web' : `${it.m || 1} min`;
const origen = it => it.f === 's' ? (it.a ? it.a.split(' ').slice(-1)[0].replace('Bazán', 'Pardo Bazán') : 'Cuento') : { a: 'Cordel', h: 'Relato' }[it.f] || D.FUENTES[it.f];
function pliego(it) {
  const p = S.prog[it.id]?.p || 0, l = S.leidos[it.id];
  return `<a class="pliego${l ? ' leida' : ''}" href="#/l/${it.id}" style="--papel:${papel(it)};--g:${((semilla(it.id) % 30) / 10 - 1.5).toFixed(1)}">${lam(it, 330)}<h3${largo(it.t, 26)}>${esc(it.t)}</h3>${it.t.length > 26 || !it.d ? '' : `<p>${esc(it.d)}</p>`}<span class="pie"><span>${l ? 'Leída' : tiempo(it)}</span><span>${esc(origen(it))}</span></span>${!l && p > .02 ? `<span class="av" style="width:${Math.round(p * 100)}%"></span>` : ''}</a>`;
}
const cuerda = l => `<div class="cuerda">${l.map(pliego).join('')}</div>`;
const fila = (t, l, enlace = '') => l.length ? `<section class="fila"><header><h2>${esc(t)}</h2>${enlace}</header>${cuerda(l)}</section>` : '';
const renglon = (it, x = '') => `<div class="ren"><a href="#/l/${it.id}" style="--papel:${papel(it)}">${lam(it, 250)}<div><h3>${esc(it.t)}</h3><p>${esc(it.a || D.FUENTES[it.f])}, ${S.leidos[it.id] ? 'leída' : it.f === 'e' ? 'se abre en su web' : tiempo(it)}</p></div></a>${x || '<span></span>'}</div>`;

/* el cordel se mece cuando lo recorres */
const mece = new WeakMap();
document.addEventListener('scroll', e => {
  const c = e.target; if (!c.classList?.contains('cuerda')) return;
  const a = mece.get(c) || { x: c.scrollLeft }, v = Math.max(-5, Math.min(5, (c.scrollLeft - a.x) * -.35)); a.x = c.scrollLeft;
  c.style.setProperty('--v', v.toFixed(2)); clearTimeout(a.t); a.t = setTimeout(() => c.style.setProperty('--v', 0), 80); mece.set(c, a);
}, true);

/* ================= quipu: cada cuerda es un día, cada nudo son 5 minutos ================= */
function quipu(n, ancho, alto, toca) {
  const paso = ancho / n; let s = '';
  for (let i = 0; i < n; i++) {
    const k = haceDias(n - 1 - i), d = delDia(k), x = paso * (i + .5), ok = cumple(d), min = Math.round((d?.s || 0) / 60), nudos = Math.min(7, d ? Math.max(d.n || min >= 1 ? 1 : 0, Math.ceil((d.s || 0) / 300)) : 0);
    const L = alto * (.62 + azar(k)() * .3), col = ok ? 'var(--llama)' : nudos ? '#d8c9a5' : '#574c38';
    s += `<g class="c"${toca ? ` data-dia="${k}"` : ''}><rect x="${x - paso / 2}" y="0" width="${paso}" height="${alto}" fill="transparent"/><path d="M${x} 4Q${x + (i % 2 ? 1.5 : -1.5)} ${L / 2} ${x} ${L}" stroke="${col}" stroke-width="${Math.min(2.6, paso * .22)}" fill="none" stroke-linecap="round"/>${Array.from({ length: nudos }, (_, j) => `<ellipse cx="${x}" cy="${12 + j * Math.min(11, (L - 14) / 7)}" rx="${Math.min(4.4, paso * .36)}" ry="${Math.min(3.4, paso * .3)}" fill="${col}"/>`).join('')}</g>`;
  }
  return `<path d="M0 4H${ancho}" stroke="#a88d5d" stroke-width="4" stroke-linecap="round"/>${s}`;
}

/* ================= vistas ================= */
let ruta = { v: 'hoy' }, saltos = 0; const alturas = {};
const pintarBarra = () => {
  const a = (v, h, i, t) => `<a href="${h}"${ruta.v === v || (v === 'explorar' && ruta.v === 't') ? ' aria-current="page"' : ''}>${I[i]}<span>${t}</span></a>`;
  $('#barra').innerHTML = `<span class="marca">Cordel</span>${a('hoy', '#/', 'hoy', 'Hoy')}${a('explorar', '#/explorar', 'explorar', 'Explorar')}<button data-a="azar">${I.azar}<span>Al azar</span></button>${a('mochila', '#/mochila', 'mochila', 'Mochila')}${a('tu', '#/tu', 'tu', 'Tú')}`;
};
const sinLecturas = () => `<div class="vacio"><p>${navigator.onLine ? 'Estoy trayendo las lecturas. La primera vez demora unos segundos.' : 'Conéctate una vez para traer las lecturas. Después podrás leer sin señal.'}</p><button class="bt" data-a="recargar">Buscar lecturas</button></div>`;

function verHoy() {
  const temas = D.temasElegidos(TODOS), sal = dia() + (sessionStorage.otra || ''), h = new Date().getHours();
  const frase = h >= 18 || h < 5 ? 'Para esta noche' : h < 12 ? 'Para esta mañana' : 'Para esta tarde';
  const it = D.lecturaDelDia(temas, sal), r = racha(), g = D.gusto();
  const curso = Object.entries(S.prog).filter(([id, p]) => p.p > .03 && p.p < .97 && !S.leidos[id] && D.item(id)).sort((a, b) => b[1].t - a[1].t).slice(0, 10).map(([id]) => D.item(id));
  const primero = D.items.reduce((a, i) => i.n < a ? i.n : a, '9'), nuevas = D.items.filter(i => i.n > primero && i.n >= haceDias(3) && i.f !== 'h' && i.f !== 'a'), noches = D.items.filter(i => i.f === 'h' && !S.leidos[i.id]).sort((a, b) => a.n < b.n ? 1 : a.n > b.n ? -1 : 0);
  const orden = [...temas].sort((a, b) => (g[b] || 0) - (g[a] || 0));
  return `<header class="tope"><span class="logo">Cordel</span><a class="semana" href="#/tu" aria-label="Tu quipu de lectura">${r ? plural(r, 'día seguido', 'días seguidos') : 'Tu semana'}<svg viewBox="0 0 86 36" aria-hidden="true">${quipu(7, 86, 36)}</svg></a></header>
  ${it ? `<h1 class="t">${frase}</h1><article class="gran" style="--papel:${papel(it)}">${lam(it, 960)}<div class="cu"><h2${largo(it.t)}>${esc(it.t)}</h2><p class="de">${esc(it.a || TEMAS[temaDe(it)].n)}, ${plural(it.m, 'minuto', 'minutos')}</p><p>${esc(it.d)}</p><div class="bots"><a class="bt lleno" href="#/l/${it.id}">Leer ahora</a><button class="bt" data-a="otra">${I.otra}Otra</button></div></div></article>` : sinLecturas()}
  ${fila('Sigue donde te quedaste', curso)}
  ${fila('Relatos de la madrugada', noches.slice(0, 14), noches.length > 14 ? '<a href="#/relatos">Ver todos</a>' : '')}
  ${fila('Recién colgadas', D.mezclar(nuevas, sal, 16))}
  ${orden.map(t => { const l = D.items.filter(i => i.k.includes(t)); return fila(TEMAS[t].n, D.mezclar(l, sal + t), `<a href="#/t/${t}">Ver las ${num(l.length)}</a>`); }).join('')}`;
}

const F = { q: '', tema: '', dur: '', fu: '', n: 40, web: null, buscando: false };
function filtradas() {
  let l = F.q.trim().length > 1 ? D.buscar(F.q) : D.mezclar(D.items, dia(), 5000);
  if (F.tema) l = l.filter(i => i.k.includes(F.tema));
  if (F.fu) l = l.filter(i => F.fu === 'c' ? i.f !== 'e' : F.fu === 'a' ? i.f === 'a' || i.f === 'h' : i.f === F.fu);
  if (F.dur) l = l.filter(i => i.f !== 'e' && (F.dur === 'c' ? i.m <= 5 : F.dur === 'm' ? i.m > 5 && i.m <= 15 : i.m > 15));
  return l;
}
const chip = (g, v, t, p) => `<button class="chip" data-a="filtro" data-g="${g}" data-v="${v}" aria-pressed="${F[g] === v}"${p ? ` style="--papel:${p}"` : ''}>${t}</button>`;
const SECCIONES = [['misterio-hechos-insolitos', 'Misterio y hechos insólitos'], ['ufologia-y-extraterrestres', 'Ufología y extraterrestres'], ['personas-sorprendentes', 'Personas sorprendentes'], ['animales-sorprendentes', 'Animales sorprendentes'], ['curiosidades', 'Curiosidades'], ['mitos-y-leyendas', 'Mitos y leyendas'], ['civilizaciones', 'Civilizaciones'], ['lugares-y-tradiciones', 'Lugares y tradiciones'], ['biografia', 'Biografías'], ['astronomia', 'Astronomía']];
function resultados() {
  const l = filtradas(), q = F.q.trim();
  return `${F.fu === 'e' ? `<div class="bloq" style="margin-bottom:18px"><p>Abre una sección de El Pensante. Si un tema te engancha, búscalo aquí para leerlo completo. En Android también puedes compartir la página con Cordel.</p><div class="chips varias" style="padding:0">${SECCIONES.map(([r, t]) => `<a class="chip en-web" href="https://elpensante.com/category/${r}/" target="_blank" rel="noopener">${t}</a>`).join('')}</div></div>` : ''}${l.length ? `<div class="lista">${l.slice(0, F.n).map(i => renglon(i)).join('')}</div>${l.length > F.n ? `<div class="vacio"><button class="bt" data-a="mas">Mostrar más</button></div>` : ''}` : `<p class="vacio">${q ? `Nada con “${esc(q)}” en tu cordel.` : 'Ninguna lectura cumple esos filtros. Quita alguno.'}</p>`}
  ${q.length > 2 ? `<h2 class="sub">En toda Wikipedia</h2>${F.web ? (F.web.length ? `<div class="lista">${F.web.filter(i => !l.slice(0, F.n).includes(i)).map(i => renglon(i)).join('')}</div>` : '<p class="vacio">Wikipedia tampoco tiene resultados.</p>') : `<div class="vacio">${F.buscando ? 'Buscando…' : navigator.onLine ? '<button class="bt" data-a="web">Buscar en Wikipedia</button>' : 'Necesitas conexión para buscar fuera de tu cordel.'}</div>`}` : ''}`;
}
function verExplorar() {
  return `<h1 class="t">Explorar</h1><label class="busca">${I.explorar}<input id="q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Llorona, ovnis, Rasputín…" value="${esc(F.q)}" aria-label="Buscar lecturas">${F.q ? `<button data-a="borrarq" aria-label="Borrar búsqueda">${I.cerrar}</button>` : ''}</label>
  <div class="chips" role="group" aria-label="Tema">${chip('tema', '', 'Todos')}${TODOS.map(t => chip('tema', t, TEMAS[t].c, TEMAS[t].papel)).join('')}</div>
  <div class="chips" role="group" aria-label="Duración y fuente">${chip('dur', 'c', 'Hasta 5 min')}${chip('dur', 'm', '6 a 15 min')}${chip('dur', 'l', 'Más de 15 min')}${chip('fu', 'a', 'Relatos')}${chip('fu', 'c', 'Completas aquí')}${chip('fu', 'e', 'El Pensante')}</div><div id="res">${resultados()}</div>`;
}

let M = { p: 'mochila', n: 25, ocupada: null };
function verMochila() {
  const ids = Object.keys(S.mochila.ids), tot = ids.reduce((a, i) => a + S.mochila.ids[i], 0), quedan = ids.filter(i => !S.leidos[i]).length;
  const seg = [['mochila', 'Sin conexión'], ['guardadas', 'Guardadas'], ['leidas', 'Leídas'], ['frases', 'Frases']].map(([v, t]) => `<button data-a="pest" data-v="${v}" aria-pressed="${M.p === v}">${t}</button>`).join('');
  const lista = (l, x) => `<div class="lista">${l.map(i => renglon(i, x?.(i))).join('')}</div>`;
  let c;
  if (M.p === 'mochila') c = `<div class="bloq"><p>${ids.length ? `Llevas ${plural(ids.length, 'lectura', 'lecturas')} con su foto (${peso(tot)}). Te ${quedan === 1 ? 'queda 1' : 'quedan ' + quedan} por leer.` : 'Llena la mochila con wifi y lee completo donde no haya señal.'}${D.incluidas.size ? ` Esta app ya trae ${num(D.incluidas.size)} textos completos adentro: la mochila les suma la foto y las lecturas nuevas.` : ''}</p>
    ${M.ocupada ? `<div class="prog"><i style="width:${M.ocupada.h / M.ocupada.n * 100}%"></i></div><p>Guardando ${M.ocupada.h} de ${M.ocupada.n}</p><button class="bt" data-a="parar">Detener</button>` : `<div class="fil"><div class="seg" role="group" aria-label="Cuántas lecturas">${[10, 25, 50, 100].map(n => `<button data-a="cuantas" data-v="${n}" aria-pressed="${M.n === n}">${n}</button>`).join('')}</div><button class="bt lleno" data-a="llenar">${ids.length ? 'Agregar' : 'Llenar mochila'}</button></div>`}
    <div class="op" style="margin-top:12px"><span>Reponer sola<small>Al abrir con conexión, cambia las leídas por nuevas</small></span><button class="int" role="switch" aria-checked="${S.mochila.auto}" data-a="auto" aria-label="Reponer la mochila sola"></button></div></div>
    ${ids.length ? lista(ids.map(D.item).filter(Boolean).sort((a, b) => !!S.leidos[a.id] - !!S.leidos[b.id]), i => `<button class="x" data-a="sacar" data-id="${i.id}" aria-label="Sacar ${esc(i.t)}">${I.cerrar}</button>`) : ''}${ids.length > 4 ? '<div class="vacio"><button class="bt" data-a="vaciar">Vaciar mochila</button></div>' : ''}`;
  else if (M.p === 'frases') c = verFrases();
  else { const o = M.p === 'guardadas' ? S.guardados : S.leidos, l = Object.entries(o).sort((a, b) => b[1] - a[1]).map(([i]) => D.item(i)).filter(Boolean); c = l.length ? lista(l.slice(0, 200)) : `<p class="vacio">${M.p === 'guardadas' ? 'Toca la cinta dentro de una lectura para guardarla aquí.' : 'Lo que termines de leer quedará en esta lista.'}</p>`; }
  return `<h1 class="t">Mochila</h1><div class="chips"><div class="seg" role="group" aria-label="Lista">${seg}</div></div>${c}`;
}

function verFrases() {
  const l = Object.entries(S.frases).sort((a, b) => b[1].t - a[1].t);
  if (!l.length) return '<p class="vacio">Mantén el dedo sobre un párrafo, elige la frase y toca Guardar. Aparecerá aquí con su lectura.</p>';
  return `<div class="frases">${l.slice(0, 300).map(([id, f]) => `<div class="fr" style="--papel:${papel(D.item(f.l) || { k: [] })}"><button class="ci" data-a="verfrase" data-id="${id}"><q>${esc(textoFrase(f))}</q>${f.n ? `<span class="no">${esc(f.n)}</span>` : ''}<small>${esc(f.tt || D.item(f.l)?.t || 'Lectura retirada')}</small></button><button class="x" data-a="editarfrase" data-id="${id}" aria-label="Nota y opciones">${I.nota}</button></div>`).join('')}</div>${l.length > 1 ? '<div class="vacio"><button class="bt" data-a="compartirfrases">Compartir todas</button></div>' : ''}`;
}

const interruptor = (k, t, s) => `<div class="op"><span>${t}${s ? `<small>${s}</small>` : ''}</span><button class="int" role="switch" aria-checked="${!!S.aj[k]}" data-a="int" data-k="${k}" aria-label="${t}"></button></div>`;
let instalar, mandando = false;
function bloqueAviso() {
  const a = S.aj.aviso;
  return `<section class="bloq"><h2>Aviso de la noche</h2><p>A la hora que elijas te llega el título de la lectura del día. Tócalo y se abre.</p>
  <div class="op"><span>Avisarme cada noche</span><button class="int" role="switch" aria-checked="${a.on}" data-a="avisar" aria-label="Avisarme cada noche"${mandando ? ' disabled' : ''}></button></div>
  <div class="op"><label for="hora">Hora</label><input type="time" id="hora" class="hora" value="${Aviso.horaDe(a.min)}"></div>${a.on ? '<div class="fil"><button class="bt" data-a="probaraviso">Enviar uno de prueba</button></div>' : ''}</section>`;
}
const hace = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `el ${new Date(t).toLocaleDateString('es-PE', { day: 'numeric', month: 'long' })}`; };
let claveNube = '';
function bloqueNube() {
  const e = Nube.estado();
  return `<section class="bloq" id="nube"><h2>Mis equipos</h2>${e ? `<p>Tu avance, guardadas, frases y quipu se juntan solos. ${e.err ? `<b class="mal">${esc(e.err)}</b>` : e.at ? `Al día ${hace(e.at)}.` : ''}</p><p>${e.equipos.length > 1 ? `Conectados: ${esc(e.equipos.join(', '))}.` : `Por ahora solo está este equipo (${esc(e.equipos[0])}). Escribe la misma clave en los otros.`}</p><div class="fil"><button class="bt lleno" data-a="sincronizar">Sincronizar ahora</button><button class="bt" data-a="soltarnube">Desconectar este equipo</button></div>`
    : `<p>Escribe la misma clave en tu celular, iPad y PC para seguir leyendo donde te quedaste. Todo se cifra antes de salir del equipo, así que nadie puede recuperar la clave si la olvidas: anótala.</p><label class="campo"><span>Clave de sincronización</span><input type="text" id="cnube" value="${esc(claveNube)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Mínimo 12 letras o números"></label><div class="fil"><button class="bt lleno" data-a="conectarnube">Conectar</button><button class="bt" data-a="sugerir">Crear una clave</button></div>`}</section>`;
}
function bloqueRelatos() {
  const r = D.relatos; if (!r) return '';
  const u = 'https://github.com/juancnr25/calc-natural/settings/secrets/actions/new';
  if (/límite/.test(r.error || '')) return '<p>Relatos de la madrugada: activos. Anoche Groq llegó a su límite gratuito; se escribirán en la próxima pasada.</p>';
  return r.clave && !r.error ? '<p>Relatos de la madrugada: activos, tres por noche.</p>' : `<p>Relatos de la madrugada: ${r.error ? esc(r.error) : 'falta tu clave en GitHub'}. <a href="${u}" target="_blank" rel="noopener">Agrega el secreto</a> con el nombre GROQ_API_KEY y cada noche se escribirán tres.</p>`;
}
function verTu() {
  const u = Array.from({ length: 30 }, (_, i) => delDia(haceDias(i))).filter(Boolean), min = Math.round(u.reduce((a, d) => a + d.s, 0) / 60), fin = Object.keys(S.leidos).length;
  const top = Object.entries(D.gusto()).sort((a, b) => b[1] - a[1])[0], r = racha(), h = delDia(dia()) || { s: 0, n: 0 }, falta = Math.max(0, S.aj.meta - Math.floor(h.s / 60)), P = PROVEEDORES[S.aj.prov], mod = S.aj.modelo[S.aj.prov] || P.modelos[0];
  const ios = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document && !navigator.standalone;
  return `<h1 class="t">Mi lectura</h1>
  <section class="bloq"><h2>Quipu de 30 días</h2><p>Cada cuerda es un día y cada nudo, cinco minutos. ${cumple(h) ? 'Hoy ya cumpliste.' : `Hoy te ${falta === 1 ? 'falta 1 minuto' : `faltan ${falta} minutos`} o terminar una lectura.`}</p>
  <svg class="quipu" viewBox="0 0 330 90" role="img" aria-label="Últimos 30 días de lectura">${quipu(30, 330, 88, true)}</svg><div class="ejes" aria-hidden="true"><span>Hace 30 días</span><span>Hoy</span></div><div class="dq" id="dq"></div>
  <div class="cifras"><div><b>${r}</b><span>${r === 1 ? 'día seguido' : 'días seguidos'}</span></div><div><b>${num(min)}</b><span>minutos en 30 días</span></div><div><b>${num(fin)}</b><span>${fin === 1 ? 'lectura terminada' : 'lecturas terminadas'}</span></div><div><b class="pal">${top ? TEMAS[top[0]].c : 'Ninguno'}</b><span>tema que más terminas</span></div></div>
  <div class="op" style="margin-top:14px"><span>Meta diaria</span><span class="paso"><button data-a="meta" data-v="-5" aria-label="Menos">−</button><output>${S.aj.meta} min</output><button data-a="meta" data-v="5" aria-label="Más">+</button></span></div></section>
  <section class="bloq"><h2>Mis temas</h2><p>Elige los que quieres ver en Hoy, Al azar y Mochila. Sin marcar ninguno, salen todos.</p><div class="chips varias" style="padding:0">${TODOS.map(t => `<button class="chip" data-a="tema" data-v="${t}" aria-pressed="${S.aj.temas.includes(t)}" style="--papel:${TEMAS[t].papel}">${TEMAS[t].c}</button>`).join('')}</div></section>
  ${bloqueAviso()}
  ${bloqueNube()}
  <section class="bloq"><h2>Contar como relato</h2><p>Con tu clave de IA, ese botón convierte un artículo de Wikipedia en una historia de unas 900 palabras y separa lo comprobado de la leyenda. La clave se queda en este equipo.</p>
  <label class="campo"><span>Proveedor</span><select data-c="prov">${Object.entries(PROVEEDORES).map(([k, p]) => `<option value="${k}"${k === S.aj.prov ? ' selected' : ''}>${p.n}</option>`).join('')}</select></label>
  <label class="campo"><span>Clave de ${P.n}</span><input class="sec" type="text" data-c="clave" value="${esc(S.aj.claves[S.aj.prov] || '')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Pega tu clave"></label>
  <label class="campo"><span>Modelo</span><select data-c="modelo">${[...new Set([...P.modelos, mod])].map(m => `<option${m === mod ? ' selected' : ''}>${esc(m)}</option>`).join('')}<option value="*">Escribir otro…</option></select></label>
  <p><a href="${P.clave}" target="_blank" rel="noopener">Crear una clave en ${P.n}</a></p>${bloqueRelatos()}</section>
  <section class="bloq"><h2>Equipo</h2>${interruptor('vibrar', 'Vibrar al tocar', 'En iPhone no está disponible')}
  <div class="op"><span>Respaldo<small>Avance, guardadas, frases y ajustes, sin tus claves</small></span><span class="seg"><button data-a="exportar">Exportar</button><button data-a="importar">Importar</button></span></div>
  ${instalar ? '<div class="op"><span>Instalar en este equipo</span><button class="bt lleno" data-a="instalar">Instalar</button></div>' : ios ? '<div class="op"><span>Instalar en iPhone o iPad<small>En Safari toca Compartir y luego “Agregar a inicio”</small></span></div>' : ''}<input type="file" id="archivo" accept=".json,application/json" hidden></section>
  <section class="bloq"><h2>De dónde salen las lecturas</h2><p><a href="https://es.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a>: artículos completos con licencia CC BY-SA. <a href="https://es.wikisource.org" target="_blank" rel="noopener">Wikisource</a>: cuentos completos de dominio público. <a href="https://elpensante.com" target="_blank" rel="noopener">El Pensante</a>: enlaces a sus artículos y secciones. Su aviso solo permite citar fragmentos, por eso se leen en su página. Los mitos de la selva son textos propios, escritos con IA a partir de las fuentes que cada uno cita al final.</p><p>${D.generado ? `${num(D.items.length)} lecturas. Actualizado el ${new Date(D.generado).toLocaleDateString('es-PE', { day: 'numeric', month: 'long' })}. ` : ''}Cordel ${APK?.version?.() || VERSION}.</p></section>`;
}

/* ================= lector ================= */
let perdida = ''; // enlace a una lectura que aún no llega: se reintenta cuando entra el catálogo nuevo
let L = null; // lectura abierta: { it, b, modo, desde, activo, tic }
const LUCES = { negro: ['Negro', '#000', '#e6dfd0'], candil: ['Candil', '#3a220d', '#f1d3a2'], papel: ['Papel', '#e9dfc7', '#221b12'], dia: ['Día', '#fff', '#17150f'] };
const archivoDe = u => { try { return decodeURIComponent(u.split('File:')[1] || '').replace(/ /g, '_'); } catch { return ''; } };
function cuerpo(b, portada) {
  const cap = b.findIndex((x, i) => i < 5 && x[0] === 'p' && x[1].length > 140 && /^[\u0002\u0004]*[A-ZÁÉÍÓÚÑ]/.test(x[1])); // letra capital en el primer párrafo de verdad, no en la dedicatoria
  return b.map((x, i) => { const a = `data-b="${i}"`;
    switch (x[0]) {
      case 'p': return `<p ${a}${i === cap ? ' class="cap"' : ''}>${conMarcas(x[1])}</p>`;
      case 'h': return `<h${x[1]} ${a}>${esc(x[2])}</h${x[1]}>`;
      case 'l': { const t = x[2] ? 'ol' : 'ul'; return `<${t} ${a}>${x[1].map(y => `<li>${conMarcas(y)}</li>`).join('')}</${t}>`; }
      case 'q': return `<blockquote ${a}>${conMarcas(x[1])}</blockquote>`;
      case 'v': return `<div class="verso" ${a}>${conMarcas(x[1])}</div>`;
      case 'i': return portada && archivoDe(x[5] || '') === portada ? '' : `<figure ${a}><a href="${esc(x[5] || x[1])}" target="_blank" rel="noopener"><img src="${esc(x[1])}" width="${+x[2]}" height="${+x[3]}" crossorigin="anonymous" loading="lazy" decoding="async" alt="${esc(sinMarcas(x[4]))}"></a>${x[4] ? `<figcaption>${conMarcas(x[4])}</figcaption>` : ''}</figure>`;
    } return ''; }).join('');
}
const clasesCuerpo = () => `cuerpo${S.aj.letra === 'inter' ? ' inter' : ''}${S.aj.justif ? ' justif' : ''}${S.aj.ancho === 'columna' ? ' columna' : ''}`;
const estiloCuerpo = () => `--tam:${S.aj.tam}px;--alto:${S.aj.alto}`;

function barraLector(it) {
  return `<div class="lbar" id="lbar"><button data-a="volver" aria-label="Volver">${I.atras}</button><span class="tt">${esc(it.t)}</span><button data-a="compartir" aria-label="Compartir">${I.compartir}</button><button data-a="cinta" class="${S.guardados[it.id] ? 'on' : ''}" aria-pressed="${!!S.guardados[it.id]}" aria-label="Guardar">${S.guardados[it.id] ? I.guardado : I.guardar}</button>${it.f === 'e' ? '' : `<button data-a="ajustes" aria-label="Letra y luz">${I.letra}</button><i></i>`}</div>`;
}
async function abrirLectura(id, modo) {
  const it = D.item(id);
  if (!it) { perdida = id; vista.innerHTML = `<p class="vacio">Esa lectura ya no está en el cordel.</p><div class="vacio"><a class="bt" href="#/">Ir a Hoy</a></div>`; document.body.classList.remove('leyendo'); return; }
  const yo = L = { it, id, modo, b: null, desde: Date.now(), activo: Date.now(), seg: 0 };
  const cita = it.f === 'e', rel = !cita && it.f === 'w' ? await db.leer('textos', 'r' + id) : null; if (L !== yo) return;
  const mio = modo === 'relato' && rel, noche = it.f === 'w' && D.item('h' + id.slice(1)), orig = it.f === 'h' && D.item(it.o);
  vista.innerHTML = `<article class="lector" data-luz="${S.aj.luz}">${barraLector(it)}<header class="portada" style="--papel:${papel(it)}">${lam(it, 960)}<div class="cu"><h1${largo(mio ? rel.titulo : it.t, 26)}>${esc(mio ? rel.titulo : it.t)}</h1><p class="de">${cita ? `${esc(it.d)}` : `${esc(it.a || TEMAS[temaDe(it)].n)}, <span id="mins">${plural(mio ? minutos(palabras(rel.b)) : it.m, 'minuto', 'minutos')}</span>`}</p><div class="bots">${cita ? `<a class="bt lleno" href="${esc(it.u)}" target="_blank" rel="noopener" data-a="original">${I.fuera}Leer en El Pensante</a><button class="bt" data-a="marcar">${S.leidos[id] ? 'Quitar de leídas' : 'Ya la leí'}</button>` : `${Voz.hayVoz() ? `<button class="bt lleno" data-a="oir">${I.voz}Escuchar</button>` : ''}${orig ? `<a class="bt" href="#/l/${it.o}" data-a="cambia">Ver el artículo</a>` : ''}${it.f === 'w' ? (mio ? `<a class="bt" href="#/l/${id}" data-a="cambia">Ver original</a>` : rel ? `<a class="bt" href="#/l/${id}/relato" data-a="cambia">${I.relato}Ver relato</a>` : noche ? `<a class="bt" href="#/l/${noche.id}" data-a="cambia">${I.relato}Ver relato</a>` : `<button class="bt" data-a="relatar">${I.relato}Contar como relato</button>`) : ''}`}</div></div></header><div id="txt">${cita ? '' : '<p class="cargando">Abriendo…</p>'}</div></article>`;
  observar(); scrollTo(0, 0);
  if (cita) { S.prog[id] = S.prog[id] || { p: 0, t: Date.now() }; return relacionadas(it, yo); }
  try {
    const b = mio ? rel.b : await D.texto(it); if (L !== yo) return; yo.b = b; D.recordar(it);
    if (!mio && !D.items.includes(it)) $('#mins').textContent = plural(D.ajustarMinutos(it, b), 'minuto', 'minutos');
    const hs = b.map((x, i) => [x, i]).filter(([x]) => x[0] === 'h' && x[1] === 2);
    $('#txt').innerHTML = `${hs.length > 2 ? `<details class="indice"><summary>Partes de esta lectura (${hs.length})</summary>${hs.map(([x, i]) => `<button data-a="ir" data-i="${i}">${esc(x[2])}</button>`).join('')}</details>` : ''}<div class="${clasesCuerpo()}" id="cuerpo" style="${estiloCuerpo()}">${cuerpo(b, it.if)}</div>${creditos(it, mio ? rel : null)}<div class="sigue">${fila('Sigue en el cordel', D.parecidas(it, 8))}</div>`;
    repintarFrases(); const p = S.prog[id], meta = destino?.l === id && destino; destino = null;
    if (meta) irAFrase(meta); else if (!mio && p?.b > 1 && p.p < .97) { document.querySelector(`[data-b="${p.b}"]`)?.scrollIntoView(); aviso('Retomas donde te quedaste', 'Ir al inicio', () => scrollTo(0, 0)); }
    medir();
  } catch (e) { if (L === yo) $('#txt').innerHTML = `<div class="cargando"><p>${esc(e.message)}</p><p style="margin-top:14px"><button class="bt" data-a="reintentar">Reintentar</button></p></div>`; }
}
function creditos(it, rel) {
  const foto = it.if ? ` Imagen de portada: <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(it.if)}" target="_blank" rel="noopener">Wikimedia Commons</a>.` : '';
  const t = rel ? `Relato escrito con IA (${esc(rel.modelo)}) a partir del artículo <a href="${esc(it.u)}" target="_blank" rel="noopener">${esc(it.t)}</a> de Wikipedia, CC BY-SA 4.0. Puede tener errores: contrasta los datos con el original.`
    : it.f === 'h' ? `Relato escrito con IA (${esc(it.mo)}) a partir del artículo <a href="${esc(it.u)}" target="_blank" rel="noopener">${esc(it.ot)}</a> de Wikipedia, CC BY-SA 4.0. Una segunda revisión comparó cada oración con el original y un programa comprobó cifras y nombres. Aun así puede tener errores.`
    : it.f === 'a' ? `${it.a ? `Escrito por ${esc(it.a)}` : 'Texto escrito con IA para Cordel'} a partir de estas fuentes. Las escenas de apertura son recreaciones. ${(it.fu || []).map(x => x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a>` : esc(x.t)).join('. ')}. <a href="${esc(it.u)}" target="_blank" rel="noopener">Ver o corregir este texto en GitHub</a>.`
    : it.f === 's' ? `${it.a ? `Obra de ${esc(it.a)}. ` : ''}Texto de <a href="${esc(it.u)}" target="_blank" rel="noopener">Wikisource</a>.` : `Texto de <a href="${esc(it.u)}" target="_blank" rel="noopener">Wikipedia</a>, escrito por sus colaboradores, con licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener">CC BY-SA 4.0</a>. Se quitaron tablas, notas y referencias.`;
  return `<footer class="credito" id="final"><p>${t}${foto}</p><button class="bt" data-a="marcar">${S.leidos[it.id] ? 'Quitar de leídas' : 'Marcar como leída'}</button></footer>`;
}
async function relacionadas(it, yo) {
  const clave = it.q || it.t.split(/[:.¿?]|, /).map(x => x.trim()).filter(x => x.length > 3)[0] || it.t, raiz = D.llano(clave).split(/[^a-zñ0-9]+/).filter(x => x.length > 4).map(x => x.slice(0, 6));
  $('#txt').innerHTML = `<div class="credito" style="padding-top:22px"><p>El Pensante no permite copiar sus artículos, por eso este se abre en su página. Debajo busco artículos de Wikipedia sobre lo mismo, completos para leer aquí.</p></div><div id="rel"><p class="cargando">Buscando “${esc(clave)}” en Wikipedia…</p></div><div class="sigue">${fila('Sigue en el cordel', D.parecidas(it, 8))}</div>`;
  let l = []; try { l = (await D.buscarWikipedia(clave, 8)).filter(x => raiz.some(r => D.llano(x.t).includes(r))).slice(0, 4); } catch { /* sin conexión */ } if (L !== yo) return;
  l.forEach(x => vistos.set(x.id, x));
  $('#rel').innerHTML = l.length ? `<div class="lista" style="max-width:1000px;margin:10px auto 0">${l.map(i => renglon(i)).join('')}</div>` : `<p class="cargando">${navigator.onLine ? 'Wikipedia no tiene un artículo sobre esto.' : 'Sin conexión no puedo buscarlo en Wikipedia.'}</p>`;
}
const vistos = new Map(); // resultados de búsqueda que aún no se han abierto

/* ================= frases ================= */
let destino = null, elegida = null, relojSel;
const misFrases = () => Object.entries(S.frases).filter(([, f]) => f.l === L.id && (f.m || '') === (L.modo || ''));
const repintarFrases = () => { const c = $('#cuerpo'); if (c && L) pintarFrases(c, misFrases()); };
function irAFrase(f) { const m = document.querySelector(`mark[data-frase="${f.id}"]`); if (!m) return aviso('Esa frase ya no está en el texto'); m.scrollIntoView({ block: 'center' }); }
document.addEventListener('selectionchange', () => { // la barra sale cuando terminas de elegir el texto
  clearTimeout(relojSel); relojSel = setTimeout(() => {
    const c = $('#cuerpo'), s = getSelection(), b = $('#elegir'); let t = [];
    if (L?.b && c && s.rangeCount && !s.isCollapsed && s.getRangeAt(0).intersectsNode(c)) t = tramos(c, s.getRangeAt(0));
    elegida = t.length ? t : null; b.hidden = !elegida;
    if (elegida && !b.innerHTML) b.innerHTML = `<button data-a="guardarfrase">${I.frase}Guardar</button><button data-a="notafrase">${I.nota}Con nota</button><button data-a="mandarfrase">${I.compartir}Compartir</button>`;
  }, 260);
});
$('#elegir').addEventListener('pointerdown', e => e.preventDefault()); // conserva la selección al tocar la barra
function guardarFrase() {
  if (!elegida || !L) return ''; const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t = $('.portada h1')?.textContent || L.it.t;
  S.frases[id] = { l: L.id, p: elegida, t: Date.now(), tt: t, ...(L.modo ? { m: L.modo } : {}) }; D.recordar(L.it); guardar(true); soltarSeleccion(); repintarFrases(); return id;
}
function soltarSeleccion() { getSelection().removeAllRanges(); elegida = null; $('#elegir').hidden = true; }
const enlace = (l, m) => `https://juancnr25.github.io/calc-natural/cordel/#/l/${l}${m ? '/' + m : ''}`;
async function mandar(t, u = '') { if (APK) return APK.compartir(u ? `${t}\n${u}` : t); if (navigator.share) { try { await navigator.share(u ? { text: t, url: u } : { text: t }); } catch { /* cancelado */ } } else { await navigator.clipboard?.writeText(u ? `${t}\n${u}` : t); aviso('Copiado'); } }
const citar = f => `“${textoFrase(f)}”\n${f.tt || ''}`;
function hojaFrase(id) {
  const f = S.frases[id]; if (!f) return;
  abrirHoja(`<h2>Tu frase</h2><blockquote class="fq">${esc(textoFrase(f))}</blockquote><label class="campo"><span>Nota</span><textarea id="notaf" rows="3" placeholder="Qué te hizo pensar">${esc(f.n || '')}</textarea></label><div class="fil"><button class="bt lleno" data-a="ponernota" data-id="${id}">Guardar nota</button><button class="bt" data-a="compartirfrase" data-id="${id}">Compartir</button><button class="bt" data-a="quitarfrase" data-id="${id}">Quitar</button></div>`);
}

/* avance, tiempo y final */
let mirador;
function observar() { mirador?.disconnect(); }
function medir() {
  mirador = new IntersectionObserver(e => { if (e[0].isIntersecting && L) setTimeout(() => { if (L && L.b && !S.leidos[L.id] && L.seg >= Math.min(75, (L.it.m || 1) * 60 * .22) && $('#final')?.getBoundingClientRect().top < innerHeight) terminar(); }, 1200); }, { threshold: .1 });
  const f = $('#final'); if (f) mirador.observe(f); alDesplazar();
}
function terminar() {
  if (!L || S.leidos[L.id]) return; const deHoy = S.aj.aviso.on && D.agenda(1)[0]?.id === L.id; S.leidos[L.id] = Date.now(); hoy().n++; delete S.prog[L.id]; D.recordar(L.it); guardar(true); vibrar([20, 50, 30]);
  const b = document.querySelector('.credito [data-a=marcar]'); if (b) b.textContent = 'Quitar de leídas';
  if (deHoy) Aviso.renovar(true).catch(() => {});
  const r = racha(); aviso(r > 1 ? `Lectura terminada. Llevas ${r} días seguidos` : 'Lectura terminada. Un nudo más en tu quipu');
}
let pend;
function alDesplazar() {
  if (pend) return; pend = requestAnimationFrame(() => {
    pend = 0; if (!L) { alturas[location.hash] = scrollY; return; } L.activo = Date.now();
    const bar = $('#lbar'); if (!bar) return; bar.classList.toggle('pasado', scrollY > ($('.portada')?.offsetHeight || 300) - 60);
    const c = $('#cuerpo'); if (!c || !L.b) return;
    const r = c.getBoundingClientRect(), p = Math.max(0, Math.min(1, (innerHeight - r.top) / r.height)), leido = r.top < innerHeight * .5 ? p : 0; bar.style.setProperty('--p', leido.toFixed(4));
    if (L.modo === 'relato' || S.leidos[L.id] || Date.now() - L.desde < 1500) return;
    let i = 0; for (const n of c.children) { if (n.getBoundingClientRect().bottom > 110) { i = +n.dataset.b; break; } }
    if (leido > .01) { S.prog[L.id] = { p: +leido.toFixed(3), b: i, t: Date.now() }; guardar(); }
  });
}
addEventListener('scroll', alDesplazar, { passive: true });
setInterval(() => { // suma tiempo solo si estás leyendo o escuchando
  if (!L || !L.b || document.hidden && !V.on) return; if (!V.on && Date.now() - L.activo > 100000) return;
  const antes = cumple(delDia(dia())), h = hoy(); h.s += 5; L.seg += 5; guardar(); if (!antes && cumple(delDia(dia()))) aviso(`Meta de ${S.aj.meta} minutos cumplida`);
}, 5000);
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (L) L.activo = Date.now(); }, { passive: true });

/* ================= voz ================= */
const V = { on: false, i: 0, sesion: 0, dormir: 0, tz: 0 };
const pintarVoz = () => { const r = $('#reproductor'); r.hidden = !V.abierto; if (V.abierto) r.innerHTML = `<button data-a="vantes" aria-label="Párrafo anterior">${I.antes}</button><button data-a="vpausa" aria-label="${V.on ? 'Pausar' : 'Seguir'}">${V.on ? I.pausa : I.sigue}</button><button data-a="vluego" aria-label="Párrafo siguiente">${I.luego}</button><span class="es"></span><button data-a="vvel" aria-label="Velocidad">${String(S.aj.vel).replace('.', ',')}×</button><button data-a="vdormir" aria-label="Apagar solo">${V.dormir ? V.dormir + ' min' : 'Dormir'}</button><button data-a="vcerrar" aria-label="Cerrar voz">${I.cerrar}</button>`; };
async function hablar(desde) {
  if (!L?.b) return; const s = ++V.sesion; Voz.callar(); V.on = V.abierto = true; pintarVoz(); APK?.pantalla?.(true); let trava; try { trava = await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
  if (V.sesion !== s) return trava?.release?.();
  const tx = L.b.map((b, i) => ({ i, t: sinMarcas(textoDe(b)) })).filter(x => x.t);
  const r = await Voz.leer(tx, desde, () => S.aj.vel, i => {
    V.i = i; document.querySelector('.oye')?.classList.remove('oye'); const n = document.querySelector(`#cuerpo [data-b="${i}"]`); if (!n) return; n.classList.add('oye');
    const q = n.getBoundingClientRect(); if (q.top < 90 || q.bottom > innerHeight - 90) scrollTo({ top: scrollY + q.top - innerHeight * .28, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }, () => V.sesion === s && V.on);
  trava?.release?.().catch?.(() => {}); if (V.sesion !== s) return; V.on = false; APK?.pantalla?.(false);
  if (r === 'fin') { cerrarVoz(); terminar(); } else { if (r === 'error') aviso('Este equipo no tiene voz en español. Instálala en los ajustes de texto a voz.'); pintarVoz(); }
}
function pausar() { V.on = false; V.sesion++; Voz.callar(); APK?.pantalla?.(false); pintarVoz(); }
function cerrarVoz() { if (!V.abierto) return; pausar(); V.abierto = false; V.dormir = 0; clearTimeout(V.tz); document.querySelector('.oye')?.classList.remove('oye'); pintarVoz(); }
const primeroVisible = () => { for (const n of $('#cuerpo')?.children || []) if (n.getBoundingClientRect().bottom > 120) return +n.dataset.b; return 0; };
const vecino = d => { let i = V.i + d; while (L.b[i] && !textoDe(L.b[i])) i += d; return L.b[i] ? i : V.i; };

/* ================= hojas ================= */
function abrirHoja(h) { hoja.innerHTML = h; if (!hoja.open) hoja.showModal(); }
hoja.addEventListener('click', e => { if (e.target === hoja) hoja.close(); });
function hojaAjustes() {
  abrirHoja(`<h2>Letra y luz</h2><div class="luces">${Object.entries(LUCES).map(([k, [n, f, t]]) => `<button data-a="luz" data-v="${k}" aria-pressed="${S.aj.luz === k}" style="background:${f};color:${t}">${n}</button>`).join('')}</div>
  <div class="op"><span>Tamaño</span><span class="paso"><button data-a="tam" data-v="-1" aria-label="Menor">−</button><output>${S.aj.tam}</output><button data-a="tam" data-v="1" aria-label="Mayor">+</button></span></div>
  <div class="op"><span>Entre líneas</span><span class="paso"><button data-a="alto" data-v="-0.08" aria-label="Menos espacio">−</button><output>${S.aj.alto.toFixed(2).replace('.', ',')}</output><button data-a="alto" data-v="0.08" aria-label="Más espacio">+</button></span></div>
  <div class="op"><span>Letra</span><span class="seg">${[['literata', 'Con remates'], ['inter', 'Sin remates']].map(([v, t]) => `<button data-a="letra" data-v="${v}" aria-pressed="${S.aj.letra === v}">${t}</button>`).join('')}</span></div>
  <div class="op"><span>Ancho</span><span class="seg">${[['', 'Toda la pantalla'], ['columna', 'Columna']].map(([v, t]) => `<button data-a="ancho" data-v="${v}" aria-pressed="${(S.aj.ancho || '') === v}">${t}</button>`).join('')}</span></div>
  ${interruptor('justif', 'Justificar el texto')}<button class="bt" data-a="cerrarhoja" style="width:100%;margin-top:14px">Listo</button>`);
}
function aplicarLector() { const c = $('#cuerpo'); if (c) { c.className = clasesCuerpo(); c.setAttribute('style', estiloCuerpo()); } const l = $('.lector'); if (l) l.dataset.luz = S.aj.luz; colorBarra(); }
function colorBarra() { $('meta[name=theme-color]').content = L ? { negro: '#000000', candil: '#1c1108', papel: '#e9dfc7', dia: '#ffffff' }[S.aj.luz] : '#000000'; }

/* ================= mochila ================= */
async function llenar(l) {
  if (M.ocupada || !l.length) return 0; const o = M.ocupada = { n: l.length, h: 0 }; let mal = 0, ok = 0; const pinta = () => { if (ruta.v === 'mochila') pintar(true); }; pinta(); navigator.storage?.persist?.();
  const cola = [...l]; await Promise.all(Array.from({ length: 4 }, async () => { while (cola.length && M.ocupada === o) { const it = cola.shift(); try { await D.empacar(it); ok++; } catch { mal++; } o.h++; pinta(); } }));
  if (M.ocupada === o) M.ocupada = null; pinta(); return mal ? -mal : ok;
}
async function reponer() {
  if (!S.mochila.auto || !S.mochila.n || !navigator.onLine || navigator.connection?.saveData) return;
  for (const id of Object.keys(S.mochila.ids)) if (S.leidos[id] && Date.now() - S.leidos[id] > 864e5) await D.desempacar(id);
  const f = S.mochila.n - Object.keys(S.mochila.ids).length; if (f > 0) await llenar(D.candidatas(Math.min(f, 25), D.temasElegidos(TODOS)));
}

/* ================= IA ================= */
async function contarRelato() {
  const yo = L; if (!yo?.b) return aviso('Espera a que cargue el texto');
  if (!S.aj.claves[S.aj.prov]) return abrirHoja(`<h2>Falta tu clave</h2><p>Para reescribir esta lectura como relato necesitas una clave de Groq, Gemini o Mistral. Groq y Gemini tienen uso gratuito.</p><div class="fil"><a class="bt lleno" href="#/tu" data-a="cerrarhoja">Poner mi clave</a><button class="bt" data-a="cerrarhoja">Ahora no</button></div>`);
  const c = new AbortController(); abrirHoja(`<h2>Escribiendo el relato</h2><p>${PROVEEDORES[S.aj.prov].n} está reescribiendo “${esc(yo.it.t)}”. Suele tardar menos de un minuto.</p><button class="bt" data-a="cerrarhoja">Cancelar</button>`);
  const corta = () => c.abort(); hoja.addEventListener('close', corta, { once: true });
  try { const r = await relatar(yo.it, yo.b, S.aj, c.signal); await db.poner('textos', 'r' + yo.id, { ...r, uso: Date.now() }); hoja.removeEventListener('close', corta); hoja.close(); if (L === yo) { history.replaceState(null, '', `#/l/${yo.id}/relato`); navegar(); } }
  catch (e) { hoja.removeEventListener('close', corta); if (!c.signal.aborted) abrirHoja(`<h2>No salió el relato</h2><p>${esc(e.message)}</p><div class="fil"><button class="bt lleno" data-a="relatar">Reintentar</button><button class="bt" data-a="cerrarhoja">Cerrar</button></div>`); }
}

/* ================= acciones ================= */
function descargar(nombre, txt) { if (APK) return APK.guardarArchivo(nombre, 'application/json', btoa(unescape(encodeURIComponent(txt)))); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
let tq, tw;
async function enWeb() { const q = F.q.trim(); if (q.length < 3 || !navigator.onLine) return; F.buscando = true; pintarRes(); let r = []; try { r = await D.buscarWikipedia(q); } catch { /* se muestra vacío */ } if (F.q.trim() !== q) return; r.forEach(x => vistos.set(x.id, x)); F.web = r; F.buscando = false; pintarRes(); }
const pintarRes = () => { const r = $('#res'); if (r) r.innerHTML = resultados(); };
const A = {
  recargar: () => { vista.innerHTML = '<p class="vacio">Buscando lecturas…</p>'; D.iniciar().then(() => pintar()); },
  otra: () => { sessionStorage.otra = (+sessionStorage.otra || 0) + 1; const x = scrollY; pintar(); scrollTo(0, x); },
  azar: () => { const t = D.temasElegidos(TODOS), l = D.items.filter(i => i.f !== 'e' && !S.leidos[i.id] && i.id !== L?.id && i.k.some(k => t.includes(k)) && (navigator.onLine || S.mochila.ids[i.id] || D.incluidas.has(i.id))); if (!l.length) return aviso(navigator.onLine ? 'Ya leíste todo lo de tus temas. Agrega otro en Tú.' : 'Tu mochila no tiene lecturas pendientes'); const tema = t[Math.floor(Math.random() * t.length)], m = l.filter(i => i.k.includes(tema)), g = m.length ? m : l; location.hash = '#/l/' + g[Math.floor(Math.random() * g.length)].id; },
  filtro: b => { const { g, v } = b.dataset; F[g] = F[g] === v && v ? '' : v; F.n = 40; document.querySelectorAll(`[data-a=filtro][data-g=${g}]`).forEach(x => x.setAttribute('aria-pressed', x.dataset.v === F[g])); pintarRes(); },
  borrarq: () => { F.q = ''; F.web = null; pintar(); $('#q').focus(); }, mas: () => { F.n += 60; pintarRes(); }, web: enWeb,
  pest: b => { M.p = b.dataset.v; pintar(true); }, cuantas: b => { M.n = +b.dataset.v; pintar(true); }, parar: () => { M.ocupada = null; pintar(true); },
  auto: () => { S.mochila.auto = !S.mochila.auto; guardar(); pintar(true); },
  llenar: async () => { if (!navigator.onLine) return aviso('Necesitas conexión para llenar la mochila'); const c = D.candidatas(M.n, D.temasElegidos(TODOS)); if (!c.length) return aviso('No quedan lecturas nuevas en tus temas'); S.mochila.n = Object.keys(S.mochila.ids).length + c.length; const r = await llenar(c); aviso(r < 0 ? `${-r} no se pudieron guardar. Toca Agregar para intentarlo otra vez` : `Listo: ${plural(r, 'lectura', 'lecturas')} en tu mochila`); },
  sacar: async b => { const id = b.dataset.id; await D.desempacar(id); S.mochila.n = Math.max(0, S.mochila.n - 1); guardar(); pintar(true); },
  vaciar: () => abrirHoja(`<h2>¿Vaciar la mochila?</h2><p>Se borran los textos y fotos guardados en este equipo. Tu avance y tus guardadas se conservan.</p><div class="fil"><button class="bt lleno" data-a="vaciarya">Vaciar</button><button class="bt" data-a="cerrarhoja">Conservar</button></div>`),
  vaciarya: async () => { hoja.close(); M.ocupada = null; S.mochila.n = 0; for (const id of Object.keys(S.mochila.ids)) await D.desempacar(id); pintar(true); },
  tema: b => { const v = b.dataset.v, l = S.aj.temas; S.aj.temas = l.includes(v) ? l.filter(x => x !== v) : [...l, v]; S.ajT = Date.now(); b.setAttribute('aria-pressed', S.aj.temas.includes(v)); guardar(); },
  meta: b => { S.aj.meta = Math.max(5, Math.min(90, S.aj.meta + +b.dataset.v)); S.ajT = Date.now(); guardar(); pintar(true); },
  int: b => { const k = b.dataset.k; S.aj[k] = !S.aj[k]; b.setAttribute('aria-checked', S.aj[k]); guardar(); aplicarLector(); },
  exportar: () => { descargar(`cordel-respaldo-${dia()}.json`, respaldo()); if (!APK) aviso('Respaldo descargado'); }, importar: () => $('#archivo').click(),
  instalar: async () => { instalar.prompt(); await instalar.userChoice; instalar = null; pintar(true); },
  volver: () => saltos > 0 ? history.back() : location.replace('#/'),
  cinta: b => { const id = L.id; if (S.guardados[id]) borrar('guardados', id); else { S.guardados[id] = Date.now(); D.recordar(L.it); } guardar(); const on = !!S.guardados[id]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.innerHTML = on ? I.guardado : I.guardar; aviso(on ? 'Guardada en tu mochila, pestaña Guardadas' : 'Quitada de guardadas'); },
  compartir: async () => { const d = { title: L.it.t, text: `${L.it.t}. ${L.it.d}`.slice(0, 240), url: L.it.f === 'a' || L.it.f === 'h' ? enlace(L.id) : L.it.u }; if (APK) return APK.compartir(`${d.text}\n${d.url}`); if (navigator.share) try { await navigator.share(d); } catch { /* cancelado */ } else { await navigator.clipboard?.writeText(d.url); aviso('Enlace copiado'); } },
  guardarfrase: () => { if (guardarFrase()) aviso('Frase guardada en tu mochila, pestaña Frases'); }, notafrase: () => { const id = guardarFrase(); if (id) { hojaFrase(id); $('#notaf').focus(); } },
  mandarfrase: () => { if (!elegida) return; const f = { p: elegida, tt: $('.portada h1')?.textContent }, u = enlace(L.id, L.modo); soltarSeleccion(); mandar(citar(f), u); },
  editarfrase: b => hojaFrase(b.dataset.id), verfrase: b => { const f = S.frases[b.dataset.id]; if (!D.item(f.l)) return hojaFrase(b.dataset.id); destino = { ...f, id: b.dataset.id }; location.hash = `#/l/${f.l}${f.m ? '/' + f.m : ''}`; },
  ponernota: b => { const f = S.frases[b.dataset.id], n = $('#notaf').value.trim(); if (n) f.n = n; else delete f.n; f.t = Date.now(); guardar(true); hoja.close(); trasFrase(); aviso(n ? 'Nota guardada' : 'Nota borrada'); },
  compartirfrase: b => { const f = S.frases[b.dataset.id]; mandar(citar(f) + (f.n ? `\n\n${f.n}` : ''), enlace(f.l, f.m)); },
  quitarfrase: b => { const id = b.dataset.id, f = S.frases[id]; borrar('frases', id); guardar(true); hoja.close(); trasFrase(); aviso('Frase quitada', 'Deshacer', () => { S.frases[id] = { ...f, t: Date.now() }; delete S.borr['f:' + id]; guardar(true); trasFrase(); }); },
  compartirfrases: () => mandar(Object.values(S.frases).sort((a, b) => b.t - a.t).map(f => citar(f) + (f.n ? `\nNota: ${f.n}` : '')).join('\n\n')),
  avisar: async () => { const on = !S.aj.aviso.on; mandando = true; pintar(true); try { if (on) await Aviso.activar(); else await Aviso.quitar(); aviso(on ? `Te avisaré a las ${Aviso.horaDe(S.aj.aviso.min)}` : 'Ya no te avisaré'); } catch (e) { S.aj.aviso.on = false; guardar(); abrirHoja(`<h2>No se activó el aviso</h2><p>${esc(e.message)}</p><button class="bt" data-a="cerrarhoja">Entendido</button>`); } mandando = false; pintar(true); },
  probaraviso: async b => { b.disabled = true; try { await Aviso.probar(); aviso('Enviado. Debe llegar en unos segundos'); } catch (e) { aviso(e.message); } b.disabled = false; },
  sugerir: () => { const p = 'sauce lupuna bufeo canoa tigre aguaje remo luna garza anzuelo camino piedra trueno farol cordel machete orilla selva hamaca lluvia candil paiche ceiba tambo quena brasa loro cedro nieve puente cuervo reloj'.split(' '), n = crypto.getRandomValues(new Uint32Array(6)); claveNube = [...n.slice(0, 5)].map(x => p.splice(x % p.length, 1)[0]).join('-') + '-' + (100 + n[5] % 900); $('#cnube').value = claveNube; aviso('Anota esta clave y escríbela igual en tus otros equipos'); },
  conectarnube: () => conectarNube(false), crearnube: () => { hoja.close(); conectarNube(true); }, sincronizar: async b => { b.disabled = true; b.textContent = 'Sincronizando…'; await sincronizar(true); pintar(true); const e = Nube.estado(); aviso(e?.err || 'Todo al día'); },
  soltarnube: () => abrirHoja('<h2>¿Desconectar este equipo?</h2><p>Lo que ya leíste se queda aquí. Los cambios nuevos dejarán de llegar a tus otros equipos.</p><div class="fil"><button class="bt lleno" data-a="soltarya">Desconectar</button><button class="bt" data-a="cerrarhoja">Seguir conectado</button></div>'), soltarya: () => { Nube.desconectar(); hoja.close(); pintar(true); },
  ajustes: hojaAjustes, cerrarhoja: () => hoja.close(),
  luz: b => { S.aj.luz = b.dataset.v; guardar(); aplicarLector(); hojaAjustes(); }, letra: b => { S.aj.letra = b.dataset.v; guardar(); aplicarLector(); hojaAjustes(); }, ancho: b => { S.aj.ancho = b.dataset.v; guardar(); aplicarLector(); hojaAjustes(); },
  tam: b => { S.aj.tam = Math.max(14, Math.min(34, S.aj.tam + +b.dataset.v)); guardar(); aplicarLector(); hojaAjustes(); }, alto: b => { S.aj.alto = +Math.max(1.3, Math.min(2.1, S.aj.alto + +b.dataset.v)).toFixed(2); guardar(); aplicarLector(); hojaAjustes(); },
  ir: b => { document.querySelector(`[data-b="${b.dataset.i}"]`)?.scrollIntoView({ behavior: 'smooth' }); }, reintentar: () => navegar(),
  marcar: b => { const id = L.id; if (S.leidos[id]) { borrar('leidos', id); guardar(); b.textContent = L.it.f === 'e' ? 'Ya la leí' : 'Marcar como leída'; } else { terminar(); b.textContent = 'Quitar de leídas'; } },
  relatar: contarRelato,
  oir: () => { if (!L.b) return aviso('Espera a que cargue el texto'); if (V.abierto) return V.on ? pausar() : hablar(V.i); hablar(scrollY > ($('.portada')?.offsetHeight || 0) - 80 ? primeroVisible() : 0); },
  vpausa: () => V.on ? pausar() : hablar(V.i), vantes: () => hablar(vecino(-1)), vluego: () => hablar(vecino(1)), vcerrar: cerrarVoz,
  vvel: () => { const v = [.8, 1, 1.15, 1.3, 1.5, 1.8]; S.aj.vel = v[(v.indexOf(S.aj.vel) + 1) % v.length]; guardar(); pintarVoz(); },
  vdormir: () => { const v = [0, 10, 20, 40]; V.dormir = v[(v.indexOf(V.dormir) + 1) % v.length]; clearTimeout(V.tz); if (V.dormir) { V.tz = setTimeout(cerrarVoz, V.dormir * 60000); aviso(`La voz se apaga en ${V.dormir} minutos`); } pintarVoz(); }
};
document.addEventListener('click', e => {
  const c = e.target.closest('[data-dia]'); if (c) { const d = delDia(c.dataset.dia), f = new Date(c.dataset.dia + 'T12:00'); const nd = f.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }); $('#dq').textContent = `${nd[0].toUpperCase() + nd.slice(1)}: ${d ? `${plural(Math.round(d.s / 60), 'minuto', 'minutos')}, ${plural(d.n, 'lectura terminada', 'lecturas terminadas')}` : 'sin lectura'}`; vibrar(); return; }
  const q = e.target.closest('mark[data-frase]'); if (q && getSelection().isCollapsed) { vibrar(); return hojaFrase(q.dataset.frase); }
  const b = e.target.closest('[data-a],a,summary'); if (!b) return; vibrar(); const f = A[b.dataset.a]; if (f) f(b, e);
});
document.addEventListener('input', e => {
  vibrar(4); if (e.target.id !== 'q') return; F.q = e.target.value; F.web = null; F.n = 40; clearTimeout(tq); clearTimeout(tw); tq = setTimeout(pintarRes, 140); tw = setTimeout(enWeb, 900);
});
document.addEventListener('keydown', e => { if (e.target.id === 'q' && e.key === 'Enter') { e.target.blur(); clearTimeout(tw); enWeb(); } });
document.addEventListener('change', async e => {
  const t = e.target, c = t.dataset.c, p = S.aj.prov;
  if (t.id === 'cnube') claveNube = t.value;
  if (t.id === 'hora' && t.value) { S.aj.aviso.min = Aviso.minutoDe(t.value); guardar(); if (S.aj.aviso.on) Aviso.renovar(true).then(() => aviso(`Te avisaré a las ${t.value}`)).catch(x => aviso(x.message)); }
  if (t.id === 'archivo' && t.files[0]) { try { restaurar(await t.files[0].text()); aviso('Respaldo recuperado'); pintar(); } catch (x) { aviso(x instanceof SyntaxError ? 'Ese archivo no es un respaldo de Cordel.' : x.message); } t.value = ''; }
  if (c === 'prov') { S.aj.prov = t.value; guardar(); pintar(true); }
  if (c === 'clave') { S.aj.claves[p] = t.value.trim(); guardar(true); aviso(t.value.trim() ? 'Clave guardada en este equipo' : 'Clave borrada'); }
  if (c === 'modelo') { if (t.value === '*') { abrirHoja('<h2>Otro modelo</h2><label class="campo"><span>Nombre exacto del modelo</span><input id="mod" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="bt lleno" id="modok">Usar este modelo</button>'); $('#modok').onclick = () => { const v = $('#mod').value.trim(); if (v) S.aj.modelo[p] = v; guardar(); hoja.close(); }; hoja.addEventListener('close', () => pintar(true), { once: true }); } else { S.aj.modelo[p] = t.value; guardar(); } }
});

/* ================= varios equipos ================= */
const trasFrase = () => ruta.v === 'l' ? repintarFrases() : pintar(true);
let relojNube, ultimaNube = 0;
async function sincronizar(ya) {
  if (!Nube.conectado() || (!ya && Date.now() - ultimaNube < 45000)) return; clearTimeout(relojNube); relojNube = 0; ultimaNube = Date.now();
  if (!await Nube.sincronizar()) return;
  if (ruta.v === 'l') repintarFrases(); else if (!document.activeElement?.matches('input,textarea,select')) pintar(true);
}
alCambiar(() => { if (Nube.conectado()) relojNube ||= setTimeout(() => { relojNube = 0; sincronizar(true); }, 60000); });
document.addEventListener('visibilitychange', () => sincronizar(document.hidden));
addEventListener('online', () => sincronizar());
async function conectarNube(crear) {
  const v = ($('#cnube')?.value || claveNube).trim(); claveNube = v; if (v.length < 12) return aviso('La clave necesita 12 letras o números como mínimo');
  if (!navigator.onLine) return aviso('Necesitas conexión para conectar este equipo');
  const b = $('[data-a=conectarnube]'); if (b) { b.disabled = true; b.textContent = 'Conectando…'; }
  try { if (await Nube.conectar(v, crear) === 'nueva') abrirHoja(`<h2>Esa clave es nueva</h2><p>Ningún equipo la usa todavía. Si es el primero, créala. Si ya conectaste otro, revisa que esté escrita igual.</p><p class="clv">${esc(v)}</p><div class="fil"><button class="bt lleno" data-a="crearnube">Crear con esta clave</button><button class="bt" data-a="cerrarhoja">Revisarla</button></div>`); else { claveNube = ''; aviso('Este equipo quedó conectado'); } }
  catch (e) { aviso(e.message); } pintar(true);
}

/* ================= rutas ================= */
function pintar(quieto) {
  const y = scrollY; const f = { hoy: verHoy, explorar: verExplorar, t: verExplorar, mochila: verMochila, tu: verTu }[ruta.v]; if (!f) return;
  vista.innerHTML = f(); pintarBarra(); if (quieto) scrollTo(0, y);
  document.querySelectorAll('.chips>.chip[aria-pressed=true]').forEach(c => { c.parentElement.scrollLeft = c.offsetLeft - 70; });
}
let previa = '';
function navegar() {
  const [, v = '', a, b] = location.hash.split('/'); cerrarVoz(); $('#elegir').hidden = true; elegida = null; if (hoja.open) hoja.close();
  if (L) { guardar(true); L = null; mirador?.disconnect(); }
  if (v === 'relatos') { Object.assign(F, { q: '', web: null, tema: '', dur: '', fu: 'a', n: 40 }); return location.replace('#/explorar'); }
  if (v === 'l' && a) { if (vistos.has(a) && !D.item(a)) S.extra[a] = vistos.get(a); ruta = { v: 'l', id: a }; document.body.classList.add('leyendo'); abrirLectura(a, b); colorBarra(); }
  else {
    document.body.classList.remove('leyendo'); ruta = { v: ['explorar', 't', 'mochila', 'tu'].includes(v) ? v : 'hoy' };
    if (v === 't' && previa !== location.hash) Object.assign(F, { q: '', web: null, tema: TEMAS[a] ? a : '', dur: '', fu: '', n: 40 }); else if (v === 'explorar' && previa.startsWith('#/t/')) F.tema = '';
    pintar(); scrollTo(0, alturas[location.hash] || 0); colorBarra(); if (recargaPendiente) location.reload();
  }
  if (!location.hash.startsWith('#/l/')) previa = location.hash;
}
addEventListener('hashchange', () => { saltos++; navegar(); });
history.scrollRestoration = 'manual';
window.__androidBack = () => { if (hoja.open) { hoja.close(); return true; } if (elegida) { soltarSeleccion(); return true; } if (V.abierto) { cerrarVoz(); return true; } if (ruta.v !== 'hoy') { A.volver(); return true; } return false; };
window.__appPausa = () => { guardar(true, true); sincronizar(true); };
window.__avisoPermiso = ok => { if (ok) return; Aviso.quitar(); if (ruta.v === 'tu') pintar(true); aviso('Android bloqueó las notificaciones. Permítelas en Ajustes, Aplicaciones, Cordel.'); };

/* ================= arranque ================= */
let recargaPendiente = false;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; if (ruta.v === 'tu') pintar(true); });
addEventListener('online', () => { if (!D.items.length) A.recargar(); });
if (!APK && 'serviceWorker' in navigator) {
  const habia = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').then(r => { document.addEventListener('visibilitychange', () => !document.hidden && r.update().catch(() => {})); }).catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => { if (/^#\/(l\/[\w-]+)?$/.test(e.data?.ir || '')) location.hash = e.data.ir; }); // tocaste el aviso con la app abierta
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!habia) return; if (ruta.v === 'l') recargaPendiente = true; else location.reload(); });
}
(async () => {
  const q = new URLSearchParams(location.search), comp = q.get('st_title') || q.get('st');
  if (comp) { F.q = comp.replace(/https?:\/\/\S+/g, '').split(/[:|]/)[0].trim().slice(0, 60); history.replaceState(null, '', location.pathname + '#/explorar'); }
  else if (q.get('v') === 'azar') history.replaceState(null, '', location.pathname);
  if (!S.selva) { S.selva = 1; if (S.aj.temas.length && !S.aj.temas.includes('selva')) S.aj.temas.unshift('selva'); guardar(); } // tema nuevo en la 1.1: entra a tu selección una sola vez
  pintarBarra(); vista.innerHTML = '<p class="vacio">Abriendo el cordel…</p>';
  await D.iniciar(nuevo => { if (nuevo && perdida && ruta.id === perdida && D.item(perdida)) { perdida = ''; navegar(); } else if (nuevo && ruta.v === 'hoy' && scrollY < 200 && !L) pintar(true); setTimeout(reponer, 4000); });
  navegar(); if (q.get('v') === 'azar') A.azar(); if (comp) enWeb(); D.limpiarTextos().catch(() => {});
  sincronizar(true); setTimeout(() => Aviso.renovar().catch(() => {}), 6000);
})();
