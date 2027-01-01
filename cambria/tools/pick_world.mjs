// いくつもの海を進めて、5つのくらし方がそろった多様な海を選ぶ（「進んだ海へ」用）
//   node tools/pick_world.mjs seeds=1,2,3,4,5,6,7,8 from=30 to=55 out=/tmp/pick
import fs from 'node:fs';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
if (!isMainThread) {
  const { World, HZ } = await import('../js/sim/world.js');
  const { packWorld } = await import('../js/sim/save.js');
  const { lifeOf } = await import('../js/sim/history.js');
  const { seed, from, to, out } = workerData;
  const w = new World({ seed, matter: 5000 });
  w.begin();
  let best = -1, info = '';
  for (let i = 1; i <= to * 60 * HZ; i++) {
    w.step();
    w.events.length = 0;
    if (i < from * 60 * HZ || i % (60 * HZ)) continue;
    const L = w.list, n = [0, 0, 0, 0, 0];
    let eye = 0, big = 0, sym = 0;
    for (const c of L) { n[lifeOf(c)]++; if (c.B.cnt[3]) eye++; if (c.B.n >= 24) big++; if (c.g.sym) sym++; }
    const sp = w.hist.species.filter((s) => s.named).length;
    // どのくらし方も、ある程度の数がいること（少ないものほど効く）
    const s = [14, 14, 50, 25, 25].reduce((a, q, k) => a + Math.min(1, n[k] / q), 0) + Math.min(1, sp / 16) + Math.min(1, L.length / 220) * 0.7 + Math.min(1, big / 14) * 0.5 + Math.min(1, sym / 8) * 0.5 + Math.min(1, eye / 50) * 0.5;
    if (s > best) {
      best = s;
      info = `${(w.t / 60).toFixed(0)}分 数${L.length} 捕食/守り/光合/俊足/採食 ${n.join('/')} 種${sp} 目あり${eye} 大きな体${big} 花形${sym}`;
      fs.writeFileSync(`${out}-${seed}.json`, JSON.stringify(packWorld(w)));
    }
  }
  parentPort.postMessage({ seed, best, info });
} else {
  const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
  const q = (A.seeds || '1,2,3,4,5,6,7,8').split(',').map(Number);
  await Promise.all([0, 1].map(async () => {
    while (q.length) {
      const seed = q.shift();
      const r = await new Promise((ok, ng) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { seed, from: +(A.from || 30), to: +(A.to || 55), out: A.out || '/tmp/pick' } }); w.on('message', ok); w.on('error', ng); });
      console.log(`海${r.seed} 点${r.best.toFixed(2)} ${r.info} ${(fs.statSync(`${A.out || '/tmp/pick'}-${r.seed}.json`).size / 1024).toFixed(0)}KB`);
    }
  }));
}
