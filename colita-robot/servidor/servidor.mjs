#!/usr/bin/env node
/* Colita Robot · servidor de voz para la placa ESP32-S3 y simulador en el celular */
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { cargar, VERSION } from './src/config.mjs';
import { prepararAudio } from './src/audio.mjs';
import { IA } from './src/ia.mjs';
import { Memoria } from './src/memoria.mjs';
import { Sesion } from './src/sesion.mjs';
import { crearHttp, firmaValida, esPanel, miIp } from './src/http.mjs';
import { log } from './src/registro.mjs';

export async function iniciar({ puerto } = {}) {
  await prepararAudio();
  const cfg = cargar(); if (puerto !== undefined) cfg.puerto = puerto;
  const app = { cfg, ia: new IA(cfg), memoria: new Memoria(), sesiones: new Set() };
  const srv = http.createServer(crearHttp(app));
  const wss = new WebSocketServer({ noServer: true, maxPayload: 65536, perMessageDeflate: false });
  srv.on('upgrade', (req, sock, cab) => {
    const no = m => { sock.write(`HTTP/1.1 ${m}\r\nConnection: close\r\n\r\n`); sock.destroy(); };
    try {
      const u = new URL(req.url, 'http://x'); if (!/^\/xiaozhi\/v1\/?$/.test(u.pathname)) return no('404 Not Found');
      const o = req.headers.origin; if (o && o !== `http://${req.headers.host}` && o !== `https://${req.headers.host}`) return no('403 Forbidden');
      const id = String(req.headers['device-id'] || u.searchParams.get('device-id') || '').toLowerCase();
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || u.searchParams.get('token');
      const sim = id.startsWith('simulador-') && esPanel(req);
      if (!firmaValida(cfg, id, token) || !(sim || cfg.dispositivos[id]?.permitido)) { log('aviso', `Rechacé una conexión sin permiso (${id.slice(0, 24) || 'sin identificar'}).`); return no('401 Unauthorized'); }
      if (app.sesiones.size >= 4) return no('503 Service Unavailable');
      wss.handleUpgrade(req, sock, cab, ws => app.sesiones.add(new Sesion({ ws, app, dispositivo: { id, nombre: sim ? 'Simulador' : cfg.dispositivos[id].nombre } })));
    } catch { no('400 Bad Request'); }
  });
  await new Promise((ok, no) => { srv.once('error', no); srv.listen(cfg.puerto, process.env.COLITA_ESCUCHA || '0.0.0.0', ok); });
  cfg.puerto = srv.address().port;
  app.cerrar = () => new Promise(ok => { for (const s of app.sesiones) s.ws.terminate(); srv.closeAllConnections(); srv.close(ok); });
  return app;
}

if (process.argv[1] && import.meta.url === new URL('file://' + (await import('node:fs')).realpathSync(process.argv[1])).href) {
  try {
    const app = await iniciar({ puerto: process.env.PORT ? +process.env.PORT : undefined }); const ip = await miIp();
    console.log(`\n  Colita Robot ${VERSION}\n  Simulador y panel:  http://localhost:${app.cfg.puerto}\n  Dirección OTA para la placa:  ${ip ? `http://${ip}:${app.cfg.puerto}/xiaozhi/ota/` : 'conéctate a un WiFi para verla'}\n  Detener: Ctrl + C\n`);
    if (!app.ia.tiene('mente') || !app.ia.tiene('oido')) console.log('  Falta pegar tus claves. Hazlo en la pestaña Claves.\n');
    const salir = () => { app.cerrar().then(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); };
    process.on('SIGINT', salir); process.on('SIGTERM', salir);
    process.on('unhandledRejection', e => log('error', 'Interno: ' + (e?.message || e)));
  } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? '\n  Colita ya está corriendo en otra ventana de Termux. Abre http://localhost:8003\n' : '\n  No pude arrancar: ' + e.message + '\n'); process.exit(1);
  }
}
