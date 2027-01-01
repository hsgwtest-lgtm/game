// 学習のしくみだけを確かめる: 光が右へいくほど明るいだけの海に、脳が白紙の「泳ぎ手」を60匹放し、
// 「光をあびる」欲だけを与えて、子を残さずに（＝進化なしで）明るいほうへ曲がることを覚えるかを見る
//   node tools/learn_test.mjs
import { World, HZ } from '../js/sim/world.js';
import { BODIES, plant } from '../js/sim/seeds.js';
import { W_DT } from '../js/sim/genome.js';
for (const lr of [0.6, 0]) {
  const w = new World({ seed: 21, matter: 5000 });
  w.begin();
  w.calm = true;
  for (const c of w.list) w.kill(c, 'hand');
  for (let i = w.list.length - 1; i >= 0; i--) w.remove(i);
  const N = Math.round(Math.sqrt(w.sea.l.length));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) w.sea.l[j * N + i] = 0.2 + 0.7 * (i / N);
  w.sea.rocks.length = 0;
  w.sea.rockGrid = null;
  for (const [x, z] of [[-12, 10], [12, 10], [0, -14], [-14, -8], [14, -8], [0, 18]]) plant(w, { name: 'x', hue: 0, body: BODIES[1], drives: [0, 0, 0, 2, 0, 0, 0], lr, lam: 0.85, rate: 1, dep: Math.min(1, Math.max(0, -w.sea.height(x, z))) }, x, z);
  w.beds.length = 0;
  for (const c of w.list) c.rep = 9; // 子を残さない
  console.log(lr ? '学ぶ（はやい）' : '学ばない');
  for (let i = 0; i <= 60 * HZ; i++) {
    if (i % (10 * HZ) === 0) {
      const L = w.list, a = (f) => L.reduce((s, q) => s + f(q), 0) / L.length;
      console.log(`  ${String(i / HZ).padStart(2)}秒 ${L.length}匹  明るいほうへ曲がる ${(a((c) => (c.w[W_DT + 9] > 0.05 ? 1 : 0)) * 100).toFixed(0)}%  いる所の明るさ ${a((c) => w.sea.light(c.x, c.z)).toFixed(2)}`);
    }
    w.step();
    w.events.length = 0;
    for (const c of w.list) c.E = c.Emax * 0.9;
  }
}
