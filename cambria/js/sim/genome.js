// genome.js — 遺伝子。体の設計図（六角の格子に粒を置く順番）・性質・脳の重み
//   ここに「こう進化しなさい」という指示や点数は一切ない。写しまちがい（突然変異）だけがある。
import { RNG } from '../core/rng.js';

// 粒の種類
export const CORE = 0, SKIN = 1, FIN = 2, EYE = 3, FANG = 4, SHELL = 5, LEAF = 6, SPINE = 7;
export const NTYPE = 8;
export const TYPE_JA = ['核', '膜', 'ヒレ', '目', '牙', '殻', '葉', '棘'];

export const MAXC = 64; // 1体の粒の上限
export const MAXG = 72; // 遺伝子の数の上限

// 性質（数値の遺伝子）
export const S = {
  HUE: 0, // 体の色
  PAT: 1, // もよう
  EGG: 2, // 子に最初に渡す粒の数
  INV: 3, // 子に渡す活力の割合
  TOL: 4, // 色がどれだけ近い相手を「仲間」とみなすか
  MUT: 5, // 変異の起こりやすさ
  LR: 6, // 一生のあいだに学ぶ速さ
  LAM: 7, // 学んだことを子に伝える割合
  CLK: 8, // 体内時計の速さ
  DEP: 9, // すみやすい深さ（0=浅瀬、1=深海）
  DIET: 10, // 消化のとくい（0=ただよう粒、1=肉）
  REP: 11, // どれだけ活力がたまったら子を残すか
  D: 12, // ここから7つが「欲」（何を心地よいと感じるか）
};
export const ND = 7;
export const NS = S.D + ND; // 19
export const DRIVE_JA = ['食べる', '狩る', '身を守る', '光をあびる', '探検する', '群れる', '休む'];

// ---- 脳の形（左右対称になるよう、左右共通の入力 E と、左右差の入力 O に分けて重みを共有する）----
export const NE = 26; // 左右共通の入力
export const NO = 11; // 左右差の入力
export const NH = 8; // 中間の神経
export const W_E = 0; // E → 中間
export const W_O = W_E + NE * NH; // O → 中間
export const W_R = W_O + NO * NH; // 中間の自己ループ（短い記憶）
export const W_V = W_R + NH; // 中間 → 旋回
export const W_U = W_V + NH; // 中間 → 推力
export const W_DT = W_U + NH; // O → 旋回（近道）
export const W_DS = W_DT + NO; // E → 推力（近道）
export const NW = W_DS + NE; // 357
export const WMAX = 4;

export const DIRS = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];
export const HX = (q, r) => q + r * 0.5;
export const HY = (r) => r * 0.8660254;
const LR_ = 9; // 格子の半径の上限
const LW = LR_ * 2 + 1;
export const key = (q, r) => (q + LR_) * LW + (r + LR_);
const inside = (q, r) => q >= -LR_ && q <= LR_ && r >= -LR_ && r <= LR_ && HX(q, r) ** 2 + HY(r) ** 2 < (LR_ - 0.5) ** 2;

export const SYM_JA = ['左右対称', '放射対称（6）', '放射対称（3）'];
// 対称の写し先
function copies(sym, q, r, out) {
  out.length = 0;
  out.push(q, r);
  if (sym === 0) {
    if (r !== 0) out.push(q + r, -r);
  } else {
    const step = sym === 1 ? 1 : 2;
    let a = q, b = r;
    for (let k = step; k < 6; k += step) {
      for (let s = 0; s < step; s++) {
        const t = -b;
        b = a + b;
        a = t;
      }
      if (a === q && b === r) break;
      out.push(a, b);
    }
  }
  return out;
}

export class Genome {
  constructor() {
    this.sym = 0;
    this.q = new Int8Array(0);
    this.r = new Int8Array(0);
    this.t = new Uint8Array(0);
    this.s = new Float32Array(NS);
    this.w = new Float32Array(NW);
    this.body = null; // つくった体（同じ設計図なら使い回す）
  }
  clone() {
    const g = new Genome();
    g.sym = this.sym;
    g.q = this.q;
    g.r = this.r;
    g.t = this.t;
    g.s = this.s.slice();
    g.w = this.w.slice();
    g.body = this.body;
    return g;
  }
}

// すべての生き物の祖先: 核1つと膜3つ。脳の重みはぜんぶ0（本能なし・欲なし）
export function ancestor(rng) {
  const g = new Genome();
  g.sym = 0;
  g.q = Int8Array.from([0, 1, -1]);
  g.r = Int8Array.from([0, 0, 1]);
  g.t = Uint8Array.from([CORE, SKIN, SKIN]);
  const s = g.s;
  s[S.HUE] = 0.52 + rng.gauss() * 0.01;
  s[S.PAT] = rng.next();
  s[S.EGG] = 3;
  s[S.INV] = 0.45;
  s[S.TOL] = 0.01;
  s[S.MUT] = 1;
  s[S.LR] = 0;
  s[S.LAM] = 0;
  s[S.CLK] = 0.5;
  s[S.DEP] = 0.45;
  s[S.DIET] = 0.1;
  s[S.REP] = 0.6;
  return g;
}

// ---- 体づくり: 遺伝子の順に粒を置いていく（つながらない粒は現れない＝眠っている遺伝子）----
const occ = new Int16Array(LW * LW);
const tmp = [];
export function buildBody(g) {
  if (g.body) return g.body;
  occ.fill(-1);
  const q = [], r = [], t = [], src = [];
  const n = g.q.length;
  const used = new Uint8Array(n);
  const put = (a, b, ty, gi) => {
    occ[key(a, b)] = q.length;
    q.push(a);
    r.push(b);
    t.push(ty);
    src.push(gi);
  };
  put(0, 0, CORE, 0);
  used[0] = 1;
  let changed = true;
  for (let pass = 0; pass < 6 && changed; pass++) {
    changed = false;
    for (let i = 1; i < n; i++) {
      if (used[i]) continue;
      copies(g.sym, g.q[i], g.r[i], tmp);
      const m = tmp.length / 2;
      if (q.length + m > MAXC) continue;
      let ok = false;
      for (let k = 0; k < m && !ok; k++) {
        const a = tmp[k * 2], b = tmp[k * 2 + 1];
        if (!inside(a, b)) break;
        for (const [dq, dr] of DIRS) {
          if (!inside(a + dq, b + dr)) continue;
          if (occ[key(a + dq, b + dr)] >= 0) {
            ok = true;
            break;
          }
        }
      }
      if (!ok) continue;
      let placed = false;
      for (let k = 0; k < m; k++) {
        const a = tmp[k * 2], b = tmp[k * 2 + 1];
        if (!inside(a, b) || occ[key(a, b)] >= 0) continue;
        put(a, b, g.t[i], i);
        placed = true;
      }
      used[i] = 1;
      if (placed) changed = true;
    }
  }
  const N = q.length;
  const B = {
    n: N,
    q: Int8Array.from(q),
    r: Int8Array.from(r),
    t: Uint8Array.from(t),
    src: Uint8Array.from(src),
    x: new Float32Array(N),
    y: new Float32Array(N),
    nx: new Float32Array(N), // 外向き
    ny: new Float32Array(N),
    nb: new Int8Array(N * 6),
    depth: new Uint8Array(N), // 体の表面からの深さ（厚みに使う）
    cnt: new Uint8Array(NTYPE),
    rad: 0,
    len: 0,
    wid: 0,
  };
  let minx = 0, maxx = 0, miny = 0, maxy = 0;
  for (let i = 0; i < N; i++) {
    const x = HX(q[i], r[i]), y = HY(r[i]);
    B.x[i] = x;
    B.y[i] = y;
    B.cnt[t[i]]++;
    B.rad = Math.max(B.rad, Math.hypot(x, y));
    minx = Math.min(minx, x);
    maxx = Math.max(maxx, x);
    miny = Math.min(miny, y);
    maxy = Math.max(maxy, y);
    let ox = 0, oy = 0;
    for (let d = 0; d < 6; d++) {
      const a = q[i] + DIRS[d][0], b = r[i] + DIRS[d][1];
      const k = a >= -LR_ && a <= LR_ && b >= -LR_ && b <= LR_ ? occ[key(a, b)] : -1;
      B.nb[i * 6 + d] = k;
      if (k < 0) {
        ox += HX(DIRS[d][0], DIRS[d][1]);
        oy += HY(DIRS[d][1]);
      }
    }
    const l = Math.hypot(ox, oy);
    const L = Math.hypot(x, y);
    if (l > 0.3) {
      B.nx[i] = ox / l;
      B.ny[i] = oy / l;
    } else if (L > 0) {
      B.nx[i] = x / L;
      B.ny[i] = y / L;
    } else B.nx[i] = 1;
  }
  B.rad += 0.5;
  B.len = maxx - minx + 1;
  B.wid = maxy - miny + 1;
  // 深さ = 表面からの歩数
  let cur = [];
  const seen = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    let open = false;
    for (let d = 0; d < 6; d++) if (B.nb[i * 6 + d] < 0) open = true;
    if (open) {
      seen[i] = 1;
      cur.push(i);
    }
  }
  let dep = 0;
  while (cur.length) {
    const nx = [];
    for (const i of cur) {
      B.depth[i] = dep;
      for (let d = 0; d < 6; d++) {
        const k = B.nb[i * 6 + d];
        if (k >= 0 && !seen[k]) {
          seen[k] = 1;
          nx.push(k);
        }
      }
    }
    cur = nx;
    dep++;
  }
  g.body = B;
  return B;
}

// ---- 突然変異 ----
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function canon(sym, q, r) {
  // 対称の写しのうち、いつも同じ1つで持つ（左右対称なら左側）
  if (sym === 0 && r < 0) return [q + r, -r];
  return [q, r];
}

function setGenes(g, q, r, t) {
  g.q = Int8Array.from(q);
  g.r = Int8Array.from(r);
  g.t = Uint8Array.from(t);
  g.body = null;
}

function randType(rng) {
  return 1 + rng.int(NTYPE - 1);
}

// 体の変異を1つ起こす。何が起きたかを返す
function mutateBody(g, rng) {
  const B = buildBody(g);
  const q = Array.from(g.q), r = Array.from(g.r), t = Array.from(g.t);
  const n = q.length;
  const x = rng.next();
  if (x < 0.42 || n < 2) {
    // 粒を足す
    for (let tries = 0; tries < 12; tries++) {
      const i = rng.int(B.n);
      const d = rng.int(6);
      if (B.nb[i * 6 + d] >= 0) continue;
      const a = B.q[i] + DIRS[d][0], b = B.r[i] + DIRS[d][1];
      if (!inside(a, b)) continue;
      const ty = B.t[i] !== CORE && rng.next() < 0.5 ? B.t[i] : randType(rng);
      const [cq, cr] = canon(g.sym, a, b);
      if (n >= MAXG) break;
      const at = rng.next() < 0.7 ? n : Math.min(n, B.src[i] + 1 + rng.int(n - B.src[i]));
      q.splice(at, 0, cq);
      r.splice(at, 0, cr);
      t.splice(at, 0, ty);
      setGenes(g, q, r, t);
      return 1;
    }
    return 0;
  }
  if (x < 0.64) {
    // 粒の種類が変わる
    const i = 1 + rng.int(n - 1);
    const ty = randType(rng);
    if (ty === t[i]) return 0;
    t[i] = ty;
    setGenes(g, q, r, t);
    return 2;
  }
  if (x < 0.82) {
    // 粒が1つ消える
    if (n < 3) return 0;
    const i = 1 + rng.int(n - 1);
    q.splice(i, 1);
    r.splice(i, 1);
    t.splice(i, 1);
    setGenes(g, q, r, t);
    return 3;
  }
  if (x < 0.905) {
    // 体の節がくり返される（前後にのびる）
    if (g.sym !== 0) return 0;
    const c = B.q[rng.int(B.n)];
    const dir = c > 0 || (c === 0 && rng.next() < 0.5) ? 1 : -1;
    const add = [];
    for (let i = 1; i < n; i++) {
      if (q[i] === c && !(c === 0 && r[i] === 0)) add.push([i, q[i], r[i], t[i]]);
    }
    for (let i = 1; i < n; i++) if (dir > 0 ? q[i] >= c : q[i] <= c) q[i] = clamp(q[i] + dir, -LR_, LR_);
    if (c === 0) add.push([0, 0, 0, SKIN]);
    for (const [, a, b, ty] of add) {
      if (q.length >= MAXG) break;
      if (a === 0 && b === 0) {
        q.push(dir);
        r.push(0);
        t.push(SKIN);
      } else {
        q.push(a);
        r.push(b);
        t.push(ty);
      }
    }
    setGenes(g, q, r, t);
    return 4;
  }
  if (x < 0.94) {
    // 横にひろがる
    if (g.sym !== 0) return 0;
    let mr = 0;
    for (let i = 0; i < n; i++) mr = Math.max(mr, r[i]);
    if (mr < 1) return 0;
    const c = 1 + rng.int(mr);
    const add = [];
    for (let i = 1; i < n; i++) if (r[i] === c) add.push([q[i], r[i], t[i]]);
    for (let i = 1; i < n; i++) if (r[i] >= c) r[i] = clamp(r[i] + 1, 0, LR_);
    for (const [a, b, ty] of add) {
      if (q.length >= MAXG) break;
      q.push(a);
      r.push(b);
      t.push(ty);
    }
    setGenes(g, q, r, t);
    return 4;
  }
  if (x < 0.985) {
    // 育つ順番が入れかわる
    if (n < 4) return 0;
    const a = 1 + rng.int(n - 1), b = 1 + rng.int(n - 1);
    if (a === b) return 0;
    [q[a], q[b]] = [q[b], q[a]];
    [r[a], r[b]] = [r[b], r[a]];
    [t[a], t[b]] = [t[b], t[a]];
    setGenes(g, q, r, t);
    return 5;
  }
  // 体の対称が変わる（とてもまれ）
  g.sym = (g.sym + 1 + rng.int(2)) % 3;
  setGenes(g, q, r, t);
  return 6;
}

// 脳の重みを選ぶ（近道のつながりを選びやすい＝単純な反射から始まる）
function pickWeight(rng) {
  return rng.next() < 0.62 ? W_DT + rng.int(NO + NE) : rng.int(W_DT);
}

export const MUT_JA = ['', '粒がふえた', '粒の種類が変わった', '粒がへった', '体がのびた', '育つ順番が変わった', '対称が変わった'];

// 親の遺伝子を写す。rate は海ぜんたいの変異の強さ（放射線）
export function mutate(p, rng, rate = 1) {
  const g = p.clone();
  const m = clamp(p.s[S.MUT] * rate, 0, 6);
  let ev = 0;
  // 体
  let k = 0.3 * m;
  while (k > 0) {
    if (rng.next() < k) {
      const e = mutateBody(g, rng);
      if (e) ev = e;
    }
    k -= 1;
  }
  // 脳: 新しいつながり
  if (rng.next() < 0.45 * m) {
    const i = pickWeight(rng);
    g.w[i] = clamp(g.w[i] + rng.gauss() * 1.1, -WMAX, WMAX);
  }
  // 脳: いまあるつながりの強さが少し変わる／切れる
  const w = g.w;
  const pj = 0.07 * m;
  for (let i = 0; i < NW; i++) {
    if (w[i] === 0) continue;
    const x = rng.next();
    if (x < pj) w[i] = clamp(w[i] + rng.gauss() * 0.35, -WMAX, WMAX);
    else if (x < pj + 0.006 * m) w[i] = 0;
  }
  // 性質
  const s = g.s;
  const j = (i, sd, a, b) => {
    if (rng.next() < 0.3 * m) s[i] = clamp(s[i] + rng.gauss() * sd, a, b);
  };
  s[S.HUE] = (s[S.HUE] + rng.gauss() * 0.014 * m + 1) % 1;
  if (rng.next() < 0.02 * m) s[S.HUE] = (s[S.HUE] + rng.gauss() * 0.14 + 1) % 1;
  j(S.PAT, 0.06, 0, 1);
  j(S.EGG, 0.8, 1, 24);
  j(S.INV, 0.05, 0.15, 0.85);
  j(S.TOL, 0.012, 0, 0.2);
  j(S.MUT, 0.08, 0.35, 2.5);
  j(S.LR, 0.05, 0, 1);
  j(S.LAM, 0.05, 0, 1);
  j(S.CLK, 0.12, 0.05, 3);
  j(S.DEP, 0.05, 0, 1);
  j(S.DIET, 0.08, 0, 1);
  j(S.REP, 0.05, 0.25, 0.95);
  for (let d = 0; d < ND; d++) if (rng.next() < 0.08 * m) s[S.D + d] = clamp(s[S.D + d] + rng.gauss() * 0.35, -2, 2);
  return { g, ev };
}

export function hueDist(a, b) {
  const d = Math.abs(a - b);
  return d > 0.5 ? 1 - d : d;
}

// 2つの生き物の遠さ（0=同じ）。体の形・粒の割合・大きさで比べる
const mark = new Int8Array(LW * LW);
export function distance(a, b) {
  const A = buildBody(a), B = buildBody(b);
  mark.fill(0);
  for (let i = 0; i < A.n; i++) mark[key(A.q[i], A.r[i])] = A.t[i] + 1;
  let same = 0, half = 0;
  for (let i = 0; i < B.n; i++) {
    const m = mark[key(B.q[i], B.r[i])];
    if (m === B.t[i] + 1) same++;
    else if (m) half++;
  }
  const uni = A.n + B.n - same - half;
  const shape = 1 - (same + half * 0.35) / uni;
  let comp = 0;
  for (let k = 1; k < NTYPE; k++) comp += Math.abs(A.cnt[k] / A.n - B.cnt[k] / B.n);
  const size = Math.abs(Math.log(A.n / B.n));
  const hue = hueDist(a.s[S.HUE], b.s[S.HUE]);
  return shape * 0.5 + comp * 0.35 + Math.min(size, 1.5) * 0.2 + Math.min(hue, 0.2) * 0.9 + Math.abs(a.s[S.DEP] - b.s[S.DEP]) * 0.3 + Math.abs(a.s[S.DIET] - b.s[S.DIET]) * 0.3 + (a.sym !== b.sym ? 0.25 : 0);
}

export function nConn(g) {
  if (!g.w) return 0;
  let n = 0;
  for (let i = 0; i < NW; i++) if (g.w[i] !== 0) n++;
  return n;
}

// ---- 保存用の小さな文字列（重みは8bitに丸める）----
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function bytesToStr(u) {
  let s = '';
  for (let i = 0; i < u.length; i += 3) {
    const a = u[i], b = i + 1 < u.length ? u[i + 1] : 0, c = i + 2 < u.length ? u[i + 2] : 0;
    s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < u.length) s += B64[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < u.length) s += B64[c & 63];
  }
  return s;
}
const INV = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) INV[B64.charCodeAt(i)] = i;
export function strToBytes(s) {
  const n = Math.floor((s.length * 3) / 4);
  const u = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const a = INV[s.charCodeAt(i)], b = INV[s.charCodeAt(i + 1)], c = i + 2 < s.length ? INV[s.charCodeAt(i + 2)] : 0, d = i + 3 < s.length ? INV[s.charCodeAt(i + 3)] : 0;
    if (o < n) u[o++] = (a << 2) | (b >> 4);
    if (o < n) u[o++] = ((b & 15) << 4) | (c >> 2);
    if (o < n) u[o++] = ((c & 3) << 6) | d;
  }
  return u;
}

const S_MAX = [1, 1, 24, 1, 0.2, 2.5, 1, 1, 3, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2];
// 遺伝子 → バイト列: 版, 対称, 粒の数, 粒×3, 性質×2, つながり（番号2+値1）
export function encodeGenome(g, withBrain = true) {
  const n = g.q.length;
  const idx = [];
  if (withBrain && g.w) for (let i = 0; i < NW; i++) if (Math.round(g.w[i] * 31) !== 0) idx.push(i);
  const u = new Uint8Array(5 + n * 2 + NS * 2 + idx.length * 3);
  let o = 0;
  u[o++] = 1;
  u[o++] = g.sym;
  u[o++] = n;
  u[o++] = idx.length & 255;
  u[o++] = idx.length >> 8;
  for (let i = 0; i < n; i++) {
    // q,r は -9..9 → 0..18（5bit）、種類3bit
    const v = ((g.q[i] + 9) << 8) | ((g.r[i] + 9) << 3) | g.t[i];
    u[o++] = v >> 8;
    u[o++] = v & 255;
  }
  for (let i = 0; i < NS; i++) {
    const v = Math.round(((g.s[i] / S_MAX[i]) * 0.5 + 0.5) * 65535);
    const c = clamp(v, 0, 65535);
    u[o++] = c >> 8;
    u[o++] = c & 255;
  }
  for (const i of idx) {
    u[o++] = i >> 8;
    u[o++] = i & 255;
    u[o++] = clamp(Math.round(g.w[i] * 31), -127, 127) + 128;
  }
  return u;
}
export function decodeGenome(u) {
  const g = new Genome();
  let o = 1;
  g.sym = u[o++] % 3;
  const n = Math.min(u[o++], MAXG);
  const m = u[o++] | (u[o++] << 8);
  const q = [], r = [], t = [];
  for (let i = 0; i < n; i++) {
    const v = (u[o] << 8) | u[o + 1];
    o += 2;
    q.push(clamp((v >> 8) - 9, -9, 9));
    r.push(clamp(((v >> 3) & 31) - 9, -9, 9));
    t.push(v & 7);
  }
  if (!n || t[0] !== CORE) return null;
  setGenes(g, q, r, t);
  for (let i = 0; i < NS; i++) {
    g.s[i] = ((((u[o] << 8) | u[o + 1]) / 65535 - 0.5) / 0.5) * S_MAX[i];
    o += 2;
  }
  for (let k = 0; k < m && o + 2 < u.length + 1; k++) {
    const i = (u[o] << 8) | u[o + 1];
    if (i < NW) g.w[i] = (u[o + 2] - 128) / 31;
    o += 3;
  }
  return g;
}
export const genomeToStr = (g) => bytesToStr(encodeGenome(g));
export const strToGenome = (s) => {
  try {
    return decodeGenome(strToBytes(s));
  } catch {
    return null;
  }
};
export { RNG };
