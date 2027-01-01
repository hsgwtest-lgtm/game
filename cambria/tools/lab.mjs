// 画面なしで海を進めて、何が進化したかを調べる（開発用）
//   node tools/lab.mjs seed=1 min=20 matter=6000 every=120
import { World, TUNE, HZ } from '../js/sim/world.js';
import { LIFE, lifeOf } from '../js/sim/history.js';
import { TYPE_JA, NTYPE, S, nConn } from '../js/sim/genome.js';
const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const seed = +(A.seed || 1), min = +(A.min || 10), every = +(A.every || 60);
for (const k in TUNE) if (A[k] !== undefined) TUNE[k] = +A[k];
const w = new World({ seed, matter: +(A.matter || 6000), rate: +(A.rate || 1) });
w.begin();
export function ascii(B) {
  const rows = new Map();
  for (let i = 0; i < B.n; i++) {
    const y = B.r[i], x = B.q[i] * 2 + B.r[i];
    if (!rows.has(y)) rows.set(y, new Map());
    rows.get(y).set(x, '@.~o^#*+'[B.t[i]]);
  }
  const ys = [...rows.keys()].sort((a, b) => b - a);
  let mn = 99, mx = -99;
  for (const r of rows.values()) for (const x of r.keys()) { mn = Math.min(mn, x); mx = Math.max(mx, x); }
  return ys.map((y) => { let s = ''; for (let x = mn; x <= mx; x++) s += rows.get(y).get(x) || ' '; return s; });
}
const t0 = performance.now();
const steps = min * 60 * HZ;
let last = { s: 0, a: 0, e: 0 };
for (let i = 1; i <= steps; i++) {
  w.step();
  w.events.length = 0;
  if (i % (every * HZ) === 0) {
    const L = w.list, n = L.length || 1;
    const comp = new Array(NTYPE).fill(0);
    const life = [0, 0, 0, 0, 0];
    let size = 0, spd = 0, conn = 0, lr = 0, E = 0, res = 0, age = 0, full = 0;
    for (const c of L) { for (let k = 0; k < NTYPE; k++) comp[k] += c.B.cnt[k]; life[lifeOf(c)]++; size += c.B.n; spd += c.spd; conn += nConn(c.g); lr += c.lr; E += c.E / c.Emax; res += c.res; age += c.age; full += c.full ? 1 : 0; }
    const tot = comp.reduce((a, b) => a + b, 0) || 1;
    const d = w.deaths;
    console.log(`${(w.t / 60).toFixed(1)}分 pop=${L.length} 粒=${w.countMatter()} 自由=${w.nf} 大きさ=${(size / n).toFixed(1)} 速=${(spd / n).toFixed(2)} 脳=${(conn / n).toFixed(1)} 学=${(lr / n).toFixed(2)} 活=${(E / n).toFixed(2)} 余=${(res / n).toFixed(1)} 齢=${(age / n).toFixed(0)} 成体=${(full / n).toFixed(2)} 世代=${w.maxGen} | ${comp.map((v, k) => TYPE_JA[k] + Math.round((v / tot) * 100)).join(' ')} | ${life.map((v, k) => LIFE[k].ja + v).join(' ')} | 種=${w.hist.species.filter((s) => s.named).length}/${w.hist.all.length} 死 餓${d.starve - last.s} 寿${d.age - last.a} 食${d.eaten - last.e}`);
    last = { s: d.starve, a: d.age, e: d.eaten };
    if (A.bud) { const b = Array.from(w.bud, (x) => (x / every).toFixed(1)); let fe = 0; for (let k = 0; k < w.nf; k++) fe += w.fe[k]; console.log(`   活力/秒: 光${b[0]} 粒${b[1]} 狩${b[2]} → 維持${b[3]} つらさ${b[6]} 泳${b[4]} 成長${b[5]}  粒の平均活力${(fe / w.nf).toFixed(3)}`); w.bud.fill(0); }
  }
}
const ms = performance.now() - t0;
console.log(`${steps}コマ ${(ms / 1000).toFixed(1)}秒 → 1コマ ${(ms / steps).toFixed(3)}ms（実時間の${((steps / HZ) / (ms / 1000)).toFixed(0)}倍）記録=${w.hist.nRec}`);
const sp = w.hist.species.filter((s) => s.named).sort((a, b) => b.pop - a.pop).slice(0, +(A.top || 8));
for (const s of sp) {
  const any = w.list.find((c) => c.sp === s);
  console.log(`\n■ ${s.name} 数${s.pop} ${LIFE[s.life].ja} 光${Math.round(s.share[0] * 100)}% 粒${Math.round(s.share[1] * 100)}% 狩${Math.round(s.share[2] * 100)}% 速${s.spd.toFixed(1)} 世代${s.gen1} 対称${any.g.sym} 卵${any.g.s[S.EGG].toFixed(1)}`);
  console.log(ascii(any.B).join('\n'));
}
if (A.log) for (const e of w.hist.log) console.log((e.t / 60).toFixed(1), e.type, e.what || '', e.name || '', e.era || '', e.v ? (+e.v).toFixed(1) : '');
