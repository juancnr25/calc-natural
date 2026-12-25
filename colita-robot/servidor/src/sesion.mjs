/* Una conversación con la placa o con el simulador. Sigue el protocolo WebSocket de xiaozhi-esp32 2.6.1. */
import crypto from 'node:crypto';
import { DecodificadorOpus, CodificadorOpus, DetectorVoz, concatenar, aInt16, aBytes, nivelDb, TASA_ENTRADA, TASA_SALIDA, MS_TRAMA, MUESTRAS_SALIDA } from './audio.mjs';
import { Separador, EMOCIONES, sinTildes } from './texto.mjs';
import { instrucciones } from './personalidad.mjs';
import { NOMBRE, esInvento } from './ia.mjs';
import { log } from './registro.mjs';

const esperar = (ms, s) => new Promise((ok, no) => {
  if (s?.aborted) return no(s.reason);
  const t = setTimeout(() => { s?.removeEventListener('abort', f); ok(); }, ms), f = () => { clearTimeout(t); no(s.reason); };
  s?.addEventListener('abort', f, { once: true });
});
const SALUDOS = ['¡Dime!', 'Aquí estoy.', '¿Sí?', 'Te escucho.'];
const herramienta = (name, description, properties = {}, required = Object.keys(properties)) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });

export class Sesion {
  constructor({ ws, dispositivo, app }) {
    Object.assign(this, { ws, dispositivo, app, cfg: app.cfg, ia: app.ia, memoria: app.memoria });
    this.id = crypto.randomUUID(); this.modo = 'auto'; this.escuchando = false; this.hablando = false; this.ocupada = false;
    this.previo = []; this.voz = []; this.turno = null; this.mcp = { id: 0, espera: new Map(), herramientas: [], mapa: new Map() };
    this.entrada = null; this.listo = false; this.tramasMalas = 0;
    ws.on('message', (d, bin) => { try { bin ? this.alAudio(d) : this.alMensaje(JSON.parse(d.toString())); } catch (e) { log('aviso', 'Mensaje que no entendí: ' + e.message); } });
    ws.on('close', () => this.cerrar());
    ws.on('error', e => log('aviso', 'Conexión: ' + e.message));
    this.relojHola = setTimeout(() => { if (!this.listo) ws.close(1002, 'sin saludo'); }, 10000);
    this.tocar();
  }
  enviar(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ session_id: this.id, ...o })); }
  metrica(o) { if (this.caps?.metricas) this.enviar({ type: 'metricas', ...o }); }
  /* si nadie habla, se cierra sola: la placa vuelve a reposo y no gasta batería ni cupo */
  tocar() { clearTimeout(this.relojVacio); this.relojVacio = setTimeout(() => { if (this.ocupada || this.hablando) return this.tocar(); log('info', 'Cierro la charla por silencio.'); this.ws.close(1000, 'silencio'); }, this.cfg.segundos_sin_hablar * 1000); }

  alMensaje(m) {
    if (m.type === 'hello') return this.hola(m);
    if (!this.listo) return;
    if (m.type === 'listen') {
      if (m.state === 'start') { this.modo = ['auto', 'manual', 'realtime'].includes(m.mode) ? m.mode : 'auto'; this.empezarEscucha(); }
      else if (m.state === 'stop') this.finManual();
      else if (m.state === 'detect') this.alTexto(String(m.text || '').slice(0, 2000));
    } else if (m.type === 'abort') this.interrumpir('la placa lo pidió');
    else if (m.type === 'mcp') this.alMcp(m.payload || {});
    else if (m.type === 'voz_local' && m.state === 'fin') this.finVozLocal?.();
  }
  hola(m) {
    if (this.listo) return;
    clearTimeout(this.relojHola); this.listo = true;
    const a = m.audio_params || {}; this.caps = m.features || {}; this.pcm = a.format === 'pcm';
    this.decod = this.pcm ? null : new DecodificadorOpus(TASA_ENTRADA); this.codif = this.pcm ? null : new CodificadorOpus(TASA_SALIDA);
    this.vad = new DetectorVoz({ silencioMs: this.cfg.silencio_ms }); this.vadCorte = new DetectorVoz({ silencioMs: 400, inicioMs: 300, agresividad: 3 });
    this.enviar({ type: 'hello', version: 1, transport: 'websocket', audio_params: { format: this.pcm ? 'pcm' : 'opus', sample_rate: TASA_SALIDA, channels: 1, frame_duration: MS_TRAMA } });
    log('info', `${this.dispositivo.nombre} conectada (${this.pcm ? 'PCM' : 'Opus'}).`);
    if (this.caps.mcp) this.iniciarMcp().catch(e => log('aviso', 'Herramientas de la placa: ' + e.message));
  }

  /* ---------- escucha ---------- */
  empezarEscucha() { this.voz = []; this.previo = []; this.vad.reiniciar(); this.vadCorte.reiniciar(); this.escuchando = true; this.tocar(); }
  alAudio(d) {
    if (!this.listo || !this.escuchando) return;
    let x; try { x = this.pcm ? aInt16(d) : this.decod.decodificar(d); } catch { if (++this.tramasMalas === 1 || this.tramasMalas % 100 === 0) log('aviso', `Trama de audio dañada (${this.tramasMalas}).`); return; }
    if (this.modo === 'manual') { this.voz.push(x); if (this.voz.length > 1000) this.finManual(); return; }   // tope: 60 s
    if (this.ocupada) {   // ella piensa o habla
      if (this.modo !== 'realtime') return;
      this.guardarPrevio(x);
      if (this.vadCorte.agregar(x) === 'inicio') { const p = this.previo; this.interrumpir('te oí hablar'); this.empezarEscucha(); this.vad.hablando = true; this.vad.vozMs = 300; this.voz = p; }
      return;
    }
    const antes = this.vad.hablando, ev = this.vad.agregar(x);
    if (!antes && !this.vad.hablando && !ev) { this.guardarPrevio(x); return; }
    if (ev === 'inicio' || (!antes && this.vad.hablando)) { this.voz = this.previo; this.previo = []; this.metrica({ evento: 'voz' }); this.tocar(); }
    this.voz.push(x);
    if (ev === 'fin' || this.voz.length > 500) { const v = this.voz, ms = this.vad.vozMs; this.voz = []; this.vad.reiniciar(); this.alVoz(v, ms, Date.now() - this.cfg.silencio_ms); }
  }
  guardarPrevio(x) { this.previo.push(x); if (this.previo.length > 9) this.previo.shift(); }   // medio segundo antes de la primera sílaba
  finManual() {
    if (this.modo !== 'manual' || !this.escuchando) return;
    this.escuchando = false; const v = this.voz; this.voz = [];
    const x = v.length ? concatenar(v) : new Int16Array(0);
    if (x.length < TASA_ENTRADA * .3 || nivelDb(x) < -62) { this.metrica({ evento: 'nada', texto: 'No te escuché. Mantén el botón mientras hablas.' }); this.enviar({ type: 'tts', state: 'stop' }); return; }
    this.alVoz(v, x.length / 16, Date.now());
  }
  async alVoz(partes, vozMs, finVoz) {
    if (vozMs < 220) return;
    const t = this.nuevoTurno(); t.finVoz = finVoz;
    this.enviar({ type: 'llm', emotion: 'thinking', text: '🤔' });
    try {
      const ini = Date.now(), r = await this.ia.transcribir(concatenar(partes), t.s);
      t.oidoMs = Date.now() - ini;
      if (t.s.aborted) return;
      if (esInvento(r.texto, vozMs)) { log('info', 'Ruido sin palabras, sigo escuchando.'); this.metrica({ evento: 'nada', texto: 'Solo oí ruido.' }); this.soltar(t); this.enviar({ type: 'llm', emotion: 'neutral', text: '😐' }); if (this.modo === 'manual') this.enviar({ type: 'tts', state: 'stop' }); return; }
      log('info', `Tú: ${r.texto}  [${NOMBRE[r.prov]} ${t.oidoMs} ms]`);
      this.enviar({ type: 'stt', text: r.texto });
      await this.responder(r.texto, t);
    } catch (e) { await this.alError(e, t); }
  }
  async alTexto(texto) {
    if (!texto.trim()) return;
    const despertar = this.cfg.palabras_activacion.includes(sinTildes(texto));
    if (despertar && !this.cfg.saludo_al_despertar) return;
    const t = this.nuevoTurno(); t.finVoz = Date.now();
    try {
      if (despertar) { log('info', `Activación: ${texto}`); this.enviar({ type: 'llm', emotion: 'happy', text: '😊' }); const c = new ColaDeVoz(this, t); c.decir(SALUDOS[Math.floor(Math.random() * SALUDOS.length)]); await c.terminar(); this.soltar(t); }
      else { log('info', `Tú (texto): ${texto}`); this.enviar({ type: 'stt', text: texto }); await this.responder(texto, t); }
    } catch (e) { await this.alError(e, t); }
  }

  /* ---------- respuesta ---------- */
  nuevoTurno() { this.turno?.c.abort(new Error('turno nuevo')); if (this.hablando) { this.hablando = false; this.enviar({ type: 'tts', state: 'stop' }); } const c = new AbortController(); this.turno = { c, s: c.signal }; this.ocupada = true; return this.turno; }
  soltar(t) { if (this.turno !== t) return; this.turno = null; this.ocupada = false; this.vad.reiniciar(); this.vadCorte.reiniciar(); this.previo = []; this.voz = []; this.tocar(); }
  interrumpir(motivo) {
    const t = this.turno; if (!t) return;
    t.c.abort(new Error('interrumpida')); this.turno = null; this.ocupada = false;
    if (this.hablando) { this.hablando = false; this.enviar({ type: 'tts', state: 'stop' }); }
    log('info', `Colita se calló: ${motivo}.`); this.metrica({ evento: 'interrumpida' }); this.vad.reiniciar(); this.tocar();
  }
  herramientas() {
    const l = [
      herramienta('guardar_recuerdo', 'Guarda un dato para futuras conversaciones.', { texto: { type: 'string', description: 'El dato, en una frase corta' } }),
      herramienta('olvidar_recuerdo', 'Borra un recuerdo guardado.', { texto: { type: 'string', description: 'Palabras clave del recuerdo' } }),
      herramienta('terminar_conversacion', 'Cierra la conversación después de tu despedida.')
    ];
    if (this.ia.lista('tavily')) l.push(herramienta('buscar_web', 'Busca datos actuales en internet.', { consulta: { type: 'string', description: 'Consulta breve en español' } }));
    return [...l, ...this.mcp.herramientas];
  }
  async ejecutar(nombre, args, signal) {
    log('info', `Herramienta: ${nombre} ${JSON.stringify(args).slice(0, 120)}`); this.metrica({ evento: 'herramienta', texto: nombre });
    if (nombre === 'guardar_recuerdo') return this.memoria.recordar(args.texto);
    if (nombre === 'olvidar_recuerdo') return this.memoria.olvidar(args.texto);
    if (nombre === 'terminar_conversacion') { this.despedida = true; return 'Listo. Despídete en una frase si aún no lo hiciste.'; }
    if (nombre === 'buscar_web') return this.ia.buscarWeb(String(args.consulta || ''), signal);
    if (this.mcp.mapa.has(nombre)) return this.llamarPlaca(this.mcp.mapa.get(nombre), args);
    return 'Esa herramienta no existe.';
  }
  async responder(texto, t) {
    this.despedida = false;
    const hs = this.herramientas(), cola = new ColaDeVoz(this, t), sep = new Separador(); let dicho = '', ini = Date.now();
    const mensajes = [{ role: 'system', content: instrucciones(this.cfg, this.memoria, { herramientas: hs, placa: !this.caps.metricas }) }, ...this.memoria.reciente(), { role: 'user', content: texto }];
    const pasar = l => { for (const x of l) { if (x.emocion) { const [e, ic] = EMOCIONES[x.emocion]; this.enviar({ type: 'llm', emotion: e, text: ic }); this.metrica({ evento: 'emocion', texto: x.emocion }); } else { dicho += (dicho ? ' ' : '') + x.frase; cola.decir(x.frase); } } };
    try {
      for await (const ev of this.ia.conversar(mensajes, { herramientas: hs.map(({ placa, ...h }) => h), ejecutar: (n, a, s) => this.ejecutar(n, a, s), signal: t.s, alUsar: q => { t.quien ||= q; } })) {
        if (!t.menteMs) t.menteMs = Date.now() - ini;
        pasar(sep.agregar(ev.texto));
      }
      pasar(sep.fin());
      if (!dicho) { dicho = this.despedida ? '¡Hasta luego!' : 'Me quedé sin palabras. ¿Me lo repites?'; cola.decir(dicho); }
      await cola.terminar();
    } catch (e) { if (t.s.aborted && cola.dichas.length) this.memoria.anotar(texto, cola.dichas.join(' ') + ' (me interrumpiste)'); throw e; }
    log('info', `Colita: ${dicho}  [${t.quien ? NOMBRE[t.quien[0]] : '?'} ${t.menteMs} ms]`);
    this.memoria.anotar(texto, dicho); this.soltar(t);
    if (this.despedida) { await esperar(300); this.ws.close(1000, 'despedida'); }
  }
  async alError(e, t) {
    if (t.s.aborted) return;
    log('error', e.message); this.metrica({ evento: 'error', texto: e.message });
    const aviso = !this.ia.tiene('mente') || !this.ia.tiene('oido') ? 'Me falta una clave de inteligencia artificial. Agrégala en el panel.' : 'Se me cortó la conexión. Repítelo en un momento.';
    try { this.enviar({ type: 'llm', emotion: 'sad', text: '😢' }); const c = new ColaDeVoz(this, t); c.decir(aviso); await c.terminar(); } catch {}
    this.soltar(t);
  }

  /* ---------- herramientas de la placa (MCP) ---------- */
  pedirMcp(method, params) {
    const id = ++this.mcp.id;
    return new Promise((ok, no) => {
      const r = setTimeout(() => { this.mcp.espera.delete(id); no(new Error('la placa no respondió')); }, 8000);
      this.mcp.espera.set(id, { ok: v => { clearTimeout(r); ok(v); }, no: e => { clearTimeout(r); no(e); } });
      this.enviar({ type: 'mcp', payload: { jsonrpc: '2.0', id, method, params } });
    });
  }
  alMcp(p) { const w = this.mcp.espera.get(p.id); if (!w) return; this.mcp.espera.delete(p.id); p.error ? w.no(new Error(p.error.message || 'error de la placa')) : w.ok(p.result || {}); }
  async iniciarMcp() {
    await this.pedirMcp('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'colita', version: '1.0' } });
    this.enviar({ type: 'mcp', payload: { jsonrpc: '2.0', method: 'notifications/initialized' } });
    let cursor = ''; const todas = [];
    for (let i = 0; i < 10; i++) { const r = await this.pedirMcp('tools/list', { cursor, withUserTools: false }); todas.push(...(r.tools || [])); cursor = r.nextCursor || ''; if (!cursor) break; }
    for (const h of todas.slice(0, 30)) {
      const n = h.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64); this.mcp.mapa.set(n, h.name);
      const e = h.inputSchema || {};
      this.mcp.herramientas.push({ type: 'function', placa: true, function: { name: n, description: String(h.description || h.name).slice(0, 700), parameters: { type: 'object', properties: e.properties || {}, required: e.required || [] } } });
    }
    log('info', `La placa ofrece ${todas.length} controles.`);
  }
  async llamarPlaca(name, args) { const r = await this.pedirMcp('tools/call', { name, arguments: args }); const t = (r.content || []).map(c => c.text).filter(Boolean).join('\n'); return (r.isError ? 'Error: ' : '') + (t || 'hecho'); }

  cerrar() {
    if (this.cerrada) return; this.cerrada = true;
    clearTimeout(this.relojVacio); clearTimeout(this.relojHola); this.turno?.c.abort(new Error('cerrada')); this.turno = null;
    for (const w of this.mcp.espera.values()) w.no(new Error('conexión cerrada')); this.mcp.espera.clear();
    this.decod?.cerrar(); this.codif?.cerrar(); this.codif = null; this.vad?.cerrar(); this.vadCorte?.cerrar(); this.listo = false;
    this.app.sesiones.delete(this); log('info', `${this.dispositivo.nombre} desconectada.`);
  }
}

/* Reproduce frases en orden. Pide la voz de la frase siguiente mientras suena la actual y envía el audio al ritmo en que se escucha. */
class ColaDeVoz {
  constructor(s, t) {
    this.s = s; this.t = t; this.frases = []; this.dichas = []; this.fin = false; this.despertar = null; this.resto = new Int16Array(0);
    this.adelanto = s.modo === 'realtime' ? 360 : 900;   // la placa guarda 1200 ms como máximo; menos adelanto permite callarla rápido
    this.local = s.caps.voz_local && (s.caps.voz_local === 'siempre' || !s.ia.tiene('voz'));
    this.trabajo = this.correr(); this.trabajo.catch(() => {});
  }
  decir(texto) { this.frases.push({ texto, trozos: null }); this.adelantar(); this.despertar?.(); }
  adelantar() { for (const f of this.frases.slice(0, 2)) if (!f.trozos) f.trozos = this.local ? 'local' : this.pedir(f.texto); }
  pedir(texto) {
    const q = { l: [], fin: false, error: null, avisar: null };
    (async () => { try { for await (const x of this.s.ia.sintetizar(texto, this.t.s)) { q.l.push(x); q.avisar?.(); } } catch (e) { q.error = e; } q.fin = true; q.avisar?.(); })();
    return q;
  }
  terminar() { this.fin = true; this.despertar?.(); return this.trabajo; }
  abrir() {
    if (this.abierta) return; this.abierta = true; this.s.hablando = true; this.reloj = performance.now(); this.enviado = 0;
    this.s.enviar({ type: 'tts', state: 'start' });
    const t = this.t; this.s.metrica({ evento: 'tiempos', oido: t.oidoMs || 0, mente: t.menteMs || 0, total: Date.now() - t.finVoz, quien: t.quien ? `${NOMBRE[t.quien[0]]} · ${t.quien[1]}` : '' });
  }
  async correr() {
    const sg = this.t.s;
    for (;;) {
      while (!this.frases.length) { if (this.fin) { await this.cerrar(); return; } await new Promise(ok => { this.despertar = ok; sg.addEventListener('abort', ok, { once: true }); }); this.despertar = null; if (sg.aborted) throw sg.reason; }
      const f = this.frases[0]; this.adelantar();
      if (f.trozos === 'local') await this.decirLocal(f.texto);
      else {
        const q = f.trozos; let primero = true;
        for (;;) {
          while (!q.l.length && !q.fin) { await new Promise(ok => { q.avisar = ok; sg.addEventListener('abort', ok, { once: true }); }); if (sg.aborted) throw sg.reason; }
          if (sg.aborted) throw sg.reason;
          if (!q.l.length) break;
          if (primero) { primero = false; this.abrir(); this.s.enviar({ type: 'tts', state: 'sentence_start', text: f.texto }); }
          await this.emitir(q.l.shift());
        }
        if (primero && q.error) {   // ningún proveedor dio voz: habla el celular, o al menos se lee en pantalla
          if (this.s.caps.voz_local) { this.local = true; await this.decirLocal(f.texto); }
          else { this.abrir(); this.s.enviar({ type: 'tts', state: 'sentence_start', text: f.texto }); await esperar(Math.min(6000, 900 + f.texto.length * 55), sg); }
        } else await this.emitir(new Int16Array(TASA_SALIDA * .12));   // respiro entre frases
      }
      this.dichas.push(f.texto); this.frases.shift();
    }
  }
  async decirLocal(texto) {
    this.abrir(); this.s.enviar({ type: 'tts', state: 'sentence_start', text: texto, voz_local: true });
    const fin = new Promise(ok => { this.s.finVozLocal = ok; });
    await Promise.race([fin, esperar(4000 + texto.length * 110, this.t.s)]); this.s.finVozLocal = null;
  }
  async emitir(pcm) {
    const x = this.resto.length ? concatenar([this.resto, pcm]) : pcm; let i = 0;
    for (; i + MUESTRAS_SALIDA <= x.length; i += MUESTRAS_SALIDA) await this.trama(x.subarray(i, i + MUESTRAS_SALIDA));
    this.resto = x.slice(i);
  }
  async trama(x) {
    let t = performance.now(); if (this.reloj + this.enviado < t) this.reloj = t - this.enviado;   // hubo un hueco: el reloj se corre
    const falta = this.reloj + this.enviado - this.adelanto - t; if (falta > 4) await esperar(falta, this.t.s);
    if (this.t.s.aborted) throw this.t.s.reason;
    if (this.s.ws.readyState !== 1) throw new Error('conexión cerrada');
    this.s.ws.send(this.s.pcm ? aBytes(x.slice()) : this.s.codif.codificar(x), { binary: true }); this.enviado += MS_TRAMA;
  }
  async cerrar() {
    if (!this.abierta) return;
    if (this.resto.length) { const x = new Int16Array(MUESTRAS_SALIDA); x.set(this.resto); this.resto = new Int16Array(0); await this.trama(x); }
    const falta = this.reloj + this.enviado - performance.now(); if (falta > 0) await esperar(falta, this.t.s);
    this.s.hablando = false; this.s.enviar({ type: 'tts', state: 'stop' });
  }
}
