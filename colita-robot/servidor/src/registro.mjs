/* Registro corto en memoria para el panel. No se escribe en disco. */
const lineas = []; let n = 0; const oyentes = new Set();
export function log(nivel, texto) {
  const l = { n: ++n, t: Date.now(), nivel, texto: String(texto).slice(0, 500) };
  lineas.push(l); if (lineas.length > 300) lineas.shift();
  if (!process.env.COLITA_SILENCIO) console.log(`${new Date(l.t).toTimeString().slice(0, 8)} ${nivel === 'error' ? '✗' : nivel === 'aviso' ? '!' : '·'} ${l.texto}`);
  for (const f of oyentes) f(l);
  return l;
}
export const desde = k => lineas.filter(l => l.n > k);
export const alRegistrar = f => { oyentes.add(f); return () => oyentes.delete(f); };
