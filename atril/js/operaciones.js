/* Un mismo juego de operaciones para editar objetos de un PDF o de un PowerPoint. */
import { leerModelo, escribirModelo, formatear } from './pptx/edicion.js';
import { tipoPh } from './pptx/paquete.js';
import { todos } from './pptx/xml.js';
import { rgbHex } from './pptx/colores.js';
import { inicioVertical } from './pptx/texto.js';
import { altoTexto, familiaPdf, INTER, normalizarImagen } from './pdfdoc.js';
import { id } from './util.js';
const hx = c => '#' + rgbHex(c).toLowerCase(); const de = f => (f && f.t === 'solido' ? hx(f.c) : f === null ? null : undefined);

export class OpsPptx {
  constructor(doc) { this.doc = doc; this.k = 1; }
  lista(i) { return this.doc.elementos(i).map(n => ({ ref: n.el, n, x: n.x, y: n.y, w: n.w, h: n.h, rot: n.rot || 0, tipo: n.tipo === 'forma' && !n.f && !n.ln && n.tx ? 'texto' : n.tipo, linea: n.tipo === 'conector' || n.prst === 'line', nombre: { forma: 'Forma', imagen: n.video ? 'Video' : 'Imagen', tabla: 'Tabla', grafico: 'Gráfico', grupo: n.esquema ? 'Diagrama' : 'Grupo', conector: 'Línea', texto: 'Texto', otro: 'Objeto' }[n.tipo === 'forma' && !n.f && !n.ln && n.tx ? 'texto' : n.tipo], fijo: n.tipo === 'grafico' })); }
  uno(i, ref) { return this.lista(i).find(o => o.ref === ref) || null; }
  async pintar(ctx, i, T, omitir, sinTexto) { return this.doc.pintar(ctx, i, { ...T, omitir: omitir ? new Set([omitir]) : undefined, sinTexto }); }
  async pintarUno(ctx, i, o, T) { await this.doc.preparar(i); ctx.save(); ctx.setTransform(T.s, 0, 0, T.s, T.ox, T.oy); this.doc.dibujarNodo(ctx, { ...o.n, rot: 0 }, { s: T.s }, false, false); ctx.restore(); }
  mover(i, ref, m) { const u = this.uno(i, ref); this.doc.enLamina(i, () => { this.doc.ponerMarco(ref, m); }); if (u.n.tx && (Math.abs(m.w - u.w) > 1 || Math.abs(m.h - u.h) > 1)) { const n = this.uno(i, ref); if (n && this.doc.zona(n.n).B.auto) { this.doc.ajustarTexto(n.n); this.doc.limpiar(this.doc.laminas[i].path); } } return ref; }
  borrar(i, ref) { this.doc.enLamina(i, () => this.doc.borrarElemento(ref)); } duplicar(i, ref) { return this.doc.enLamina(i, () => this.doc.duplicarElemento(ref)); } ordenar(i, ref, d) { this.doc.enLamina(i, () => this.doc.ordenar(ref, d)); }
  textos(i, o) { if (o.n.tx) return [o.n]; if (o.n.hijos) { const l = []; const r = n => { if (n.tx) l.push(n); (n.hijos || []).forEach(r); }; o.n.hijos.forEach(r); return l; } return []; }
  estilo(i, o) { const n = o.n; const e = { relleno: de(n.f), linea: n.ln ? de(n.ln.f) : null, grosor: n.ln ? n.ln.w : 0 }; const t = this.textos(i, o)[0]; const m = t && this.doc.maqueta(t).m; const R = m && (m.lineas.flatMap(l => l.zs)[0]?.R); const p0 = m?.lineas[0]; if (t) { const E = this.doc.zona(t).nivel(0); const Q = R || p0?.R0 || { sz: 24, ...E.r }; Object.assign(e, { texto: true, sz: Q.sz * 72 / 96, b: !!Q.b, i: !!Q.i, u: !!Q.u, color: de(Q.f) || '#000000', al: p0?.al || 'l', vin: !!m.lineas.find(l => l.vin) }); } if (n.tbl) { const l0 = n.tabla.celdas[0]?.m?.lineas[0]; const Q = l0?.zs[0]?.R || l0?.R0; Object.assign(e, { texto: true, tabla: true, sz: (Q?.sz || 24) * .75, b: !!Q?.b, i: !!Q?.i, u: !!Q?.u, color: de(Q?.f) || '#000000', al: 'l' }); } return e; }
  ponerEstilo(i, o, f, rango, tx) {
    const D = this.doc; D.enLamina(i, () => { if (f.relleno !== undefined) D.ponerRelleno(o.ref, f.relleno); if (f.linea !== undefined || f.grosor !== undefined) D.ponerLinea(o.ref, f.linea, f.grosor ?? (f.linea && !o.n.ln ? 2.5 : undefined)); const T = ['sz', 'escala', 'b', 'i', 'u', 'color', 'fam', 'al', 'vin'].some(k => f[k] !== undefined); if (T) { const g = { ...f }; if (g.sz) g.sz = g.sz * 96 / 72; const l = tx ? [tx] : o.n.tbl ? o.n.tabla.celdas.map(c => c.tx).filter(Boolean) : this.textos(i, o).map(n => n.tx); for (const t of l) { const n = this.textos(i, o).find(z => z.tx === t); const R = n && this.doc.maqueta(n).m.lineas.flatMap(z => z.zs)[0]?.R; formatear(t, g, rango, R?.sz || (n ? { sz: 24, ...this.doc.zona(n).nivel(0).r }.sz : 24)); } } }); if (!tx) for (const n of this.textos(i, this.uno(i, o.ref) || o)) if (n.geo) { D.ajustarTexto(n); } D.limpiar(D.laminas[i].path);
  }
  insertarTexto(i, m, o) { return this.doc.enLamina(i, () => this.doc.insertarTexto(i, m, o.txt || '', { sz: 32, color: o.c })); }
  insertarForma(i, f, m, o) { const P = { rect: 'rect', redondo: 'roundRect', elipse: 'ellipse', triangulo: 'triangle', nube: 'wedgeRoundRectCallout', estrella: 'star5', linea: 'line', flecha: 'flecha' }; return this.doc.enLamina(i, () => this.doc.insertarForma(i, P[f], m, { relleno: f === 'linea' || f === 'flecha' ? undefined : o.rel, linea: o.lin, w: o.g })); }
  async insertarImagen(i, blob) { const z = await normalizarImagen(blob); const { w, h } = this.doc.tam(i), k = Math.min(w * .5 / z.w, h * .6 / z.h, 1); const a = z.w * k, b = z.h * k; return this.doc.insertarImagen(i, z.bytes, z.ext === 'jpg' ? 'jpg' : 'png', { x: (w - a) / 2, y: (h - b) / 2, w: a, h: b }); }
  async cambiarImagen(i, ref, blob) { const z = await normalizarImagen(blob); this.doc.cambiarImagen(i, ref, z.bytes, z.ext, z.w, z.h); }
  insertarTinta(i, ts) { this.doc.enLamina(i, () => this.doc.insertarTrazos(i, ts)); }
  /* texto bajo el dedo: forma, hijo de un grupo o celda de tabla */
  textoEn(i, o, u, v) { const n = o.n; if (n.tbl) { const c = n.tabla.celdas.find(q => u >= n.x + q.x && u <= n.x + q.x + q.w && v >= n.y + q.y && v <= n.y + q.y + q.h) || n.tabla.celdas[0]; if (!c?.tx) return null; return { tx: c.tx, x: n.x + c.x + c.B.l, y: n.y + c.y + c.B.t, w: c.w - c.B.l - c.B.r, h: c.h - c.B.t - c.B.b, rot: 0, m: c.m, B: c.B, nivel: c.nivel }; } let t = n.tx ? n : null; if (!t && n.hijos) { const l = this.textos(i, o); t = l.filter(q => u >= q.x && u <= q.x + q.w && v >= q.y && v <= q.y + q.h).pop() || null; if (n.esquema) return null; } if (!t) return null; const { m, z } = this.doc.maqueta(t); return { tx: t.tx, x: z.x, y: z.y, w: z.w, h: z.h, rot: t.rot || 0, cx: t.x + t.w / 2, cy: t.y + t.h / 2, m, B: z.B, nivel: z.nivel, n: t }; }
  escribirTexto(i, tx, modelo) { const D = this.doc; D.enLamina(i, () => escribirModelo(tx, modelo)); const b = n => (n.tx === tx ? n : (n.hijos || []).map(b).find(Boolean)); const n = D.elementos(i).map(b).find(Boolean); if (n && n.geo) { D.ajustarTexto(n); D.limpiar(D.laminas[i].path); } }
  vacios(i) { return this.lista(i).filter(o => o.n.ph && o.n.tx && !o.n.f && !todos(o.n.tx, 't').some(t => t.textContent.trim())).map(o => ({ ...o, pista: tipoPh(o.n.ph.t) === 'title' ? 'Doble toque para escribir el título' : 'Doble toque para escribir' })); }
  paleta(i) { const t = this.doc.contexto(this.doc.laminas[i].path).tema.colores; return ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(k => t[k] && hx(t[k])).filter(Boolean); }
}

export class OpsPdf {
  constructor(doc) { this.doc = doc; }
  lista(i) { return this.doc.pags[i].objs.map(o => ({ ref: o.id, o, x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot || 0, tipo: o.t, linea: o.f === 'linea' || o.f === 'flecha', nombre: { texto: 'Texto', forma: 'Forma', imagen: 'Imagen', tinta: 'Dibujo' }[o.t] })); }
  uno(i, ref) { return this.lista(i).find(o => o.ref === ref) || null; } obj(i, ref) { return this.doc.pags[i].objs.find(o => o.id === ref); }
  pintar(ctx, i, T, omitir) { return this.doc.pintar(ctx, i, { ...T, omitir: omitir && this.obj(i, omitir) }); }
  async pintarUno(ctx, i, o, T) { if (o.o.t === 'imagen') await this.doc.bmp(o.o.m); ctx.save(); ctx.setTransform(T.s, 0, 0, T.s, T.ox, T.oy); this.doc.pintarObj(ctx, { ...o.o, rot: 0 }); ctx.restore(); }
  mover(i, ref, m) { this.doc.editar(() => { const o = this.obj(i, ref); if (o.t === 'texto' && !m.soloMover) { const w0 = o.w; Object.assign(o, m); if (Math.abs(w0 - m.w) > .5) o.h = altoTexto(o); } else Object.assign(o, m); delete o.soloMover; }); return ref; }
  borrar(i, ref) { this.doc.editar(() => { const l = this.doc.pags[i].objs; l.splice(l.findIndex(o => o.id === ref), 1); }); }
  duplicar(i, ref) { const n = id(); this.doc.editar(() => { const o = JSON.parse(JSON.stringify(this.obj(i, ref))); o.id = n; o.x += 16; o.y += 16; this.doc.pags[i].objs.push(o); }); return n; }
  ordenar(i, ref, d) { this.doc.editar(() => { const l = this.doc.pags[i].objs, k = l.findIndex(o => o.id === ref), [o] = l.splice(k, 1); l.splice(d === 'frente' ? l.length : d === 'fondo' ? 0 : Math.max(0, Math.min(l.length, k + d)), 0, o); }); }
  estilo(i, { o }) { return o.t === 'texto' ? { texto: true, sz: o.sz, b: !!o.b, i: !!o.i, u: !!o.u, color: o.c, al: o.al || 'l', relleno: o.fondo || null, sinLinea: true, fam: o.fam } : o.t === 'forma' ? { relleno: o.rel || null, linea: o.lin || null, grosor: o.g || 0 } : {}; }
  ponerEstilo(i, { ref }, f) { this.doc.editar(() => { const o = this.obj(i, ref); if (o.t === 'texto') { if (f.escala) o.sz = +(o.sz * f.escala).toFixed(1); if (f.sz) o.sz = f.sz; for (const k of ['b', 'i', 'u', 'al', 'fam']) if (f[k] !== undefined) o[k] = f[k]; if (f.color) o.c = f.color; if (f.relleno !== undefined) o.fondo = f.relleno; o.h = altoTexto(o); } else { if (f.relleno !== undefined) o.rel = f.relleno; if (f.linea !== undefined) { o.lin = f.linea; if (f.linea && !o.g) o.g = 2; } if (f.grosor !== undefined) o.g = f.grosor; } }); }
  poner(i, o) { o.id = id(); this.doc.editar(() => this.doc.pags[i].objs.push(o)); return o.id; }
  insertarTexto(i, m, o) { const q = { t: 'texto', ...m, txt: o.txt || '', sz: Math.max(12, Math.round(this.doc.tam(i).h * .04)), c: o.c || '#111111', fam: 'sans', al: 'l' }; q.h = altoTexto(q); return this.poner(i, q); }
  insertarForma(i, f, m, o) { const l = f === 'linea' || f === 'flecha'; return this.poner(i, { t: 'forma', f, ...m, rel: l ? null : o.rel, lin: o.lin, g: o.g }); }
  async insertarImagen(i, blob) { const z = await normalizarImagen(blob); const { w, h } = this.doc.tam(i), k = Math.min(w * .5 / z.w, h * .6 / z.h); return this.poner(i, { t: 'imagen', m: this.doc.guardarMedio(z.bytes, z.t), x: (w - z.w * k) / 2, y: (h - z.h * k) / 2, w: z.w * k, h: z.h * k }); }
  async cambiarImagen(i, ref, blob) { const z = await normalizarImagen(blob); const m = this.doc.guardarMedio(z.bytes, z.t); this.doc.editar(() => { const o = this.obj(i, ref), k = Math.min(o.w / z.w, o.h / z.h); Object.assign(o, { m, x: o.x + (o.w - z.w * k) / 2, y: o.y + (o.h - z.h * k) / 2, w: z.w * k, h: z.h * k }); }); }
  insertarTinta(i, ts) { for (const s of ts) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let j = 0; j < s.p.length; j += 3) { a = Math.min(a, s.p[j]); c = Math.max(c, s.p[j]); b = Math.min(b, s.p[j + 1]); d = Math.max(d, s.p[j + 1]); } const g = s.g / 2; const m = { x: a - g, y: b - g, w: c - a + s.g, h: d - b + s.g }; this.poner(i, { t: 'tinta', ...m, bx: m.x, by: m.y, bw: m.w, bh: m.h, ps: [s] }); } }
  textoEn(i, { o }) { return o.t === 'texto' ? { pdf: o, x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot || 0, cx: o.x + o.w / 2, cy: o.y + o.h / 2 } : null; }
  vacios() { return []; }
  paleta() { return []; }
}
export { leerModelo, familiaPdf, INTER, inicioVertical };
