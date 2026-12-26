/* Relatos de la madrugada: toma artículos del catálogo y los reescribe con Groq.
   La clave llega en GROQ_API_KEY (secreto de GitHub); sin ella este paso se salta.
   Antes de publicar se comprueba que las cifras y los nombres propios del relato estén en la fuente. */
import { GUIA, comoFuente, pedido, leerRelato } from '../cordel/ia.js';
import { palabras, minutos, resumen, sinMarcas, textoDe } from '../cordel/extractor.js';
import { azar } from '../cordel/grabados.js';

const URL_GROQ = process.env.GROQ_URL || 'https://api.groq.com/openai/v1/chat/completions';
const MODELOS = [process.env.GROQ_MODELO, 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'].filter(Boolean);
const PAUSA = +(process.env.GROQ_PAUSA ?? 65) * 1000; // el uso gratuito limita los tokens por minuto
const LETRAS = 13000, NOCTURNOS = ['fantasmas', 'misterios', 'leyendas'];
const espera = ms => new Promise(r => setTimeout(r, ms));
const llano = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const cifras = t => (String(t).match(/\d[\d.,\u00a0\u202f]*/g) || []).map(x => x.replace(/\D/g, '')).filter(Boolean);
/** Cifras mayores de 20 y nombres propios que el relato trae y la fuente no. */
export function ajenos(relato, fuente) {
  const f = llano(fuente), num = new Set(cifras(fuente)), txt = relato.b.filter(b => b[0] === 'p').map(b => sinMarcas(b[1])).join('\n');
  const n = cifras(txt).filter(x => +x > 20 && !num.has(x));
  const nom = [...txt.matchAll(/(?<=[a-záéíóúñ,;0-9)] )[A-ZÁÉÍÓÚÑ][\p{L}]{3,}/gu)].map(x => x[0]).filter(x => !f.includes(llano(x)));
  return { cifras: [...new Set(n)], nombres: [...new Set(nom)] };
}
export function revisar(relato, fuente) {
  const p = palabras(relato.b), fallas = [], a = ajenos(relato, fuente);
  if (p < 480 || p > 1500) fallas.push(`tiene ${p} palabras y deben ser entre 700 y 1000`);
  if (relato.titulo.length < 6 || relato.titulo.length > 90) fallas.push('el título debe tener de 4 a 9 palabras');
  if (relato.b.filter(b => b[0] === 'h').length < 2) fallas.push('faltan los subtítulos con ##');
  if (!relato.b.some(b => b[0] === 'h' && /comprobado/i.test(b[2]))) fallas.push('falta la sección final “Qué está comprobado y qué es leyenda”');
  if (a.cifras.length) fallas.push('estas cifras no están en la fuente: ' + a.cifras.join(', '));
  if (a.nombres.length > 1) fallas.push('estos nombres no están en la fuente: ' + a.nombres.join(', '));
  return fallas;
}

async function pedir(clave, mensajes) {
  let ultimo;
  for (const model of MODELOS) for (let i = 0; i < 3; i++) {
    const r = await fetch(URL_GROQ, { method: 'POST', headers: { authorization: 'Bearer ' + clave, 'content-type': 'application/json' }, body: JSON.stringify({ model, messages: mensajes, max_completion_tokens: 3000, ...(/gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {}) }), signal: AbortSignal.timeout(120000) });
    if (r.ok) { const c = (await r.json()).choices?.[0]; if (c?.finish_reason === 'length') throw new Error('respuesta cortada'); return { model, s: c?.message?.content || '' }; }
    const m = (await r.json().catch(() => null))?.error?.message || ''; ultimo = new Error(`Groq respondió ${r.status}. ${m}`.slice(0, 220));
    if (r.status === 401 || r.status === 403) { ultimo.fatal = 'Groq rechazó la clave guardada en GitHub'; throw ultimo; }
    if (r.status === 429 || r.status >= 500) { const s = +r.headers.get('retry-after') || 30; if (s > 180) { ultimo.fatal = 'Groq llegó a su límite gratuito de hoy'; throw ultimo; } await espera(Math.min(s + 2, 180) * 1000 * (PAUSA ? 1 : 0)); continue; }
    break; // modelo retirado u otro rechazo: se prueba el siguiente
  }
  throw ultimo;
}

/** Artículos para hoy: temas distintos y al menos uno de noche. */
export function elegir(mapa, hoy, n) {
  const usados = new Set([...mapa.values()].filter(x => x.f === 'h').map(x => x.o)), r = [];
  const libres = [...mapa.values()].filter(x => x.f === 'w' && x.i && x.m >= 5 && x.m <= 40 && !usados.has(x.id)).map(x => [azar(hoy + x.id)() * (1 + Math.log10((x.v || 0) + 10) / 5), x]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  const toma = f => { const x = libres.find(i => !r.some(y => y.id === i.id) && f(i)); if (x) r.push(x); return x; };
  toma(i => NOCTURNOS.includes(i.k[0]));
  while (r.length < n && (toma(i => !r.some(y => y.k[0] === i.k[0])) || toma(() => true)));
  return r;
}

export async function relatos({ mapa, hoy, leerTexto, guardarTexto, porDia = 3, tope = 400 }) {
  const clave = (process.env.GROQ_API_KEY || '').trim(), inf = { clave: !!clave, nuevos: [], descartados: [] };
  if (!clave) return inf;
  const faltan = porDia - [...mapa.values()].filter(x => x.f === 'h' && x.n === hoy).length;
  if (faltan <= 0) { inf.nota = 'los de hoy ya estaban'; return inf; }
  let primera = true;
  for (const it of elegir(mapa, hoy, faltan + 2)) { // dos suplentes por si alguno se descarta
    if (inf.nuevos.length >= faltan) break;
    const b = await leerTexto(it.id); if (!b?.length) continue;
    const mensajes = [{ role: 'system', content: GUIA }, { role: 'user', content: pedido(it.t, comoFuente(b, LETRAS)) }], todo = `${it.t} ${it.d} ${comoFuente(b, 1e7)} ${b.filter(x => x[0] === 'i').map(x => x[4]).join(' ')}`;
    let motivo = '';
    for (let i = 0; i < 2; i++) try {
      if (!primera) await espera(PAUSA); primera = false;
      const { model, s } = await pedir(clave, i && motivo ? [...mensajes, { role: 'user', content: `Tu versión anterior tuvo estos problemas: ${motivo}. Escríbelo de nuevo completo, corrigiéndolos y usando solo datos de la fuente.` }] : mensajes);
      const x = leerRelato(s), fallas = revisar(x, todo); if (fallas.length) { motivo = fallas.join('; '); continue; }
      const id = 'h' + it.id.slice(1), h = { id, f: 'h', t: x.titulo, k: [...it.k], d: resumen(x.b), u: it.u, m: minutos(palabras(x.b)), n: hoy, o: it.id, ot: it.t, mo: model };
      for (const c of ['i', 'if', 'iw', 'ih']) if (it[c]) h[c] = it[c];
      await guardarTexto(id, { id, t: h.t, u: h.u, f: 'h', mo: model, b: x.b }); mapa.set(id, h); inf.nuevos.push(`${x.titulo} (${it.t})`); motivo = ''; break;
    } catch (e) { motivo = e.message; if (e.fatal) { inf.error = e.fatal; return inf; } }
    if (motivo) inf.descartados.push(`${it.t}: ${motivo}`);
  }
  const todos = [...mapa.values()].filter(x => x.f === 'h').sort((a, b) => a.n < b.n ? 1 : -1); for (const x of todos.slice(tope)) mapa.delete(x.id);
  return inf;
}
