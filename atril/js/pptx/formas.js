/* Geometría: evalúa las fórmulas de las formas predefinidas y personalizadas. */
import { PRESET } from './preset.js';
import { hijo, hijos, at, nom, EMU } from './xml.js';
const G = Math.PI / 108e5;
const T = {};
function valor(v, e) { if (v in e) return e[v]; const n = parseFloat(v); return Number.isFinite(n) ? n : 0; }
function formula(f, e) {
  const t = T[f] || (T[f] = f.trim().split(/\s+/)); const a = valor(t[1], e), b = t[2] === undefined ? 0 : valor(t[2], e), c = t[3] === undefined ? 0 : valor(t[3], e);
  switch (t[0]) {
    case 'val': return a; case '*/': return c ? a * b / c : 0; case '+-': return a + b - c; case '+/': return c ? (a + b) / c : 0; case '?:': return a > 0 ? b : c;
    case 'abs': return Math.abs(a); case 'at2': return Math.atan2(b, a) / G; case 'cat2': return a * Math.cos(Math.atan2(c, b)); case 'sat2': return a * Math.sin(Math.atan2(c, b)); case 'cos': return a * Math.cos(b * G); case 'sin': return a * Math.sin(b * G); case 'tan': return a * Math.tan(b * G);
    case 'max': return Math.max(a, b); case 'min': return Math.min(a, b); case 'mod': return Math.hypot(a, b, c); case 'pin': return b < a ? a : b > c ? c : b; case 'sqrt': return Math.sqrt(Math.max(0, a));
  } return 0;
}
function entorno(w, h) {
  const s = Math.min(w, h), L = Math.max(w, h); const e = { w, h, l: 0, t: 0, r: w, b: h, hc: w / 2, vc: h / 2, ss: s, ls: L, cd2: 108e5, cd4: 54e5, cd8: 27e5, '3cd4': 162e5, '3cd8': 81e5, '5cd8': 135e5, '7cd8': 189e5 };
  for (const n of [2, 3, 4, 5, 6, 8, 10, 12, 16, 32]) { e['wd' + n] = w / n; e['hd' + n] = h / n; e['ssd' + n] = s / n; } return e;
}
function arco(p, x, y, wR, hR, st, sw) {
  const a0 = st * G, a1 = (st + sw) * G; const par = a => Math.atan2(wR * Math.sin(a), hR * Math.cos(a)); let t0 = par(a0), t1 = par(a1); const sg = sw < 0 ? -1 : 1;
  if (Math.abs(sw) >= 216e5) t1 = t0 + sg * 2 * Math.PI; else { while (sg * (t1 - t0) < -1e-9) t1 += sg * 2 * Math.PI; while (sg * (t1 - t0) > 2 * Math.PI) t1 -= sg * 2 * Math.PI; if (Math.abs(sw) > 108e5 && Math.abs(t1 - t0) < 1e-6) t1 += sg * 2 * Math.PI; }
  const cx = x - wR * Math.cos(t0), cy = y - hR * Math.sin(t0); if (wR > 1e-6 && hR > 1e-6) p.ellipse(cx, cy, wR, hR, 0, t0, t1, sg < 0); else p.lineTo(cx + wR * Math.cos(t1), cy + hR * Math.sin(t1));
  return [cx + wR * Math.cos(t1), cy + hR * Math.sin(t1)];
}
function trazar(cmd, e, kx, ky) {
  const p = new Path2D(); const t = cmd.split(' '); let i = 0, x = 0, y = 0, x0 = 0, y0 = 0, ant = null; const X = () => valor(t[i++], e) * kx, Y = () => valor(t[i++], e) * ky; const ext = { ini: null, fin: null, abierto: true };
  const marca = (ax, ay, bx, by) => { if (!ext.ini) ext.ini = { x: ax, y: ay, dx: ax - bx, dy: ay - by }; ext.fin = { x: bx, y: by, dx: bx - ax, dy: by - ay }; };
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M') { x = x0 = X(); y = y0 = Y(); p.moveTo(x, y); }
    else if (c === 'L') { const a = X(), b = Y(); marca(x, y, a, b); p.lineTo(a, b); x = a; y = b; }
    else if (c === 'A') { const wR = X(), hR = Y(), st = valor(t[i++], e), sw = valor(t[i++], e); const ax = x, ay = y; [x, y] = arco(p, x, y, wR, hR, st, sw); const s = Math.sign(sw) || 1, a0 = st * G, a1 = (st + sw) * G; if (!ext.ini) ext.ini = { x: ax, y: ay, dx: s * Math.sin(a0), dy: -s * Math.cos(a0) }; ext.fin = { x, y, dx: -s * Math.sin(a1), dy: s * Math.cos(a1) }; }
    else if (c === 'Q') { const a = X(), b = Y(), d = X(), f = Y(); if (!ext.ini) ext.ini = { x, y, dx: x - a, dy: y - b }; ext.fin = { x: d, y: f, dx: d - a, dy: f - b }; p.quadraticCurveTo(a, b, d, f); x = d; y = f; }
    else if (c === 'C') { const a = X(), b = Y(), d = X(), f = Y(), g = X(), h = Y(); if (!ext.ini) ext.ini = { x, y, dx: x - (a === x && b === y ? d : a), dy: y - (a === x && b === y ? f : b) }; ext.fin = { x: g, y: h, dx: g - (d === g && f === h ? a : d), dy: h - (d === g && f === h ? b : f) }; p.bezierCurveTo(a, b, d, f, g, h); x = g; y = h; }
    else if (c === 'Z') { p.closePath(); x = x0; y = y0; ext.abierto = false; }
    ant = c;
  }
  return { p, ext };
}
export function geometria(def, w, h, ajustes) {
  const e = entorno(w * EMU, h * EMU); for (const [n, f] of def.a || []) e[n] = formula(f, e); if (ajustes) for (const [n, f] of ajustes) e[n] = formula(f, e); for (const [n, f] of def.g || []) e[n] = formula(f, e);
  const paths = (def.p || []).map(q => { const { p, ext } = trazar(q.c, e, q.w ? w / q.w : 1 / EMU, q.h ? h / q.h : 1 / EMU); return { p, ext, f: q.f, s: q.s !== 0 }; });
  const R = def.r ? def.r.map(v => valor(v, e) / EMU) : [0, 0, w, h]; return { paths, rect: { x: R[0], y: R[1], w: Math.max(0, R[2] - R[0]), h: Math.max(0, R[3] - R[1]) } };
}
const pt = n => `${at(n, 'x')} ${at(n, 'y')}`;
export function defPersonal(cg) {
  const gl = n => hijos(hijo(cg, n), 'gd').map(g => [at(g, 'name'), at(g, 'fmla')]); const rc = hijo(cg, 'rect');
  return { a: gl('avLst'), g: gl('gdLst'), r: rc ? ['l', 't', 'r', 'b'].map(k => at(rc, k)) : null, p: hijos(hijo(cg, 'pathLst'), 'path').map(p => ({ w: +at(p, 'w') || 0, h: +at(p, 'h') || 0, f: at(p, 'fill') === 'norm' ? undefined : at(p, 'fill') || undefined, s: at(p, 'stroke') === '0' || at(p, 'stroke') === 'false' ? 0 : 1,
    c: hijos(p).map(k => { const q = hijos(k, 'pt'); return { moveTo: () => 'M ' + pt(q[0]), lnTo: () => 'L ' + pt(q[0]), arcTo: () => `A ${at(k, 'wR')} ${at(k, 'hR')} ${at(k, 'stAng')} ${at(k, 'swAng')}`, quadBezTo: () => 'Q ' + q.map(pt).join(' '), cubicBezTo: () => 'C ' + q.map(pt).join(' '), close: () => 'Z' }[nom(k)]?.() || ''; }).filter(Boolean).join(' ') })) };
}
export function deForma(spPr, w, h) {
  const pg = hijo(spPr, 'prstGeom'), cg = hijo(spPr, 'custGeom'); if (cg) return geometria(defPersonal(cg), w, h);
  const n = at(pg, 'prst') || 'rect'; const av = hijos(hijo(pg, 'avLst'), 'gd').map(g => [at(g, 'name'), at(g, 'fmla')]); return geometria(PRESET[n] || PRESET.rect, w, h, av);
}
export { PRESET };
