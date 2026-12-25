/* Memoria de Colita: recuerdos que pide guardar y la conversación reciente. Vive en datos/memoria.json. */
import { leerJson, guardarJson } from './config.mjs';
const MAX_RECUERDOS = 80, MAX_TURNOS = 16, VIGENCIA = 6 * 3600e3;

export class Memoria {
  constructor() { const m = leerJson('memoria.json', {}); this.recuerdos = m.recuerdos || []; this.charla = m.charla || []; this.t = m.t || 0; }
  guardar() { guardarJson('memoria.json', { recuerdos: this.recuerdos, charla: this.charla, t: this.t }); }
  recordar(texto) {
    const s = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 240); if (!s) return 'No había nada que guardar.';
    if (!this.recuerdos.some(r => r.toLowerCase() === s.toLowerCase())) { this.recuerdos.push(s); if (this.recuerdos.length > MAX_RECUERDOS) this.recuerdos.shift(); this.guardar(); }
    return 'Guardado.';
  }
  olvidar(texto) {
    const q = String(texto || '').toLowerCase().trim(); if (!q) return 'No entendí qué olvidar.';
    const palabras = q.split(/\W+/u).filter(p => p.length > 3); const antes = this.recuerdos.length;
    this.recuerdos = this.recuerdos.filter(r => { const x = r.toLowerCase(); return !(x.includes(q) || (palabras.length && palabras.every(p => x.includes(p)))); });
    this.guardar(); return antes === this.recuerdos.length ? 'No encontré ese recuerdo.' : `Olvidé ${antes - this.recuerdos.length} recuerdo(s).`;
  }
  reciente() { return Date.now() - this.t < VIGENCIA ? this.charla : []; }
  anotar(usuario, colita) { this.charla = [...this.reciente(), { role: 'user', content: usuario }, { role: 'assistant', content: colita }].slice(-MAX_TURNOS); this.t = Date.now(); this.guardar(); }
  borrarCharla() { this.charla = []; this.guardar(); }
  borrarTodo() { this.recuerdos = []; this.charla = []; this.guardar(); }
}
