/* Puerta HTTP. La red WiFi solo ve el registro de placas (/xiaozhi/ota/); el panel responde únicamente dentro del propio teléfono. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import { WEB, VERSION, guardar, aplicarCambios, publica } from './config.mjs';
import { VOCES, MODELOS } from './ia.mjs';
import { log, desde } from './registro.mjs';

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const MAC = /^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/;

export const firmar = (cfg, id) => crypto.createHmac('sha256', cfg.secreto).update(id).digest('base64url');
export const firmaValida = (cfg, id, f) => { const a = Buffer.from(firmar(cfg, id)), b = Buffer.from(String(f || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); };
/* el panel exige las dos cosas: que la petición salga del teléfono y que el navegador haya pedido localhost.
   Así tampoco se abre detrás de un proxy ni con un dominio que apunte a 127.0.0.1 */
export const esPanel = req => LOCAL.has(req.socket.remoteAddress) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '') && !req.headers['x-forwarded-for'];

/* os.networkInterfaces() falla en Android; abrir un socket UDP dice qué IP usaría el teléfono, sin enviar nada */
export function miIp() {
  return new Promise(ok => {
    const s = dgram.createSocket('udp4'); const fin = v => { try { s.close(); } catch {} ok(v); };
    s.on('error', () => fin(null));
    try { s.connect(53, '192.168.1.1', () => { try { const a = s.address().address; fin(a === '0.0.0.0' || a.startsWith('127.') ? null : a); } catch { fin(null); } }); } catch { fin(null); }
  });
}
const leer = (req, max = 65536) => new Promise((ok, no) => { let n = 0; const p = []; req.on('data', c => { n += c.length; if (n > max) { no(Object.assign(new Error('demasiado grande'), { status: 413 })); req.destroy(); } else p.push(c); }); req.on('end', () => ok(Buffer.concat(p).toString('utf8'))); req.on('error', no); });
const json = (res, o, st = 200) => { const b = JSON.stringify(o); res.writeHead(st, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(b), 'cache-control': 'no-store' }); res.end(b); };

export function crearHttp(app) {
  const { cfg, ia, memoria } = app;
  const pendientes = new Map();   // placas que pidieron entrar: id -> {codigo, nombre, t}

  function ota(req, res, cuerpo, ruta) {
    const id = String(req.headers['device-id'] || '').toLowerCase(); const local = esPanel(req);
    if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Colita está lista. Pon esta misma dirección en Opciones avanzadas de tu placa.\n'); }
    const esSim = /^simulador-[a-z0-9]{6,20}$/.test(id) && local;
    if (!esSim && !MAC.test(id)) return json(res, { error: 'Falta Device-Id' }, 400);
    const datos = (() => { try { return JSON.parse(cuerpo || '{}'); } catch { return {}; } })();
    const nombre = esSim ? 'Simulador' : String(datos.board?.type || datos.board?.name || 'Placa').replace(/[^\w .-]/g, '').slice(0, 40);
    if (cfg.dispositivos[id]?.permitido || esSim) {
      if (ruta.endsWith('/activate')) return json(res, { message: 'ok' });
      const seguro = req.headers['x-forwarded-proto'] === 'https';
      return json(res, {
        server_time: { timestamp: Date.now(), timezone_offset: desfase(cfg.zona) },
        firmware: { version: String(datos.application?.version || '0.0.0'), url: '' },
        websocket: { url: `${seguro ? 'wss' : 'ws'}://${req.headers.host}/xiaozhi/v1/`, token: firmar(cfg, id), version: 1 }
      });
    }
    let p = pendientes.get(id);
    if (!p) { if (pendientes.size > 20) pendientes.delete(pendientes.keys().next().value); p = { codigo: String(crypto.randomInt(100000, 1000000)), nombre }; pendientes.set(id, p); log('aviso', `Una placa nueva pide entrar (${id}, código ${p.codigo}). Autorízala en Placa.`); }
    p.t = Date.now();
    if (ruta.endsWith('/activate')) return json(res, { message: 'pendiente' }, 202);
    json(res, {
      server_time: { timestamp: Date.now(), timezone_offset: desfase(cfg.zona) }, firmware: { version: String(datos.application?.version || '0.0.0'), url: '' },
      activation: { code: p.codigo, message: `Autoriza esta placa en el panel de Colita\n${p.codigo}`, challenge: crypto.randomBytes(16).toString('hex'), timeout_ms: 30000 }
    });
  }

  async function api(req, res, url) {
    if (req.method === 'POST') {
      const o = req.headers.origin; if (o && o !== `http://${req.headers.host}`) return json(res, { error: 'origen no permitido' }, 403);
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(res, { error: 'se espera JSON' }, 415);
    }
    const ruta = req.method + ' ' + url.pathname;
    if (ruta === 'GET /api/estado') {
      const ip = await miIp();
      for (const [k, p] of pendientes) if (Date.now() - p.t > 15 * 60e3) pendientes.delete(k);
      return json(res, { version: VERSION, config: publica(cfg), listo: { oido: ia.tiene('oido'), mente: ia.tiene('mente'), voz: ia.tiene('voz') }, problemas: Object.fromEntries(ia.malas), cupo: ia.resumenCupo(), voces: VOCES, modelos: MODELOS,
        url_placa: ip ? `http://${ip}:${cfg.puerto}/xiaozhi/ota/` : null, recuerdos: memoria.recuerdos,
        placas: Object.entries(cfg.dispositivos).map(([id, d]) => ({ id, nombre: d.nombre, en_linea: [...app.sesiones].some(s => s.dispositivo.id === id) })),
        pendientes: [...pendientes].map(([id, p]) => ({ id, nombre: p.nombre, codigo: p.codigo })) });
    }
    if (ruta === 'GET /api/registro') return json(res, desde(+url.searchParams.get('desde') || 0));
    if (ruta === 'GET /api/voces-mistral') return json(res, await ia.vocesMistral());
    if (req.method !== 'POST') return json(res, { error: 'no existe' }, 404);
    let b; try { b = JSON.parse(await leer(req) || '{}'); } catch (e) { return json(res, { error: e.message }, e.status || 400); }
    if (ruta === 'POST /api/config') { const antes = { ...cfg.claves }; const errores = aplicarCambios(cfg, b); for (const p of Object.keys(antes)) if (antes[p] !== cfg.claves[p]) ia.claveCambiada(p); if (b.voz) ia.cache.clear(); return json(res, { errores, config: publica(cfg) }, errores.length ? 422 : 200); }
    if (ruta === 'POST /api/probar') { const ps = Object.keys(cfg.claves).filter(p => cfg.claves[p]); return json(res, Object.fromEntries(await Promise.all(ps.map(async p => [p, await ia.probarClave(p)])))); }
    if (ruta === 'POST /api/placa') {
      const id = String(b.id || '').toLowerCase(); if (!MAC.test(id)) return json(res, { error: 'placa no válida' }, 400);
      if (b.accion === 'permitir' && pendientes.has(id)) { cfg.dispositivos[id] = { permitido: true, nombre: pendientes.get(id).nombre }; pendientes.delete(id); log('info', `Placa ${id} autorizada.`); }
      else if (b.accion === 'quitar') { delete cfg.dispositivos[id]; pendientes.delete(id); for (const s of app.sesiones) if (s.dispositivo.id === id) s.ws.close(1008, 'sin permiso'); }
      else return json(res, { error: 'no hay nada que hacer' }, 400);
      guardar(cfg); return json(res, { ok: true });
    }
    if (ruta === 'POST /api/memoria') { if (b.accion === 'charla') memoria.borrarCharla(); else if (b.accion === 'todo') memoria.borrarTodo(); else if (b.accion === 'uno') { memoria.recuerdos = memoria.recuerdos.filter(r => r !== b.texto); memoria.guardar(); } return json(res, { ok: true, recuerdos: memoria.recuerdos }); }
    json(res, { error: 'no existe' }, 404);
  }

  return async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'), ruta = url.pathname;
      if (/^\/xiaozhi\/ota(\/|\/activate)?$/.test(ruta) && ['GET', 'POST'].includes(req.method)) return ota(req, res, req.method === 'POST' ? await leer(req) : '', ruta);
      if (!esPanel(req)) { res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('El panel solo se abre en el mismo teléfono, en http://localhost:' + cfg.puerto + '\n'); }
      if (ruta.startsWith('/api/')) return await api(req, res, url);
      const f = path.normalize(path.join(WEB, ruta === '/' ? 'index.html' : decodeURIComponent(ruta)));
      if (!f.startsWith(WEB + path.sep) || !TIPOS[path.extname(f)] || !fs.existsSync(f)) { res.writeHead(404); return res.end('No existe'); }
      res.writeHead(200, { 'content-type': TIPOS[path.extname(f)], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://localhost:* ws://127.0.0.1:*; frame-ancestors 'none'" });
      fs.createReadStream(f).pipe(res);
    } catch (e) { log('error', 'Petición: ' + e.message); if (!res.headersSent) json(res, { error: e.message }, e.status || 500); else res.end(); }
  };
}
function desfase(zona) {
  const d = new Date(Math.floor(Date.now() / 60000) * 60000), p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zona, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d).map(x => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - d.getTime()) / 60000);
}
