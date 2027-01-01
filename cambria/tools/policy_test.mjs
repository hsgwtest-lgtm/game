// 学習方針が本当に行動を変えるかを確かめる: 同じ体の種を、方針だけ変えて同じ海に植えて比べる
//   node tools/policy_test.mjs sea=data/sea.json body=fry from=1 to=5 reps=6   （1回ごとに、植える場所を変える）
//   sea=empty なら、ほかの生き物のいない海で、学習だけの効き目を見る
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
const COLS = ['粒を食べる', '狩り', '傷', '明るさ', '10秒の移動', '仲間までの距離', '推力', '牙の近さ', '獲物の近さ', '数', '世代'];
// 方針ごとの、ねらいの数字（+ なら大きいほど、- なら小さいほど、方針どおり）
const AIM = { eat: [0, 1], hunt: [8, 1], fear: [7, -1], sun: [3, 1], roam: [4, 1], flock: [5, -1], lazy: [6, -1] };
if (!isMainThread) {
  const { World, HZ, TUNE } = await import('../js/sim/world.js');
  const { POLICIES, BODIES, plant } = await import('../js/sim/seeds.js');
  const { unpackWorld } = await import('../js/sim/save.js');
  const { id, rep, A } = workerData;
  for (const k in TUNE) if (A[k] !== undefined) TUNE[k] = +A[k];
  const p = POLICIES.find((q) => q.id === id), body = BODIES.find((b) => b.id === (A.body || 'fry'));
  let w;
  if (A.sea === 'empty') {
    w = new World({ seed: 20 + rep, matter: 5000 });
    w.begin();
    for (const c of w.list) w.kill(c, 'hand');
    for (let i = w.list.length - 1; i >= 0; i--) w.remove(i);
  } else w = unpackWorld(JSON.parse(fs.readFileSync(A.sea || 'data/sea.json', 'utf8')));
  for (let i = 0; i < 1 + rep * 977; i++) w.rng.next();
  const SP = [[-20, 10], [25, 20], [5, -35], [-45, -25], [45, -30], [0, 58]], spots = [SP[rep % SP.length]];
  const ids = spots.map(([x, z]) => plant(w, { name: p.ja, hue: 0, body, drives: p.d, lr: +(A.lr || 0.6), lam: +(A.lam || 0.8), rate: +(A.rate || 1), dep: Math.min(1, Math.max(0, -w.sea.height(x, z))) }, x, z));
  const m = new Array(9).fill(0), from = +(A.from || 1.5) * 60, to = +(A.to || 5) * 60, old = new Map();
  let n = 0, n4 = 0;
  for (let i = 0; i < to * HZ; i++) {
    w.step();
    w.events.length = 0;
    if (i < from * HZ || i % HZ) continue;
    for (const c of w.list) {
      if (!ids.includes(c.tag) || c.age < 5) continue;
      n++;
      let h = old.get(c.id);
      if (!h) old.set(c.id, (h = []));
      h.push(c.x, c.z);
      if (h.length > 22) { h.splice(0, 2); m[4] += Math.hypot(c.x - h[0], c.z - h[1]); n4++; }
      m[0] += c.inE / c.age; m[1] += c.inH / c.age; m[2] += c.torn / c.age; m[3] += c.lit; let kd = 40; for (const o of w.list) if (o !== c && o.tag === c.tag) kd = Math.min(kd, Math.hypot(o.x - c.x, o.z - c.z)); m[5] += kd; m[6] += c.push > 0 ? c.thr : 0; m[7] += c.fear; m[8] += c.prey;
    }
  }
  let pop = 0, gen = 0;
  for (const c of w.list) if (ids.includes(c.tag)) { pop++; gen = Math.max(gen, c.gen); }
  parentPort.postMessage({ id, n, v: [...m.map((v, k) => (k === 4 ? v / (n4 || 1) : v / (n || 1))), pop, gen] });
} else {
  const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
  const { POLICIES } = await import('../js/sim/seeds.js');
  const pol = POLICIES.filter((p) => !A.only || A.only.split(',').includes(p.id)), reps = +(A.reps || 6);
  const q = [], res = {};
  for (let r = 0; r < reps; r++) for (const p of pol) q.push({ id: p.id, rep: r, A });
  await Promise.all(Array.from({ length: +(A.par || 2) }, async () => {
    while (q.length) {
      const job = q.shift();
      const o = await new Promise((ok, ng) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: job }); w.on('message', ok); w.on('error', ng); });
      (res[o.id] ||= []).push(o);
    }
  }));
  console.log('方針'.padEnd(10, '　'), COLS.join('  '));
  const av = {};
  for (const p of pol) {
    const L = res[p.id], N = L.reduce((a, o) => a + o.n, 0) || 1;
    av[p.id] = L[0].v.map((_, i) => (i > 8 ? L.reduce((a, o) => a + o.v[i], 0) / L.length : L.reduce((a, o) => a + o.v[i] * o.n, 0) / N));
    console.log(p.ja.padEnd(8, '　'), av[p.id].map((v, i) => v.toFixed(i > 8 ? 0 : 3).padStart(8)).join(' '), '  のこった', L.map((o) => o.v[9]).join(','));
  }
  for (const p of pol) {
    if (!AIM[p.id]) continue;
    const [k, sg] = p.id === 'hunt' && A.body === 'biter' ? [1, 1] : AIM[p.id], oth = pol.filter((o) => o !== p && o.id !== 'blank').map((o) => av[o.id][k]);
    const mean = oth.reduce((a, b) => a + b, 0) / oth.length, rank = oth.filter((v) => (v - av[p.id][k]) * sg > 0).length + 1;
    console.log(`${p.ja}: ${COLS[k]} ${av[p.id][k].toFixed(3)}（ほかの平均 ${mean.toFixed(3)}）→ ${((av[p.id][k] / mean) * 100).toFixed(0)}%  ${rank}位/${oth.length + 1}`);
  }
}
