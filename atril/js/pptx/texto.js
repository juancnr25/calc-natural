/* Maquetación de texto: párrafos, viñetas, interlineado, ajuste y dibujo en canvas. */
import { hijo, hijos, at, num, si, nom, rid, reales, EMU } from './xml.js';
import { color, relleno, estiloRelleno, css, linea } from './colores.js';

/* Fuentes de Office que el iPad no trae: sustituta y factor de tamaño para que ocupe lo mismo. */
const CAR = ['Carlito', 1], CAL = ['Caladea', 1], SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
const SUST = { calibri: CAR, 'calibri light': CAR, corbel: CAR, candara: CAR, cambria: CAL, 'cambria math': CAL, aptos: ['Arial', .95], 'aptos display': ['Arial', .95], 'aptos light': ['Arial', .95], 'aptos narrow': ['Arial Narrow', 1], 'segoe ui': ['Arial', .97], 'segoe ui light': ['Arial', .97], 'segoe ui semibold': ['Arial', .97], tahoma: ['Verdana', .9], 'franklin gothic book': ['Arial', .94], 'franklin gothic medium': ['Arial', .94], 'gill sans mt': ['Gill Sans', 1], 'century gothic': ['Avenir Next', 1.02], 'tw cen mt': ['Futura', .92], constantia: ['Georgia', .96], garamond: ['Baskerville', .97], 'book antiqua': ['Palatino', 1], 'palatino linotype': ['Palatino', 1], bahnschrift: ['DIN Alternate', 1], 'arial black': ['Arial', 1.1, 900], impact: ['Avenir Next Condensed', 1.05, 900], 'comic sans ms': ['Chalkboard SE', .97], consolas: ['Menlo', .92], 'lucida console': ['Menlo', 1], 'arial narrow': ['Arial Narrow', 1], 'arial mt': ['Arial', 1], helvetica: ['Arial', 1] };
const memoF = new Map();
export function fuente(n) {
  let r = memoF.get(n); if (r) return r; const s = SUST[n.toLowerCase()]; const serif = /times|roman|serif|georgia|garamond|book|cambria|palat|bodoni|baskerville|rockwell|century school/i.test(n) && !/sans/i.test(n), mono = /mono|courier|consol|code/i.test(n);
  const cola = mono ? 'Menlo,"Courier New","Liberation Mono",monospace' : serif ? '"Times New Roman",Times,"Liberation Serif",serif' : 'Arial,"Liberation Sans",' + SANS; const q = x => `"${x.replace(/["\\]/g, '')}"`;
  r = { fam: s ? `${s[0] === 'Carlito' || s[0] === 'Caladea' ? '' : q(n) + ','}${q(s[0])}${s[0] === 'Arial Narrow' ? ',"Liberation Sans Narrow","Avenir Next Condensed"' : ''},${cola}` : `${q(n)},${cola}`, k: s ? s[1] : 1, peso: s && s[2] }; memoF.set(n, r); return r;
}
export async function cargarFuentes() {
  if (!document.fonts) return; await Promise.all(['Carlito', 'Caladea'].flatMap(f => ['400', '700', 'italic 400', 'italic 700'].map(p => document.fonts.load(`${p} 20px ${f}`, 'aáÑ•')))).catch(() => {});
}
let mctx = null; const memo = new Map();
function medidor() { if (!mctx) { mctx = document.createElement('canvas').getContext('2d'); try { mctx.textRendering = 'geometricPrecision'; mctx.fontKerning = 'normal'; } catch { /* sin soporte */ } } return mctx; }
export function limpiarMedidas() { memo.clear(); }
function medir(f, t) { const k = f + '\u0001' + t; let v = memo.get(k); if (v === undefined) { const m = medidor(); if (m.font !== f) m.font = f; v = m.measureText(t).width; if (memo.size > 40000) memo.clear(); memo.set(k, v); } return v; }
const memoM = new Map();
function metrica(f, px) { let v = memoM.get(f); if (!v) { const m = medidor(); m.font = f; const q = m.measureText('Hg'); let a = q.fontBoundingBoxAscent, d = q.fontBoundingBoxDescent; if (!(a > 0)) { a = px * .93; d = px * .24; } v = { a, d }; memoM.set(f, v); } return v; }

const SIMBOLOS = { wingdings: { 'ü': '✓', 'û': '✗', '§': '▪', 'Ø': '➢', 'v': '❖', 'q': '❑', 'l': '●', 'n': '■', 'à': '→', 'è': '➔', 'ð': '⇨', 'o': '□', 'u': '◆', 'w': '◆', 's': '⬥', 'þ': '☑', 'ý': '☒', 'J': '☺', 'F': '☞', '¨': '◻', '¡': '○', 'm': '❍', 'r': '❑', '\u009f': '•', 'ª': '✦', '«': '★' }, symbol: { '·': '•', '¨': '♦', 'Þ': '⇒', '®': '→', '°': '°' }, 'wingdings 2': { 'P': '✓', 'O': '✗', '—': '●' }, 'wingdings 3': { '}': '▶', '\u0084': '▶', 'Æ': '↓' }, webdings: { '4': '▶', 'a': '✓', '=': '■', 'g': '■' } };
function simbolo(t, f) { const m = SIMBOLOS[(f || '').toLowerCase()]; if (!m) return t; return [...t].map(c => { const n = c.codePointAt(0); const k = n >= 0xf000 && n <= 0xf0ff ? String.fromCharCode(n - 0xf000) : c; return m[k] || (n >= 0xf000 ? '•' : m[c] || c); }).join(''); }
function rom(n) { let o = ''; for (const [v, s] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { o += s; n -= v; } return o; }
function letra(n) { let o = ''; while (n > 0) { n--; o = String.fromCharCode(97 + n % 26) + o; n = Math.floor(n / 26); } return o; }
function numero(t, n) { let b = /^roman/.test(t) ? rom(n) : /^alpha/.test(t) ? letra(n) : String(n); if (/Uc/.test(t)) b = b.toUpperCase(); return /ParenBoth/.test(t) ? `(${b})` : /ParenR/.test(t) ? b + ')' : /Period/.test(t) ? b + '.' : b; }

export function leerP(e, cx) {
  const o = {}; if (!e) return o; for (const [k, a] of [['marL', 'marL'], ['ind', 'indent'], ['tab', 'defTabSz']]) if (e.hasAttribute(a)) o[k] = num(e, a) / EMU; if (e.hasAttribute('algn')) o.al = at(e, 'algn');
  for (const c of hijos(e)) {
    const esp = () => { const p = hijo(c, 'spcPct'), q = hijo(c, 'spcPts'); return p ? { pct: num(p, 'val') / 1e5 } : q ? { px: num(q, 'val') / 75 } : null; };
    switch (nom(c)) {
      case 'lnSpc': o.ln = esp(); break; case 'spcBef': o.ant = esp(); break; case 'spcAft': o.des = esp(); break;
      case 'buNone': o.vin = null; break; case 'buChar': o.vin = { c: at(c, 'char') || '•' }; break; case 'buAutoNum': o.vin = { n: at(c, 'type') || 'arabicPeriod', ini: num(c, 'startAt', 1) }; break; case 'buBlip': o.vin = { c: '•' }; break;
      case 'buFont': o.vf = at(c, 'typeface'); break; case 'buFontTx': o.vf = null; break; case 'buClr': o.vc = color(c, cx); break; case 'buClrTx': o.vc = null; break; case 'buSzPct': o.vs = num(c, 'val') / 1e5; break; case 'buSzTx': o.vs = 1; break; case 'buSzPts': o.vpx = num(c, 'val') / 75; break;
      case 'tabLst': o.tabs = hijos(c, 'tab').map(t => ({ p: num(t, 'pos') / EMU, a: at(t, 'algn') || 'l' })); break;
    }
  } return o;
}
export function leerR(e, cx) {
  const o = {}; if (!e) return o; if (e.hasAttribute('sz')) o.sz = num(e, 'sz') / 75; if (e.hasAttribute('b')) o.b = si(e, 'b'); if (e.hasAttribute('i')) o.i = si(e, 'i'); if (e.hasAttribute('u')) o.u = at(e, 'u') !== 'none'; if (e.hasAttribute('strike')) o.s = at(e, 'strike') !== 'noStrike'; if (e.hasAttribute('cap')) o.cap = at(e, 'cap'); if (e.hasAttribute('baseline')) o.base = num(e, 'baseline') / 1e5; if (e.hasAttribute('spc')) o.esp = num(e, 'spc') / 75;
  const f = relleno(e, cx); if (f !== undefined) o.f = f; const l = hijo(e, 'latin'); if (l) o.fam = at(l, 'typeface'); const h = hijo(e, 'highlight'); if (h) o.hl = color(h, cx); const ln = hijo(e, 'ln'); if (ln) { const q = linea(ln, cx); o.ln = q && q.f ? q : null; } const sy = hijo(e, 'sym'); if (sy) o.sym = at(sy, 'typeface');
  const hk = hijo(e, 'hlinkClick'); if (hk) { o.enl = { id: rid(hk, 'id'), accion: at(hk, 'action') }; } return o;
}
/* Estilos por nivel, del más general al más específico. */
export function cascada(fuentes, cx) {
  const c = {}; return n => c[n] || (c[n] = (() => { const p = {}, r = {}; for (const f of fuentes) { if (!f) continue; if (f.puro) { Object.assign(r, f.puro); continue; } for (const e of [hijo(f, 'defPPr'), hijo(f, `lvl${n + 1}pPr`)]) if (e) { Object.assign(p, leerP(e, cx)); Object.assign(r, leerR(hijo(e, 'defRPr'), cx)); } } return { p, r }; })());
}
export function cuerpo(bp, base = {}) {
  const o = { l: 9.6, t: 4.8, r: 9.6, b: 4.8, anc: 't', wrap: true, ...base }; if (!bp) return o; for (const [k, a] of [['l', 'lIns'], ['t', 'tIns'], ['r', 'rIns'], ['b', 'bIns']]) if (bp.hasAttribute(a)) o[k] = num(bp, a) / EMU;
  if (bp.hasAttribute('anchor')) o.anc = at(bp, 'anchor'); if (bp.hasAttribute('anchorCtr')) o.ctr = si(bp, 'anchorCtr'); if (bp.hasAttribute('wrap')) o.wrap = at(bp, 'wrap') !== 'none'; if (bp.hasAttribute('vert')) o.vert = at(bp, 'vert'); if (bp.hasAttribute('rot')) o.rot = num(bp, 'rot') / 6e4; if (bp.hasAttribute('numCol')) o.cols = num(bp, 'numCol', 1); if (bp.hasAttribute('spcCol')) o.sepCol = num(bp, 'spcCol') / EMU;
  const na = hijo(bp, 'normAutofit'); if (na) { o.kf = num(na, 'fontScale', 1e5) / 1e5; o.kl = num(na, 'lnSpcReduction') / 1e5; o.auto = 'norm'; } else if (hijo(bp, 'spAutoFit')) { o.auto = 'forma'; o.kf = 1; o.kl = 0; } else if (hijo(bp, 'noAutofit')) { o.auto = null; o.kf = 1; o.kl = 0; } return o;
}
const cadenaFuente = (R, tema, k) => { let n = R.fam || '+mn-lt'; if (n === '+mj-lt' || n === '+mj-ea' || n === '+mj-cs') n = tema.mayor; else if (n[0] === '+') n = tema.menor; const f = fuente(n); let px = R.sz * k * f.k; if (R.base) px *= .66; if (R.cap === 'small') px *= 1; return { css: `${R.i ? 'italic ' : ''}${f.peso || (R.b ? 700 : 400)} ${+px.toFixed(3)}px ${f.fam}`, px, nombre: n, peq: `${R.i ? 'italic ' : ''}${f.peso || (R.b ? 700 : 400)} ${+(px * .8).toFixed(3)}px ${f.fam}` }; };

/* o: { w, fuentes, cx, cuerpo, num, oculto } → bloque maquetado */
export function maquetar(tx, o) {
  const B = o.cuerpo, tema = o.cx.tema, nivel = o.nivel || cascada(o.fuentes, o.cx), kf = B.kf || 1, kl = B.kl || 0; const nc = Math.max(1, B.cols || 1), sep = B.sepCol || 0, W = nc > 1 ? (o.w - sep * (nc - 1)) / nc : o.w; const lineas = []; const conteo = []; let y = 0, ancho = 0; const ps = hijos(tx, 'p');
  ps.forEach((p, ip) => {
    const pPr = hijo(p, 'pPr'), lvl = num(pPr, 'lvl'), E = nivel(lvl), P = { marL: 0, ind: 0, al: 'l', tab: 96, ...E.p, ...leerP(pPr, o.cx) }, R0 = { sz: 24, ...E.r };
    const seg = []; // piezas indivisibles: palabra, espacio, tabulador o salto
    const runs = []; let ir = 0;
    for (const c of reales(p)) {
      const n = nom(c); if (n === 'r' || n === 'fld') { let t = hijo(c, 't')?.textContent ?? ''; if (n === 'fld' && at(c, 'type') === 'slidenum' && o.num) t = String(o.num); const R = { ...R0, ...leerR(hijo(c, 'rPr'), o.cx) }; if (R.enl && !R.enlaceSinColor) { const hc = o.cx.tema.colores[(o.cx.mapa && o.cx.mapa.hlink) || 'hlink']; if (hc && R.enl.id !== null) { R.f = { t: 'solido', c: hc }; R.u = true; } } runs.push({ t, R, i: ir }); ir++; }
      else if (n === 'br') { runs.push({ br: true, R: { ...R0, ...leerR(hijo(c, 'rPr'), o.cx) }, i: ir }); ir++; }
      else if (n === 'm') runs.push({ t: c.textContent, R: R0, i: ir++ });
    }
    const fin = { ...R0, ...(runs.length ? runs[runs.length - 1].R : {}), ...leerR(hijo(p, 'endParaRPr'), o.cx) }; const vacio = !runs.some(r => r.br || r.t);
    let palabra = null; const cerrar = () => { if (palabra) { seg.push(palabra); palabra = null; } };
    for (const r of runs) {
      const F = cadenaFuente(r.R, tema, kf); r.F = F; const M = metrica(F.css, F.px); r.M = M; if (r.br) { cerrar(); seg.push({ br: true, M }); continue; }
      let t = r.t.replace(/[\r\n\u000b]/g, ' '); if (r.R.sym && /[\uf000-\uf0ff]/.test(t)) t = simbolo(t, r.R.sym); else if (/^(wingdings|symbol|webdings)/i.test(F.nombre)) t = simbolo(t, F.nombre);
      const partes = r.R.cap === 'all' ? [[t.toUpperCase(), F.css]] : r.R.cap === 'small' ? t.split(/([^a-zà-öø-ÿ]+)/).filter(Boolean).map(x => [x.toUpperCase(), /[a-zà-öø-ÿ]/.test(x) ? F.peq : F.css]) : [[t, F.css]];
      for (const [tt, fc] of partes) for (const tok of tt.match(/\t|[ \u3000]+|[^\t \u3000-]*-+|[^\t \u3000-]+/g) || []) {
        const w = medir(fc, tok) + (r.R.esp || 0) * tok.length; const z = { t: tok, w, R: r.R, F: fc, M, i: r.i };
        if (tok === '\t') { cerrar(); seg.push({ tab: true, M, z }); } else if (/^[ \u3000]/.test(tok)) { cerrar(); seg.push({ esp: true, w, zs: [z], M }); } else { if (!palabra) palabra = { w: 0, zs: [] }; palabra.zs.push(z); palabra.w += w; if (/-$/.test(tok) || /[\u3040-\u9fff]/.test(tok)) cerrar(); }
      }
    } cerrar();
    /* viñeta */
    let vin = null; const vn = P.vin; if (vn && vn.n) { conteo.length = lvl + 1; const a = conteo[lvl]; conteo[lvl] = a && a.t === vn.n && a.ini === vn.ini ? { ...a, n: a.n + 1 } : { t: vn.n, ini: vn.ini, n: vn.ini }; if (vacio) conteo[lvl].n--; } else if (!vacio) conteo.length = Math.min(conteo.length, lvl);
    if (vn && !vacio) { const R1 = runs.find(r => r.t)?.R || R0; const Rv = { ...R1, base: 0, u: false, ...(P.vf ? { fam: P.vf } : {}), sz: P.vpx || R1.sz * (P.vs || 1), f: P.vc ? { t: 'solido', c: P.vc } : R1.f }; const t = vn.n ? numero(vn.n, conteo[lvl].n) : simbolo(vn.c, P.vf); if (/^(wingdings|symbol|webdings)/i.test(P.vf || '')) Rv.fam = 'Arial'; const F = cadenaFuente(Rv, tema, kf); vin = { t, F: F.css, R: Rv, w: medir(F.css, t) }; }
    /* reparto en líneas */
    const m0 = P.marL, ind = P.ind; let li = { zs: [], x: 0, prim: true }; const mis = []; let xIni = m0 + ind; if (vin) xIni = ind < 0 ? m0 : Math.max(m0 + ind + vin.w + 4, m0); let x = xIni; const maxW = B.wrap ? W : 1e7; let pend = [];
    const nueva = br => { li.fin = !!br; mis.push(li); li = { zs: [], x: 0 }; x = m0; xIni = m0; pend = []; }; li.xIni = xIni;
    const poner = s => { for (const z of s.zs) { li.zs.push({ ...z, x }); x += z.w; } };
    for (const s of seg) {
      if (s.br) { if (!li.zs.length) li.M = s.M; nueva(true); li.xIni = xIni; continue; }
      if (s.tab) { pend.forEach(poner); pend = []; const ts = P.tabs || []; const st = ts.find(q => q.p > x + .5); const dest = st && (x >= m0 - .5 || st.p <= m0) ? st.p : x < m0 - .5 ? m0 : (Math.floor((x + .5) / P.tab) + 1) * P.tab; li.zs.push({ ...s.z, t: '', w: dest - x, x, tab: true, ta: st?.a }); x = dest; continue; }
      if (s.esp) { pend.push(s); continue; }
      const we = pend.reduce((a, q) => a + q.w, 0);
      if (x + we + s.w > maxW + .01 && li.zs.length) { li.colgado = we; nueva(false); li.xIni = xIni; } else { pend.forEach(poner); pend = []; }
      if (x + s.w > maxW + .01 && s.w > maxW - xIni) { for (const z of s.zs) { let ac = ''; const suelta = () => { if (ac) { const w = medir(z.F, ac) + (z.R.esp || 0) * ac.length; li.zs.push({ ...z, t: ac, w, x }); x += w; ac = ''; } }; for (const ch of z.t) { const w = medir(z.F, ac + ch); if (x + w > maxW && (ac || li.zs.length)) { suelta(); nueva(false); li.xIni = xIni; } ac += ch; } suelta(); } } else poner(s);
    }
    if (pend.length) { pend.forEach(poner); } li.fin = true; mis.push(li);
    /* posiciones verticales */
    const Mf = metrica(cadenaFuente(fin, tema, kf).css, fin.sz * kf); const alto1 = l => { let a = 0, d = 0; for (const z of l.zs) { a = Math.max(a, z.M.a); d = Math.max(d, z.M.d); } if (!a) { const M = l.M || (mis.length > 1 && runs.length ? runs[runs.length - 1].M : null) || Mf; a = M.a; d = M.d; } return { a, d }; };
    const esp = (e, h) => (e ? (e.px !== undefined ? e.px * kf : e.pct * h) : 0); if (ip > 0) y += esp(P.ant, alto1(mis[0]).a + alto1(mis[0]).d);
    mis.forEach((l, il) => {
      const { a, d } = alto1(l), h = a + d; let H, bl; if (P.ln && P.ln.px !== undefined) { H = P.ln.px; bl = H - d * (H / h); } else { const k = Math.max(.1, (P.ln ? P.ln.pct : 1) - (kl || 0)); H = h * k; bl = H - d; }
      let fx = 0; for (const z of l.zs) if (!(z === l.zs[l.zs.length - 1] && /^[ ]+$/.test(z.t))) fx = Math.max(fx, z.x + z.w); if (!l.zs.length) fx = l.xIni || 0; l.der = fx;
      lineas.push({ y, h: H, bl: y + bl, a, d, zs: l.zs, der: fx, al: P.al, just: (P.al === 'just' && !l.fin) || P.al === 'dist', ip, R0: fin, xIni: l.xIni ?? m0, vin: il === 0 && vin ? { ...vin, x: m0 + ind } : null }); ancho = Math.max(ancho, fx); y += H;
    });
    if (ip < ps.length - 1) y += esp(P.des, alto1(mis[mis.length - 1]).a + alto1(mis[mis.length - 1]).d);
  });
  const alto = y; let altoCol = alto;
  if (nc > 1) { const Hc = o.h || alto; let c = 0, y0 = 0; for (const l of lineas) { if (l.y + l.h - y0 > Hc + .5 && c < nc - 1) { c++; y0 = l.y; } l.cx = c * (W + sep); l.y -= y0; l.bl -= y0; } altoCol = Math.max(...lineas.map(l => l.y + l.h)); }
  for (const l of lineas) {
    let dx = 0; const lib = (B.wrap ? W : ancho) - l.der; if (l.al === 'ctr') dx = lib / 2; else if (l.al === 'r') dx = lib; if (l.al === 'ctr' && l.zs.length) dx -= 0; l.dx = dx + (l.cx || 0);
    if (l.just && lib > 0) { const es = l.zs.filter(z => /^ +$/.test(z.t)); if (es.length) { const e = lib / es.reduce((a, z) => a + z.t.length, 0); let ac = 0; for (const z of l.zs) { z.x += ac; if (/^ +$/.test(z.t)) { ac += e * z.t.length; z.w += e * z.t.length; } } } }
  }
  /* une trozos contiguos del mismo estilo */
  for (const l of lineas) { if (l.just) continue; const o2 = []; for (const z of l.zs) { const u = o2[o2.length - 1]; if (u && !z.tab && !u.tab && u.i === z.i && u.F === z.F && u.R === z.R) { u.t += z.t; u.w += z.w; } else o2.push({ ...z }); } l.zs = o2; }
  return { lineas, alto: altoCol, ancho, W };
}
const NEGRO = { t: 'solido', c: { r: 0, g: 0, b: 0, a: 1 } };
export function dibujarTexto(ctx, m, x, y, parOcultos) {
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; try { ctx.fontKerning = 'normal'; } catch { /* nada */ }
  const pinta = (t, F, R, px, py, w) => {
    const f = R.f === undefined ? NEGRO : R.f; ctx.font = F; if (f && f.t !== 'img') { ctx.fillStyle = estiloRelleno(ctx, f, px, py - (R.sz || 20), Math.max(w, 1), (R.sz || 20) * 1.2) || '#000'; }
    if (R.esp) { let cx = px; for (const ch of t) { if (f) ctx.fillText(ch, cx, py); if (R.ln) trazo(R.ln, ch, cx, py); cx += medir(F, ch) + R.esp; } } else { if (f) ctx.fillText(t, px, py); if (R.ln) trazo(R.ln, t, px, py); }
  };
  const trazo = (l, t, px, py) => { ctx.strokeStyle = estiloRelleno(ctx, l.f, px, py, 50, 20) || '#000'; ctx.lineWidth = l.w; ctx.lineJoin = 'round'; ctx.setLineDash([]); ctx.strokeText(t, px, py); };
  for (const l of m.lineas) {
    if (parOcultos && parOcultos.has(l.ip)) continue; const bx = x + l.dx, by = y + l.bl; if (l.vin) pinta(l.vin.t, l.vin.F, l.vin.R, bx + l.vin.x, by, l.vin.w);
    for (const z of l.zs) {
      if (z.tab || !z.t) continue; const px = bx + z.x, py = by - (z.R.base ? z.R.base * z.R.sz : 0); if (z.R.hl) { ctx.fillStyle = css(z.R.hl); ctx.fillRect(px, by - l.a, z.w, l.a + l.d); } pinta(z.t, z.F, z.R, px, py, z.w);
      if (z.R.u || z.R.s) { const f = z.R.f || NEGRO; ctx.fillStyle = f.t === 'solido' ? css(f.c) : '#000'; const g = Math.max(.8, z.R.sz / 16); if (z.R.u) ctx.fillRect(px, py + z.R.sz * .1, z.w, g); if (z.R.s) ctx.fillRect(px, py - z.R.sz * .28, z.w, g); }
    }
  }
}
export function inicioVertical(B, h, alto) { return B.anc === 'ctr' ? (h - alto) / 2 : B.anc === 'b' ? h - alto : 0; }
