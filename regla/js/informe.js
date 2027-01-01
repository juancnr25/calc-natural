/* Pantallas de los informes: datos, redacción y archivos. La redacción en sí está en redaccion.js. */
import { Mediciones, Informes } from './almacen.js';
import { croquis } from './croquis.js';
import { PROVEEDORES, modeloDe, probar, redactar } from './ia.js';
import { TIPOS, SECCIONES, GUIA, magnitudes, textoDe, exigencia, datosParaIA, pedido, pedidoCambio, leerRespuesta, plantilla, revisar, bloques } from './redaccion.js';
import { crearPDF } from './pdf.js';
import { crearDOCX } from './docx.js';

const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

export function informes({ $, $$, esc, aj, guardarAjustes, cal, motor, abrir, volver, volverY, brindis, vibrar, pintarInicio, mini, fecha, liberarFoto }) {
  let inf = null, todas = [], ver = 8, reloj, alTenerClave = null;
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const conDatos = () => inf.textos || inf.notas.trim() || inf.items.some((i) => i.exigencia?.signo);
  const guardar = async () => { clearTimeout(reloj); if (inf && conDatos()) await Informes.guardar(inf).catch(() => brindis('No se pudo guardar el informe. Libera espacio en el celular')); };
  const luego = () => { clearTimeout(reloj); reloj = setTimeout(guardar, 400); };

  /* ---------- Datos ---------- */
  async function abrirInforme(id, medicion) {
    todas = await Mediciones.todas().catch(() => []);
    inf = id ? await Informes.una(id) : { id: nuevoId(), fecha: Date.now(), tipo: 'verificacion', lugar: '', notas: '', ...aj.quien, unidad: aj.unidad, items: [], titulo: '', textos: null };
    if (!inf) return;
    inf.items.forEach((i) => { i.m = todas.find((m) => m.id === i.m.id) || i.m; }); // si la medición sigue guardada, toma su nombre actual
    if (medicion) inf.items.push({ m: medicion });
    ver = 8;
    for (const k of ['notas', 'lugar', 'autor', 'cargo', 'empresa']) $('#i-' + k).value = inf[k] || '';
    pintarDatos();
    abrir('informe', async () => { await guardar(); pintarInicio(); });
    $('#informe').scrollTop = 0;
    if (inf.textos) abrirRedaccion();
  }
  const limite = (g) => (g.area ? (aj.unidad === 'pie' ? ['pie²', 0.09290304] : aj.unidad === 'pulg' ? ['pulg²', 0.00064516] : ['m²', 1]) : aj.unidad === 'pie' ? ['pies', 0.3048] : aj.unidad === 'pulg' ? ['pulg', 0.0254] : aj.unidad === 'cm' ? ['cm', 0.01] : ['m', 1]);

  function pintarDatos() {
    $$('#i-tipo button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === inf.tipo));
    const ids = new Set(inf.items.map((i) => i.m.id)), lista = inf.items.map((i) => i.m).concat(todas.filter((m) => !ids.has(m.id)));
    $('#i-cuantas').textContent = inf.items.length || '';
    $('#i-items').innerHTML = lista.slice(0, Math.max(ver, inf.items.length)).map((m) => {
      const it = inf.items.find((i) => i.m.id === m.id), g = magnitudes(m);
      return `<div class="elegir" data-id="${m.id}"><label><input type="checkbox" class="marca"${it ? ' checked' : ''}><span class="mini">${mini(m)}</span><span class="que"><b>${esc(m.nombre)}</b><small>${fecha(m.fecha)}</small></span><strong>${textoDe(g[0], aj.unidad)}</strong></label>${it ? pideExigencia(it, g) : ''}</div>`;
    }).join('') + (lista.length > ver ? `<button type="button" class="texto" id="i-mas">Ver las ${lista.length} mediciones</button>` : '');
    $('#i-ver').hidden = !inf.textos;
    const ia = aj.ia.claves[aj.ia.prov];
    $('#i-aviso-ia').innerHTML = `A ${ia ? PROVEEDORES[aj.ia.prov].n : 'la IA'} le llegan tus notas, el lugar y las medidas con su nombre. Las fotos, tu nombre, tu cargo y tu empresa se quedan en el celular.`;
  }
  function pideExigencia(it, g) {
    const ex = it.exigencia || {}, y = g.find((x) => x.id === ex.de) || g[0], [u, f] = limite(y);
    const op = (v, t, a) => `<option value="${v}"${v === (a ?? '') ? ' selected' : ''}>${esc(t)}</option>`;
    return `<div class="exige${ex.signo ? '' : ' sola'}"><select data-e="signo" aria-label="Exigencia">${op('', 'Sin exigencia', ex.signo)}${op('min', 'Mínimo exigido', ex.signo)}${op('max', 'Máximo permitido', ex.signo)}</select>
      ${ex.signo ? `<span class="con-unidad"><input type="text" data-e="limite" inputmode="decimal" autocomplete="off" aria-label="Valor exigido" value="${ex.limite ? +(ex.limite / f).toFixed(4) : ''}"><i>${u}</i></span>
      ${g.length > 1 ? `<select data-e="de" aria-label="Qué medida">${g.map((x) => op(x.id, `${x.nombre}: ${textoDe(x, aj.unidad)}`, y.id)).join('')}</select>` : ''}<p class="veredicto">${veredicto(it)}</p>` : ''}</div>`;
  }
  const veredicto = (it) => { const x = exigencia(it, aj.unidad); return !x ? '' : x.r === 'dudoso' ? 'No concluyente: la diferencia cabe en el margen. Confírmalo con cinta.' : `<b class="${x.r}">${x.veredicto}</b>`; };

  $('#i-tipo').innerHTML = Object.entries(TIPOS).map(([k, t]) => `<button type="button" data-v="${k}">${t.n}</button>`).join('');
  $('#i-tipo').onclick = (e) => { const b = e.target.closest('button'); if (b) { inf.tipo = b.dataset.v; pintarDatos(); luego(); } };
  $('#i-items').addEventListener('click', (e) => { if (e.target.id === 'i-mas') { ver = Infinity; pintarDatos(); } });
  $('#i-items').addEventListener('input', (e) => {
    const c = e.target.closest('.elegir'), id = c.dataset.id, it = inf.items.find((i) => i.m.id === id), k = e.target.dataset.e;
    if (!k) {
      if (it) inf.items = inf.items.filter((i) => i !== it); else inf.items.push({ m: todas.find((m) => m.id === id) });
      inf.items.sort((a, b) => a.m.fecha - b.m.fecha);
      const y = $('#informe').scrollTop, antes = c.offsetTop;
      pintarDatos(); // la fila elegida sube con las demás: la pantalla la sigue
      const ahora = $(`#i-items [data-id="${id}"]`);
      if (ahora) $('#informe').scrollTop = y + ahora.offsetTop - antes;
      luego(); return;
    }
    const ex = it.exigencia ||= { de: magnitudes(it.m)[0].id, signo: '', limite: 0 };
    if (k === 'limite') { const g = magnitudes(it.m).find((x) => x.id === ex.de); ex.limite = (parseFloat(e.target.value.replace(',', '.')) || 0) * limite(g)[1]; c.querySelector('.veredicto').innerHTML = veredicto(it); } else {
      ex[k] = e.target.value;
      if (k === 'de') ex.limite = 0;
      const caja = c.querySelector('.exige');
      caja.outerHTML = pideExigencia(it, magnitudes(it.m));
      if (ex.signo && !ex.limite) c.querySelector('[data-e=limite]').focus();
    }
    luego();
  });
  for (const k of ['notas', 'lugar', 'autor', 'cargo', 'empresa']) $('#i-' + k).addEventListener('input', (e) => {
    inf[k] = e.target.value;
    if (k in aj.quien) { aj.quien = { ...aj.quien, [k]: e.target.value }; guardarAjustes(aj); }
    luego();
  });
  const falta = () => { if (inf.items.length) return false; brindis('Elige al menos una medición'); $('#informe').scrollTop = 0; return true; };
  const sellar = () => { inf.unidad = aj.unidad; inf.pulgadas = aj.pulgadas && aj.unidad !== 'pie'; inf.cal = { n: cal().n }; };
  $('#form-informe').onsubmit = (e) => { e.preventDefault(); document.activeElement?.blur(); if (!falta()) pedirIA(); };
  $('#i-sin').onclick = () => { if (!falta()) armarSinIA(); };
  $('#i-ver').onclick = () => abrirRedaccion();
  $('#i-config').onclick = () => abrirIA();
  $('#i-borrar').onclick = async () => {
    const b = inf; inf = null; clearTimeout(reloj);
    await Informes.borrar(b.id);
    volver();
    if (b.textos || b.notas) brindis('Informe eliminado', 'Deshacer', async () => { await Informes.guardar(b); pintarInicio(); }, () => b.items.forEach((i) => liberarFoto(i.m.foto)));
  };

  function armarSinIA() { sellar(); poner(plantilla(inf, inf.unidad), ''); abrirRedaccion(); }
  function poner(r, modelo) {
    const antes = inf.textos && { titulo: inf.titulo, textos: inf.textos, fuente: inf.fuente, modelo: inf.modelo };
    Object.assign(inf, r, { fuente: datosParaIA(inf, inf.unidad), modelo });
    guardar();
    const este = inf;
    if (antes) brindis('Texto reemplazado', 'Deshacer', () => { Object.assign(este, antes); Informes.guardar(este); if (inf === este && !$('#redaccion').hidden) pintarRedaccion(); });
  }

  /* ---------- Llamada a la IA ---------- */
  let cambio = '';
  async function pedirIA(c = '') {
    cambio = c;
    if (!aj.ia.claves[aj.ia.prov]) { alTenerClave = () => pedirIA(c); abrirIA(); return; }
    sellar();
    const corte = new AbortController(), p = PROVEEDORES[aj.ia.prov].n, t0 = performance.now();
    let acabo = false;
    $('#e-titulo').textContent = `Redactando con ${p}`; $('#e-texto').textContent = 'Suele tardar menos de un minuto.';
    $('#e-botones').hidden = true; $('#e-cancelar').textContent = 'Cancelar'; $('#e-barra').hidden = false;
    abrir('h-espera', () => { if (!acabo) corte.abort(); });
    try {
      const r = leerRespuesta(await redactar(aj.ia, GUIA, c ? pedidoCambio(inf, inf.unidad, c) : pedido(inf, inf.unidad), corte.signal));
      if (corte.signal.aborted) return;
      acabo = true;
      poner(r, modeloDe(aj.ia));
      vibrar('listo');
      $('#r-cambio').value = '';
      volverY(() => abrirRedaccion());
    } catch (e) {
      if (e.name === 'AbortError' || corte.signal.aborted) return;
      acabo = true;
      $('#e-titulo').textContent = 'No se pudo redactar'; $('#e-texto').textContent = e.message;
      $('#e-botones').hidden = false; $('#e-cancelar').textContent = 'Cerrar'; $('#e-barra').hidden = true;
      $('#e-sin').hidden = !!c;
    }
  }
  $('#e-otra').onclick = () => volverY(() => pedirIA(cambio));
  $('#e-sin').onclick = () => volverY(armarSinIA);
  $('#e-config').onclick = () => volverY(() => abrirIA());

  /* ---------- Configuración de la IA ---------- */
  let prov = 'groq';
  function abrirIA() { prov = aj.ia.prov; pintarIA(); if ($('#h-ia').hidden) abrir('h-ia', () => { alTenerClave = null; if (inf) pintarDatos(); pintarFila(); }); }
  function pintarIA() {
    const p = PROVEEDORES[prov], m = aj.ia.modelo[prov] || p.modelos[0], propio = !p.modelos.includes(m);
    $$('#ia-prov button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === prov));
    $('#ia-clave').value = aj.ia.claves[prov] || '';
    $('#ia-enlace').innerHTML = `<a href="${p.clave}" target="_blank" rel="noopener">Conseguir una clave en ${new URL(p.clave).host}</a>`;
    $('#ia-nota').textContent = p.nota || ''; $('#ia-nota').hidden = !p.nota;
    $('#ia-modelo').innerHTML = p.modelos.map((x) => `<option${x === m ? ' selected' : ''}>${x}</option>`).join('') + `<option value="otro"${propio ? ' selected' : ''}>Otro modelo</option>`;
    $('#ia-otro').hidden = !propio; $('#ia-otro input').value = propio ? m : '';
    $('#ia-error').hidden = true;
  }
  function pintarFila() {
    const listo = aj.ia.claves[aj.ia.prov];
    $('#ia-estado').textContent = listo ? `${PROVEEDORES[aj.ia.prov].n}, ${modeloDe(aj.ia)}` : 'Necesita una clave de Groq, Gemini o Mistral.';
    $('#ia-abrir').textContent = listo ? 'Cambiar' : 'Configurar';
  }
  $('#ia-prov').innerHTML = Object.entries(PROVEEDORES).map(([k, p]) => `<button type="button" data-v="${k}">${p.n}</button>`).join('');
  $('#ia-prov').onclick = (e) => { const b = e.target.closest('button'); if (b) { prov = b.dataset.v; pintarIA(); } };
  $('#ia-modelo').onchange = (e) => { const o = e.target.value === 'otro'; $('#ia-otro').hidden = !o; if (o) $('#ia-otro input').focus(); };
  $('#ia-abrir').onclick = () => abrirIA();
  $('#form-ia').onsubmit = async (e) => {
    e.preventDefault();
    const clave = $('#ia-clave').value.trim(), sel = $('#ia-modelo').value, modelo = sel === 'otro' ? $('#ia-otro input').value.trim() : sel, b = $('#ia-guardar');
    const error = (t) => { $('#ia-error').textContent = t; $('#ia-error').hidden = !t; };
    const nueva = { prov, claves: { ...aj.ia.claves, [prov]: clave }, modelo: { ...aj.ia.modelo, [prov]: modelo } };
    const fija = () => { aj.ia = nueva; guardarAjustes(aj); };
    if (!clave) { if (aj.ia.claves[prov]) { fija(); volver(); brindis('Clave quitada'); } else error(`Pega la clave de ${PROVEEDORES[prov].n}.`); return; }
    if (!modelo) { error('Escribe el nombre del modelo.'); return; }
    error(''); b.disabled = true; b.textContent = 'Probando la clave';
    try {
      const esta = await probar(nueva);
      if ($('#h-ia').hidden) return;
      if (!esta) { error(`${PROVEEDORES[prov].n} aceptó la clave, pero no ofrece el modelo ${modelo}. Elige otro.`); return; }
      fija();
      const sigue = alTenerClave;
      volverY(() => (sigue ? sigue() : brindis(`${PROVEEDORES[prov].n} listo para redactar`)));
    } catch (x) { error(x.message); } finally { b.disabled = false; b.textContent = 'Guardar y probar'; }
  };

  /* ---------- Redacción ---------- */
  const cajas = () => $$('#redaccion textarea[data-sec]');
  const crecer = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  function abrirRedaccion() {
    if ($('#redaccion').hidden) abrir('redaccion', () => { guardar(); pintarDatos(); });
    pintarRedaccion();
    $('#redaccion').scrollTop = 0;
  }
  function pintarRedaccion() {
    for (const t of cajas()) { t.value = t.dataset.sec === 'titulo' ? inf.titulo : inf.textos[t.dataset.sec]; crecer(t); }
    pintarRevision();
  }
  const puntos = () => {
    const u = inf.unidad, r = inf.items.map((i) => exigencia(i, u)?.r);
    return revisar([inf.titulo, ...Object.values(inf.textos)].join('\n'), datosParaIA(inf, u), inf.notas, r);
  };
  const DICE = {
    cifra: (t) => `<b>${esc(t)}</b> no está en tus medidas ni en tus notas`, norma: (t) => `<b>${esc(t)}</b> no está en tus notas`, falta: (t) => `Falta completar: <b>${esc(t)}</b>`,
    cumple: (t) => `Dice <b>${esc(t)}</b> y ninguna medición cumple su exigencia`, nocumple: (t) => `Dice <b>${esc(t)}</b> y ninguna medición incumple su exigencia`
  };
  function pintarRevision() {
    const l = puntos(), viejo = inf.fuente !== datosParaIA(inf, inf.unidad);
    $('#r-aviso').className = l.length || viejo ? 'aviso-fijo' : 'nota';
    $('#r-aviso').innerHTML = (viejo ? '<b>Los datos cambiaron después de redactar</b><p>Vuelve a la pantalla anterior y redacta otra vez, o corrige el texto a mano.</p>' : '')
      + (l.length ? `<b>${l.length === 1 ? 'Revisa este punto' : `Revisa estos ${l.length} puntos`}</b>` + l.map((x) => `<button type="button" class="punto" data-t="${esc(x.texto)}">${DICE[x.clase](x.texto)}</button>`).join('') : viejo ? '' : 'Todas las cifras y normas del texto están en tus medidas o en tus notas. Lee el informe completo antes de firmarlo.');
  }
  $('#r-aviso').onclick = (e) => {
    const b = e.target.closest('.punto');
    if (!b) return;
    for (const t of cajas()) { const i = t.value.indexOf(b.dataset.t); if (i >= 0) { t.focus(); t.setSelectionRange(i, i + b.dataset.t.length); t.scrollIntoView({ block: 'center' }); return; } }
  };
  cajas().forEach((t) => t.addEventListener('input', () => {
    if (t.dataset.sec === 'titulo') inf.titulo = t.value.replace(/\n/g, ' '); else inf.textos = { ...inf.textos, [t.dataset.sec]: t.value };
    crecer(t); pintarRevision(); luego();
  }));
  $('#form-cambio').onsubmit = (e) => { e.preventDefault(); const c = $('#r-cambio').value.trim(); if (!c) { $('#r-cambio').focus(); return; } document.activeElement?.blur(); pedirIA(c); };

  /* ---------- Archivos ---------- */
  async function jpeg(foto) {
    const b = await createImageBitmap(await (await fetch(motor.urlFoto(foto))).blob()), e = Math.min(1, 1100 / Math.max(b.width, b.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * e), height: Math.round(b.height * e) });
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    return { w: c.width, h: c.height, bytes: new Uint8Array(await (await new Promise((si) => c.toBlob(si, 'image/jpeg', 0.8))).arrayBuffer()) };
  }
  const TINTA = '<style>path{fill:none}.cq-forma{stroke:#111;stroke-width:1.6}.cq-llena{fill:#E6F4F7}.cq-ext{stroke:#8A9499;stroke-width:.8}.cq-cota{stroke:#0E7490;stroke-width:1}.cq-aux,.cq-guia{stroke:#6B7479;stroke-width:.9}.cq-guia{stroke-dasharray:4 4}.cq-remate{stroke-width:2}.cq-punto{fill:#111}text{font:700 13.5px Arial,Roboto,sans-serif;text-anchor:middle;fill:#0E7490;paint-order:stroke;stroke:#fff;stroke-width:8px;stroke-linejoin:round}.cq-area{fill:#111;font-size:16px;stroke-width:0}.cq-numaux{fill:#6B7479;font-size:12px}</style>';
  async function png(svg, w, h) {
    const im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `).replace('>', '>' + TINTA));
    await im.decode();
    const c = Object.assign(document.createElement('canvas'), { width: w * 3, height: h * 3 }), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return { w, h, bytes: new Uint8Array(await (await new Promise((si) => c.toBlob(si, 'image/png'))).arrayBuffer()) };
  }
  async function crear(tipo, boton) {
    if (!inf.titulo.trim()) { brindis('Escribe el título'); return; }
    const rotulo = boton.textContent;
    boton.disabled = true; boton.textContent = 'Creando el archivo';
    try {
      await guardar();
      const b = [];
      let sinFoto = 0;
      for (const x of bloques(inf, inf.unidad)) {
        if (x[0] !== 'registro') { b.push(x); continue; }
        const m = x[1].m, W = 393, H = m.figura === 'altura' ? 340 : 290, svg = croquis(m, { ancho: W, alto: H, unidad: inf.unidad });
        const foto = m.foto ? await jpeg(m.foto).catch(() => { sinFoto++; return null; }) : null;
        b.push(['registro', tipo === 'pdf' ? { croquis: svg, foto } : { png: await png(svg, W, H), foto }, x[2]]);
      }
      const datos = (tipo === 'pdf' ? crearPDF : crearDOCX)(b, { titulo: inf.titulo, autor: inf.autor, pieDePagina: [inf.empresa, 'Medidas tomadas con Regla AR'].filter(Boolean).join(', ').replace('Medidas', inf.empresa ? 'medidas' : 'Medidas') });
      const nombre = `informe-${inf.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)}-${new Date(inf.fecha).toLocaleDateString('sv')}.${tipo}`;
      const donde = await motor.guardarArchivo(nombre, MIME[tipo], datos);
      if (!donde) { brindis('No se pudo guardar. Libera espacio en el celular'); return; }
      const faltan = puntos().filter((p) => p.clase === 'falta').length;
      const avisos = [faltan && (faltan === 1 ? 'Queda un espacio por completar.' : `Quedan ${faltan} espacios por completar.`), sinFoto && 'No se encontró alguna de las fotos y salió sin ella.'].filter(Boolean).join(' ');
      if (!motor.nativo) { brindis(`Guardado en ${donde}. ${avisos}`.trim()); return; }
      $('#a-texto').textContent = `Está en ${donde}: ${nombre}`;
      $('#a-aviso').textContent = avisos; $('#a-aviso').hidden = !avisos;
      vibrar('listo');
      abrir('h-archivo');
    } catch (e) { console.error(e); brindis('No se pudo crear el archivo'); } finally { boton.disabled = false; boton.textContent = rotulo; }
  }
  $('#r-pdf').onclick = (e) => crear('pdf', e.currentTarget);
  $('#r-docx').onclick = (e) => crear('docx', e.currentTarget);
  $('#a-compartir').onclick = () => motor.compartirArchivo();
  $('#a-abrir').onclick = () => motor.abrirArchivo();

  /* ---------- Lista del inicio ---------- */
  let todos = false;
  async function pintarLista(hayMediciones) {
    const l = await Informes.todas().catch(() => []);
    $('#sec-informes').hidden = !l.length && !hayMediciones;
    $('#n-informes').textContent = l.length || '';
    $('#informes').innerHTML = l.slice(0, todos ? undefined : 3).map((i) => `<button class="item hoja-i" data-informe="${i.id}"><svg><use href="#i-informe"/></svg><div class="que"><b>${esc(i.titulo || i.notas.trim().split('\n')[0] || 'Informe sin título')}</b><small>${TIPOS[i.tipo].n}, ${i.textos ? fecha(i.fecha) : 'sin redactar'}</small></div></button>`).join('')
      + (l.length > 3 && !todos ? `<button class="texto" id="ver-informes">Ver los ${l.length} informes</button>` : '');
  }
  $('#sec-informes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-informe]');
    if (b) abrirInforme(b.dataset.informe); else if (e.target.id === 'ver-informes') { todos = true; pintarLista(true); } else if (e.target.id === 'crear-informe') abrirInforme();
  });
  return { abrirInforme, pintarLista, pintarFila };
}
