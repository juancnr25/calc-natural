'use strict';
/* Interfaz de Croa. El juego corre en Java (Motor y Mundo); aquí solo se muestra y se envían toques. */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const N = window.Nativo;

/* Íconos de 12x12 cubos. # color pleno, o a media tinta */
const ICONOS = {
  gota: '.....#......|.....##.....|....###.....|....####....|...######...|..#######...|..########..|..########..|..#o######..|..##o#####..|...######...|....####....',
  tuerca: '.....##.....|.##.####.##.|.##########.|..###..###..|.###....###.|###......###|###......###|.###....###.|..###..###..|.##########.|.##.####.##.|.....##.....',
  cubo: '.....##.....|...######...|.####..####.|##........##|#o##....##o#|#ooo####ooo#|#oooo##oooo#|#oooo##oooo#|##ooo##ooo##|.###o##o###.|...######...|.....##.....',
  mover: '.....##.....|....####....|...######...|.....##.....|..#..##..#..|.##########.|.##########.|..#..##..#..|.....##.....|...######...|....####....|.....##.....',
  camara: '............|...####.....|.##########.|############|###..##..###|##..####..##|##.######.##|##.######.##|##..####..##|###......###|############|............',
  lista: '............|##.########.|##.########.|............|............|##.########.|##.########.|............|............|##.########.|##.########.|............',
  bolsa: '....####....|...#....#...|...#....#...|.##########.|.##########.|.###.##.###.|.###.##.###.|.###.##.###.|.####..####.|.##########.|.##########.|............',
  libro: '............|#####.######|#oooo#oooo##|#o##o#o##o##|#oooo#oooo##|#o##o#o##o##|#oooo#oooo##|#o##o#o##o##|#oooo#oooo##|############|.....#......|............',
  mosca: '............|.ooo....ooo.|ooooo..ooooo|oooo.##.oooo|.ooo####ooo.|...######...|..########..|#.########.#|..########..|#..######..#|....####....|..#..##..#..',
  lluvia: '....####....|...######...|.#########..|###########.|############|.##########.|............|..o..o..o...|..o..o..o...|.o..o..o....|.o..o..o....|............',
  mira: '.....##.....|...######...|..##.##.##..|.##..##..##.|.#...##...#.|#####..#####|#####..#####|.#...##...#.|.##..##..##.|..##.##.##..|...######...|.....##.....',
  luna: '....####....|..####......|.####.......|.###.....o..|####....ooo.|####.....o..|####........|#####.......|.#####....#.|.##########.|..########..|....####....',
  estrella: '.....##.....|.....##.....|....####....|....####....|############|.##########.|..########..|...######...|..########..|..###..###..|.###....###.|.#........#.',
  cerrar: '............|.##......##.|.###....###.|..###..###..|...######...|....####....|....####....|...######...|..###..###..|.###....###.|.##......##.|............',
  corazon: '............|..##....##..|.####..####.|############|#oo#########|#o##########|############|.##########.|..########..|...######...|....####....|.....##.....',
  rayo: '......###...|.....###....|....###.....|...###......|..########..|.########...|.....###....|....###.....|...###......|..###.......|..##........|..#.........',
  burbuja: '....####....|..##....##..|.#........#.|.#.##.....#.|#..##......#|#..........#|#..........#|#..........#|.#........#.|.#........#.|..##....##..|....####....',
  candado: '....####....|...##..##...|...#....#...|...#....#...|.##########.|.##########.|.####..####.|.####..####.|.#####.####.|.##########.|.##########.|............',
  listo: '............|..........#.|.........##.|........###.|.......###..|.#....###...|.##..###....|.######.....|..####......|...##.......|............|............',
  celular: '..########..|..#oooooo#..|..#oooooo#..|..#oooooo#..|..#oooooo#..|..#oooooo#..|..#oooooo#..|..#oooooo#..|..#oooooo#..|..###..###..|..########..|............',
  foco: '....####....|..########..|..#oo#####..|.##o#######.|.##########.|..########..|..########..|...######...|....####....|............|....####....|.....##.....'
};
const trazos = {};
function icono(n) {
  if (!trazos[n]) {
    let a = '', b = '';
    ICONOS[n].split('|').forEach((f, y) => { for (const m of f.matchAll(/#+|o+/g)) { const d = `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`; if (m[0][0] === '#') a += d; else b += d; } });
    trazos[n] = `<path d="${a}"/><path opacity=".45" d="${b}"/>`;
  }
  return trazos[n];
}
const svg = n => `<svg viewBox="0 0 12 12" aria-hidden="true">${icono(n)}</svg>`;
function pintar(raiz = document) { raiz.querySelectorAll('svg[data-i]').forEach(s => { s.setAttribute('viewBox', '0 0 12 12'); s.innerHTML = icono(s.dataset.i); }); }

const BICHOS = [
  ['Mosca', 'Prueba la comida con las patas.'], ['Zancudo', 'Solo pican las hembras.'], ['Mariquita', 'Come pulgones y cuida las plantas.'], ['Polilla', 'Vuela de noche y las luces la confunden.'],
  ['Siquisapa', 'La reina voladora de las hormigas cortahojas. En la selva se come tostada.'], ['Chicharra', 'El macho canta con dos membranas del abdomen.'], ['Libélula', 'Mueve cada una de sus cuatro alas por separado.'], ['Saltamontes', 'Tiene los oídos en el abdomen.'],
  ['Mariposa morfo', 'Las escamas de sus alas reflejan la luz y por eso se ve azul.'], ['Luciérnaga', 'Enciende el abdomen para encontrar pareja.'], ['Escarabajo rinoceronte', 'Los machos pelean con el cuerno.'], ['Escarabajo dorado', 'El más raro de todos. Aparece pocos segundos.']];
const RAREZA = [0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3], NRAREZA = ['Común', 'Raro', 'Épico', 'Legendario'], CRAREZA = ['', 'raro', 'epico', 'legendario'];
const ACCESORIOS = [['Flor de ayahuma', 60], ['Sombrero de paja', 120], ['Casco de obra', 150], ['Lentes oscuros', 200], ['Mochila', 260], ['Corona', 600]];
const PIELES = [['Verde', 0], ['Azul', 300], ['Roja', 300], ['Dorada', 900]];
const TRUCOS = [['Saludar', 1], ['Bailar', 2], ['Celebrar', 3], ['Voltereta', 4]];
const MISIONES = [n => `Dale de comer ${n} veces`, n => `Atrapa ${n} insectos`, n => `Haz un combo de ${n}`, () => 'Báñala una vez', n => `Haz ${n} puntos en una caza`, n => `Pídele ${n} trucos`, n => `Acaríciala ${n} veces`, n => `Atrapa ${n} insectos raros o mejores`];
const AVISOS = {
  llena: n => `${n} está llena. No quiere comer más.`, limpia: n => `${n} ya está limpia.`, sin_sueno: n => `${n} no tiene sueño.`, cansada: n => `${n} está cansada. Déjala dormir un rato.`,
  nivel_truco: () => 'Ese truco se abre en un nivel más alto.', gotas: () => 'Te faltan gotas. Gánalas cazando insectos y con las misiones.', hambre: n => `${n} tiene hambre.`, sueno: n => `${n} tiene sueño.`, sucia: n => `${n} necesita un baño.`, aburrida: n => `${n} está aburrida. Acaríciala o llévala a cazar.`,
  sin_suelo: () => 'Ahí no veo piso. Toca una superficie plana.', calor: () => 'El celular está caliente. Bajé los cuadros por segundo para enfriarlo.'
};
const GUIAS = {
  buscando: ['celular', 'Mueve el celular despacio, apuntando al piso o a una mesa.'], listo: ['listo', 'Toca la pantalla y cae sobre la hoja.'], luz: ['foco', 'Hay poca luz. Prende un foco o acércate a una ventana.'],
  rapido: ['celular', 'Muévete más despacio.'], textura: ['celular', 'Esta superficie es muy lisa. Apunta a una con dibujo o textura.'], perdido: ['celular', 'Perdí el piso. Apunta otra vez hacia donde estaba.']
};
const FALLAS = {
  permiso: ['Falta el permiso de cámara', 'Sin la cámara no puedo mostrar a tu rana en tu espacio. En el terrario puedes jugar igual.', 'Dar permiso', () => N.ar(true)],
  permiso_ajustes: ['Falta el permiso de cámara', 'Android lo tiene bloqueado. Ábrelo en Ajustes, Permisos, Cámara.', 'Abrir ajustes', () => N.abrirAjustes()],
  instalar: ['Falta Servicios de Google Play para RA', 'Instálalo desde Play Store para usar la realidad aumentada. Necesitas internet solo esa vez.', 'Instalar', () => N.ar(true)],
  incompatible: ['Este celular no tiene ARCore', 'Puedes jugar todo en el terrario.', 'Entendido', cerrar],
  camara: ['No pude abrir la cámara', 'Cierra las otras apps que la usen e inténtalo otra vez.', 'Reintentar', () => N.ar(true)]
};

let E = null, modoAR = false, hoja = '', cazaDura = 45, reloj = 0, elegido = -1, rastreo = '';
const nom = () => E && E.nombre || 'Croa';
const tecla = () => N.tecla();

/* ---------- Mensajes que llegan de Java ---------- */
window.Croa = {
  nativo(tipo, d) { (R[tipo] || (() => {}))(d); },
  atras() {
    if (hoja && hoja !== 'nombre') { cerrar(); return true; }
    if (document.body.classList.contains('cazando')) { N.dejarCaza(); return true; }
    if (modoAR) { N.ar(false); return true; }
    return false;
  }
};
const R = {
  estado(d) {
    const primero = !E;
    E = d;
    $('#nombre').textContent = nom();
    $('#nivel').textContent = 'Nivel ' + d.nivel;
    $('#xp').style.width = 100 * d.xp / d.xpMax + '%';
    $('#gotas b').textContent = d.gotas;
    for (const k of ['sac', 'ene', 'ani', 'lim']) { const n = $('#n-' + k); n.classList.toggle('baja', d[k] < 22); n.querySelector('i').style.width = Math.max(5, d[k]) + '%'; n.setAttribute('aria-valuenow', d[k]); }
    $('#dormir').classList.toggle('on', d.duerme);
    $('#dormir span').textContent = d.duerme ? 'Despertar' : 'Dormir';
    $('#b-misiones').classList.toggle('punto', d.misiones.some(m => m.va >= m.meta && !m.cobrada));
    if (primero) N.ajustes(d.sonido, d.vibra, d.fluido);
    if (primero && !d.nombre) abrir('nombre');
    else if (hoja && HOJAS[hoja] && !['nombre', 'fin', 'falla', 'ajustes'].includes(hoja)) { const y = $('#cuerpo').scrollTop; llenar(hoja); $('#cuerpo').scrollTop = y; }
  },
  bordes(d) { document.documentElement.style.setProperty('--arriba', Math.max(8, d.arriba) + 'px'); document.documentElement.style.setProperty('--teclado', d.teclado + 'px'); },
  modo(d) {
    modoAR = d.ar;
    document.body.classList.toggle('enar', d.ar);
    document.body.classList.toggle('colocando', d.ar);
    $('#ar').classList.toggle('on', d.ar);
    $('#ar span').textContent = d.ar ? 'Salir' : 'AR';
    guia(d.ar ? 'buscando' : '');
    finCaza();
  },
  rastreo(d) {
    rastreo = d.r;
    document.body.classList.toggle('colocando', d.r === 'buscando' || d.r === 'listo');
    guia(d.r === 'jugando' ? '' : d.r);
  },
  colocada() { document.body.classList.remove('colocando'); guia(''); if (!localGet('pista')) { localSet('pista', 1); avisar('Toca el piso y salta hasta ahí. Con dos dedos cambias su tamaño.', 5200); } },
  aviso(d) { const f = AVISOS[d.c]; if (f) avisar(f(nom())); },
  nivel(d) { avisar(`Subiste al nivel ${d.nivel}` + (TRUCOS.find(t => t[1] === d.nivel) ? `. Truco nuevo: ${TRUCOS.find(t => t[1] === d.nivel)[0].toLowerCase()}.` : '.'), 3600); },
  mision() { avisar('Misión cumplida. Cobra tu premio.'); },
  caza(d) {
    if (!document.body.classList.contains('cazando')) { cerrar(); document.body.classList.add('cazando'); $('#caza').hidden = false; $('#aviso').hidden = true; if (!localGet('pistaCaza')) { localSet('pistaCaza', 1); avisar('Toca los insectos. Las avispas te quitan tiempo.', 3800); } }
    const q = Math.max(0, d.queda);
    $('#reloj b').textContent = Math.ceil(q);
    $('#reloj i').style.transform = `scaleX(${Math.min(1, q / cazaDura)})`;
    $('#reloj').classList.toggle('poco', q <= 10);
    $('#puntos b').textContent = d.puntos;
    const c = $('#combo');
    c.hidden = d.combo < 2;
    c.innerHTML = `x${Math.min(5, 1 + Math.floor(d.combo / 3))}<small>${d.combo} seguidos</small>`;
  },
  punto(d) { flotar(d.x, d.y, '+' + d.p, d.nuevo ? 'Nuevo en el álbum' : '', ['#fff', '#6fd0ff', '#d3a6ff', '#ffd23c'][RAREZA[d.b]]); },
  picada(d) { flotar(d.x, d.y, '-4 s', '', '#ff6b78'); },
  borde(d) { $('#izq').hidden = !(d.b & 1); $('#der').hidden = !(d.b & 2); },
  fin(d) { finCaza(); ultima = d; abrir('fin'); },
  foto(d) {
    if (!d.ok) { avisar('No pude guardar la foto.'); return; }
    avisar('Foto guardada en Imágenes, carpeta Croa.', 5000, 'Compartir', () => N.compartir());
  },
  falla(d) { falla = d.codigo; abrir('falla'); }
};
let ultima = null, falla = '', tAviso = 0;

function finCaza() { document.body.classList.remove('cazando'); $('#caza').hidden = true; $('#izq').hidden = $('#der').hidden = true; }
function guia(c) { const g = $('#guia'), d = GUIAS[c]; g.hidden = !d; if (d) { $('#g-icono').setAttribute('viewBox', '0 0 12 12'); $('#g-icono').innerHTML = icono(d[0]); g.querySelector('p').textContent = d[1]; } }
function avisar(t, ms = 2600, boton, accion) {
  const a = $('#aviso');
  a.hidden = true;
  void a.offsetWidth;
  a.textContent = t;
  if (boton) { const b = document.createElement('button'); b.className = 'boton ancho'; b.textContent = boton; b.onclick = () => { tecla(); a.hidden = true; accion(); }; a.append(b); }
  a.hidden = false;
  clearTimeout(tAviso);
  tAviso = setTimeout(() => a.hidden = true, ms);
}
function flotar(x, y, t, s, c) {
  const b = document.createElement('b');
  b.textContent = t; b.style.color = c; b.style.left = Math.min(.86, Math.max(.14, x)) * 100 + '%'; b.style.top = Math.min(.85, Math.max(.2, y)) * 100 + '%';
  if (s) { const m = document.createElement('small'); m.textContent = s; b.append(m); }
  b.onanimationend = () => b.remove();
  $('#flotantes').append(b);
}
function localGet(k) { try { return localStorage.getItem(k); } catch (e) { return memoria[k]; } }
function localSet(k, v) { memoria[k] = v; try { localStorage.setItem(k, v); } catch (e) { /* queda en memoria */ } }
const memoria = {};

/* ---------- Hojas ---------- */
const precio = (p, tiene, puesto) => puesto ? 'Puesto' : tiene ? 'Tuyo' : `${svg('gota')}${p}`;
const HOJAS = {
  comida: ['Despensa', () => `<div class="rejilla">${BICHOS.map((b, i) => [b, i]).filter(([, i]) => i === 0 || E.despensa[i] > 0).map(([b, i]) => `<button class="carta ${CRAREZA[RAREZA[i]]}" data-come="${i}"><img src="img/b${i}.png" alt=""><span>${b[0]}</span><small>${i === 0 && !E.despensa[0] ? 'Siempre hay' : 'x' + E.despensa[i]}</small></button>`).join('')}</div>${E.despensa.some((n, i) => i && n) ? '' : '<p style="margin-top:12px">Caza insectos para llenar la despensa. Los raros alimentan más.</p>'}`],
  trucos: ['Trucos', () => TRUCOS.map((t, i) => `<div class="renglon"><div><b>${t[0]}</b>${E.nivel < t[1] ? `<p>Se abre en el nivel ${t[1]}</p>` : ''}</div>${E.nivel < t[1] ? `<button class="boton" disabled>${svg('candado')}</button>` : `<button class="boton" data-truco="${i}">Pedir</button>`}</div>`).join('')],
  tienda: ['Tienda', () => `<h3 class="sub">Accesorios</h3><div class="rejilla">${ACCESORIOS.map((a, i) => { const t = E.compras >> i & 1, p = E.puesto.includes(i); return `<button class="carta ${p ? 'puesto' : ''}" data-acc="${i}"><img src="img/a${i}.png" alt=""><span>${a[0]}</span><small>${precio(a[1], t, p)}</small></button>`; }).join('')}</div>
    <h3 class="sub">Color de piel</h3><div class="rejilla">${PIELES.map((a, i) => { const t = E.pieles >> i & 1, p = E.piel === i; return `<button class="carta ${p ? 'puesto' : ''}" data-piel="${i}"><img src="img/p${i}.png" alt=""><span>${a[0]}</span><small>${precio(a[1], t, p)}</small></button>`; }).join('')}</div>`],
  album: ['Álbum', () => {
    const v = E.total.filter(n => n > 0).length, i = elegido, ok = i >= 0 && E.total[i] > 0;
    return `<div class="detalle">${ok ? `<img src="img/b${i}.png" alt=""><div><b>${BICHOS[i][0]}</b><span class="sello">${NRAREZA[RAREZA[i]]}, ${E.total[i]} ${E.total[i] === 1 ? 'atrapado' : 'atrapados'}</span><p>${BICHOS[i][1]}</p></div>` : `<div><b>${v} de 12 insectos</b><p>${i >= 0 ? 'Todavía no lo atrapas. Sal a cazar.' : 'Toca uno para conocerlo.'}</p></div>`}</div>
    <div class="rejilla">${BICHOS.map((b, i) => `<button class="carta ${CRAREZA[RAREZA[i]]} ${E.total[i] ? '' : 'falta'}" data-bicho="${i}"><img src="img/b${i}.png" alt=""><span>${E.total[i] ? b[0] : '?'}</span></button>`).join('')}</div>`;
  }],
  misiones: ['Misiones de hoy', () => E.misiones.map((m, i) => `<div class="renglon"><div><b>${MISIONES[m.t](m.meta)}</b><span class="xp"><i style="width:${100 * m.va / m.meta}%"></i></span></div>${m.cobrada ? '<span class="sello">Cobrada</span>' : `<button class="boton" data-cobra="${i}" ${m.va < m.meta ? 'disabled' : ''}>${svg('gota')}${m.premio}</button>`}</div>`).join('') + `<div class="tres"><div><b>${E.nivel}</b><span>Nivel</span></div><div><b>${E.record}</b><span>Récord</span></div><div><b>${E.total.reduce((a, b) => a + b, 0)}</b><span>Atrapados</span></div></div>`],
  ajustes: ['Ajustes', () => [['sonido', 'Sonido', ''], ['vibra', 'Vibración', ''], ['fluido', '60 cuadros por segundo', 'Apágalo para que caliente menos y dure más la batería.']].map(([k, t, p]) => `<div class="renglon"><div><b>${t}</b>${p ? `<p>${p}</p>` : ''}</div><button class="interruptor" role="switch" aria-label="${t}" aria-checked="${E[k]}" data-op="${k}"><i></i></button></div>`).join('') + `<div class="renglon"><div><b>Nombre</b><p>${limpio(nom())}</p></div><button class="boton calmo" data-nombre>Cambiar</button></div><p class="centro" style="padding-top:10px">Croa ${N.version()}</p>`],
  nombre: ['¿Cómo se llama tu rana?', () => `<form id="f-nombre"><input id="i-nombre" maxlength="14" autocomplete="off" spellcheck="false" placeholder="Croa" aria-label="Nombre" value="${limpio(E.nombre)}"><button class="boton ancho">Guardar</button></form>`],
  fin: ['Fin de la caza', () => `<div class="cifra">${ultima.puntos}</div><p class="centro">${ultima.record ? '<span class="sello">Récord nuevo</span>' : 'puntos'}</p><div class="tres"><div><b>${ultima.botin.reduce((a, b) => a + b, 0)}</b><span>Insectos</span></div><div><b>${ultima.combo}</b><span>Mejor combo</span></div><div><b>+${ultima.gotas}</b><span>Gotas</span></div></div><div class="botin">${ultima.botin.map((n, i) => n ? `<span><img src="img/b${i}.png" alt="${BICHOS[i][0]}">x${n}</span>` : '').join('')}</div><button class="boton ancho" data-otra>Cazar otra vez</button><button class="boton calmo ancho" data-cierra>Listo</button>`],
  falla: ['', () => `<p style="font-size:16px">${FALLAS[falla][1]}</p><button class="boton ancho" data-falla>${FALLAS[falla][2]}</button>${falla === 'incompatible' ? '' : '<button class="boton calmo ancho" data-cierra>Seguir en el terrario</button>'}`]
};
function limpio(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function llenar(h) { $('#cuerpo').innerHTML = HOJAS[h][1](); }
function abrir(h) {
  hoja = h;
  $('#hoja h2').textContent = h === 'falla' ? FALLAS[falla][0] : HOJAS[h][0];
  llenar(h);
  $('#cerrar').hidden = h === 'nombre' && !E.nombre;
  $('#velo').hidden = $('#hoja').hidden = false;
  $('#cuerpo').scrollTop = 0;
  $('#aviso').hidden = true;
}
function cerrar() { hoja = ''; $('#velo').hidden = $('#hoja').hidden = true; if (document.activeElement) document.activeElement.blur(); }

/* ---------- Botones ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  tecla();
  const d = b.dataset;
  if (d.abre) { if (!E) return; elegido = -1; abrir(d.abre); }
  else if (d.come) N.comer(+d.come), cerrar();
  else if (d.truco) N.truco(+d.truco), cerrar();
  else if (d.acc) N.accesorio(+d.acc);
  else if (d.piel) N.piel(+d.piel);
  else if (d.bicho) { elegido = +d.bicho; llenar('album'); $('#cuerpo').scrollTop = 0; }
  else if (d.cobra) N.cobrar(+d.cobra);
  else if (d.op) { E[d.op] = !E[d.op]; b.setAttribute('aria-checked', E[d.op]); N.ajustes(E.sonido, E.vibra, E.fluido); }
  else if ('nombre' in d) { abrir('nombre'); setTimeout(() => $('#i-nombre').focus(), 60); }
  else if ('otra' in d) { cerrar(); N.cazar(); }
  else if ('falla' in d) { const f = FALLAS[falla][3]; cerrar(); f(); }
  else if ('cierra' in d || b.id === 'cerrar') cerrar();
  else if (b.id === 'banar') N.banar();
  else if (b.id === 'dormir') N.dormir();
  else if (b.id === 'cazar') N.cazar();
  else if (b.id === 'salir') N.dejarCaza();
  else if (b.id === 'ar') N.ar(!modoAR);
  else if (b.id === 'mover') { N.recolocar(); document.body.classList.add('colocando'); }
  else if (b.id === 'foto') { N.foto(); const f = $('#destello'); f.classList.remove('ya'); void f.offsetWidth; f.classList.add('ya'); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const primera = !E.nombre, v = $('#i-nombre').value.trim() || 'Croa';
  N.nombre(v);
  cerrar();
  if (primera) avisar(`Toca el pasto y ${v} salta hasta ahí. Con AR la traes a tu espacio.`, 5200);
});
document.addEventListener('input', () => tecla());
$('#velo').addEventListener('click', () => { if (hoja !== 'nombre' || E.nombre) cerrar(); });

/* ---------- Dedos sobre la escena ---------- */
const dedos = new Map(), mundo = $('#mundo');
let movido = 0, pellizco = 0;
mundo.addEventListener('pointerdown', e => {
  dedos.set(e.pointerId, [e.clientX, e.clientY]);
  if (dedos.size === 1) { movido = 0; if (document.body.classList.contains('cazando')) { N.tocar(e.clientX / innerWidth, e.clientY / innerHeight); movido = 99; } }
  if (dedos.size === 2) { movido = 99; pellizco = largo(); }
});
mundo.addEventListener('pointermove', e => {
  const p = dedos.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  p[0] = e.clientX; p[1] = e.clientY;
  if (dedos.size === 2) { const l = largo(); if (pellizco > 0) N.pellizcar(l / pellizco); pellizco = l; return; }
  movido += Math.hypot(dx, dy);
  if (movido > 10 && !document.body.classList.contains('cazando')) N.arrastrar(e.clientX / innerWidth, e.clientY / innerHeight, dx / innerWidth, dy / innerHeight);
});
const suelta = e => { if (dedos.delete(e.pointerId) && dedos.size === 0 && movido <= 10 && e.type === 'pointerup') N.tocar(e.clientX / innerWidth, e.clientY / innerHeight); };
mundo.addEventListener('pointerup', suelta);
mundo.addEventListener('pointercancel', suelta);
function largo() { const [a, b] = [...dedos.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }

/* ---------- Inicio ---------- */
$('#necesidades').innerHTML = [['sac', 'mosca', 'Hambre', '#fc9002'], ['ene', 'rayo', 'Energía', '#ffd23c'], ['ani', 'corazon', 'Ánimo', '#ff5f86'], ['lim', 'burbuja', 'Limpieza', '#6cc8ff']].map(([k, i, t, c]) => `<div class="nec" id="n-${k}" role="meter" aria-label="${t}" aria-valuemin="0" aria-valuemax="100" style="--t:${c}">${svg(i)}<span><i></i></span></div>`).join('');
pintar();
N.listo();
