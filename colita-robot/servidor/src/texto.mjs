/* Separa la respuesta del modelo en emoción y frases listas para la voz. */
export const EMOCIONES = { alegre: ['happy', '😊'], salto: ['laughing', '😆'], asombro: ['surprised', '😮'], triste: ['sad', '😢'], caida: ['silly', '😜'], neutral: ['neutral', '😐'] };
const ABREV = /(?:^|\s)(?:Sr|Sra|Dr|Dra|Ing|Lic|Av|Jr|Art|No|N|aprox|etc|vs|p\.\s?ej|S\/)\.$/i;

/* la voz lee texto plano: fuera Markdown, enlaces y emojis */
export const limpiar = s => s.replace(/<[^>]{0,40}>/g, '').replace(/https?:\/\/\S+/g, 'el enlace').replace(/[*_`#>|]+/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/^\s*[-•]\s+/gm, '').replace(/\s+/g, ' ').trim();

export class Separador {
  constructor() { this.b = ''; this.emocion = null; this.n = 0; }
  /* devuelve [{emocion}|{frase}] */
  agregar(t) {
    this.b += t; const r = [];
    if (this.emocion === null) {
      const s = this.b.trimStart();
      const m = /^<emo>\s*([a-záéíóú]+)\s*<\/emo>/i.exec(s);
      if (m) { this.emocion = m[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); this.b = s.slice(m[0].length); r.push({ emocion: EMOCIONES[this.emocion] ? this.emocion : 'neutral' }); }
      else if (s && !'<emo>'.startsWith(s.slice(0, 5)) || s.length > 40) { this.emocion = ''; r.push({ emocion: 'neutral' }); }
      else return r;
    }
    for (;;) { const i = this.corte(); if (i < 0) break; this.sacar(this.b.slice(0, i), r); this.b = this.b.slice(i); }
    return r;
  }
  sacar(s, r) { const f = limpiar(s); if (/[\p{L}\p{N}]/u.test(f)) { this.n++; r.push({ frase: f }); } }
  corte() {
    const re = /[.!?…]+["”»)]*(?=\s)|\n+/g; let m;
    while ((m = re.exec(this.b))) {
      const fin = m.index + m[0].length, pre = this.b.slice(0, fin);
      if (ABREV.test(pre) || /\d\.$/.test(pre) && pre.trim().length < 4) continue;
      if (limpiar(pre).length >= (this.n ? 25 : 8)) return fin;   // la primera frase sale apenas se puede; las demás se agrupan
    }
    if (this.b.length > 180) { const k = Math.max(this.b.lastIndexOf(', ', 170), this.b.lastIndexOf('; ', 170)); if (k > 60) return k + 1; const e = this.b.lastIndexOf(' ', 170); if (e > 60) return e; }
    return -1;
  }
  fin() { const r = []; if (this.emocion === null) { this.emocion = ''; r.push({ emocion: 'neutral' }); } this.sacar(this.b.replace(/^\s*<emo>[^<]*(<\/emo>)?/i, ''), r); this.b = ''; return r; }
}
export const sinTildes = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
