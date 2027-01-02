// 画面を通しで操作して撮る（開発用）: node tools/ui.mjs outdir [場面…]
import fs from 'node:fs';
import { serve, launch, phone } from './serve.mjs';
const out = process.argv[2] || '/tmp/ui', only = process.argv.slice(3);
fs.mkdirSync(out, { recursive: true });
const s = await serve(), b = await launch(), pg = await phone(b, +(process.env.DPR || 3));
await pg.goto(s.url + 'index.html', { waitUntil: 'load' });
await pg.waitForFunction("document.querySelector('#title .btn')", null, { timeout: 90000 });
const wait = (ms) => pg.waitForTimeout(ms);
const shot = async (n) => { await pg.screenshot({ path: `${out}/${n}.png` }); };
const tap = async (t) => { const l = pg.locator(t).first(); await l.click({ timeout: 8000 }); await wait(350); };
const ev = (f) => pg.evaluate(f);
const flow = {
  async title() { await wait(2600); await shot('01-title'); },
  async help() { await tap('#title .btn:has-text("あそびかた")'); await wait(2500); await shot('02-help'); await tap('#guide .gn .btn.go'); await wait(2500); await shot('02-help2'); await tap('#guide .gt button:nth-child(2)'); await wait(2500); await shot('02-help3'); await tap('#guide .gx .x'); },
  async sea() { await tap('#title .btn:has-text("進んだ海")'); await wait(2500); await shot('03-sea'); await wait(5000); await shot('04-sea2'); },
  async card() {
    await ev(`(() => { const { app, U } = __cambria; const c = app.world.list.filter((c) => c.full && c.B.cnt[2] && c.B.n > 6).sort((a, b) => b.gen - a.gen)[0]; U.openCard(c); })()`);
    await wait(2200); await shot('05-card'); await tap('#card .btn:has-text("くわしく")'); await wait(400); await shot('06-card2');
  },
  async brain() { await tap('#card .btn:has-text("脳")'); await wait(700); await shot('07-brain'); await tap('.sheet.full .x'); },
  async line() { await tap('#card .btn:has-text("先祖")'); await wait(2500); await shot('08-line'); await wait(5000); await shot('09-line2'); await wait(9000); await shot('10-line3'); await tap('#lin .x'); await wait(600); await shot('11-back'); await tap('#card .btn:has-text("標本に")'); await tap('#card .x'); },
  async tools() { await tap('#dock button:nth-child(1)'); await shot('12-tools'); await tap('.tool:has-text("栄養")'); await pg.touchscreen.tap(190, 400); await wait(300); await shot('13-food'); await tap('#toolbar .btn'); },
  async seeds() { await tap('#dock button:nth-child(2)'); await shot('14-seeds'); await tap('.sheet .btn.go'); await wait(500); await shot('15-edit'); await ev(`document.querySelector('.sheet .sc').scrollTop = 420`); await wait(200); await shot('16-edit2'); await ev(`document.querySelector('.sheet .sc').scrollTop = 0`); await tap('.pick button:has-text("描く")'); await wait(300); await shot('17-hex'); await ev(`document.querySelector('.sheet .sc').scrollTop = 9999`); await wait(200); await shot('18-edit3'); await tap('.sheet .btn.go'); await wait(1200); await shot('19-plant'); await pg.touchscreen.tap(200, 430); await wait(700); await shot('20-planted'); await wait(2500); await shot('21-planted2'); await tap('#card .x').catch(() => {}); },
  async tree() { await tap('#dock button:nth-child(3)'); await wait(700); await shot('22-tree'); await pg.touchscreen.tap(195, 420); await wait(400); await shot('23-treepop'); await tap('.stage .sh .x'); },
  async book() { await tap('#dock button:nth-child(4)'); await wait(400); await shot('24-log'); await tap('.tabs button:nth-child(2)'); await wait(400); await shot('25-zukan'); await tap('.tabs button:nth-child(3)'); await wait(500); await shot('26-graph'); await tap('.sheet .x'); },
  async menu() { await tap('#dock button:nth-child(5)'); await wait(300); await shot('27-menu'); await tap('.sheet .btn:has-text("課題")'); await wait(300); await shot('28-goals'); await tap('.sheet .x'); },
  async skip() { await tap('#speed button:nth-child(6)'); await shot('29-skip'); await tap('.modal .btn:nth-child(1)'); await wait(3000); await shot('30-skip2'); await pg.waitForSelector('.modal .btn.go', { timeout: 120000 }); await shot('31-skip3'); await tap('.modal .btn.go'); },
  async pure() { await tap('#side button:nth-child(1)'); await wait(3500); await shot('32-pure'); await pg.touchscreen.tap(190, 300); await wait(300); },
  async reload() { await ev('__cambria.app.mode'); await pg.reload({ waitUntil: 'load' }); await pg.waitForFunction("document.querySelector('#title .btn')", null, { timeout: 90000 }); await wait(2500); await shot('33-title-save'); await tap('#title .btn.go'); await wait(2000); await shot('34-continued'); },
};
for (const k in flow) {
  if (only.length && !only.includes(k)) continue;
  try { await flow[k](); console.log('ok', k); } catch (e) { console.log('NG', k, e.message.split('\n')[0]); await shot('NG-' + k); }
}
const info = await ev('(() => { const { app, R } = __cambria; return { mode: app.mode, rate: app.rate, pop: app.world?.list.length, w: R.w, h: R.h, dot: app.dot }; })()');
console.log(JSON.stringify(info));
console.log([...new Set(pg.logs)].filter((l) => !/GPU stall|404/.test(l)).slice(0, 15).join('\n'));
await b.close();
s.close();
