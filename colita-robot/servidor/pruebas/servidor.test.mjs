/* npm run prueba · conversación completa con proveedores falsos, sin internet ni claves */
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import WebSocket from 'ws'; import OpusScript from 'opusscript';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'colita-')); const vistos = []; let fallar = {};
const falso = http.createServer((q, r) => {
  const p = []; q.on('data', d => p.push(d)); q.on('end', () => {
    const cuerpo = Buffer.concat(p).toString('latin1'), prov = q.url.split('/')[1]; vistos.push({ url: q.url, cuerpo });
    if (fallar[prov]) { r.writeHead(fallar[prov], { 'content-type': 'application/json' }); return r.end('{"error":{"message":"fallo"}}'); }
    if (q.url.includes('transcriptions')) { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"text":"Hola Colita"}'); }
    if (q.url.includes('chat')) { r.writeHead(200, { 'content-type': 'text/event-stream' }); for (const t of ['<emo>ale', 'gre</emo> ¡Hola', ', JC! ', '¿Qué hacemos hoy?']) r.write('data: ' + JSON.stringify({ choices: [{ delta: { content: t } }] }) + '\n\n'); return r.end('data: [DONE]\n\n'); }
    r.writeHead(200); r.end(Buffer.alloc(24000));   // medio segundo de PCM
  });
});
await new Promise(ok => falso.listen(0, '127.0.0.1', ok)); const F = `http://127.0.0.1:${falso.address().port}`;
Object.assign(process.env, { COLITA_DATOS: dir, COLITA_SILENCIO: '1', COLITA_URL_GROQ: F + '/groq', COLITA_URL_MISTRAL: F + '/mistral/v1', COLITA_URL_AZURE: F + '/azure', COLITA_URL_GEMINI: F + '/gemini' });
const { iniciar } = await import('../servidor.mjs'); const { Separador } = await import('../src/texto.mjs'); const { esInvento } = await import('../src/ia.mjs'); const { aWav, desdeWav } = await import('../src/audio.mjs');
const app = await iniciar({ puerto: 0 }); const B = `http://127.0.0.1:${app.cfg.puerto}`, MAC = 'aa:bb:cc:dd:ee:10';
const post = (r, b, h = {}) => fetch(B + r, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
/* fetch no deja cambiar Host: se usa http directo */
const conHost = (ruta, host) => new Promise(ok => http.get({ host: '127.0.0.1', port: app.cfg.puerto, path: ruta, headers: { host } }, r => { r.resume(); ok(r.statusCode); }));
test.after(async () => { await app.cerrar(); falso.close(); falso.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); });

test('el panel no se abre desde la red ni detrás de un proxy', async () => {
  assert.equal(await conHost('/api/estado', 'colita.midominio.com'), 403); assert.equal(await conHost('/', '192.168.1.5:8003'), 403); assert.equal(await conHost('/api/estado', 'localhost:8003'), 200);
  assert.equal((await post('/api/config', { nombre: 'x' }, { origin: 'https://otra.web' })).status, 403);
  assert.equal(await conHost('/..%2f..%2fdatos%2fconfig.json', 'localhost:8003'), 404);
});
test('las claves se guardan y nunca vuelven completas', async () => {
  const j = await (await post('/api/config', { claves: { groq: 'gsk_secreta_1234', mistral: 'mis_5678', azure: 'az_9999' } })).json();
  assert.equal(j.config.claves.groq, '••••1234'); assert.ok(!JSON.stringify(j).includes('secreta')); assert.ok(!('secreto' in j.config));
  assert.equal((await post('/api/config', { puerto: 80 })).status, 422);
});
test('una placa nueva necesita autorización', async () => {
  const pedir = () => post('/xiaozhi/ota/', { application: { version: '2.6.1' } }, { 'device-id': MAC }).then(r => r.json());
  const a = await pedir(); assert.match(a.activation.code, /^\d{6}$/); assert.equal(a.websocket, undefined);
  assert.equal((await post('/xiaozhi/ota/activate', {}, { 'device-id': MAC })).status, 202);
  await post('/api/placa', { id: MAC, accion: 'permitir' }); assert.equal((await post('/xiaozhi/ota/activate', {}, { 'device-id': MAC })).status, 200);
  const b = await pedir(); assert.ok(b.websocket.token); assert.equal(b.firmware.url, '');
  const otro = await post('/xiaozhi/ota/', {}, { 'device-id': 'simulador-abcdefgh', host: 'x' }).then(r => r.json()); assert.ok(otro.websocket);
  await assert.rejects(new Promise((ok, no) => { const w = new WebSocket(b.websocket.url, { headers: { 'device-id': 'aa:bb:cc:dd:ee:99', authorization: 'Bearer ' + b.websocket.token } }); w.on('open', ok); w.on('error', no); }));
});
const charlar = async texto => {
  const o = await post('/xiaozhi/ota/', {}, { 'device-id': MAC }).then(r => r.json()); const ev = []; let audio = 0; const dec = new OpusScript(24000, 1);
  const w = new WebSocket(o.websocket.url, { headers: { 'device-id': MAC, authorization: 'Bearer ' + o.websocket.token } });
  await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('sin respuesta: ' + JSON.stringify(ev))), 12000);
    w.on('open', () => w.send(JSON.stringify({ type: 'hello', version: 1, transport: 'websocket', audio_params: { format: 'opus', sample_rate: 16000, channels: 1, frame_duration: 60 } })));
    w.on('message', (d, bin) => { if (bin) { audio += dec.decode(d).length / 2; return; } const m = JSON.parse(d); ev.push(m); if (m.type === 'hello') w.send(JSON.stringify({ type: 'listen', state: 'detect', text: texto })); if (m.type === 'tts' && m.state === 'stop') { clearTimeout(t); ok(); } }); w.on('error', no); });
  w.close(); return { ev, audio };
};
test('conversa con emoción, frases y audio Opus', async () => {
  const { ev, audio } = await charlar('hola'); const tipos = ev.map(e => e.type + (e.state ? ':' + e.state : ''));
  assert.deepEqual(tipos.filter(t => t.startsWith('tts')), ['tts:start', 'tts:sentence_start', 'tts:sentence_start', 'tts:stop']); assert.ok(ev.some(e => e.emotion === 'happy')); assert.ok(!ev.some(e => /emo>/.test(e.text || ''))); assert.ok(audio >= 24000);
});
test('si Mistral falla responde Groq; si todo falla, avisa', async () => {
  fallar = { mistral: 500 }; vistos.length = 0; assert.ok((await charlar('hola otra vez')).ev.some(e => /Hola, JC/.test(e.text || ''))); assert.ok(vistos.some(v => v.url.startsWith('/groq/chat')));
  fallar = { mistral: 500, groq: 500 }; assert.ok((await charlar('¿estás?')).ev.some(e => /cortó la conexión/.test(e.text || ''))); fallar = {};
});
test('corta frases sin romper abreviaturas ni números', () => {
  const s = new Separador(), r = []; for (const c of 'El Ing. Rojas midió 3.5 metros. Luego subió a la grúa. ¡Bien!') r.push(...s.agregar(c)); r.push(...s.fin());
  assert.deepEqual(r.filter(x => x.frase).map(x => x.frase), ['El Ing. Rojas midió 3.5 metros.', 'Luego subió a la grúa. ¡Bien!']); assert.equal(r[0].emocion, 'neutral');
});
test('descarta lo que Whisper inventa con ruido', () => { assert.ok(esInvento('Subtítulos realizados por la comunidad de Amara.org', 3000)); assert.ok(esInvento('...', 900)); assert.ok(esInvento('Gracias.', 400)); assert.ok(!esInvento('Gracias.', 1200)); assert.ok(!esInvento('¿Cómo uso la eslinga?', 900)); });
test('lee WAV y conserva la duración', () => { const x = new Int16Array(16000).fill(1000); assert.equal(desdeWav(aWav(x, 16000), 24000).length, 24000); });
