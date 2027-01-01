/* Motor de la versión web: WebXR en Chrome para Android. Repite el comportamiento de Motor.java. */
import { FIGURAS, apuntar, centro, dist, enderezar, junta, margenPunto, margenTramo, resolver, resta, textoArea, textoLongitud, textoPulgadas, unidad } from './geometria.js';
import { crearTrazos, AMBAR, CIAN, BLANCO } from './trazos-gl.js';

export class Estabilidad {
  capacidad = 14;
  constructor() { this.limpiar(); }
  limpiar() { this.q = []; this.fuera = 0; this.s = 1; this.media = null; }
  agregar(p, lejos) {
    if (this.media && dist(p, this.media) > Math.max(0.012, 0.012 * lejos)) { if (++this.fuera < 2) return; this.limpiar(); }
    this.fuera = 0;
    this.q.push(p);
    while (this.q.length > this.capacidad) this.q.shift();
    this.media = [0, 1, 2].map((k) => { const a = this.q.map((v) => v[k]).sort((x, y) => x - y), n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; });
    this.s = Math.sqrt(this.q.reduce((a, v) => a + dist(v, this.media) ** 2, 0) / this.q.length);
  }
  get lista() { return this.q.length >= 3; }
  get sigma() { return this.lista ? this.s : 1; }
  firmeza(lejos) { const tol = 0.002 + 0.0015 * lejos; return Math.min(1, this.q.length / this.capacidad * (this.sigma <= tol ? 1 : tol / this.sigma)); }
}

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };

export function motorXR(avisar, leer) {
  let gl, trazos, sesion, ref, toque, enlaceGL, rect, factor = 1, error = 0.01, un = 'auto', pulg = false;
  let figura = 'distancia', puntos = [], margenes = [], normal = [0, 1, 0], cerrada = false, lista = null, margenFinal = 0;
  let mira = null, lejos = 0, golpe = null, fotoPedida = false, fijarPedido = false, ultimo = 0, rayoVista = null;
  const pulso = new Estabilidad();

  const vaciar = () => { puntos.forEach((p) => p.ancla?.delete?.()); puntos = []; margenes = []; normal = [0, 1, 0]; cerrada = false; lista = null; fotoPedida = false; pulso.limpiar(); };
  const P = () => puntos.map((x) => x.p);
  const apuntado = () => (mira ? (pulso.lista && !mira.cierra ? pulso.media : mira.p) : null);
  const aviso = (codigo) => avisar('aviso', { codigo });
  const firmeza = () => (mira.cierra ? 1 : pulso.firmeza(lejos));
  const eAhora = () => mira.cierra ? margenes[0] : margenPunto(pulso.lista ? pulso.sigma : 0.01 + 0.005 * lejos, lejos, mira.tipo);
  const margen = (f, extra) => {
    const e = extra ? [...margenes, extra] : margenes, en = (i) => e[Math.min(i, e.length - 1)];
    return e.length < 2 ? 0 : Math.sqrt(f.lados.reduce((a, l, i) => a + margenTramo(en(i), en(i + 1), l, error) ** 2, 0)) * factor;
  };
  const medida = () => {
    const f = lista, k = (x) => x * factor;
    return { figura, total: k(f.total), crudo: f.total, factor, area: f.area * factor ** 2, margen: margenFinal, desnivel: k(f.desnivel), horizontal: k(f.horizontal), desvio: k(f.desvio), cerrada: f.cerrada,
      lados: f.lados.map(k), angulos: f.angulos, diagonales: f.diagonales.map(k), verts: f.verts.map((v) => resta(v, f.verts[0]).map(k)) };
  };
  const completar = () => { lista = resolver(figura, P(), normal, cerrada); margenFinal = margen(lista); avisar('completa', medida()); };

  async function fijarAhora() {
    if (lista) return;
    if (!mira) return aviso('sin_superficie');
    if (mira.cierra) { cerrada = true; return completar(); }
    const p = apuntado(), pts = P(), e = eAhora(), m = mira, g = golpe;
    if (pts.length && dist(pts.at(-1), p) < 0.015) return aviso('repetido');
    if (pts.length === 2 && FIGURAS[figura].max === 3 && resolver(figura, [...pts, p], normal).area < 2e-4) return aviso('aplastada');
    if (!pts.length) normal = enderezar(m.n);
    const nuevo = { p, ancla: null, corre: [0, 0, 0] };
    puntos.push(nuevo); margenes.push(e);
    pulso.limpiar();
    avisar('fijado', { k: puntos.length });
    if (g && ['plano', 'profundidad', 'punto'].includes(m.tipo)) g.createAnchor?.().then((a) => { nuevo.ancla = a; nuevo.corre = null; }, () => {});
    if (puntos.length >= FIGURAS[figura].max) completar();
  }

  function dibujar(W, H, dp, vp, paraFoto) {
    trazos.empezar(W, H, dp, vp);
    const pts = P(), fijos = pts.length, cursor = lista ? null : apuntado(), cierra = cursor && mira.cierra;
    if (cursor && !cierra) pts.push(cursor);
    const f = resolver(figura, pts, normal, cerrada || cierra), v = f.verts, n = v.length, color = (c, a) => [c[0], c[1], c[2], a];
    if (f.cerrada) trazos.relleno(v, lista ? color(CIAN, 0.2) : color(AMBAR, 0.18));
    if (figura === 'altura' && n && !lista) trazos.linea(v.at(-1), [v[0][0], v[0][1] + (cursor && cursor[1] < v[0][1] - 0.05 ? -4 : 4), v[0][2]], 1.6, color(BLANCO, 0.7), 6);
    f.lados.forEach((_, i) => trazos.cota(v[i], v[(i + 1) % n], !lista && cursor && (f.cerrada && fijos < 3 ? i > 0 : i === f.lados.length - 1) ? AMBAR : CIAN));
    if (['nivel', 'altura'].includes(figura) && pts.length === 2 && dist(pts[1], v[1]) > 0.01) trazos.linea(pts[1], v[1], 1.6, color(BLANCO, 0.7), 6);
    if (figura === 'poligono' && !f.cerrada && pts.length >= 3) trazos.linea(pts.at(-1), pts[0], 1.6, color(BLANCO, 0.7), 6);
    v.forEach((p, i) => { if (lista || i < fijos) trazos.vertice(p, 4, BLANCO); });
    if (!paraFoto && !lista) {
      if (mira) trazos.anillo(cursor, mira.n, 0.05 * Math.max(0.25, lejos), firmeza(), mira.cierra ? CIAN : AMBAR);
      else if (rect) trazos.cruz((rect.x + rect.width / 2) / innerWidth * W, H - (rect.y + rect.height / 2) / innerHeight * H, color(BLANCO, 0.9));
    }
    const par = f.cerrada && n === 4 && figura !== 'poligono';
    const vivo = (i) => !lista && i >= Math.max(0, fijos - 1);
    const rotular = (si) => f.lados.forEach((l, i) => { if (vivo(i) === si && !(par && i >= 2)) trazos.rotuloTramo(v[i], v[(i + 1) % n], junta(textoLongitud((lista ? lista.lados[i] ?? l : l) * factor, un)) + (pulg && f.lados.length === v.length - 1 ? '   ' + textoPulgadas((lista ? lista.lados[i] ?? l : l) * factor) : ''), si ? AMBAR : CIAN); });
    rotular(true); // el tramo que se está midiendo tiene prioridad
    if (f.cerrada) trazos.rotuloCentro(centro(v), junta(textoArea((lista ? lista.area : f.area) * factor ** 2, un)), BLANCO);
    rotular(false);
    trazos.terminar();
  }

  function sacarFoto(vista, vp) {
    let tex = null, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    try { if (vista.camera && enlaceGL) { tex = enlaceGL.getCameraImage(vista.camera); W = vista.camera.width; H = vista.camera.height; } } catch { tex = null; }
    if (!tex) { const q = sesion.renderState.baseLayer.getViewport(vista); W = q.width; H = q.height; }
    const t = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0.05, 0.07, 0.08, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 0);
    const dp = W / innerWidth;
    trazos.empezar(W, H, dp, vp);
    if (tex) trazos.camara(tex, leer().girarFoto);
    dibujar(W, H, dp, vp, true);
    const px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.deleteFramebuffer(fb); gl.deleteTexture(t);

    const pie = Math.round(66 * dp), cv = document.createElement('canvas'), g = cv.getContext('2d'), img = new ImageData(W, H), fila = W * 4;
    cv.width = W; cv.height = H + pie;
    for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * fila, (H - y) * fila), y * fila);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H + pie);
    g.putImageData(img, 0, 0);
    g.fillStyle = '#F59E0B'; g.fillRect(0, H, W, 2 * dp);
    const { principal, detalle } = window.Regla.pieDeFoto();
    const texto = (s, tam, letra, c, y) => { g.fillStyle = c; g.font = letra.replace('#', tam * dp); const a = g.measureText(s).width, m = W - 32 * dp; if (a > m) g.font = letra.replace('#', tam * dp * m / a); g.fillText(s, 16 * dp, H + y * dp); };
    texto(principal, 19, '700 #px "B612 Cota", monospace', '#fff', 30);
    texto(detalle, 12, '400 #px B612, sans-serif', '#AEB7BC', 51);
    cv.toBlob((b) => avisar('foto', b ? { archivo: b, galeria: false } : { error: true }), 'image/jpeg', 0.92);
  }

  function cuadro(t, f) {
    if (!sesion) return;
    sesion.requestAnimationFrame(cuadro);
    const capa = sesion.renderState.baseLayer, pose = f.getViewerPose(ref);
    gl.bindFramebuffer(gl.FRAMEBUFFER, capa.framebuffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const sigue = !!pose && !pose.emulatedPosition;
    mira = golpe = null;
    if (pose) {
      const v = pose.views[0], q = capa.getViewport(v), vp = mul(v.projectionMatrix, v.transform.inverse.matrix), M = v.transform.matrix, K = v.projectionMatrix;
      const X = rect ? (rect.x + rect.width / 2) / innerWidth * 2 - 1 : 0, Y = rect ? 1 - (rect.y + rect.height / 2) / innerHeight * 2 : 0;
      const d = unidad([(X + K[8]) / K[0], (Y + K[9]) / K[5], -1]);
      if (!rayoVista || dist(d, rayoVista) > 0.002) { rayoVista = d; apuntarToque(d); }
      for (const p of puntos) if (p.ancla) { const a = f.getPose(p.ancla.anchorSpace, ref); if (a) { const o = a.transform.position, w = [o.x, o.y, o.z]; p.corre ??= resta(p.p, w); p.p = w.map((x, i) => x + p.corre[i]); } }
      if (sigue) {
        const rayo = { o: [M[12], M[13], M[14]], d: unidad([0, 1, 2].map((i) => M[i] * d[0] + M[4 + i] * d[1] + M[8 + i] * d[2])) };
        let sup = null;
        const h = toque && !lista ? f.getHitTestResults(toque)[0] : null, hp = h?.getPose(ref);
        if (hp) { const m = hp.transform.matrix, p = [m[12], m[13], m[14]], lj = dist(p, rayo.o); if (lj > 0.1 && lj < 15) { sup = { p, n: [m[4], m[5], m[6]], tipo: 'plano' }; golpe = h; } }
        mira = apuntar(figura, P(), normal, rayo, sup);
        if (mira) { lejos = dist(rayo.o, mira.p); if (!mira.cierra) pulso.agregar(mira.p, lejos); } else pulso.limpiar();
      } else pulso.limpiar();
      if (fijarPedido) { fijarPedido = false; fijarAhora(); }
      gl.viewport(q.x, q.y, q.width, q.height);
      dibujar(q.width, q.height, q.width / innerWidth, vp, false);
      if (fotoPedida) { fotoPedida = false; try { sacarFoto(v, vp); } catch (e) { console.error(e); avisar('foto', { error: true }); } gl.bindFramebuffer(gl.FRAMEBUFFER, capa.framebuffer); }
    }
    if (t - ultimo > 80) { ultimo = t; estado(sigue); }
  }

  function estado(sigue) {
    const j = { rastreo: sigue ? 'ok' : 'iniciando', k: puntos.length, completa: !!lista, apunta: !!mira };
    if (mira) {
      Object.assign(j, { lejos: lejos * factor, firme: firmeza(), cierra: !!mira.cierra, tipo: mira.tipo });
      if (!lista && puntos.length) {
        const f = resolver(figura, mira.cierra ? P() : [...P(), apuntado()], normal, mira.cierra), e = eAhora(), tramo = f.lados[Math.min(puntos.length, f.lados.length) - 1] || 0;
        Object.assign(j, { total: f.total * factor, area: f.area * factor ** 2, tramo: tramo * factor, desnivel: f.desnivel * factor, horizontal: f.horizontal * factor,
          margen: figura === 'ruta' ? margen(f, e) : margenTramo(margenes.at(-1), e, tramo, error) * factor });
      }
    }
    avisar('estado', j);
  }

  async function apuntarToque(d) {
    if (!sesion) return;
    const s = sesion, v = await s.requestReferenceSpace('viewer');
    const o = { space: v };
    if (window.XRRay) o.offsetRay = new XRRay({ x: 0, y: 0, z: 0, w: 1 }, { x: d[0], y: d[1], z: d[2], w: 0 });
    const n = await s.requestHitTestSource(o).catch(() => null);
    if (s !== sesion || !n) return;
    toque?.cancel(); toque = n;
  }

  return {
    nativo: false,
    async soporta() {
      const apk = /Android/.test(navigator.userAgent) ? ' O instala el <a href="https://github.com/juancnr25/calc-natural/releases">APK de Regla AR</a>, que mide mejor.' : ' Desde un celular Android compatible sí podrás medir; aquí puedes revisar lo guardado.';
      if (!window.isSecureContext) return { ok: false, titulo: 'Hace falta una dirección https', texto: 'El navegador solo abre la cámara en páginas seguras.' };
      const ok = await navigator.xr?.isSessionSupported('immersive-ar').catch(() => false);
      return ok ? { ok } : { ok, titulo: 'Este navegador no puede medir', texto: 'La medición necesita Chrome en Android con Servicios de Google Play para RA.' + apk };
    },
    async iniciar(f) {
      figura = f; vaciar(); rayoVista = null;
      try {
        const s = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], optionalFeatures: ['anchors', 'camera-access', 'local-floor'], domOverlay: { root: document.body } });
        if (!gl) {
          gl = document.createElement('canvas').getContext('webgl', { xrCompatible: true, alpha: true, antialias: false });
          trazos = crearTrazos(gl);
        }
        await gl.makeXRCompatible();
        s.updateRenderState({ baseLayer: new XRWebGLLayer(s, gl), depthNear: 0.05, depthFar: 60 });
        try { enlaceGL = new XRWebGLBinding(s, gl); } catch { enlaceGL = null; }
        ref = await s.requestReferenceSpace('local');
        sesion = s;
        s.addEventListener('end', () => { if (sesion !== s) return; sesion = toque = null; avisar('fin', {}); });
        avisar('abierta', { linterna: false });
        s.requestAnimationFrame(cuadro);
      } catch (e) { console.error(e); avisar('falla', { codigo: e.name === 'NotAllowedError' ? 'permiso' : 'camara' }); }
    },
    parar() { const s = sesion; sesion = toque = null; vaciar(); s?.end().catch(() => {}); },
    visor(r) { rect = r; },
    ajustes(a, c) { un = a.unidad; pulg = a.pulgadas && un !== 'pie'; factor = c.factor; error = c.error; pulso.capacidad = a.muestras; },
    ayudas() {}, // el navegador no entrega la imagen de la cámara: sin lupa ni imán
    plano() {}, // sin mapa de profundidad no hay con qué comparar
    figura(f) { vaciar(); figura = f; },
    fijar() { fijarPedido = true; },
    deshacer() { lista = null; if (cerrada) { cerrada = false; return; } puntos.pop()?.ancla?.delete?.(); margenes.pop(); },
    terminar() { if (lista || puntos.length < FIGURAS[figura].min) return; if (figura === 'poligono') cerrada = true; else if (figura !== 'ruta') return; completar(); },
    nueva: vaciar,
    foto() { fotoPedida = true; },
    linterna() {},
    vibrar(t) { navigator.vibrate?.({ tecla: 6, toque: 14, fijar: 22, listo: [18, 60, 18] }[t] ?? 10); },
    urls: new WeakMap(),
    urlFoto(b) { if (!(b instanceof Blob)) return ''; if (!this.urls.has(b)) this.urls.set(b, URL.createObjectURL(b)); return this.urls.get(b); },
    borrarFoto(b) { const u = this.urls.get(b); if (u) { URL.revokeObjectURL(u); this.urls.delete(b); } },
    async compartir(b, texto) {
      const a = b instanceof Blob ? [new File([b], 'regla-ar.jpg', { type: 'image/jpeg' })] : [];
      try { await navigator.share(a.length && navigator.canShare?.({ files: a }) ? { files: a, text: texto } : { text: texto }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    },
    async guardarArchivo(nombre, mime, datos) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([datos], { type: mime })); a.download = nombre; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return 'Descargas';
    }
  };
}
