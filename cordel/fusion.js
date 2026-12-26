/* Junta el estado de dos equipos sin perder nada. Funciones puras: las usan la app y las pruebas.
   Cada quita deja una marca con fecha (borr) para que otro equipo no la reviva. */
const MES6 = 182 * 864e5;
const CAMPOS = [['leidos', 'l'], ['guardados', 'g'], ['frases', 'f']];
const cuando = x => typeof x === 'number' ? x : x?.t || 0;

/** Lo que viaja a la nube: sin claves de IA, sin mochila y sin ajustes de pantalla de este equipo. */
export function exportar(S, nombre = '') {
  const usados = new Set([...Object.keys(S.leidos), ...Object.keys(S.guardados), ...Object.keys(S.prog), ...Object.values(S.frases).map(f => f.l)]);
  return { v: 1, leidos: S.leidos, guardados: S.guardados, prog: S.prog, frases: S.frases, borr: S.borr, extra: Object.fromEntries(Object.entries(S.extra).filter(([k]) => usados.has(k))),
    equipos: { ...S.otros, [S.dev]: { n: nombre, d: S.dias } }, aj: { temas: S.aj.temas, meta: S.aj.meta, t: S.ajT || 0 } };
}

export function fusionar(a, b, ahora = Date.now()) {
  const r = { v: 1, extra: { ...b.extra, ...a.extra }, borr: {}, equipos: {} };
  for (const k of new Set([...Object.keys(a.borr || {}), ...Object.keys(b.borr || {})])) { const t = Math.max(a.borr?.[k] || 0, b.borr?.[k] || 0); if (ahora - t < MES6) r.borr[k] = t; }
  for (const [c, p] of CAMPOS) {
    r[c] = {};
    for (const k of new Set([...Object.keys(a[c] || {}), ...Object.keys(b[c] || {})])) { const x = a[c]?.[k], y = b[c]?.[k], g = !y || (x && cuando(x) >= cuando(y)) ? x : y; if (cuando(g) > (r.borr[`${p}:${k}`] || 0)) r[c][k] = g; }
  }
  r.prog = {};
  for (const k of new Set([...Object.keys(a.prog || {}), ...Object.keys(b.prog || {})])) { const x = a.prog?.[k], y = b.prog?.[k], g = !y || (x && x.t >= y.t) ? x : y; if (!(r.leidos[k] >= g.t)) r.prog[k] = g; }
  // los minutos se cuentan por equipo; del mismo equipo vale la cuenta más alta de cada día
  for (const e of new Set([...Object.keys(a.equipos || {}), ...Object.keys(b.equipos || {})])) {
    const x = a.equipos?.[e], y = b.equipos?.[e], d = {};
    for (const f of new Set([...Object.keys(x?.d || {}), ...Object.keys(y?.d || {})])) d[f] = { s: Math.max(x?.d?.[f]?.s || 0, y?.d?.[f]?.s || 0), n: Math.max(x?.d?.[f]?.n || 0, y?.d?.[f]?.n || 0) };
    r.equipos[e] = { n: x?.n || y?.n || '', d };
  }
  r.aj = (a.aj?.t || 0) >= (b.aj?.t || 0) ? a.aj : b.aj;
  return r;
}

export function aplicar(S, d) {
  S.leidos = d.leidos; S.guardados = d.guardados; S.prog = d.prog; S.frases = d.frases; S.borr = d.borr; S.extra = { ...S.extra, ...d.extra };
  const { [S.dev]: yo, ...otros } = d.equipos; if (yo) S.dias = yo.d; S.otros = otros;
  if (d.aj && (d.aj.t || 0) > (S.ajT || 0)) { S.aj.temas = d.aj.temas; S.aj.meta = d.aj.meta; S.ajT = d.aj.t; }
}

/** Texto igual para contenidos iguales, sin importar el orden de las llaves. */
export const huella = x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
