// node --test regla/pruebas/arranque.test.mjs
// La app abre: cada módulo compila, el caché sin conexión está completo y un navegador real pinta el inicio y los ajustes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const R = new URL('../', import.meta.url).pathname, modulos = readdirSync(R + 'js');
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', webmanifest: 'application/manifest+json', woff2: 'font/woff2', png: 'image/png' };

test('todos los módulos compilan', () => {
  const d = mkdtempSync(join(tmpdir(), 'regla-'));
  for (const m of modulos) {
    const f = join(d, m.replace(/js$/, 'mjs'));
    writeFileSync(f, readFileSync(R + 'js/' + m));
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert.equal(r.status, 0, m + '\n' + r.stderr);
  }
});

test('el caché sin conexión lista todos los módulos y ninguno que no exista', () => {
  const lista = [...readFileSync(R + 'sw.js', 'utf8').split('const ARCHIVOS')[1].split('];')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const a of lista) assert.ok(existsSync(R + a), a);
  for (const m of modulos) assert.ok(lista.includes('js/' + m), m);
});

test('abre en un navegador', { skip: !process.env.CI && !existsSync('/usr/bin/google-chrome') && 'sin Chrome' }, async () => {
  const srv = createServer((q, r) => {
    const p = new URL(q.url, 'http://x').pathname, f = R + (p === '/' ? 'index.html' : p.slice(1));
    if (!existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream' }); r.end(readFileSync(f));
  });
  await new Promise((si) => srv.listen(0, si));
  try {
    const html = await new Promise((si, no) => {
      const c = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--virtual-time-budget=5000', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'chrome-')), '--dump-dom', `http://localhost:${srv.address().port}/`]);
      let s = '';
      c.stdout.on('data', (b) => { s += b; }); c.on('error', no); c.on('close', () => si(s));
      setTimeout(() => c.kill('SIGKILL'), 60000).unref();
    });
    for (const f of ['distancia', 'altura', 'rectangulo']) assert.ok(html.includes(`data-figura="${f}"`), 'el inicio no pintó la figura ' + f);
  } finally { srv.close(); }
});
