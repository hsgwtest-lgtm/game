// seeds.js — ユーザーが植える「種」。体のもと・学習方針（欲）・学び方を決めて、海に放す
import { ancestor, buildBody, S, ND, W_DT, W_DS, NW, CORE, SKIN, FIN, EYE, FANG, SHELL, LEAF, SPINE } from './genome.js';
import { RNG } from '../core/rng.js';
import { R } from './sea.js';
import { powerFood } from './powers.js';

// 学習方針のひな形。数字は「何を心地よいと感じるか」（-2..2）
//                食べる 狩る 身を守る 光 探検 群れる 休む
export const POLICIES = [
  { id: 'blank', ja: 'おまかせ', d: [0, 0, 0, 0, 0, 0, 0], note: '欲なし。自然に進化するのを待つ' },
  { id: 'eat', ja: 'くいしんぼう', d: [2, 0, 0.25, 0, 0, 0, 0], note: 'ただよう粒を食べるのが好き' },
  { id: 'hunt', ja: '狩人', d: [0.25, 2, 0, 0, 0.25, 0, 0], note: 'ほかの生き物をかじるのが好き' },
  { id: 'fear', ja: 'おくびょう', d: [0.5, 0, 2, 0, 0, 0, 0], note: '痛みと牙をとてもきらう' },
  { id: 'sun', ja: '日なた好き', d: [0.25, 0, 0, 2, 0, 0, 0.25], note: '明るい所にいると心地よい' },
  { id: 'roam', ja: '冒険家', d: [0.25, 0, 0, 0, 2, 0, 0], note: '行ったことのない場所が好き' },
  { id: 'flock', ja: 'さみしがり', d: [0.25, 0, 0, 0, 0, 2, 0], note: '仲間のそばにいると心地よい' },
  { id: 'lazy', ja: 'なまけもの', d: [0.25, 0, 0, 0.25, 0, 0, 2], note: '動かないのが心地よい' },
];
export const DRIVE_NOTE = ['粒を取りこむ', '相手の粒を食いちぎる', '傷つくこと・牙をきらう', '明るい所にいる', '新しい場所へ行く', '同じ色の仲間のそばにいる', '力を使わない'];

// 体のひな形（六角の格子。+q が頭のほう。左右は自動でそろう）
const B = (list, sym = 0) => ({ sym, c: list });
export const BODIES = [
  { id: 'cell', ja: '原始の粒', note: 'すべての祖先と同じ体', ...B([[1, 0, SKIN], [-1, 1, SKIN]]) },
  { id: 'fry', ja: '泳ぎ手', note: 'ヒレ2つ・目2つ', ...B([[-1, 1, FIN], [0, 1, SKIN], [1, 0, SKIN], [1, 1, EYE], [-1, 0, SKIN]]) },
  { id: 'biter', ja: '牙もち', note: '牙2つ・目2つ・ヒレ2つ', ...B([[-1, 1, FIN], [0, 1, SKIN], [1, 1, FANG], [0, 2, SKIN], [-1, 2, EYE]]) },
  { id: 'armor', ja: '殻もち', note: '殻1つ・棘2つ・目2つ・ヒレ2つ', ...B([[-1, 1, FIN], [0, 1, SKIN], [0, 2, SKIN], [1, 0, SKIN], [1, 1, EYE], [-1, 2, SPINE], [2, 0, SHELL]]) },
  { id: 'bloom', ja: '葉の花', note: '葉12枚。動かない', ...B([[1, 0, SKIN], [2, 0, LEAF], [1, 1, LEAF]], 1) },
];

export function genomeFrom(body, hue, dep = 0.45) {
  const g = ancestor(new RNG(7));
  g.sym = body.sym || 0;
  g.q = Int8Array.from([0, ...body.c.map((c) => c[0])]);
  g.r = Int8Array.from([0, ...body.c.map((c) => c[1])]);
  g.t = Uint8Array.from([CORE, ...body.c.map((c) => c[2])]);
  g.body = null;
  g.s[S.HUE] = hue;
  g.s[S.DEP] = dep;
  const n = buildBody(g).n;
  g.s[S.EGG] = Math.max(3, Math.min(13, Math.round(n * 0.85))); // ヒレがそろってから生まれるように
  g.s[S.INV] = 0.55;
  const fang = buildBody(g).cnt[FANG];
  g.s[S.DIET] = fang ? 0.6 : 0.1;
  g.s[S.TOL] = 0.04;
  return g;
}

/* 種の設定 cfg:
   { name, hue, body: {sym,c} または g: Genome（標本）, drives: [7], lr: 0..1, lam: 0..1, rate: 変異の強さ, dep: 0..1, blankBrain } */
export function seedGenome(cfg) {
  const g = cfg.g ? cfg.g.clone() : genomeFrom(cfg.body, cfg.hue, cfg.dep);
  if (cfg.g) {
    g.s = g.s.slice();
    g.w = cfg.g.w && !cfg.blankBrain ? cfg.g.w.slice() : new Float32Array(NW);
  }
  g.s[S.HUE] = cfg.hue;
  g.s[S.DEP] = cfg.dep;
  for (let i = 0; i < ND; i++) g.s[S.D + i] = cfg.drives[i];
  g.s[S.LR] = cfg.lr;
  g.s[S.LAM] = cfg.lam;
  g.s[S.MUT] = 1;
  return g;
}

export const SEED_N = 10;
export const BED_T = 240; // 苗床がつづく時間（秒）
export const BED_R = 15;
export function plant(w, cfg, x, z) {
  const g = seedGenome(cfg);
  const id = w.nextTag++;
  const tag = { name: cfg.name, hue: cfg.hue, rate: cfg.rate, drives: [...cfg.drives], lr: cfg.lr, lam: cfg.lam, g, pop: 0, peak: 0, gen: 0, t0: w.t, t1: -1, hist: [], x, z };
  w.tags.set(id, tag);
  const n = buildBody(g).n;
  let k = 0;
  for (let i = 0; i < SEED_N; i++) {
    const a = (i / SEED_N) * 6.283 + w.rng.next(), d = 3 + w.rng.next() * 8;
    let u = x + Math.cos(a) * d, v = z + Math.sin(a) * d;
    const q = Math.hypot(u, v);
    if (q > R - 2) {
      u *= (R - 2) / q;
      v *= (R - 2) / q;
    }
    if (w.list.length >= 352) w.cull();
    const c = w.spawn(g, u, v, { cells: n, E: 4, tag: id });
    if (c) {
      c.yolk = 14;
      k++;
    }
  }
  tag.pop = tag.peak = k;
  powerFood(w, x, z); // 芽が出やすいように、まわりに栄養をまく
  w.beds.push({ x, z, r: BED_R, t0: w.t, t1: w.t + BED_T, tag: id }); // 苗床: しばらくは栄養がわき、ほかの生き物が入れない
  if (w.beds.length > 3) w.beds.shift();
  w.hist.note('plant', { big: true, name: cfg.name, tag: id, g });
  w.emit('plant', { x, z });
  return id;
}

// 育ってきたくせを、ことばにする（脳の近道の重みから読みとる）
const CHAN = ['えさ', 'よその生き物', '牙や棘の相手', '仲間'];
export function reflexes(w, max = 5) {
  const out = [];
  const add = (v, t) => out.push([Math.abs(v), t]);
  for (let k = 0; k < 4; k++) {
    const a = w[W_DT + k * 2], b = w[W_DT + k * 2 + 1];
    if (Math.abs(a) > 0.25) add(a, `前に見える${CHAN[k]}${a > 0 ? 'へ向かう' : 'からそれる'}`);
    if (Math.abs(b) > 0.25) add(b, `後ろの${CHAN[k]}${b > 0 ? 'へ回りこむ' : 'に背を向ける'}`);
    const f = w[W_DS + k * 4] + w[W_DS + k * 4 + 1] * 0.7, r = w[W_DS + k * 4 + 2] * 0.7 + w[W_DS + k * 4 + 3];
    if (Math.abs(f) > 0.3) add(f * 0.9, `${CHAN[k]}が前にいると${f > 0 ? '急ぐ' : '止まる'}`);
    if (Math.abs(r) > 0.3) add(r * 0.9, `${CHAN[k]}が後ろにいると${r > 0 ? '急ぐ' : 'ゆるめる'}`);
  }
  const s = w[W_DT + 8], l = w[W_DT + 9], h = w[W_DT + 10];
  if (Math.abs(s) > 0.25) add(s, `においの${s > 0 ? '濃いほうへ曲がる' : 'うすいほうへ曲がる'}`);
  if (Math.abs(l) > 0.25) add(l, `${l > 0 ? '明るいほう' : '暗いほう'}へ曲がる`);
  if (Math.abs(h) > 0.4) add(h * 0.7, `ぶつかると${h > 0 ? 'おし返す' : 'よける'}`);
  const E = (i, t1, t0) => {
    const v = w[W_DS + i];
    if (Math.abs(v) > 0.3) add(v * 0.9, v > 0 ? t1 : t0);
  };
  E(16, 'においが濃いと急ぐ', 'においが濃いとその場にとどまる');
  E(18, '元気なときほど急ぐ', '腹がへるほど急ぐ');
  E(19, '痛いと全力で逃げる', '痛いと動きを止める');
  E(21, '明るいと急ぐ', '明るいとゆっくりする');
  E(23, 'ぶつかるとおし進む', 'ぶつかると力をぬく');
  E(25, 'いつも速めに泳ぐ', 'いつもゆっくり泳ぐ');
  out.sort((a, b) => b[0] - a[0]);
  return out.slice(0, max).map((q) => q[1]);
}
