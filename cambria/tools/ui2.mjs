// 1回目の起動・種を植えたあと・横長の画面・オフライン・とじる瞬間の保存・新しい版への入れかえを確かめる（開発用）: node tools/ui2.mjs outdir [場面…]
import fs from 'node:fs';
import { serve, launch, phone } from './serve.mjs';
const out = process.argv[2] || '/tmp/ui2', only = process.argv.slice(3);
fs.mkdirSync(out, { recursive: true });
let next = false; // true のあいだは「つぎの版」を公開したことにする（題名と版だけがちがう）
const s = await serve((u, d) => (!next ? d : u.endsWith('/sw.js') ? String(d).replace(/(const CACHE = 'tsubu-cambria-)[^']*/, '$1next') : u.endsWith('index.html') || u.endsWith('/') ? String(d).replace(/<title>[^<]*/, '<title>つぎの版') : d)), b = await launch();
const ready = (pg) => pg.waitForFunction("document.querySelector('#title .btn')", null, { timeout: 90000 });
const logs = [];
const flow = {
  // 最初の生き物から始めて、案内を最後まで読む
  async first() {
    const pg = await phone(b, 3);
    await pg.goto(s.url + 'index.html'); await ready(pg); await pg.waitForTimeout(2000);
    await pg.locator('#title .btn:has-text("最初の生き物")').click(); await pg.waitForTimeout(2200);
    await pg.screenshot({ path: `${out}/f1.png` });
    for (let i = 0; await pg.locator('#tip .btn').count(); i++) { await pg.locator('#tip .btn').click(); await pg.waitForTimeout(500); if (i < 3) await pg.screenshot({ path: `${out}/f${i + 2}.png` }); }
    await pg.locator('#speed button:nth-child(4)').click(); await pg.waitForTimeout(6000); await pg.screenshot({ path: `${out}/f5.png` });
    await pg.evaluate("(() => { const w = __cambria.app.world; for (let i = 0; i < 20 * 60 * 6; i++) { w.step(); if (i % 40) w.events.length = 0; } })()");
    await pg.waitForTimeout(2500); await pg.screenshot({ path: `${out}/f6.png` });
    logs.push(...pg.logs); await pg.context().close();
  },
  // 種を植えて、しばらくたったあとの一覧
  async seeds() {
    const pg = await phone(b, 3);
    await pg.goto(s.url + 'index.html'); await ready(pg);
    await pg.locator('#title .btn:has-text("進んだ海")').click(); await pg.waitForTimeout(1500);
    await pg.evaluate(`(async () => { const { app } = __cambria, w = app.world; const S = await import('./js/sim/seeds.js'); w.rng.next();
      const at = (x, z) => Math.min(1, Math.max(0, -w.sea.height(x, z)));
      const P = (id) => S.POLICIES.find((p) => p.id === id);
      for (const [n, h, b, p, x, z] of [['ナギ', 0, 1, 'lazy', -20, 10], ['コハク', 0.1, 1, 'sun', 25, 20], ['シズク', 0.8, 2, 'hunt', 5, -35]]) S.plant(w, { name: n, hue: h, body: S.BODIES[b], drives: P(p).d, lr: 0.6, lam: 0.85, rate: 1, dep: at(x, z) }, x, z);
      for (let i = 0; i < 20 * 100; i++) { w.step(); w.events.length = 0; } })()`);
    await pg.waitForTimeout(800); await pg.screenshot({ path: `${out}/s1.png` });
    await pg.locator('#dock button:nth-child(2)').click(); await pg.waitForTimeout(700); await pg.screenshot({ path: `${out}/s2.png` });
    logs.push(...pg.logs); await pg.context().close();
  },
  async wide() {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => logs.push(e.message));
    await pg.goto(s.url + 'index.html'); await ready(pg); await pg.waitForTimeout(2300); await pg.screenshot({ path: `${out}/w1.png` });
    await pg.locator('#title .btn:has-text("進んだ海")').click(); await pg.waitForTimeout(3000); await pg.screenshot({ path: `${out}/w2.png` });
    await pg.evaluate("(() => { const { app, U } = __cambria; U.openCard(app.world.list.filter((c) => c.full && c.B.cnt[2] && c.B.n > 6).sort((a, b) => b.gen - a.gen)[0]); })()");
    await pg.waitForTimeout(2000); await pg.screenshot({ path: `${out}/w3.png` });
    await pg.locator('#card .btn:has-text("先祖")').click(); await pg.waitForTimeout(4000); await pg.screenshot({ path: `${out}/w4.png` }); await pg.locator('#lin .x').click();
    await pg.waitForTimeout(400); await pg.locator('#card .x').click(); await pg.locator('#dock button:nth-child(3)').click(); await pg.waitForTimeout(900); await pg.screenshot({ path: `${out}/w5.png` });
    await ctx.close();
  },
  // 一度ひらいたあと、通信なしでもう一度ひらけるか
  async offline() {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => logs.push(e.message));
    await pg.goto(s.url + 'index.html'); await ready(pg);
    await pg.evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)");
    await pg.waitForFunction("caches.keys().then((k) => k.some((n) => n.startsWith('tsubu-cambria-')))");
    await pg.waitForTimeout(1500);
    console.log('保存したファイル', await pg.evaluate("caches.keys().then(async (k) => (await (await caches.open(k.find((n) => n.startsWith('tsubu-cambria-')))).keys()).length)"));
    await ctx.setOffline(true); await pg.reload(); await ready(pg); await pg.waitForTimeout(1500); await pg.screenshot({ path: `${out}/o1.png` });
    await pg.locator('#title .btn:has-text("進んだ海")').click(); await pg.waitForTimeout(2000); await pg.screenshot({ path: `${out}/o2.png` });
    console.log('通信なしで開いた海', await pg.evaluate("__cambria.app.world.list.length"), '匹');
    await ctx.close();
  },
  // とじる瞬間まで進んだ海が、つぎに開いたときに残っているか
  async keep() {
    for (const how of ['読み直す', 'とじる']) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
      let pg = await ctx.newPage();
      await pg.goto(s.url + 'index.html'); await ready(pg); await pg.locator('#title .btn:has-text("進んだ海")').click(); await pg.waitForTimeout(1200);
      const t = await pg.evaluate("(() => { const { app } = __cambria, w = app.world; for (let i = 0; i < 1200; i++) { w.step(); w.events.length = 0; } app.paused = true; return w.t; })()");
      if (how === '読み直す') await pg.reload();
      else { const q = await ctx.newPage(); await pg.close(); pg = q; await pg.goto(s.url + 'index.html'); }
      await ready(pg); await pg.locator('#title .btn.go').click(); await pg.waitForTimeout(300);
      const t2 = await pg.evaluate('__cambria.app.world.t');
      if (t2 < t - 0.2) throw new Error(`${how}: ${t.toFixed(1)} まで進めた海が ${t2.toFixed(1)} にもどった`);
      await ctx.close();
    }
  },
  // 新しい版が公開されたら、はじめの画面では読み直し、海や説明を見ている最中は読み直さないか
  async update() {
    const is = (pg, want) => pg.title().then((x) => { if ((x === 'つぎの版') !== want) throw new Error(`${want ? '新しい版にならない' : '読み直してしまった'}（${x}）`); });
    for (const at of ['title', 'sea', 'guide']) {
      next = false;
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
      let pg = await ctx.newPage();
      const open = async () => { await pg.goto(s.url + 'index.html?sw'); await ready(pg); };
      await open(); await pg.waitForTimeout(3000); // はじめての保存では読み直さない
      await pg.evaluate('window.first = 1'); await pg.waitForTimeout(1500);
      if (!(await pg.evaluate('window.first'))) throw new Error('はじめての保存で読み直した');
      if (at === 'sea') { await pg.locator('#title .btn').first().click(); await pg.waitForTimeout(800); next = true; await pg.evaluate('navigator.serviceWorker.getRegistration().then((r) => { r.update(); })'); }
      else { next = true; await open(); if (at === 'guide') await pg.evaluate('__cambria.U.openGuide(0, 0)'); }
      if (at === 'title') { await pg.waitForSelector('#toast'); await pg.screenshot({ path: `${out}/u1.png` }); }
      if (at === 'sea') { await pg.waitForSelector('#toast'); await pg.screenshot({ path: `${out}/u2.png` }); }
      await pg.waitForTimeout(6000); await is(pg, at === 'title');
      if (at === 'guide') { await pg.locator('#guide .x').click(); await pg.waitForTimeout(5000); await is(pg, true); }
      if (at === 'sea') { const q = await ctx.newPage(); await pg.close(); pg = q; await open(); await is(pg, true); }
      await ctx.close();
    }
    next = false;
  },
};
for (const k in flow) {
  if (only.length && !only.includes(k)) continue;
  try { await flow[k](); console.log('ok', k); } catch (e) { console.log('NG', k, e.message.split('\n')[0]); }
}
console.log([...new Set(logs)].filter((l) => !/GPU stall/.test(l)).slice(0, 15).join('\n'));
await b.close();
s.close();
