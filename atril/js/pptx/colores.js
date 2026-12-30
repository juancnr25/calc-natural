/* Colores de tema, modificadores, rellenos y líneas de DrawingML. */
import { hijo, hijos, at, num, nom, rid, ruta, EMU } from './xml.js';

const PRST = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', cyan: '00FFFF', aqua: '00FFFF', magenta: 'FF00FF', fuchsia: 'FF00FF', gray: '808080', grey: '808080', silver: 'C0C0C0', maroon: '800000', olive: '808000', lime: '00FF00', teal: '008080', navy: '000080', purple: '800080', orange: 'FFA500', gold: 'FFD700', pink: 'FFC0CB', brown: 'A52A2A', ltGray: 'D3D3D3', dkGray: 'A9A9A9', lightGray: 'D3D3D3', darkGray: 'A9A9A9', dkRed: '8B0000', dkBlue: '00008B', dkGreen: '006400', ltBlue: 'ADD8E6', ltGreen: '90EE90', orangeRed: 'FF4500', tomato: 'FF6347', whiteSmoke: 'F5F5F5', crimson: 'DC143C', indigo: '4B0082', violet: 'EE82EE', beige: 'F5F5DC', ivory: 'FFFFF0', khaki: 'F0E68C', coral: 'FF7F50', salmon: 'FA8072', turquoise: '40E0D0', steelBlue: '4682B4', skyBlue: '87CEEB', royalBlue: '4169E1', slateGray: '708090', forestGreen: '228B22', seaGreen: '2E8B57' };
export const hexRgb = h => ({ r: parseInt(h.slice(0, 2), 16) || 0, g: parseInt(h.slice(2, 4), 16) || 0, b: parseInt(h.slice(4, 6), 16) || 0, a: 1 });
export const rgbHex = c => [c.r, c.g, c.b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const css = c => (c ? `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${+c.a.toFixed(3)})` : 'transparent');
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const gam = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
function aHsl({ r, g, b }) { r /= 255; g /= 255; b /= 255; const x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, d = x - n; if (!d) return [0, 0, l]; const s = l > .5 ? d / (2 - x - n) : d / (x + n); const h = x === r ? (g - b) / d + (g < b ? 6 : 0) : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; }
function deHsl(h, s, l) { h = ((h % 1) + 1) % 1; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l)); const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = t => { t = ((t % 1) + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); }; return { r: f(h + 1 / 3), g: f(h), b: f(h - 1 / 3) }; }
const COL = ['srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'hslClr', 'scrgbClr'];
export const nodoColor = n => (n ? (COL.includes(nom(n)) ? n : hijo(n, ...COL)) : null);

/* cx: { tema, mapa, ph } */
export function color(n, cx) {
  const e = nodoColor(n); if (!e) return null; let c; const v = at(e, 'val') || '';
  switch (nom(e)) {
    case 'srgbClr': c = hexRgb(v); break;
    case 'sysClr': c = hexRgb(at(e, 'lastClr') || (v === 'window' ? 'FFFFFF' : '000000')); break;
    case 'prstClr': c = hexRgb(PRST[v] || PRST[v.replace(/^dk/, 'dark')] || '000000'); break;
    case 'hslClr': c = { ...deHsl(num(e, 'hue') / 216e5, num(e, 'sat') / 1e5, num(e, 'lum') / 1e5), a: 1 }; break;
    case 'scrgbClr': c = { r: gam(num(e, 'r') / 1e5), g: gam(num(e, 'g') / 1e5), b: gam(num(e, 'b') / 1e5), a: 1 }; break;
    case 'schemeClr': if (v === 'phClr') c = cx.ph ? { ...cx.ph } : hexRgb('000000'); else c = { ...(cx.tema.colores[(cx.mapa && cx.mapa[v]) || { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }[v] || v] || hexRgb('000000')) }; break;
  }
  for (const m of hijos(e)) {
    const x = num(m, 'val') / 1e5; let h;
    switch (nom(m)) {
      case 'alpha': c.a = x; break;
      case 'alphaMod': c.a *= x; break;
      case 'alphaOff': c.a += x; break;
      case 'lumMod': h = aHsl(c); Object.assign(c, deHsl(h[0], h[1], h[2] * x)); break;
      case 'lumOff': h = aHsl(c); Object.assign(c, deHsl(h[0], h[1], h[2] + x)); break;
      case 'lum': h = aHsl(c); Object.assign(c, deHsl(h[0], h[1], x)); break;
      case 'satMod': h = aHsl(c); Object.assign(c, deHsl(h[0], h[1] * x, h[2])); break;
      case 'satOff': h = aHsl(c); Object.assign(c, deHsl(h[0], h[1] + x, h[2])); break;
      case 'hueMod': h = aHsl(c); Object.assign(c, deHsl(h[0] * x, h[1], h[2])); break;
      case 'hueOff': h = aHsl(c); Object.assign(c, deHsl(h[0] + num(m, 'val') / 216e5, h[1], h[2])); break;
      case 'shade': c.r = gam(lin(c.r) * x); c.g = gam(lin(c.g) * x); c.b = gam(lin(c.b) * x); break;
      case 'tint': c.r = gam(lin(c.r) * x + 1 - x); c.g = gam(lin(c.g) * x + 1 - x); c.b = gam(lin(c.b) * x + 1 - x); break;
      case 'gray': { const y = .3 * c.r + .59 * c.g + .11 * c.b; c.r = c.g = c.b = y; break; }
      case 'inv': c.r = 255 - c.r; c.g = 255 - c.g; c.b = 255 - c.b; break;
      case 'comp': h = aHsl(c); Object.assign(c, deHsl(h[0] + .5, h[1], h[2])); break;
    }
  }
  c.a = Math.max(0, Math.min(1, c.a)); return c;
}

export const RELLENOS = ['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill'];
/* medio(rId) devuelve la ruta del archivo dentro del paquete */
export function relleno(padre, cx, medio) {
  const f = padre && (RELLENOS.includes(nom(padre)) ? padre : hijo(padre, ...RELLENOS)); if (!f) return undefined;
  switch (nom(f)) {
    case 'noFill': return null;
    case 'solidFill': { const c = color(f, cx); return c ? { t: 'solido', c } : null; }
    case 'grpFill': return { t: 'grupo' };
    case 'gradFill': {
      const ps = hijos(hijo(f, 'gsLst'), 'gs').map(g => ({ p: num(g, 'pos') / 1e5, c: color(g, cx) || hexRgb('000000') })).sort((a, b) => a.p - b.p); if (!ps.length) return null;
      const l = hijo(f, 'lin'), pa = hijo(f, 'path'), ft = hijo(pa, 'fillToRect');
      return { t: 'grad', ps, ang: num(l, 'ang') / 6e4, forma: pa ? at(pa, 'path') || 'circle' : null, foco: ft ? [num(ft, 'l') / 1e5, num(ft, 't') / 1e5, num(ft, 'r') / 1e5, num(ft, 'b') / 1e5] : [.5, .5, .5, .5] };
    }
    case 'blipFill': {
      const b = hijo(f, 'blip'), id = rid(b) || rid(b, 'link'), m = id && medio ? medio(id) : null; const s = hijo(f, 'srcRect'), t = hijo(f, 'tile'), fr = ruta(f, 'stretch/fillRect');
      const rc = x => (x ? [num(x, 'l') / 1e5, num(x, 't') / 1e5, num(x, 'r') / 1e5, num(x, 'b') / 1e5] : null); const am = hijo(b, 'alphaModFix'), cc = hijo(b, 'clrChange'), du = hijo(b, 'duotone'), lu = hijo(b, 'lum');
      return { t: 'img', m, rec: rc(s), marco: rc(fr), mosaico: t ? { sx: num(t, 'sx', 1e5) / 1e5, sy: num(t, 'sy', 1e5) / 1e5, tx: num(t, 'tx') / EMU, ty: num(t, 'ty') / EMU } : null, a: am ? num(am, 'amt', 1e5) / 1e5 : 1, gris: !!hijo(b, 'grayscl'), clave: cc ? color(hijo(cc, 'clrFrom'), cx) : null, duo: du && hijos(du).length > 1 ? hijos(du).map(q => color(q, cx)) : null, lum: lu ? { b: num(lu, 'bright') / 1e5, c: num(lu, 'contrast') / 1e5 } : null };
    }
    case 'pattFill': return { t: 'patron', p: at(f, 'prst') || 'pct50', f: color(hijo(f, 'fgClr'), cx) || hexRgb('000000'), b: color(hijo(f, 'bgClr'), cx) || hexRgb('FFFFFF') };
  }
}
const punta = n => (n && at(n, 'type') && at(n, 'type') !== 'none' ? { t: at(n, 'type'), w: { sm: 2, med: 3, lg: 5 }[at(n, 'w') || 'med'], l: { sm: 2, med: 3, lg: 5 }[at(n, 'len') || 'med'] } : null);
export function linea(ln, cx, base) {
  if (!ln) return base; const f = relleno(ln, cx); const d = hijo(ln, 'prstDash'), cd = hijo(ln, 'custDash');
  const o = { ...(base || {}) }; if (f !== undefined) o.f = f; if (ln.hasAttribute('w')) o.w = num(ln, 'w') / EMU; if (o.w === undefined) o.w = 1;
  if (d) o.d = at(d, 'val'); else if (cd) o.d = 'dash'; const he = hijo(ln, 'headEnd'), te = hijo(ln, 'tailEnd'); if (he) o.ini = punta(he); if (te) o.fin = punta(te);
  if (at(ln, 'cap')) o.cap = { rnd: 'round', sq: 'square', flat: 'butt' }[at(ln, 'cap')]; if (hijo(ln, 'round')) o.union = 'round'; else if (hijo(ln, 'miter')) o.union = 'miter'; else if (hijo(ln, 'bevel')) o.union = 'bevel';
  return o;
}
const GUIONES = { dash: [4, 3], sysDash: [3, 1], dot: [1, 3], sysDot: [1, 1], dashDot: [4, 3, 1, 3], sysDashDot: [3, 1, 1, 1], lgDash: [8, 3], lgDashDot: [8, 3, 1, 3], lgDashDotDot: [8, 3, 1, 3, 1, 3], sysDashDotDot: [3, 1, 1, 1, 1, 1] };
export const guiones = l => (GUIONES[l.d] || []).map(x => x * Math.max(l.w, .75));

export function leerTema(doc) {
  const te = hijo(doc.documentElement, 'themeElements'), cs = hijo(te, 'clrScheme'), fs = hijo(te, 'fontScheme'), fm = hijo(te, 'fmtScheme'); const colores = {};
  for (const c of hijos(cs)) colores[nom(c)] = color(c, { tema: { colores: {} } }) || hexRgb('000000');
  const lt = x => at(ruta(fs, x + '/latin'), 'typeface') || ''; const l = x => hijos(hijo(fm, x));
  return { colores, mayor: lt('majorFont') || 'Calibri', menor: lt('minorFont') || 'Calibri', rellenos: l('fillStyleLst'), lineas: l('lnStyleLst'), efectos: l('effectStyleLst'), fondos: l('bgFillStyleLst') };
}
export const leerMapa = n => { const o = {}; if (n) for (const a of n.attributes) o[a.name] = a.value; return o; };

/* Pinta un relleno dentro de un trazado ya definido. */
const cachePatron = new Map();
function patron(ctx, r) {
  const k = r.p + css(r.f) + css(r.b); let c = cachePatron.get(k);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.fillStyle = css(r.b); x.fillRect(0, 0, 8, 8); x.fillStyle = x.strokeStyle = css(r.f); const m = /^pct(\d+)/.exec(r.p);
    if (m) { const n = Math.round(+m[1] / 100 * 16); const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; for (let i = 0; i < 64; i++) if (B[(i % 4) + 4 * ((i >> 3) % 4)] < n) x.fillRect(i % 8, i >> 3, 1, 1); }
    else {
      x.lineWidth = /^(dk|wd)/.test(r.p) ? 3 : 1.2; x.beginPath(); const g = r.p.toLowerCase(), n = /^(wd|lg)/.test(r.p) ? 8 : 4;
      if (/updiag|diagcross|trellis|diamond/.test(g)) for (let i = -8; i <= 16; i += n) { x.moveTo(i, 8); x.lineTo(i + 8, 0); }
      if (/dndiag|downdiag|diagcross|trellis|diamond/.test(g)) for (let i = -8; i <= 16; i += n) { x.moveTo(i, 0); x.lineTo(i + 8, 8); }
      if (/horz|cross$|grid|brick|weave/.test(g) && !/diagcross/.test(g)) for (let i = 1; i < 8; i += n) { x.moveTo(0, i); x.lineTo(8, i); }
      if (/vert|cross$|grid|weave/.test(g) && !/diagcross/.test(g)) for (let i = 1; i < 8; i += n) { x.moveTo(i, 0); x.lineTo(i, 8); }
      if (/check/.test(g)) { x.fillRect(0, 0, 4, 4); x.fillRect(4, 4, 4, 4); }
      x.stroke();
    }
    cachePatron.set(k, c);
  }
  return ctx.createPattern(c, 'repeat');
}
export function estiloRelleno(ctx, r, x, y, w, h) {
  if (r.t === 'solido') return css(r.c); if (r.t === 'patron') return patron(ctx, r);
  if (r.t !== 'grad') return null; let g;
  if (r.forma) { const [l, t, d, b] = r.foco, cx = x + w * (l + 1 - d) / 2, cy = y + h * (t + 1 - b) / 2, R = Math.max(Math.hypot(cx - x, cy - y), Math.hypot(x + w - cx, y + h - cy), Math.hypot(cx - x, y + h - cy), Math.hypot(x + w - cx, cy - y)) || 1; g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (r.forma === 'circle' ? 1 : .82)); }
  else { const a = r.ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), L = (Math.abs(w * c) + Math.abs(h * s)) / 2 || .5, mx = x + w / 2, my = y + h / 2; g = ctx.createLinearGradient(mx - c * L, my - s * L, mx + c * L, my + s * L); }
  for (const p of r.ps) g.addColorStop(Math.max(0, Math.min(1, p.p)), css(p.c)); return g;
}
