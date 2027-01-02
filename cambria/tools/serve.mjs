// 開発用: リポジトリの一番上を配信して、ヘッドレスのブラウザを起動する
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
// patch(パス, 中身) で、配る中身をその場で変えられる（「つぎの版」を公開したふりをする、など）
export async function serve(patch = null) {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    let p = u.startsWith('/tmp/') ? u : path.join(ROOT, u);
    if (p.endsWith('/')) p += 'index.html';
    fs.readFile(p, (e, d) => {
      if (e) return r.writeHead(404), r.end();
      r.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
      r.end(patch ? patch(u, d) : d);
    });
  });
  await new Promise((ok) => srv.listen(0, ok));
  return { url: `http://127.0.0.1:${srv.address().port}/`, close: () => srv.close() };
}
export async function launch() {
  let pw;
  for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright/index.mjs']) {
    try {
      pw = await import(p.startsWith('/') ? pathToFileURL(p).href : p);
      break;
    } catch {}
  }
  const b = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-networking', '--disable-component-update'] });
  return b;
}
export async function phone(b, dpr = 3) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  pg.logs = [];
  pg.on('console', (m) => { if (['error', 'warning'].includes(m.type())) pg.logs.push(`[${m.type()}] ${m.text()}`); });
  pg.on('pageerror', (e) => pg.logs.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
  return pg;
}
