// 「あそびかた」の実演を、決まった時刻ごとに撮って1枚に並べる（開発用）
//   node tools/guide.mjs <出力先のフォルダ> [画面:番号 …] [every=0.9] [w=390 h=844 dpr=3]
//   画面は 0=あそびかた、1=粒のはたらき。省くと全部。例: node tools/guide.mjs /tmp/g 1:4 0:2
import fs from 'node:fs';
import { serve, launch } from './serve.mjs';
const arg = process.argv.slice(2), out = arg.shift() || '/tmp/guide';
const o = Object.fromEntries(arg.filter((a) => a.includes('=')).map((a) => a.split('='))), every = +(o.every || 0.9);
let list = arg.filter((a) => /^\d:\d+$/.test(a)).map((a) => a.split(':').map(Number));
if (!list.length) list = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0, i]).concat([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [1, i]));
fs.mkdirSync(out, { recursive: true });
const s = await serve(), b = await launch();
const ctx = await b.newContext({ viewport: { width: +(o.w || 390), height: +(o.h || 844) }, deviceScaleFactor: +(o.dpr || 3), hasTouch: true });
const pg = await ctx.newPage(), logs = [];
pg.on('pageerror', (e) => logs.push(e.message));
await pg.goto(s.url + 'index.html');
await pg.waitForFunction("document.querySelector('#title .btn')", null, { timeout: 90000 });
for (const [tab, idx] of list) {
  const r = await pg.evaluate(async ([tab, idx, every]) => {
    const { U, app, R } = __cambria;
    U.guide?.close();
    U.openGuide(tab, idx);
    const st = U.guide.stage;
    app.scene = { ...app.scene, frame() {} }; // 自動の進行を止めて、手で進める
    const d = st.ink.d, r = st.rc, X = Math.floor(r.left / d), Y = Math.floor(r.top / d), W = Math.floor(r.width / d), H = Math.floor(r.height / d), k = (R.w * d) / innerWidth;
    const shots = [];
    for (let a = 0; a < st.scene.acts.length; a++) {
      st.begin(a);
      let next = 0.35;
      for (let n = 0; n < 1200 && st.act === a; n++) {
        st.frame(1 / 30);
        if (st.act !== a || st.T === 0 || st.T < next) continue;
        next += every;
        const cv = document.createElement('canvas'), g = cv.getContext('2d');
        cv.width = W;
        cv.height = H;
        g.imageSmoothingEnabled = false;
        g.drawImage(R.canvas, X * k, Y * k, W * k, H * k, 0, 0, W, H);
        g.globalAlpha = +(st.ink.cv.style.opacity || 1);
        g.drawImage(st.ink.cv, X, Y, W, H, 0, 0, W, H);
        g.globalAlpha = 1;
        g.fillStyle = '#fff';
        g.font = '10px PM10';
        g.fillText(`幕${a + 1} ${st.T.toFixed(1)}s 文${st.base + st.note + 1}`, 3, H - 4);
        shots.push(cv);
      }
    }
    const C = 6, all = document.createElement('canvas'), g = all.getContext('2d');
    all.width = C * (W + 4);
    all.height = Math.ceil(shots.length / C) * (H + 4);
    g.fillStyle = '#444';
    g.fillRect(0, 0, all.width, all.height);
    shots.forEach((q, i) => g.drawImage(q, (i % C) * (W + 4) + 2, Math.floor(i / C) * (H + 4) + 2));
    return { url: all.toDataURL(), name: st.scene.name, n: shots.length };
  }, [tab, idx, every]);
  fs.writeFileSync(`${out}/${tab}-${idx}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(`${tab}:${idx} ${r.name} ${r.n}コマ`);
}
console.log([...new Set(logs)].join('\n') || 'エラーなし');
await b.close();
s.close();
