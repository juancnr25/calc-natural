/* Lectura en voz alta por párrafos. En el APK habla el motor de Android; en el navegador, el del sistema. */
const nativo = () => window.AndroidCordel?.hablar;
export const hayVoz = () => !!nativo() || 'speechSynthesis' in window;
let turno = 0, fin = null, keep;

function vozEspanol() {
  const v = speechSynthesis.getVoices().filter(x => /^es/i.test(x.lang));
  const p = ['es-PE', 'es-US', 'es-MX', 'es-419', 'es-CO', 'es-AR', 'es-CL', 'es-ES'];
  return v.sort((a, b) => (/natural|neural|enhanced|premium|google/i.test(b.name) - /natural|neural|enhanced|premium|google/i.test(a.name)) || ((p.indexOf(a.lang.replace('_', '-')) + 99) % 99) - ((p.indexOf(b.lang.replace('_', '-')) + 99) % 99))[0];
}
if ('speechSynthesis' in window) speechSynthesis.getVoices();

/** Frases de hasta 220 letras: Chrome corta los textos largos a los 15 segundos. */
export function frases(t, max = 220) {
  const r = []; let a = '';
  for (const f of t.replace(/\s+/g, ' ').match(/[^.!?…;:]+[.!?…;:]*["»”)]*\s*/g) || [t]) {
    let x = f; if ((a + x).length > max && a) { r.push(a.trim()); a = ''; }
    while (x.length > max) { let c = x.lastIndexOf(',', max); if (c < 60) c = x.lastIndexOf(' ', max); if (c < 1) c = max; r.push(x.slice(0, c + 1).trim()); x = x.slice(c + 1); }
    a += x;
  }
  if (a.trim()) r.push(a.trim()); return r.filter(x => /[\p{L}\p{N}]/u.test(x));
}
window.__vozFin = (id, ok) => { if (+id === turno && fin) { const f = fin; fin = null; f(ok !== false); } };

function decir(t, vel) {
  const mio = ++turno;
  return new Promise(ok => {
    fin = ok;
    if (nativo()) { window.AndroidCordel.hablar(t, vel, String(mio)); return; }
    const u = new SpeechSynthesisUtterance(t), v = vozEspanol(); if (v) u.voice = v; u.lang = v?.lang || 'es-MX'; u.rate = vel;
    u.onend = () => window.__vozFin(mio, true); u.onerror = e => window.__vozFin(mio, e.error === 'interrupted' || e.error === 'canceled' ? true : false);
    keep = u; speechSynthesis.speak(u); // keep evita que Safari descarte la frase antes de avisar el final
  });
}
export function callar() { turno++; const f = fin; fin = null; if (nativo()) window.AndroidCordel.callar(); else if ('speechSynthesis' in window) speechSynthesis.cancel(); f?.(null); }

/** textos: [{i, t}] ; alEmpezar(i) se llama al iniciar cada párrafo. Devuelve 'fin', 'alto' o 'error'. */
export async function leer(textos, desde, vel, alEmpezar, sigue) {
  let fallos = 0;
  for (const x of textos) {
    if (x.i < desde) continue; if (!sigue()) return 'alto'; alEmpezar(x.i);
    for (const f of frases(x.t)) { if (!sigue()) return 'alto'; const r = await decir(f, vel()); if (!sigue() || r === null) return 'alto'; if (r === false && ++fallos > 2) return 'error'; if (r) fallos = 0; }
  }
  return 'fin';
}
