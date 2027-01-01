// いくつかの海を進めて、多様さ・くらし方・目の数などの平均を1行にまとめる（つり合いの調整用）
//   node tools/eval.mjs seeds=1,2,3,4 min=60 "BLOOM=0.4 MEAT=0.5" ...
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
if (!isMainThread) {
  const { World, TUNE, HZ } = await import('../js/sim/world.js');
  const { lifeOf } = await import('../js/sim/history.js');
  const { EYE, FANG, SHELL, SPINE } = await import('../js/sim/genome.js');
  const { seed, min, P } = workerData;
  for (const k in P) if (TUNE[k] !== undefined) TUNE[k] = P[k];
  const w = new World({ seed, matter: P.matter || 5000 });
  w.begin();
  const m = { pop: 0, life: [0, 0, 0, 0, 0], sp: 0, eye: 0, eyeS: 0, sw: 0, size: 0, big: 0, spd: 0, fang: 0, shell: 0, spine: 0, conn: 0, lr: 0, n: 0, all5: 0, hunt0: 0 };
  let firstHunt = 0;
  const late = { ...m, life: [0, 0, 0, 0, 0] };
  const T = min * 60 * HZ, t0 = Date.now();
  for (let i = 1; i <= T; i++) {
    w.step();
    w.events.length = 0;
    if (i % (20 * HZ) === 0) {
      const L = w.list, life = [0, 0, 0, 0, 0];
      let eye = 0, sw = 0, es = 0, size = 0, spd = 0, fang = 0, shell = 0, spine = 0, big = 0, lr = 0;
      for (const c of L) {
        life[lifeOf(c)]++;
        if (c.B.cnt[EYE]) eye++;
        if (c.push > 0) { sw++; if (c.B.cnt[EYE]) es++; spd += c.spd; lr += c.lr; }
        size += c.B.n; big = Math.max(big, c.B.n);
        if (c.B.cnt[FANG]) fang++; if (c.B.cnt[SHELL] >= 2) shell++; if (c.B.cnt[SPINE] >= 2) spine++;
      }
      if (life[0] && !firstHunt) firstHunt = w.t;
      for (const q of i > T * 0.6 ? [m, late] : [m]) {
        q.n++; q.pop += L.length; for (let k = 0; k < 5; k++) q.life[k] += life[k];
        q.sp += w.hist.species.filter((s) => s.named).length;
        const n = L.length || 1;
        q.eye += eye / n; q.eyeS += es / (sw || 1); q.sw += sw / n; q.size += size / n; q.big += big; q.spd += spd / (sw || 1); q.fang += fang / n; q.shell += shell / n; q.spine += spine / n; q.lr += lr / (sw || 1);
        if (life.every((v) => v > 0)) q.all5++;
        if (!life[0]) q.hunt0++;
      }
    }
  }
  const f = (q) => [q.pop / q.n, ...q.life.map((v) => v / q.n), q.sp / q.n, (q.sw / q.n) * 100, q.spd / q.n, q.size / q.n, q.big / q.n, (q.eyeS / q.n) * 100, (q.fang / q.n) * 100, (q.shell / q.n) * 100, (q.spine / q.n) * 100, (q.lr / q.n) * 100, (q.all5 / q.n) * 100, (q.hunt0 / q.n) * 100];
  parentPort.postMessage({ all: f(m), late: f(late), firstHunt, ms: (Date.now() - t0) / T, names: w.hist.all.length });
} else {
  const A = process.argv.slice(2);
  const g = (k, d) => { const a = A.find((x) => x.startsWith(k + '=') && !x.includes(' ')); return a ? a.slice(k.length + 1) : d; };
  const seeds = g('seeds', '1,2,3,4').split(',').map(Number), min = +g('min', 60), par = +g('par', 2);
  const sets = A.filter((x) => !/^(seeds|min|par)=/.test(x) || x.includes(' '));
  if (!sets.length) sets.push('');
  console.log('                                    個体  捕食 守り 光合 俊足 採食 | 種  泳% 速さ 大きさ 最大 目%(泳) 牙% 殻% 棘% 学% | 5種そろう% 捕食0%');
  for (const s of sets) {
    const P = Object.fromEntries(s.split(' ').filter(Boolean).map((a) => { const [k, v] = a.split('='); return [k, +v]; }));
    const res = [], q = [...seeds];
    await Promise.all(Array.from({ length: par }, async () => {
      while (q.length) {
        const seed = q.shift();
        res.push(await new Promise((ok, ng) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { seed, min, P } }); w.on('message', ok); w.on('error', ng); }));
      }
    }));
    const av = (k) => res[0][k].map((_, i) => res.reduce((a, r) => a + r[k][i], 0) / res.length);
    const show = (n, v) => console.log(n.slice(0, 34).padEnd(34), v.map((x, i) => x.toFixed(i === 8 || i === 9 ? 1 : 0).padStart(i < 6 ? 4 : 5)).join(' '));
    show(s || '(いまの設定)', av('all'));
    show('   後半', av('late'));
    console.log('   はじめての捕食', res.map((r) => (r.firstHunt / 60).toFixed(0) + '分').join(' '), ' 計算', (res.reduce((a, r) => a + r.ms, 0) / res.length).toFixed(2) + 'ms');
  }
}
