/* Utilidades de interfaz. */
import { ICONOS } from './iconos.js';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function el(t, a = {}, ...h) {
  const [tag, ...cl] = t.split('.'); const e = document.createElement(tag || 'div'); if (cl.length) e.className = cl.join(' ');
  for (const k in a) { const v = a[k]; if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'style' && typeof v === 'object') { for (const p in v) if (p.startsWith('--')) e.style.setProperty(p, v[p]); else e.style[p] = v[p]; } else if (k in e && !['list', 'type', 'role'].includes(k) && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of h.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e;
}
export const icono = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONOS[n] || ''; return s; };
export const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
export const retrasar = (f, ms) => { let t; const g = (...a) => { clearTimeout(t); t = setTimeout(() => { t = null; f(...a); }, ms); }; g.ya = (...a) => { if (t) { clearTimeout(t); t = null; return f(...a); } }; return g; };
export const peso = b => (b < 1e6 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.0', '') + ' MB');
export const reloj = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
export const plural = (n, u, v) => `${n} ${n === 1 ? u : v}`;

const BASE = { transicion: 'fundido', animaciones: true, laser: { c: '#ff2d2d', g: 9 }, lapiz: { c: '#ef4444', g: 4 }, marcador: { c: '#facc15', g: 22 }, borrador: { g: 26 }, foco: 130, lupa: 2.4, soloPencil: null, reloj: true, vibrar: true, fugaz: false, trazos: true, pizarra: '#ffffff', formato: 0 };
let guardados = {}; try { guardados = JSON.parse(localStorage.getItem('atril.ajustes') || '{}'); } catch { /* sin almacenamiento */ }
export const aj = { ...structuredClone(BASE), ...guardados };
export function ajustar(c) { Object.assign(aj, c); try { localStorage.setItem('atril.ajustes', JSON.stringify(aj)); } catch { /* sin almacenamiento */ } }
export function vibrar(ms = 8) { if (aj.vibrar && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* sin soporte */ } }

let tAviso; export function avisar(t, o = {}) { const a = $('#aviso'); a.replaceChildren(el('span', {}, t)); if (o.accion) a.append(el('button', { onclick: () => { a.classList.remove('ver'); o.hacer(); } }, o.accion)); a.classList.toggle('mal', !!o.mal); a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), o.ms || (o.accion ? 6000 : 2800)); }
export function ocupar(t) { const o = $('#ocupado'); o.hidden = !t; if (t) $('span', o).textContent = t; }

/* Hoja modal. Devuelve una promesa con el valor de cierre. */
export function hoja(titulo, cuerpo, { ancha, clase } = {}) {
  return new Promise(ok => { const d = el('dialog.hoja' + (ancha ? '.ancha' : '') + (clase ? '.' + clase : '')); let r; const cerrar = v => { r = v; d.close(); }; const c = typeof cuerpo === 'function' ? cuerpo(cerrar) : cuerpo; d.append(el('header', {}, el('h2', {}, titulo), el('button.ic', { 'aria-label': 'Cerrar', onclick: () => cerrar() }, icono('cerrar'))), el('div.hc', {}, c)); d.addEventListener('close', () => { d.remove(); ok(r); }); d.addEventListener('click', e => { if (e.target === d) cerrar(); }); document.body.append(d); d.showModal(); });
}
export const confirmar = (t, d, si, mal = true) => hoja(t, c => el('div', {}, el('p', {}, d), el('div.pie', {}, el('button.bt', { onclick: () => c(false) }, 'Cancelar'), el('button.bt.' + (mal ? 'mal' : 'lleno'), { onclick: () => c(true) }, si))));
export const pedir = (t, v = '', o = {}) => hoja(t, c => { const i = el('input.campo', { type: o.type || 'text', value: v, placeholder: o.ej || '', autocomplete: 'off', autocapitalize: o.cap || 'sentences', spellcheck: 'false', enterkeyhint: 'done', inputmode: o.modo || 'text' }); setTimeout(() => { i.focus(); i.select(); }, 60); return el('form', { onsubmit: e => { e.preventDefault(); c(i.value); } }, o.nota && el('p', {}, o.nota), i, el('div.pie', {}, el('button.bt', { type: 'button', onclick: () => c() }, 'Cancelar'), el('button.bt.lleno', { type: 'submit' }, o.si || 'Guardar'))); });

/* Globo anclado a un botón. */
let globoAbierto = null; export function cerrarGlobo() { if (globoAbierto) { globoAbierto.remove(); globoAbierto = null; document.removeEventListener('pointerdown', fuera, true); } }
const fuera = e => { if (globoAbierto && !globoAbierto.contains(e.target)) { const m = globoAbierto.ancla && globoAbierto.ancla.contains(e.target); cerrarGlobo(); if (m) { e.stopPropagation(); const b = e.target.closest('button'); if (b) b.addEventListener('click', q => { q.stopImmediatePropagation(); q.preventDefault(); }, { capture: true, once: true }); } } };
export function globo(ancla, cuerpo, clase = '') { cerrarGlobo(); const g = el('div.globo' + (clase ? '.' + clase : ''), { role: 'menu' }, cuerpo); g.ancla = ancla; (ancla.closest('dialog') || document.body).append(g); const r = ancla.getBoundingClientRect(), b = g.getBoundingClientRect(); const x = limitar(r.left + r.width / 2 - b.width / 2, 10, innerWidth - b.width - 10); const arriba = r.top > innerHeight / 2; g.style.left = x + 'px'; if (arriba) g.style.bottom = innerHeight - r.top + 10 + 'px'; else g.style.top = r.bottom + 10 + 'px'; g.style.maxHeight = (arriba ? r.top : innerHeight - r.bottom) - 24 + 'px'; globoAbierto = g; document.addEventListener('pointerdown', fuera, true); return g; }
export const menu = (ancla, items) => globo(ancla, items.filter(Boolean).map(i => (i === '-' ? el('hr') : el('button.mi' + (i.mal ? '.mal' : ''), { role: 'menuitem', onclick: () => { cerrarGlobo(); i.f(); } }, i.ic && icono(i.ic), el('span', {}, i.t), i.d && el('small', {}, i.d)))), 'menu');

export async function compartir(bytes, nombre, tipo) {
  const f = new File([bytes], nombre, { type: tipo }); const bajar = () => { const u = URL.createObjectURL(f), a = el('a', { href: u, download: nombre }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); };
  const puede = navigator.canShare && navigator.canShare({ files: [f] }); await hoja('Archivo listo', c => el('div.listo', {}, el('p.nombre', {}, nombre), el('p.humo', {}, peso(f.size)), el('div.pie', {}, puede && el('button.bt.lleno', { onclick: async () => { try { await navigator.share({ files: [f] }); c(); } catch (e) { if (e.name !== 'AbortError') { bajar(); c(); } } } }, icono('compartir'), 'Compartir o guardar'), el('button.bt' + (puede ? '' : '.lleno'), { onclick: () => { bajar(); c(); } }, icono('bajar'), 'Descargar'))));
}
export const nombreLimpio = n => n.replace(/\.(pdf|pptx?|ppsx|pptm|potx)$/i, '').replace(/[\\/:*?"<>|&#'’]/g, ' ').replace(/\s+/g, ' ').trim() || 'Presentacion';
