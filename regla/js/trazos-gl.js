/* Dibujo de las medidas en WebGL para la versión web. Equivale a Lienzo.java. */
import { suma, por, unidad, cruz } from './geometria.js';

const VS = `attribute vec2 a_pos;attribute vec4 a_seg;attribute vec3 a_par;attribute vec4 a_col;uniform vec2 u_tam;
varying highp vec2 p;varying highp vec4 s;varying highp vec3 q;varying vec4 c;
void main(){p=a_pos;s=a_seg;q=a_par;c=a_col;gl_Position=vec4(a_pos/u_tam*2.0-1.0,0.0,1.0);}`;
const FS = `precision highp float;varying highp vec2 p;varying highp vec4 s;varying highp vec3 q;varying vec4 c;
void main(){vec2 a=p-s.xy,b=s.zw-s.xy;float l=length(b);float h=l>0.001?clamp(dot(a,b)/(l*l),0.0,1.0):0.0;
float d=length(a-b*h);float t=clamp(q.x-d+0.5,0.0,1.0);float o=clamp(q.x+q.z-d+0.5,0.0,1.0)*0.5;
if(q.y>0.0){float k=mod(h*l,q.y*2.0);float g=clamp(q.y-k+0.5,0.0,1.0);t*=g;o*=g;}
gl_FragColor=vec4(c.rgb*t,max(t,o))*c.a;}`;
const VT = `attribute vec2 a_pos;attribute vec2 a_uv;uniform vec2 u_tam;varying vec2 v;
void main(){v=a_uv;gl_Position=vec4(a_pos/u_tam*2.0-1.0,0.0,1.0);}`;
const FT = `precision mediump float;uniform sampler2D t;uniform vec4 u_col;uniform float u_lisa;varying vec2 v;
void main(){gl_FragColor=u_lisa>0.5?u_col:texture2D(t,v);}`;
export const AMBAR = [0.961, 0.62, 0.043, 1], CIAN = [0.133, 0.827, 0.933, 1], BLANCO = [1, 1, 1, 1];
const css = (c) => `rgb(${c.slice(0, 3).map((x) => Math.round(x * 255))})`;

function triangulos(p) {
  const v = p.map((_, i) => i), r = [], x = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const giro = p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0 ? -1 : 1;
  for (let i = 0, tope = p.length ** 2; v.length > 3 && tope-- > 0; i++) {
    const n = v.length, a = v[i % n], b = v[(i + 1) % n], c = v[(i + 2) % n];
    if (x(p[a], p[b], p[c]) * giro <= 0) continue;
    if (v.some((k) => k !== a && k !== b && k !== c && x(p[a], p[b], p[k]) * giro >= 0 && x(p[b], p[c], p[k]) * giro >= 0 && x(p[c], p[a], p[k]) * giro >= 0)) continue;
    r.push(a, b, c); v.splice((i + 1) % n, 1);
  }
  return v.length === 3 ? r.concat(v) : r;
}

export function crearTrazos(gl) {
  const prog = (vs, fs, at) => {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    at.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    return p;
  };
  const P = prog(VS, FS, ['a_pos', 'a_seg', 'a_par', 'a_col']), T = prog(VT, FT, ['a_pos', 'a_uv']);
  const uP = gl.getUniformLocation(P, 'u_tam'), uT = gl.getUniformLocation(T, 'u_tam'), uCol = gl.getUniformLocation(T, 'u_col'), uLisa = gl.getUniformLocation(T, 'u_lisa');
  const buf = gl.createBuffer(), rotulos = new Map();
  let W, H, dp, vp, datos, puestos;

  const recorte = (p) => [0, 1, 2, 3].map((i) => vp[i] * p[0] + vp[4 + i] * p[1] + vp[8 + i] * p[2] + vp[12 + i]);
  const pixel = (c) => [(c[0] / c[3] * 0.5 + 0.5) * W, (c[1] / c[3] * 0.5 + 0.5) * H];
  const C = 0.03;
  const proyectar = (p) => { const c = recorte(p); return c[3] > C ? pixel(c) : null; };
  const mezcla = (a, b) => { const t = (a[3] - C) / (a[3] - b[3]) * 0.999; return a.map((x, i) => x + (b[i] - x) * t); };
  function tramo(a, b) {
    let x = recorte(a), y = recorte(b);
    if (x[3] <= C && y[3] <= C) return null;
    if (x[3] <= C) x = mezcla(y, x); else if (y[3] <= C) y = mezcla(x, y);
    return [...pixel(x), ...pixel(y)];
  }
  function capsula(x1, y1, x2, y2, radio, guion, c, halo = 1.5) {
    const r = radio * dp, h = halo * dp, m = r + h + 1.5, dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy);
    const ux = l > 0.001 ? dx / l * m : m, uy = l > 0.001 ? dy / l * m : 0, e = [[x1 - ux + uy, y1 - uy - ux], [x1 - ux - uy, y1 - uy + ux], [x2 + ux + uy, y2 + uy - ux], [x2 + ux - uy, y2 + uy + ux]];
    for (const i of [0, 1, 2, 2, 1, 3]) datos.push(...e[i], x1, y1, x2, y2, r, guion * dp, h, ...c);
  }
  function rotulo(texto, color, tam) {
    const k = texto + color + tam + dp;
    let r = rotulos.get(k);
    if (r) return r;
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), letra = `700 ${tam * dp}px "B612 Cota", monospace`;
    g.font = letra;
    cv.width = Math.ceil(g.measureText(texto).width + 14 * dp); cv.height = Math.ceil(tam * dp * 1.62);
    g.fillStyle = 'rgba(0,0,0,.9)'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, cv.width, cv.height, 4 * dp) : g.rect(0, 0, cv.width, cv.height); g.fill();
    g.font = letra; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = css(color); g.fillText(texto, cv.width / 2, cv.height / 2 + dp);
    if (rotulos.size >= 48) { const [v, o] = rotulos.entries().next().value; gl.deleteTexture(o.tex); rotulos.delete(v); }
    r = { tex: gl.createTexture(), an: cv.width, al: cv.height };
    gl.bindTexture(gl.TEXTURE_2D, r.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
    rotulos.set(k, r);
    return r;
  }
  function poner(r, x, y, c, s) {
    const mx = r.an / 2 * Math.abs(c) + r.al / 2 * Math.abs(s) + 4 * dp, my = r.an / 2 * Math.abs(s) + r.al / 2 * Math.abs(c) + 4 * dp;
    const p = { r, x: Math.max(mx, Math.min(W - mx, x)), y: Math.max(my, Math.min(H - my, y)), c, s, mx: mx - 6 * dp, my: my - 6 * dp };
    // si no entra sin tapar a otra cifra, no se dibuja: el valor sigue en el panel
    if (!puestos.some((q) => Math.abs(q.x - p.x) < q.mx + p.mx && Math.abs(q.y - p.y) < q.my + p.my)) puestos.push(p);
  }
  function malla(v, n, modo) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 16, i * 8); }
    gl.drawArrays(modo, 0, n);
  }
  const textura = (lisa) => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(T); gl.uniform2f(uT, W, H); gl.uniform1f(uLisa, lisa); };

  const api = {
    empezar(w, h, d, vista) { W = w; H = h; dp = d; vp = vista; datos = []; puestos = []; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); },
    linea(a, b, g, c, guion = 0) { const t = tramo(a, b); if (t) capsula(...t, g / 2, guion, c); },
    cota(a, b, c) {
      const t = tramo(a, b); if (!t) return;
      capsula(...t, 1.6, 0, c);
      const dx = t[2] - t[0], dy = t[3] - t[1], l = Math.hypot(dx, dy);
      if (l < 14 * dp) return;
      const nx = -dy / l * 8 * dp, ny = dx / l * 8 * dp;
      capsula(t[0] - nx, t[1] - ny, t[0] + nx, t[1] + ny, 1.3, 0, c); capsula(t[2] - nx, t[3] - ny, t[2] + nx, t[3] + ny, 1.3, 0, c);
    },
    vertice(p, r, c) { const q = proyectar(p); if (q) capsula(...q, ...q, r, 0, c, 2); },
    cruz(x, y, c) { const a = 7 * dp, b = 17 * dp; capsula(x - b, y, x - a, y, 1, 0, c); capsula(x + a, y, x + b, y, 1, 0, c); capsula(x, y - b, x, y - a, 1, 0, c); capsula(x, y + a, x, y + b, 1, 0, c); },
    anillo(o, n, radio, firme, c) {
      const u = unidad(Math.abs(n[1]) < 0.9 ? cruz([0, 1, 0], n) : cruz([0, 0, 1], n)), w = cruz(n, u);
      const ps = Array.from({ length: 45 }, (_, i) => { const t = 2 * Math.PI * i / 44; return suma(o, suma(por(u, radio * Math.cos(t)), por(w, radio * Math.sin(t)))); });
      for (const sombra of [true, false]) for (let i = 1; i < 45; i++) { // primero todo el borde oscuro, para que los tramos no se pisen
        const t = tramo(ps[i - 1], ps[i]), si = (i - 0.5) / 44 <= firme;
        if (t) capsula(...t, (si ? 1.8 : 1) + (sombra ? 1.2 : 0), 0, sombra ? [0, 0, 0, 1] : si ? c : BLANCO, 0);
      }
      api.vertice(o, 2.6, c);
    },
    relleno(vs, c) {
      const q = vs.map(proyectar);
      if (q.length < 3 || q.some((x) => !x)) return;
      const t = triangulos(q);
      textura(1);
      gl.uniform4f(uCol, c[0] * c[3], c[1] * c[3], c[2] * c[3], c[3]);
      malla(t.flatMap((i) => [...q[i], 0, 0]), t.length, gl.TRIANGLES);
    },
    rotuloTramo(a, b, texto, color) {
      const t = tramo(a, b); if (!t) return;
      const r = rotulo(texto, color, 15), dx = t[2] - t[0], dy = t[3] - t[1], l = Math.hypot(dx, dy);
      let x = (t[0] + t[2]) / 2, y = (t[1] + t[3]) / 2, c = 1, s = 0;
      if (l > r.an * 1.25) { c = dx / l; s = dy / l; if (c < -0.02 || (Math.abs(c) <= 0.02 && s < 0)) { c = -c; s = -s; } } else y += r.al * 0.5 + 12 * dp;
      poner(r, x, y, c, s);
    },
    rotuloCentro(p, texto, color) { const q = proyectar(p); if (q) poner(rotulo(texto, color, 17), ...q, 1, 0); },
    terminar() {
      if (datos.length) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(P); gl.uniform2f(uP, W, H);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(datos), gl.DYNAMIC_DRAW);
        [2, 4, 3, 4].reduce((o, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, o * 4); return o + n; }, 0);
        gl.drawArrays(gl.TRIANGLES, 0, datos.length / 13);
        for (const i of [2, 3]) gl.disableVertexAttribArray(i);
      }
      if (!puestos.length) return;
      textura(0);
      for (const { r, x, y, c, s } of puestos) {
        const a = r.an / 2, b = r.al / 2;
        gl.bindTexture(gl.TEXTURE_2D, r.tex);
        malla([[-a, -b, 0, 1], [a, -b, 1, 1], [-a, b, 0, 0], [a, b, 1, 0]].flatMap(([i, j, u, v]) => [x + i * c - j * s, y + i * s + j * c, u, v]), 4, gl.TRIANGLE_STRIP);
      }
    },
    /** Imagen de la cámara a pantalla completa. */
    camara(tex, girar) {
      textura(0); gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, tex);
      const [a, b] = girar ? [1, 0] : [0, 1];
      malla([0, 0, 0, a, W, 0, 1, a, 0, H, 0, b, W, H, 1, b], 4, gl.TRIANGLE_STRIP);
    }
  };
  return api;
}
