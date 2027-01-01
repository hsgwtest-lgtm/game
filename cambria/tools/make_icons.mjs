// アイコンとSNS用の絵を作る（開発用）: node tools/make_icons.mjs
import { serve, launch, ROOT } from './serve.mjs';
const s = await serve(), b = await launch();
const shot = async (w, h, js, out) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => console.log('ERR', e.message));
  await pg.goto(s.url + 'tools/icon.html');
  await pg.waitForFunction('window.ready');
  await pg.evaluate(js);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: `${ROOT}/icons/${out}` });
  await ctx.close();
};
await shot(512, 512, 'icon(512, 6, 19)', 'icon-512.png');
await shot(192, 192, 'icon(192, 2, 19)', 'icon-192.png');
await shot(180, 180, 'icon(180, 2, 19)', 'apple-touch-icon.png');
await shot(512, 512, 'icon(512, 6, 25)', 'icon-maskable-512.png');
await shot(1200, 630, "og('/data/sea.json')", 'og.png');
await b.close();
s.close();
