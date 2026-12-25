/* comprobación de un segundo que corre el instalador: Opus, detector de voz y carpeta de datos */
import { prepararAudio, CodificadorOpus, DecodificadorOpus, DetectorVoz } from '../src/audio.mjs';
import { cargar } from '../src/config.mjs';
const t = Date.now();
try {
  await prepararAudio();
  const c = new CodificadorOpus(16000), d = new DecodificadorOpus(16000), v = new DetectorVoz();
  const x = new Int16Array(960).map((_, i) => Math.sin(i / 9) * 8000); let n = 0;
  for (let i = 0; i < 100; i++) { const y = d.decodificar(c.codificar(x)); n += y.length; v.agregar(y); }
  c.cerrar(); d.cerrar(); v.cerrar(); if (n !== 96000) throw new Error('Opus devolvió ' + n + ' muestras');
  cargar(); const ms = Date.now() - t;
  console.log(`  Audio correcto: 6 segundos de voz procesados en ${ms} ms (${Math.round(6000 / ms)} veces más rápido que en vivo).`);
} catch (e) { console.error('  Falló la comprobación: ' + e.message + '\n  Copia este mensaje y pásamelo.'); process.exit(1); }
