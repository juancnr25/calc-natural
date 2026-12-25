/* junta el micrófono en trozos de 60 ms a 16 kHz, como la placa */
class Captura extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(960); this.n = 0; }
  process(e) {
    const x = e[0]?.[0]; if (!x) return true;
    for (let i = 0; i < x.length; i++) { this.b[this.n++] = x[i]; if (this.n === 960) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(960); this.n = 0; } }
    return true;
  }
}
registerProcessor('captura', Captura);
