/* Proveedores de IA: oído (voz a texto), mente (respuesta) y voz (texto a voz).
   Cada función recorre los proveedores en el orden configurado y releva cuando uno falla o agota su cupo. */
import crypto from 'node:crypto';
import { LIMITES, sumar, anotarError, modelos, disponible, quedan, vacio } from './cupo.mjs';
import { leerJson, guardarJson } from './config.mjs';
import { aWav, desdeWav, aInt16, TASA_SALIDA } from './audio.mjs';
import { log } from './registro.mjs';

LIMITES['groq|whisper-large-v3-turbo'] = { r: 100 };
LIMITES['groq|whisper-large-v3'] = { r: 100 };

const U = process.env;
const URL_BASE = {
  groq: U.COLITA_URL_GROQ || 'https://api.groq.com/openai/v1',
  mistral: U.COLITA_URL_MISTRAL || 'https://api.mistral.ai/v1',
  gemini: U.COLITA_URL_GEMINI || 'https://generativelanguage.googleapis.com/v1beta',
  tavily: U.COLITA_URL_TAVILY || 'https://api.tavily.com',
  azure: r => U.COLITA_URL_AZURE || `https://${r}.tts.speech.microsoft.com/cognitiveservices`
};
export const NOMBRE = { groq: 'Groq', mistral: 'Mistral', gemini: 'Gemini', azure: 'Azure', tavily: 'Tavily' };
export const VOCES = {
  azure: ['es-PE-CamilaNeural', 'es-PE-AlexNeural', 'es-MX-DaliaNeural', 'es-MX-JorgeNeural'],
  gemini: ['Leda', 'Aoede', 'Kore', 'Zephyr', 'Sulafat', 'Achernar', 'Despina', 'Puck']
};
export const MODELOS = {
  mistral: ['mistral-small-latest', 'mistral-medium-latest', 'mistral-large-latest'],
  groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash']
};

/* frases que Whisper inventa cuando solo hay ruido */
const INVENTOS = /^(subt[ií]tulos?\b.*|.*amara\.org.*|.*suscr[ií]b(e|a|an|ete|anse).{0,30}canal.*|gracias por ver.*|m[uú]sica|\[.*\]|\(.*\)|¡?gracias!?\.?|\.+|conversaci[oó]n en espa[nñ]ol.*)$/i;
export const esInvento = (t, vozMs) => { const s = t.trim(); return !/[\p{L}\p{N}]/u.test(s) || (INVENTOS.test(s) && (vozMs < 900 || !/^¡?gracias/i.test(s))); };

class ErrorProveedor extends Error { constructor(m, status) { super(m); this.status = status; } }
const pausa = (ms, s) => s ? AbortSignal.any([s, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);
const jsonSeguro = t => { try { return JSON.parse(t); } catch { return null; } };

export class IA {
  constructor(cfg) { this.cfg = cfg; this.cupo = { ...vacio(), ...leerJson('cupo.json', {}) }; this.malas = new Map(); this.cache = new Map(); }

  claveDe(p) { return this.cfg.claves[p] || ''; }
  lista(p) { return !!this.claveDe(p) && !this.malas.has(p); }
  claveCambiada(p) { this.malas.delete(p); for (const k of Object.keys(this.cupo.alto)) if (k.startsWith(p + '|')) delete this.cupo.alto[k]; this.cache.clear(); }
  guardarCupo() { clearTimeout(this.tg); this.tg = setTimeout(() => { try { guardarJson('cupo.json', this.cupo); } catch (e) { log('aviso', 'No pude guardar el cupo: ' + e.message); } }, 800); this.tg.unref?.(); }
  tiene(que) { return this.cfg['orden_' + que].some(p => this.lista(p)); }

  fallo(p, modelo, e) {
    const st = e.status || 0;
    if (st === 401 || st === 403) { this.malas.set(p, `${NOMBRE[p]} rechazó la clave (${st})`); log('error', `${NOMBRE[p]} rechazó la clave. Revísala en Claves.`); return; }
    const c = anotarError(this.cupo, p, modelo, st, e.message); this.guardarCupo();
    const motivo = c === 'dia' ? 'agotó su cupo del día' : c === 'minuto' ? 'pide esperar por límite de velocidad' : c === 'retirado' ? 'ya no existe' : e.name === 'TimeoutError' ? 'tardó demasiado' : e.message;
    log('aviso', `${NOMBRE[p]} ${modelo}: ${motivo}. Pruebo el siguiente.`);
  }
  contar(p, m, r, tokens = 0) {
    sumar(this.cupo, p, m, { tokens, limite: r?.headers?.get('x-ratelimit-limit-requests'), quedan: r?.headers?.get('x-ratelimit-remaining-requests') });
    this.guardarCupo();
  }
  async exigirOk(r) {
    if (r.ok) return r;
    const t = await r.text().catch(() => ''), j = jsonSeguro(t);
    const m = j?.error?.message || j?.message || j?.detail || t || r.statusText;
    throw new ErrorProveedor(`HTTP ${r.status}: ${String(typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 300)}`, r.status);
  }

  /* ---------- oído ---------- */
  async transcribir(pcm, signal) {
    const cola = [];
    for (const p of this.cfg.orden_oido) {
      if (!this.lista(p)) continue;
      for (const m of p === 'groq' ? ['whisper-large-v3-turbo', 'whisper-large-v3'] : ['voxtral-mini-latest']) cola.push([p, m]);
    }
    if (!cola.length) throw new Error('Falta una clave de Groq o Mistral para entender tu voz.');
    cola.sort((a, b) => disponible(this.cupo, ...b) - disponible(this.cupo, ...a));
    const wav = aWav(pcm); let ultimo;
    for (const [p, m] of cola) {
      try {
        const fd = new FormData();
        fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'voz.wav'); fd.append('model', m); fd.append('language', 'es');
        if (p === 'groq') { fd.append('response_format', 'json'); fd.append('temperature', '0'); fd.append('prompt', 'Conversación en español peruano con Colita.'); }
        const r = await this.exigirOk(await fetch(`${URL_BASE[p]}/audio/transcriptions`, { method: 'POST', headers: { authorization: 'Bearer ' + this.claveDe(p) }, body: fd, signal: pausa(15000, signal) }));
        const j = await r.json(); this.contar(p, m, r);
        return { texto: String(j.text || '').trim(), prov: p, modelo: m };
      } catch (e) { if (signal?.aborted) throw e; ultimo = e; this.fallo(p, m, e); }
    }
    throw new Error('Ningún servicio pudo entender tu voz. ' + (ultimo?.message || ''));
  }

  /* ---------- mente ---------- */
  colaMente() {
    const cola = [];
    for (const p of this.cfg.orden_mente) if (this.lista(p)) for (const m of modelos(this.cupo, p, this.cfg.modelo[p])) cola.push([p, m]);
    return [...cola.filter(x => disponible(this.cupo, ...x)), ...cola.filter(x => !disponible(this.cupo, ...x))];
  }
  /* genera {texto} a medida que llega; ejecuta herramientas y sigue hasta tener la respuesta final */
  async *conversar(mensajes, { herramientas = [], ejecutar, signal, alUsar } = {}) {
    const extra = [];
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      let llamadas = [], quien = null;
      for await (const ev of this.unaVuelta([...mensajes, ...extra], vuelta < 4 ? herramientas : [], signal)) {
        if (ev.texto) yield ev; else if (ev.quien) { quien = ev.quien; alUsar?.(quien); } else if (ev.llamadas) llamadas = ev.llamadas;
      }
      if (!llamadas.length) return;
      extra.push({ role: 'assistant', content: '', tool_calls: llamadas, _prov: quien[0] });
      for (const l of llamadas) {
        const args = jsonSeguro(l.function.arguments || '{}') || {};
        let res; try { res = await ejecutar(l.function.name, args, signal); } catch (e) { if (signal?.aborted) throw e; res = 'Error: ' + e.message; }
        extra.push({ role: 'tool', tool_call_id: l.id, name: l.function.name, content: String(res).slice(0, 6000), _prov: quien[0] });
      }
    }
  }
  /* cada proveedor exige sus propios identificadores en las llamadas: si hubo relevo, el historial de herramientas viaja como texto */
  formato(p, mensajes) {
    return mensajes.map(({ _prov, ...m }) => {
      if (!_prov) return m;
      if (_prov === p) return p === 'gemini' || !m.tool_calls ? m : { ...m, tool_calls: m.tool_calls.map(({ extra_content, ...c }) => c) };
      if (m.role === 'tool') return { role: 'user', content: `[Resultado de ${m.name}] ${m.content}` };
      return { role: 'assistant', content: `[Consulté ${m.tool_calls.map(c => c.function.name).join(', ')}]` };
    });
  }
  async *unaVuelta(mensajes, herramientas, signal) {
    const cola = this.colaMente(); let ultimo;
    if (!cola.length) throw new Error('Falta una clave de Mistral, Groq o Gemini para responder.');
    for (const [p, m] of cola) {
      let empezo = false;
      try {
        const cuerpo = { model: m, messages: this.formato(p, mensajes), stream: true };
        if (herramientas.length) { cuerpo.tools = herramientas; cuerpo.tool_choice = 'auto'; }
        if (p === 'groq') { cuerpo.max_completion_tokens = 1200; cuerpo.reasoning_effort = m.includes('qwen') ? 'none' : 'low'; if (!/gpt-oss|qwen/.test(m)) delete cuerpo.reasoning_effort; }
        else if (p === 'gemini') { cuerpo.max_tokens = 1600; cuerpo.reasoning_effort = 'low'; }
        else cuerpo.max_tokens = 700;
        const corte = new AbortController(), reloj = setTimeout(() => corte.abort(new DOMException('sin respuesta en 12 s', 'TimeoutError')), 12000);
        const s = signal ? AbortSignal.any([signal, corte.signal]) : corte.signal;
        const url = p === 'gemini' ? `${URL_BASE.gemini}/openai/chat/completions` : `${URL_BASE[p]}/chat/completions`;
        const pedir = () => fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + this.claveDe(p), 'content-type': 'application/json' }, body: JSON.stringify(cuerpo), signal: s });
        try {
          let r = await pedir();
          if (r.status === 400 && cuerpo.reasoning_effort) { await r.arrayBuffer().catch(() => {}); delete cuerpo.reasoning_effort; r = await pedir(); }
          await this.exigirOk(r);
          const llamadas = []; let uso = null;
          for await (const j of leerSSE(r.body)) {
            if (j.error) throw new ErrorProveedor(j.error.message || 'error en el flujo', j.error.code || 500);
            const d = j.choices?.[0]?.delta; uso = j.x_groq?.usage || j.usage || uso;
            if (!d) continue;
            if ((d.content || d.tool_calls) && !empezo) { empezo = true; clearTimeout(reloj); yield { quien: [p, m] }; }
            if (d.content) yield { texto: typeof d.content === 'string' ? d.content : d.content.map(x => x.text || '').join('') };
            for (const c of d.tool_calls || []) {
              const i = c.index ?? llamadas.length;
              const l = llamadas[i] ||= { id: crypto.randomBytes(8).toString('base64url').replace(/[-_]/g, 'x').slice(0, 9), type: 'function', function: { name: '', arguments: '' } };
              if (c.function?.name) l.function.name += c.function.name;
              if (c.function?.arguments) l.function.arguments += typeof c.function.arguments === 'string' ? c.function.arguments : JSON.stringify(c.function.arguments);
              if (c.extra_content) l.extra_content = c.extra_content;
              if (p === 'gemini' && c.id) l.id = c.id;
            }
          }
          this.contar(p, m, r, uso?.total_tokens || 0);
          if (!empezo) throw new ErrorProveedor('respuesta vacía', 0);
          if (llamadas.length) yield { llamadas: llamadas.filter(Boolean) };
          return;
        } finally { clearTimeout(reloj); }
      } catch (e) {
        if (signal?.aborted) throw e;
        if (empezo) { log('aviso', `${NOMBRE[p]} cortó la respuesta: ${e.message}`); return; }
        ultimo = e; this.fallo(p, m, e);
      }
    }
    throw new Error('Ningún modelo respondió. ' + (ultimo?.message || ''));
  }

  /* ---------- voz: entrega trozos Int16 a 24 kHz ---------- */
  async *sintetizar(texto, signal) {
    const orden = this.cfg.orden_voz.filter(p => this.lista(p) && !(this.cupo.alto[p + '|voz'] > Date.now()));
    if (!orden.length) throw new Error('sin proveedor de voz');
    const k = orden[0] + '|' + this.cfg.voz[orden[0]] + '|' + texto;
    if (this.cache.has(k)) { yield this.cache.get(k); return; }
    let ultimo;
    for (const p of orden) {
      let empezo = false; const partes = [];
      try {
        for await (const t of this['voz_' + p](texto, pausa(20000, signal))) { empezo = true; partes.push(t); yield t; }
        if (!empezo) throw new ErrorProveedor('audio vacío', 0);
        this.contar(p, 'voz', null);
        if (texto.length < 60 && p === orden[0]) { const n = partes.reduce((a, x) => a + x.length, 0), r = new Int16Array(n); let i = 0; for (const x of partes) { r.set(x, i); i += x.length; } if (this.cache.size > 30) this.cache.delete(this.cache.keys().next().value); this.cache.set(k, r); }
        return;
      } catch (e) { if (signal?.aborted) throw e; if (empezo) { log('aviso', `${NOMBRE[p]} cortó la voz: ${e.message}`); return; } ultimo = e; this.fallo(p, 'voz', e); }
    }
    throw ultimo;
  }
  async *voz_azure(texto, signal) {
    const x = s => s.replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
    const voz = this.cfg.voz.azure, idioma = voz.split('-').slice(0, 2).join('-');
    const r = await this.exigirOk(await fetch(`${URL_BASE.azure(this.cfg.azure_region)}/v1`, {
      method: 'POST', signal,
      headers: { 'Ocp-Apim-Subscription-Key': this.claveDe('azure'), 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'raw-24khz-16bit-mono-pcm', 'User-Agent': 'colita-robot' },
      body: `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${x(idioma)}'><voice name='${x(voz)}'>${x(texto)}</voice></speak>`
    }));
    let resto = Buffer.alloc(0);
    for await (const c of r.body) { const b = resto.length ? Buffer.concat([resto, c]) : Buffer.from(c); const n = b.length & ~1; if (n) yield aInt16(Buffer.from(b.subarray(0, n))); resto = b.subarray(n); }
  }
  async vocesMistral() {
    if (this._vm && this._vm.k === this.claveDe('mistral')) return this._vm.l;
    const r = await this.exigirOk(await fetch(`${URL_BASE.mistral.replace(/\/v1$/, '/v2')}/audio/voices?page_size=100`, { headers: { authorization: 'Bearer ' + this.claveDe('mistral') }, signal: pausa(10000) }));
    const l = ((await r.json()).data || []).map(v => ({ id: v.id, nombre: v.name, idiomas: v.languages || [], genero: v.gender || '' }));
    l.sort((a, b) => b.idiomas.some(i => /^es/i.test(i)) - a.idiomas.some(i => /^es/i.test(i)) || (b.genero === 'female') - (a.genero === 'female'));
    this._vm = { k: this.claveDe('mistral'), l }; return l;
  }
  async *voz_mistral(texto, signal) {
    let voz = this.cfg.voz.mistral;
    if (!voz) voz = (await this.vocesMistral())[0]?.id;
    const r = await this.exigirOk(await fetch(`${URL_BASE.mistral}/audio/speech`, { method: 'POST', signal, headers: { authorization: 'Bearer ' + this.claveDe('mistral'), 'content-type': 'application/json' }, body: JSON.stringify({ model: 'voxtral-mini-tts-2603', input: texto, ...(voz ? { voice_id: voz } : {}), response_format: 'wav' }) }));
    yield desdeWav(Buffer.from((await r.json()).audio_data || '', 'base64'), TASA_SALIDA);
  }
  async *voz_gemini(texto, signal) {
    const r = await this.exigirOk(await fetch(`${URL_BASE.gemini}/interactions`, { method: 'POST', signal, headers: { 'x-goog-api-key': this.claveDe('gemini'), 'content-type': 'application/json' }, body: JSON.stringify({
      model: 'gemini-3.8-flash-lite-tts', input: [{ type: 'user_input', content: [{ type: 'text', text: texto, annotations: [{ type: 'speech_metadata', style: 'alegre y cálida, acento latinoamericano' }] }] }],
      response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: this.cfg.voz.gemini }] } }) }));
    const j = await r.json(), a = (j.steps || []).filter(s => s.type === 'model_output').flatMap(s => s.content || []).find(c => c.type === 'audio' && c.data);
    if (!a) throw new ErrorProveedor('Gemini no devolvió audio', 0);
    yield desdeWav(Buffer.from(a.data, 'base64'), TASA_SALIDA);
  }

  async buscarWeb(consulta, signal) {
    const r = await this.exigirOk(await fetch(`${URL_BASE.tavily}/search`, { method: 'POST', headers: { authorization: 'Bearer ' + this.claveDe('tavily'), 'content-type': 'application/json' }, body: JSON.stringify({ query: consulta, max_results: 4, include_answer: true, search_depth: 'basic' }), signal: pausa(12000, signal) }));
    const j = await r.json();
    return [j.answer && 'Resumen: ' + j.answer, ...(j.results || []).map(x => `${x.title} (${new URL(x.url).hostname}): ${String(x.content).slice(0, 500)}`)].filter(Boolean).join('\n') || 'Sin resultados.';
  }

  /* comprueba una clave con una consulta que no gasta cupo */
  async probarClave(p) {
    const c = this.claveDe(p); if (!c) return { ok: false, texto: 'sin clave' };
    const h = { authorization: 'Bearer ' + c }; let u;
    if (p === 'groq' || p === 'mistral') u = `${URL_BASE[p]}/models`;
    else if (p === 'gemini') { u = `${URL_BASE.gemini}/models?pageSize=1`; delete h.authorization; h['x-goog-api-key'] = c; }
    else if (p === 'azure') { u = `${URL_BASE.azure(this.cfg.azure_region)}/voices/list`; delete h.authorization; h['Ocp-Apim-Subscription-Key'] = c; }
    else u = `${URL_BASE.tavily}/usage`;
    const t = Date.now();
    try { const r = await fetch(u, { headers: h, signal: pausa(12000) }); await r.arrayBuffer().catch(() => {}); if (r.ok) { this.malas.delete(p); return { ok: true, texto: `clave válida, ${Date.now() - t} ms` }; } return { ok: false, texto: r.status === 401 || r.status === 403 || r.status === 400 ? 'clave rechazada' : `respondió ${r.status}` }; }
    catch (e) { return { ok: false, texto: e.name === 'TimeoutError' ? 'sin respuesta en 12 s' : 'sin conexión' }; }
  }
  resumenCupo() {
    const r = [];
    for (const [p, l] of [['groq', ['whisper-large-v3-turbo', 'whisper-large-v3', ...MODELOS.groq]], ['gemini', MODELOS.gemini]]) if (this.claveDe(p)) for (const m of l) { const q = quedan(this.cupo, p, m); if (q) r.push({ prov: p, modelo: m, usados: q.usados, limite: q.limite, libre: disponible(this.cupo, p, m) }); }
    return r;
  }
}

async function* leerSSE(cuerpo) {
  const d = new TextDecoder(); let b = '';
  const emitir = function* (l) { if (!l.startsWith('data:')) return; const s = l.slice(5).trim(); if (!s || s === '[DONE]') return; const j = jsonSeguro(s); if (j) yield j; };
  for await (const c of cuerpo) { b += d.decode(c, { stream: true }); let i; while ((i = b.indexOf('\n')) >= 0) { yield* emitir(b.slice(0, i).trim()); b = b.slice(i + 1); } }
  yield* emitir((b + d.decode()).trim());
}
