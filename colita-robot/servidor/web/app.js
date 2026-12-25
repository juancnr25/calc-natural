/* Simulador de la placa: habla el mismo protocolo que el firmware xiaozhi-esp32 2.6.1 */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const pref = { leer: (k, d) => { try { return localStorage.getItem('robot-' + k) ?? d; } catch { return d; } }, poner: (k, v) => { try { localStorage.setItem('robot-' + k, v); } catch {} } };
const vibrar = ms => { if (pref.leer('vibrar', '1') === '1') navigator.vibrate?.(ms); };
const crear = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };
let tb; const brindis = t => { const b = $('#brindis'); b.textContent = t; b.classList.add('ver'); clearTimeout(tb); tb = setTimeout(() => b.classList.remove('ver'), 3200); };
async function api(ruta, cuerpo) {
  const r = await fetch(ruta, cuerpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) } : { cache: 'no-store' });
  const j = await r.json().catch(() => ({})); if (!r.ok && r.status !== 422) throw new Error(j.error || 'El servidor respondió ' + r.status); return j;
}

/* ================= pantalla de la placa ================= */
const gata = $('#mascot'); let emo = '', tEmo;
const ESTADOS = { reposo: 'En reposo', conectando: 'Conectando…', escucha: 'Escuchando…', piensa: 'Pensando…', habla: 'Hablando…' };
let estado = 'reposo';
function pintar(e = estado) {
  estado = e; $('#estado').textContent = ESTADOS[e];
  gata.classList.toggle('sleep', e === 'reposo'); gata.classList.toggle('listening', e === 'escucha'); gata.classList.toggle('thinking', e === 'piensa'); gata.classList.toggle('speaking', e === 'habla');
  if (e === 'escucha' || e === 'piensa' || e === 'reposo') emocion('');
  const b = $('#hablar'), t = $('#hablarTxt'); b.classList.toggle('oye', e === 'escucha' && (modo !== 'manual' || presionado)); b.classList.toggle('habla', e === 'habla');
  t.textContent = modo === 'manual' ? (presionado ? 'Suelta para enviar' : e === 'habla' ? 'Mantén para interrumpir' : 'Mantén y habla') : P.ws ? 'Terminar charla' : 'Empezar charla';
}
function emocion(n) { clearTimeout(tEmo); if (emo) gata.classList.remove('emo-' + emo); emo = n && n !== 'neutral' ? n : ''; if (emo) { gata.classList.add('emo-' + emo); tEmo = setTimeout(() => emocion(''), 4500); } }
const sub = (t, c = '') => { const s = $('#subtitulo'); s.textContent = t; s.className = c; };
function charla(clase, quien, texto) { const l = $('#charla'), li = crear('li', { className: clase }); if (quien) li.append(crear('b', { textContent: quien })); li.append(texto); l.prepend(li); while (l.children.length > 40) l.lastChild.remove(); return li; }
const reloj = () => { $('#hora').textContent = new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false }); }; reloj(); setInterval(reloj, 5000);
navigator.getBattery?.().then(b => { const f = () => { $('#bateria').textContent = Math.round(b.level * 100) + '%'; }; f(); b.addEventListener('levelchange', f); }).catch(() => {});

/* ================= audio ================= */
const Voz = {   // reproduce lo que manda el servidor
  ctx: null, gan: null, t: 0, fuentes: new Set(), vol: +pref.leer('vol', 80),
  async abrir() { this.ctx ||= new AudioContext({ latencyHint: 'interactive' }); if (!this.gan) { this.gan = this.ctx.createGain(); this.gan.connect(this.ctx.destination); this.volumen(this.vol); } if (this.ctx.state !== 'running') await this.ctx.resume(); },
  volumen(v) { this.vol = Math.max(0, Math.min(100, v)); pref.poner('vol', this.vol); if (this.gan) this.gan.gain.value = (this.vol / 100) ** 1.6; },
  sonar(x, tasa) {
    if (!this.ctx) return; const b = this.ctx.createBuffer(1, x.length, tasa); b.copyToChannel(x, 0);
    const f = this.ctx.createBufferSource(); f.buffer = b; f.connect(this.gan); const a = this.ctx.currentTime; if (this.t < a + .02) this.t = a + .09;   // colchón de 90 ms contra cortes
    f.start(this.t); this.t += b.duration; this.fuentes.add(f); f.onended = () => this.fuentes.delete(f);
  },
  callar() { for (const f of this.fuentes) { try { f.stop(); } catch {} } this.fuentes.clear(); this.t = 0; Habla.callar(); },
  pendiente() { return this.ctx ? Math.max(0, this.t - this.ctx.currentTime) * 1000 : 0; }
};
const Habla = {   // voz del propio teléfono
  voz() { const v = speechSynthesis.getVoices().filter(x => /^es/i.test(x.lang)); const o = ['es-PE', 'es-US', 'es-MX', 'es-419', 'es-CO']; return v.sort((a, b) => (o.indexOf(a.lang.replace('_', '-')) + 99) % 99 - (o.indexOf(b.lang.replace('_', '-')) + 99) % 99)[0]; },
  decir(t) { return new Promise(ok => { if (!('speechSynthesis' in window)) return setTimeout(ok, 900 + t.length * 55); const u = new SpeechSynthesisUtterance(t); const v = this.voz(); if (v) u.voice = v; u.lang = v?.lang || 'es-US'; u.pitch = 1.25; u.rate = 1.03; u.volume = Voz.vol / 100; u.onend = u.onerror = () => { this.u = null; ok(); }; this.u = u; speechSynthesis.speak(u); }); },   // se guarda la referencia: Chrome la borra a mitad de frase
  callar() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
};
if ('speechSynthesis' in window) speechSynthesis.getVoices();

const Opus = {   // el celular codifica igual que la placa; si el navegador no puede, viaja audio sin comprimir
  async sirve() {
    if (this.ok !== undefined) return this.ok;
    try { this.cfg = { codec: 'opus', sampleRate: 16000, numberOfChannels: 1, bitrate: 24000, opus: { frameDuration: 60000 } };
      this.ok = !!(window.AudioEncoder && window.AudioDecoder && (await AudioEncoder.isConfigSupported(this.cfg)).supported && (await AudioDecoder.isConfigSupported({ codec: 'opus', sampleRate: 24000, numberOfChannels: 1 })).supported); } catch { this.ok = false; }
    return this.ok;
  },
  codificador(alSalir) { const e = new AudioEncoder({ output: c => { const b = new Uint8Array(c.byteLength); c.copyTo(b); alSalir(b); }, error: x => console.warn(x) }); e.configure(this.cfg); let t = 0; return { dar(x) { if (e.state !== 'configured') return; const d = new AudioData({ format: 'f32-planar', sampleRate: 16000, numberOfFrames: x.length, numberOfChannels: 1, timestamp: t, data: x }); t += 60000; e.encode(d); d.close(); }, cerrar() { try { e.close(); } catch {} } }; },
  decodificador(alSalir) { const d = new AudioDecoder({ output: a => { const x = new Float32Array(a.numberOfFrames); a.copyTo(x, { planeIndex: 0, format: 'f32-planar' }); alSalir(x, a.sampleRate); a.close(); }, error: x => console.warn(x) }); d.configure({ codec: 'opus', sampleRate: 24000, numberOfChannels: 1 }); let t = 0; return { dar(b) { if (d.state !== 'configured') return; d.decode(new EncodedAudioChunk({ type: 'key', timestamp: t, data: b })); t += 60000; }, cerrar() { try { d.close(); } catch {} } }; }
};
const Mic = {
  async abrir() {
    if (this.nodo) { if (this.ctx.state !== 'running') await this.ctx.resume(); return; }
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Abre esta página en Chrome desde http://localhost para usar el micrófono.');
    try { this.flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Chrome no tiene permiso de micrófono. Actívalo en el candado de la barra de direcciones.' : e.name === 'NotFoundError' ? 'No encontré un micrófono.' : 'Otra app está usando el micrófono.'); }
    this.ctx = new AudioContext({ sampleRate: 16000, latencyHint: 'interactive' }); await this.ctx.audioWorklet.addModule('captura.js');
    this.nodo = new AudioWorkletNode(this.ctx, 'captura', { numberOfOutputs: 0 }); this.nodo.port.onmessage = e => this.alOir?.(e.data);
    this.ctx.createMediaStreamSource(this.flujo).connect(this.nodo); if (this.ctx.state !== 'running') await this.ctx.resume();
  },
  cerrar() { this.flujo?.getTracks().forEach(t => t.stop()); this.ctx?.close().catch(() => {}); this.nodo = this.ctx = this.flujo = null; }
};

/* ================= la placa ================= */
const id = (() => { let v = pref.leer('id', ''); if (!/^simulador-[a-z0-9]{8}$/.test(v)) { v = 'simulador-' + [...crypto.getRandomValues(new Uint8Array(8))].map(b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); pref.poner('id', v); } return v; })();
let modo = pref.leer('modo', 'manual'), presionado = false, brillo = +pref.leer('brillo', 100), burbuja = null;
const P = {
  ws: null, listo: null, captando: false,
  async conectar() {
    if (this.listo) return this.listo;
    return this.listo = (async () => {
      pintar('conectando'); const conOpus = await Opus.sirve();
      const o = await fetch('/xiaozhi/ota/', { method: 'POST', headers: { 'device-id': id, 'content-type': 'application/json' }, body: JSON.stringify({ application: { version: 'simulador' }, board: { type: 'simulador' } }) }).then(r => r.json());
      if (!o.websocket) throw new Error('El servidor no dio acceso.');
      const u = new URL(o.websocket.url); u.searchParams.set('device-id', id); u.searchParams.set('token', o.websocket.token);
      const ws = new WebSocket(u); ws.binaryType = 'arraybuffer'; this.ws = ws; this.conOpus = conOpus;
      await new Promise((ok, no) => {
        const r = setTimeout(() => { no(new Error('El servidor no saludó a tiempo.')); ws.close(); }, 10000);
        ws.onopen = () => this.enviar({ type: 'hello', version: 1, features: { mcp: true, metricas: true, voz_local: pref.leer('voz', 'telefono') === 'telefono' ? 'siempre' : true }, transport: 'websocket', audio_params: { format: conOpus ? 'opus' : 'pcm', sample_rate: 16000, channels: 1, frame_duration: 60 } });
        ws.onmessage = e => { if (typeof e.data === 'string') { const m = JSON.parse(e.data); if (m.type === 'hello') { clearTimeout(r); ok(); } else this.alMensaje(m); } else this.alAudio(e.data); };
        ws.onclose = e => { clearTimeout(r); no(new Error('Se cerró la conexión.')); if (this.ws === ws) this.alCerrar(e); };
      });
      if (conOpus) { this.cod = Opus.codificador(b => ws.readyState === 1 && ws.send(b)); this.dec = Opus.decodificador((x, t) => this.sonando && Voz.sonar(x, t)); }
      navigator.wakeLock?.request('screen').then(l => { this.luz = l; }).catch(() => {});
    })().catch(e => { this.listo = null; this.ws = null; pintar('reposo'); throw e; });
  },
  enviar(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); },
  alCerrar(e) { this.ws = this.listo = null; this.captando = false; this.sonando = false; this.cod?.cerrar(); this.dec?.cerrar(); this.cod = this.dec = null; Mic.cerrar(); Habla.callar(); this.luz?.release().catch(() => {}); this.luz = null; presionado = false; burbuja = null; if (this.motivo !== 'cambio') sub(e.reason === 'silencio' ? 'Me dormí. Tócame para seguir.' : ''); this.motivo = ''; pintar('reposo'); },
  cerrar(r = 'usuario') { this.motivo = r; this.ws?.close(1000, r); },
  alOir(x) {
    if (!this.captando || !this.ws || this.ws.bufferedAmount > 200000) return;
    if (this.cod) this.cod.dar(x); else { const y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.max(-1, Math.min(1, x[i])) * 32767; this.ws.send(y.buffer); }
  },
  alAudio(b) { if (!this.sonando) return; if (this.dec) this.dec.dar(b); else { const y = new Int16Array(b), x = new Float32Array(y.length); for (let i = 0; i < y.length; i++) x[i] = y[i] / 32768; Voz.sonar(x, 24000); } },
  escuchar() { this.enviar({ type: 'listen', state: 'start', mode: modo }); this.captando = true; pintar('escucha'); },
  async alMensaje(m) {
    if (m.type === 'stt') { sub(m.text, 'tuyo'); charla('tu', 'Tú', m.text); pintar('piensa'); burbuja = null; }
    else if (m.type === 'llm' && m.emotion === 'thinking') { if (estado !== 'habla') pintar('piensa'); }
    else if (m.type === 'tts' && m.state === 'start') { Voz.callar(); this.sonando = true; if (modo !== 'realtime') this.captando = false; pintar('habla'); burbuja = null; if (emoPend) emocion(emoPend); emoPend = ''; }
    else if (m.type === 'tts' && m.state === 'sentence_start') {
      sub(m.text); if (!burbuja) { burbuja = charla('ella', 'Colita', m.text); } else burbuja.append(' ' + m.text);
      if (m.voz_local) { const w = this.ws; await Habla.decir(m.text); if (this.ws === w) this.enviar({ type: 'voz_local', state: 'fin' }); }
    }
    else if (m.type === 'tts' && m.state === 'stop') { const corte = this.cortada; this.cortada = false; if (!corte) await new Promise(r => setTimeout(r, Math.min(700, Voz.pendiente()))); this.sonando = false; if (corte) Voz.callar(); if (!this.ws) return; if (modo === 'manual') { if (!presionado) pintar('escucha'), $('#estado').textContent = 'Lista'; } else this.escuchar(); }
    else if (m.type === 'metricas') this.metrica(m);
    else if (m.type === 'mcp') this.mcp(m.payload);
    else if (m.type === 'alert') brindis(m.message || m.status);
  },
  metrica(m) {
    if (m.evento === 'tiempos') { const s = v => (v / 1000).toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s'; const t = $('#tiempos'); t.replaceChildren(crear('span', {}, 'Tardó ', crear('b', { textContent: s(m.total) }), ` en hablar${m.oido ? ` · oído ${s(m.oido)}` : ''}${m.mente ? ` · mente ${s(m.mente)}` : ''}`, m.quien ? crear('br') : '', m.quien || '', m.quien ? ` · ${this.conOpus ? 'Opus' : 'PCM'}` : '')); }
    else if (m.evento === 'emocion') { if (estado === 'habla') emocion(m.texto); else emoPend = m.texto; }
    else if (m.evento === 'interrumpida') { this.cortada = true; Voz.callar(); }
    else if (m.evento === 'herramienta') charla('accion', '', 'Usó ' + m.texto.replace(/_/g, ' '));
    else if (m.evento === 'nada') { sub(m.texto); if (estado === 'piensa') pintar('escucha'); }
    else if (m.evento === 'error') { charla('error', 'Falla', m.texto); cargarEstado(); }
  },
  /* los mismos controles que ofrece la placa, para probar "sube el volumen" */
  mcp(p) {
    if (p.id === undefined) return; const ok = r => this.enviar({ type: 'mcp', payload: { jsonrpc: '2.0', id: p.id, result: r } });
    if (p.method === 'initialize') return ok({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'simulador', version: '1' } });
    const num = d => ({ type: 'object', properties: { [d]: { type: 'integer', minimum: 0, maximum: 100 } }, required: [d] });
    if (p.method === 'tools/list') return ok({ tools: [
      { name: 'self.get_device_status', description: 'Estado del aparato: volumen, brillo y batería. Úsalo antes de cambiar un valor relativo.', inputSchema: { type: 'object', properties: {} } },
      { name: 'self.audio_speaker.set_volume', description: 'Fija el volumen del parlante, de 0 a 100.', inputSchema: num('volume') },
      { name: 'self.screen.set_brightness', description: 'Fija el brillo de la pantalla, de 0 a 100.', inputSchema: num('brightness') } ] });
    if (p.method === 'tools/call') { const a = p.params.arguments || {}; let r = 'true';
      if (p.params.name === 'self.audio_speaker.set_volume') { Voz.volumen(+a.volume); brindis('Volumen ' + Voz.vol); }
      else if (p.params.name === 'self.screen.set_brightness') { ponerBrillo(+a.brightness); brindis('Brillo ' + brillo); }
      else r = JSON.stringify({ audio_speaker: { volume: Voz.vol }, screen: { brightness: brillo }, battery: $('#bateria').textContent });
      ok({ content: [{ type: 'text', text: r }], isError: false }); }
  }
};
let emoPend = '';
function ponerBrillo(v) { brillo = Math.max(0, Math.min(100, v || 0)); pref.poner('brillo', brillo); $('#lcd').style.filter = `brightness(${(.15 + brillo / 100 * .85).toFixed(2)})`; } ponerBrillo(brillo);
Mic.alOir = x => P.alOir(x);

/* ================= controles ================= */
const AYUDA = { manual: 'Mantén el botón mientras hablas y suelta para enviar.', auto: 'Habla cuando quieras. Ella detecta tu pausa y vuelve a escuchar al terminar.', realtime: 'Puedes cortarla hablando encima, como en la Waveshare. Con parlante alto, usa audífonos.' };
function ponerModo(m) { modo = AYUDA[m] ? m : 'manual'; pref.poner('modo', modo); $$('#modos button').forEach(b => { const s = b.dataset.modo === modo; b.setAttribute('aria-checked', s); b.tabIndex = s ? 0 : -1; }); $('#ayudaModo').textContent = AYUDA[modo]; if (P.ws) P.cerrar('cambio'); pintar(); }
$$('#modos button').forEach(b => b.onclick = () => { vibrar(12); ponerModo(b.dataset.modo); });
$('#modos').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const l = $$('#modos button'), i = (l.findIndex(b => b.dataset.modo === modo) + d + 3) % 3; ponerModo(l[i].dataset.modo); l[i].focus(); };
const falla = e => { sub(e.message, 'mal'); brindis(e.message); pintar('reposo'); };
const bot = $('#hablar');
async function bajar(e) {
  if (modo !== 'manual' || presionado) return; e.preventDefault?.(); presionado = true; vibrar(25); if (e.pointerId !== undefined) try { bot.setPointerCapture(e.pointerId); } catch {}
  try {
    await Voz.abrir(); await Mic.abrir(); await P.conectar();
    if (!presionado) { sub('Mantén el botón mientras hablas.'); pintar('escucha'); return; }
    if (P.sonando) { P.cortada = true; P.enviar({ type: 'abort' }); Voz.callar(); }
    sub(''); P.escuchar();
  } catch (x) { presionado = false; falla(x); }
}
function subir() { if (!presionado) return; presionado = false; vibrar(12); if (!P.captando) return pintar(); setTimeout(() => { P.captando = false; P.enviar({ type: 'listen', state: 'stop' }); }, 180); pintar('piensa'); }
bot.addEventListener('pointerdown', bajar); bot.addEventListener('pointerup', subir); bot.addEventListener('pointercancel', subir); bot.addEventListener('contextmenu', e => e.preventDefault());
bot.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { if (modo === 'manual') bajar(e); } }); bot.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') subir(); });
bot.addEventListener('click', async () => {
  if (modo === 'manual') return; vibrar(20);
  if (P.ws) return P.cerrar();
  try { await Voz.abrir(); await Mic.abrir(); await P.conectar(); sub(''); P.escuchar(); } catch (x) { Mic.cerrar(); falla(x); }
});
$('#escribir').onsubmit = async e => {
  e.preventDefault(); const t = $('#texto').value.trim(); if (!t) return; $('#texto').value = ''; vibrar(12);
  try { await Voz.abrir(); await P.conectar(); if (P.sonando) { P.cortada = true; Voz.callar(); P.enviar({ type: 'abort' }); } pintar('piensa'); P.enviar({ type: 'listen', state: 'detect', text: t }); } catch (x) { falla(x); }
};
document.addEventListener('visibilitychange', () => { if (document.hidden && P.ws && modo !== 'manual') P.cerrar('segundo plano'); });

/* ================= panel ================= */
const PROV = {
  groq: ['Groq', 'Entiende tu voz y sirve de respaldo para responder.', 'console.groq.com/keys'],
  mistral: ['Mistral', 'Responde. También entiende tu voz si Groq se agota, y puede hablar en la placa.', 'console.mistral.ai/api-keys'],
  gemini: ['Gemini', 'Respaldo para responder y para la voz de la placa.', 'aistudio.google.com/apikey'],
  azure: ['Azure Speech', 'Voz peruana Camila para la placa. El plan F0 da 500 mil caracteres al mes.', 'portal.azure.com'],
  tavily: ['Tavily', 'Búsqueda en internet para datos actuales.', 'app.tavily.com']
};
let E = null, vista = 'probar', kReg = 0;
function ir(v) { vista = v; $$('.vista').forEach(s => s.classList.toggle('activa', s.id === 'v-' + v)); $$('nav button').forEach(b => b.dataset.ir === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); scrollTo(0, 0); if (v !== 'probar') cargarEstado(true); }
$$('[data-ir]').forEach(b => b.addEventListener('click', () => { vibrar(10); ir(b.dataset.ir); }));

let fallos = 0, llenado = false;
async function cargarEstado(llenar) {
  try { E = await api('/api/estado'); fallos = 0; $('#apagada').hidden = true; } catch { if (++fallos >= 2) { $('#apagada').hidden = false; $('#servicio').textContent = 'Servidor apagado'; $('#servicio').className = 'dato mal'; } return; }
  const listo = E.listo.oido && E.listo.mente; $('#falta').hidden = listo; $('#servicio').textContent = listo ? 'Lista para conversar' : 'Faltan claves'; $('#servicio').className = 'dato ' + (listo ? 'bien' : 'mal');
  $('#puntoPlaca').hidden = !E.pendientes.length;
  $('#copiar').textContent = E.url_placa || 'Conéctate a un WiFi para verla';
  lista('#pendientes', E.pendientes, 'Ninguna placa está pidiendo entrar.', p => [crear('span', {}, crear('span', { className: 'cod dato', textContent: p.codigo }), `${p.nombre} · ${p.id}`), crear('button', { className: 'boton', textContent: 'Autorizar', onclick: () => placa(p.id, 'permitir') })]);
  lista('#placas', E.placas, 'Todavía no autorizas ninguna.', p => [crear('span', {}, p.nombre, crear('br'), crear('span', { className: 'dato nota', textContent: p.id + (p.en_linea ? ' · conversando' : '') })), crear('button', { className: 'boton peligro', textContent: 'Quitar', onclick: () => placa(p.id, 'quitar') })]);
  lista('#recuerdos', E.recuerdos, 'Dile "recuerda que…" y lo verás aquí.', r => [r, crear('button', { className: 'boton peligro', textContent: 'Olvidar', onclick: async () => { await api('/api/memoria', { accion: 'uno', texto: r }); cargarEstado(); } })]);
  $('#cupo').replaceChildren(...(E.cupo.length ? E.cupo.map(c => crear('div', { className: 'medidor' + (c.libre ? '' : ' lleno') }, crear('p', {}, crear('span', { textContent: c.modelo.replace(/^.*\//, '') }), crear('span', { textContent: `${c.usados} de ${c.limite}` })), crear('div', {}, Object.assign(crear('i'), { style: `width:${Math.min(100, c.usados / c.limite * 100)}%` })))) : ['Aparece cuando pongas una clave de Groq o Gemini.']));
  if (llenar || !llenado) llenarFormularios();
}
function lista(s, l, vacio, f) { $(s).replaceChildren(...(l.length ? l.map(x => crear('li', {}, ...f(x))) : [crear('li', { className: 'vacio', textContent: vacio })])); }
async function placa(i, accion) { try { await api('/api/placa', { id: i, accion }); brindis(accion === 'permitir' ? 'Placa autorizada' : 'Placa quitada'); } catch (e) { brindis(e.message); } cargarEstado(); }

function llenarFormularios() {
  if (document.activeElement?.closest?.('#formClaves,#formAjustes') || $('#formClaves').dataset.sucio) return; llenado = true; const c = E.config;
  $('#formClaves').replaceChildren(...Object.entries(PROV).map(([p, [n, para, url]]) => {
    const est = E.problemas[p] ? ['mal', 'clave rechazada'] : c.claves[p] ? ['bien', c.claves[p]] : ['', 'sin clave'];
    const d = crear('div', { className: 'clave' }, crear('div', { className: 'cab' }, crear('b', { textContent: n }), Object.assign(crear('span', { className: 'dato ' + est[0], textContent: est[1] }), { id: 'est-' + p })), crear('p', {}, para + ' ', crear('a', { href: 'https://' + url, target: '_blank', rel: 'noopener', textContent: 'Obtener clave' })),
      crear('input', { type: 'password', name: p, placeholder: c.claves[p] ? 'Pega otra para reemplazarla' : 'Pega tu clave', autocomplete: 'off', spellcheck: false, ariaLabel: 'Clave de ' + n }));
    if (p === 'azure') d.append(crear('input', { name: 'azure_region', value: c.azure_region, ariaLabel: 'Región de Azure', placeholder: 'Región, por ejemplo eastus', autocapitalize: 'off' }));
    return d;
  }), crear('button', { className: 'boton lleno', textContent: 'Guardar y probar claves' }));
  const f = $('#formAjustes');
  for (const [k, l] of [['l-azure', E.voces.azure], ['l-gemini', E.voces.gemini], ['m-mistral', E.modelos.mistral], ['m-groq', E.modelos.groq], ['m-gemini', E.modelos.gemini]]) $('#' + k).replaceChildren(...l.map(v => crear('option', { value: v })));
  for (const e of f.elements) { if (!e.name || e.name === 'mente1') continue; const [a, b] = e.name.split('.'), v = b ? c[a][b] : c[a]; if (e.type === 'checkbox') e.checked = v; else if (e.tagName === 'SELECT' && v && ![...e.options].some(o => o.value === v)) { e.append(crear('option', { value: v, textContent: 'La que elegiste' })); e.value = v; } else e.value = v; }
  f.mente1.value = c.orden_mente[0]; $('#silOut').textContent = c.silencio_ms + ' ms'; $('#vozSim').value = pref.leer('voz', 'telefono'); $('#vibrar').checked = pref.leer('vibrar', '1') === '1';
}
$('#formClaves').addEventListener('input', () => { $('#formClaves').dataset.sucio = 1; });
$('#formClaves').onsubmit = async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; b.textContent = 'Probando…';
  try {
    const claves = {}; for (const p of Object.keys(PROV)) if (f.elements[p].value.trim()) claves[p] = f.elements[p].value.trim();
    const r = await api('/api/config', { claves, ...(f.azure_region.value.trim() ? { azure_region: f.azure_region.value.trim().toLowerCase() } : {}) }); if (r.errores.length) throw new Error('Revisa: ' + r.errores.join(', '));
    const t = await api('/api/probar', {}); delete f.dataset.sucio; document.activeElement?.blur(); await cargarEstado(true);
    for (const [p, x] of Object.entries(t)) { const s = $('#est-' + p); s.textContent = x.texto; s.className = 'dato ' + (x.ok ? 'bien' : 'mal'); }
    const malas = Object.values(t).filter(x => !x.ok).length; brindis(!Object.keys(t).length ? 'Todavía no pegas ninguna clave' : malas ? `${malas} con problema. Míralas en rojo.` : 'Claves listas');
  } catch (x) { brindis(x.message); } finally { const b2 = $('#formClaves button'); b2.disabled = false; b2.textContent = 'Guardar y probar claves'; }
};
$('#formAjustes').silencio_ms.oninput = e => { $('#silOut').textContent = e.target.value + ' ms'; };
$('#formAjustes').onsubmit = async e => {
  e.preventDefault(); const f = e.target, c = { voz: {}, modelo: {} };
  for (const x of f.elements) { if (!x.name || x.name === 'mente1') continue; const [a, b] = x.name.split('.'), v = x.type === 'checkbox' ? x.checked : x.type === 'range' ? +x.value : x.value; if (b) c[a][b] = v; else c[a] = v; }
  c.orden_mente = [f.mente1.value, ...['mistral', 'groq', 'gemini'].filter(x => x !== f.mente1.value)];
  pref.poner('voz', $('#vozSim').value); pref.poner('vibrar', $('#vibrar').checked ? '1' : '0');
  try { const r = await api('/api/config', c); brindis(r.errores.length ? 'Revisa: ' + r.errores.join(', ') : 'Ajustes guardados'); if (P.ws) P.cerrar('cambio'); document.activeElement?.blur(); cargarEstado(true); } catch (x) { brindis(x.message); }
};
$('#formAjustes').elements['voz.mistral'].addEventListener('focus', async function () { if (this.dataset.ok || !E?.config.claves.mistral) return; this.dataset.ok = 1; try { const v = this.value; for (const x of await api('/api/voces-mistral')) this.append(crear('option', { value: x.id, textContent: `${x.nombre} (${x.idiomas.join(', ') || 'sin idioma'})` })); this.value = v; } catch { delete this.dataset.ok; brindis('No pude leer las voces de Mistral'); } });
$('#olvCharla').onclick = async () => { await api('/api/memoria', { accion: 'charla' }); $('#charla').replaceChildren(); brindis('Olvidé la charla reciente'); };
$('#olvTodo').onclick = async () => { if (confirm('¿Borrar todos los recuerdos y la charla? No se puede deshacer.')) { await api('/api/memoria', { accion: 'todo' }); $('#charla').replaceChildren(); cargarEstado(); } };
const copiar = async (t, m) => { try { await navigator.clipboard.writeText(t); brindis(m); } catch { brindis('No pude copiar'); } };
$('#copiar').onclick = () => E?.url_placa && copiar(E.url_placa, 'Dirección copiada');
$('#copiarReg').onclick = () => copiar($$('#registro li').reverse().map(l => l.textContent).join('\n'), 'Registro copiado');
async function leerRegistro() { if (vista !== 'registro' || document.hidden) return; try { const l = await api('/api/registro?desde=' + kReg); for (const x of l) { kReg = x.n; $('#registro').prepend(crear('li', { className: x.nivel === 'aviso' ? 'aviso-l' : x.nivel, textContent: `${new Date(x.t).toLocaleTimeString('es-PE', { hour12: false })}  ${x.texto}` })); } while ($('#registro').children.length > 300) $('#registro').lastChild.remove(); } catch {} }
setInterval(leerRegistro, 1500); setInterval(() => { if (!document.hidden) cargarEstado(); }, 4000);
document.addEventListener('input', e => { if (e.target.matches('input[type=text],input[type=password],textarea')) vibrar(4); });

ponerModo(modo); cargarEstado();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
