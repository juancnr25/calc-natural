/* Instalar Atril como app en Windows, Mac, ChromeOS y Android (Chrome y Edge). En iPad se instala desde Compartir. */
let ev = null; const oyen = new Set(), avisa = () => oyen.forEach(f => f());
export const esIOS = /iP(ad|hone|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const esMovil = esIOS || /Android/i.test(navigator.userAgent);
export const equipo = esIOS ? (/iPhone/.test(navigator.userAgent) ? 'iPhone' : 'iPad') : 'equipo';
export const instalada = () => ['standalone', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;
export const puedeInstalar = () => !!ev && !instalada();
export const alCambiar = f => oyen.add(f);
export async function instalar() { const e = ev; if (!e) return false; ev = null; e.prompt(); const { outcome } = await e.userChoice; avisa(); return outcome === 'accepted'; }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; avisa(); });
addEventListener('appinstalled', () => { ev = null; avisa(); });
