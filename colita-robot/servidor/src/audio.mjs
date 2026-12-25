/* Audio: Opus en WebAssembly, detector de voz y conversión de formatos. Sin módulos nativos, para que corra en Termux. */
import { createRequire } from 'node:module';
import crearFvad from '@echogarden/fvad-wasm';
const nucleoOpus = createRequire(import.meta.url)('opusscript/build/opusscript_native_wasm.js');

export const TASA_ENTRADA = 16000, TASA_SALIDA = 24000, MS_TRAMA = 60;
export const MUESTRAS_SALIDA = TASA_SALIDA * MS_TRAMA / 1000;

export const aInt16 = b => {
  if (b.byteOffset % 2) b = Buffer.from(b);           // Int16Array exige desplazamiento par
  return new Int16Array(b.buffer, b.byteOffset, b.byteLength >> 1);
};
export const aBytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);

/* Se usa el núcleo de opusscript sin su envoltorio: ese envoltorio escribe en el doble de la dirección que reservó y,
   tras muchas conversaciones, daña la memoria. Aquí una sola zona de trabajo sirve a todos los códecs y las vistas se piden en cada uso.
   El núcleo guarda cada byte de PCM en una celda de 16 bits. */
const TOPE_PCM = 48000 * MS_TRAMA / 1000 * 2, TOPE_OPUS = 4000;
let N = null, zPcm = 0, zOpus = 0;
function opus() { if (!N) { N = nucleoOpus(); zPcm = N._malloc(TOPE_PCM * 2); zOpus = N._malloc(TOPE_OPUS); } return N; }
class CodecOpus {
  constructor(tasa, uso) { this.h = new (opus().OpusScriptHandler)(tasa, 1, uso); }
  cerrar() { if (this.h) { N.OpusScriptHandler.destroy_handler(this.h); this.h = null; } }
}
export class DecodificadorOpus extends CodecOpus {
  constructor(tasa = TASA_ENTRADA) { super(tasa, 2048); }
  decodificar(b) {
    if (!b.length || b.length > TOPE_OPUS) throw new Error('trama Opus de ' + b.length + ' bytes');
    N.HEAPU8.set(b, zOpus); const n = this.h._decode(zOpus, b.length, zPcm); if (n < 0) throw new Error('Opus ' + n);
    const c = N.HEAPU16.subarray(zPcm >> 1, (zPcm >> 1) + n * 2), r = new Int16Array(n);
    for (let i = 0; i < n; i++) r[i] = c[2 * i] | c[2 * i + 1] << 8;
    return r;
  }
}
export class CodificadorOpus extends CodecOpus {
  constructor(tasa = TASA_SALIDA, bits = 32000) { super(tasa, 2049); this.h._encoder_ctl(4002, bits); }
  codificar(pcm) {
    const c = N.HEAPU16, k = zPcm >> 1; for (let i = 0; i < pcm.length; i++) { c[k + 2 * i] = pcm[i] & 255; c[k + 2 * i + 1] = pcm[i] >> 8 & 255; }
    const n = this.h._encode(zPcm, pcm.length * 2, zOpus, pcm.length); if (n < 0) throw new Error('Opus ' + n);
    return Buffer.from(N.HEAPU8.subarray(zOpus, zOpus + n));
  }
}

export function concatenar(partes) {
  const r = new Int16Array(partes.reduce((n, p) => n + p.length, 0)); let i = 0;
  for (const p of partes) { r.set(p, i); i += p.length; }
  return r;
}
export function aWav(pcm, tasa = TASA_ENTRADA) {
  const h = Buffer.alloc(44), n = pcm.length * 2;
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(tasa, 24); h.writeUInt32LE(tasa * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, aBytes(pcm)]);
}
/* lee WAV de 16 bits o flotante de 32, mono o estéreo, y lo deja en la tasa pedida */
export function desdeWav(b, tasa = TASA_SALIDA) {
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') throw new Error('el proveedor no devolvió un WAV');
  let i = 12, f = null, d = null;
  while (i + 8 <= b.length) {
    const id = b.toString('latin1', i, i + 4); let n = b.readUInt32LE(i + 4); const ini = i + 8;
    if (id === 'fmt ') { f = { tipo: b.readUInt16LE(ini), canales: b.readUInt16LE(ini + 2), tasa: b.readUInt32LE(ini + 4), bits: b.readUInt16LE(ini + 14) }; if (f.tipo === 0xfffe) f.tipo = b.readUInt16LE(ini + 24); }
    if (id === 'data') { d = b.subarray(ini, Math.min(b.length, ini + n)); break; }   // en WAV de flujo el tamaño puede venir en 0xffffffff
    i = ini + n + (n & 1);
  }
  if (!f || !d) throw new Error('WAV incompleto');
  const paso = f.bits / 8 * f.canales, n = Math.floor(d.length / paso), x = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let s = 0;
    for (let c = 0; c < f.canales; c++) { const p = k * paso + c * f.bits / 8; s += f.tipo === 3 ? d.readFloatLE(p) : d.readInt16LE(p) / 32768; }
    x[k] = s / f.canales;
  }
  return cuantizar(remuestrear(x, f.tasa, tasa));
}
export function remuestrear(x, de, a) {
  if (de === a) return x;
  const r = new Float32Array(Math.floor(x.length * a / de)), p = de / a;
  if (p > 1) {   // al bajar de tasa se promedia el tramo para no meter siseo
    for (let i = 0; i < r.length; i++) { const u = Math.floor(i * p), v = Math.min(x.length, Math.ceil((i + 1) * p)); let s = 0; for (let k = u; k < v; k++) s += x[k]; r[i] = s / (v - u); }
  } else for (let i = 0; i < r.length; i++) { const u = i * p, k = Math.floor(u), q = u - k; r[i] = x[k] * (1 - q) + (x[k + 1] ?? x[k]) * q; }
  return r;
}
export function cuantizar(x) { const r = new Int16Array(x.length); for (let i = 0; i < x.length; i++) r[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))); return r; }
export function nivelDb(pcm) { let s = 0; for (let i = 0; i < pcm.length; i++) s += pcm[i] * pcm[i]; return 10 * Math.log10(s / Math.max(1, pcm.length) / 1073741824 + 1e-12); }

/* ---- detector de voz: WebRTC VAD más un umbral de energía que aprende el ruido del cuarto ---- */
let fvad = null;
export async function prepararAudio() { fvad ||= await crearFvad(); }

const VENTANA = 320;   // 20 ms a 16 kHz
export class DetectorVoz {
  constructor({ silencioMs = 700, inicioMs = 160, agresividad = 2 } = {}) {
    this.p = fvad._fvad_new(); fvad._fvad_set_mode(this.p, agresividad); fvad._fvad_set_sample_rate(this.p, TASA_ENTRADA);
    this.m = fvad._malloc(VENTANA * 2); this.resto = new Int16Array(0); this.ruido = -60;
    this.silencioMs = silencioMs; this.inicioMs = inicioMs; this.reiniciar();
  }
  reiniciar() { this.hablando = false; this.racha = 0; this.callado = 0; this.vozMs = 0; this.resto = new Int16Array(0); }
  /* devuelve 'inicio', 'fin' o null */
  agregar(pcm) {
    const x = this.resto.length ? concatenar([this.resto, pcm]) : pcm; let i = 0, ev = null;
    for (; i + VENTANA <= x.length; i += VENTANA) {
      const f = x.subarray(i, i + VENTANA), db = nivelDb(f);
      fvad.HEAP16.set(f, this.m >> 1);
      const esVoz = fvad._fvad_process(this.p, this.m, VENTANA) === 1 && db > Math.max(this.ruido + 7, -52);
      if (!esVoz) this.ruido = db < this.ruido ? db * .3 + this.ruido * .7 : Math.min(-25, this.ruido + .04);   // baja rápido, sube lento
      if (esVoz) { this.racha = Math.min(this.racha + 20, 400); this.callado = 0; if (this.hablando) this.vozMs += 20; }
      else { this.racha = Math.max(0, this.racha - 30); if (this.hablando) this.callado += 20; }
      if (!this.hablando && this.racha >= this.inicioMs) { this.hablando = true; this.vozMs = this.racha; this.callado = 0; ev = 'inicio'; }
      else if (this.hablando && this.callado >= this.silencioMs) { this.hablando = false; this.racha = 0; ev = 'fin'; }
    }
    this.resto = x.slice(i);
    return ev;
  }
  cerrar() { if (this.p) { fvad._fvad_free(this.p); fvad._free(this.m); this.p = 0; } }
}
