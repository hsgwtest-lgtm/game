// tank.js — 説明に使う、小さな水そう
//   食べる・かむ・泳ぐ・光合成の計算は本物の海（world.js）と同じ。ちがうのは、
//   役者が決まっていて、動きを台本（pilot）で決められることと、自然のできごとが起きないことだけ
import { World } from './world.js';
import { Sea, R } from './sea.js';
import { genomeFrom } from './seeds.js';

// 円い皿のような、平らな海
export class TankSea extends Sea {
  constructor({ rim = 9, deep = 0.45, light = 0.62, base = 5, shine = null, shafts = [], rocks = [] } = {}) {
    super(1);
    this.rim = rim;
    this.shafts = shafts;
    this.rocks = rocks.map(([x, z, r]) => ({ x, z, r, h: 0.9 }));
    const N = Math.round(Math.sqrt(this.h.length)), step = (2 * R + 4) / (N - 1), O = -R - 2;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = O + i * step, z = O + j * step, k = j * N + i;
        this.h[k] = -deep;
        this.l0[k] = this.l[k] = Math.max(0.02, Math.min(1, shine ? shine(x, z) : light));
      }
    this.base = -deep * 13 - base;
  }
  gen() {} // 地形・岩・流れは自動では作らない
  step() {} // 日ざしもゆらがない
}

const wrap = (a) => a - 6.2831853 * Math.round(a / 6.2831853);

export class Tank extends World {
  constructor(o = {}) {
    super({ seed: o.seed ?? 5, matter: 420, sea: new TankSea(o) });
    this.calm = true;
    this.spring = false;
    this.rim = this.sea.rim;
    this.deep = o.deep ?? 0.45;
    this.ids = 0;
    this.drift = null; // ただよう粒を動かす台本
    this.bites = 0;
  }
  supply() {}

  // 役者を置く。体は BODIES と同じ書き方（{sym, c: [[q, r, 種類], …]}）
  put(body, x, z, { hue = 0.14, th = 0, cells = 99, full = 0.5, pilot = null, pat = 0.1, view = 0, g = null, from = null } = {}) {
    if (!g) {
      g = genomeFrom(body, hue, this.deep);
      g.s[1] = pat;
    }
    const c = this.spawn(g, x, z, { cells, E: 1, th, take: false });
    // 何回くり返しても同じ動きになるように、番号をそろえる
    this.byId.delete(c.id);
    c.id = c.nk = ++this.ids;
    this.byId.set(c.id, c);
    c.pilot = pilot;
    c.rep = 9; // 子は残さない
    if (from) for (let i = 0; i < c.B.n; i++) (c.ax[i] = from[0]), (c.az[i] = from[1]);
    c.E = c.Emax * full;
    c.view = view;
    if (view) this.refresh(c);
    return c;
  }
  // ただよう粒をまく
  sow(n, { x = 0, z = 0, r = this.rim * 0.95, e = 0.15, kind = 0, y = -1, spread = 0.1 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = this.rng.next() * 6.283, d = r * Math.sqrt(this.rng.next());
      this.addFree(x + Math.cos(a) * d, z + Math.sin(a) * d, Math.max(0, e + (this.rng.next() - 0.5) * spread), kind, 0, 0, y);
    }
  }
  // 見える遠さを、水そうの大きさに合わせてちぢめる（見える向きは本物と同じ）
  refresh(c) {
    super.refresh(c);
    if (!c.view) return;
    c.maxR = 0;
    for (let d = 0; d < 6; d++) {
      c.eyeR[d] = 3 + (c.eyeR[d] - 3) * c.view;
      if (c.eyeR[d] > c.maxR) c.maxR = c.eyeR[d];
    }
  }
  decide(c) {
    if (!c.pilot) return super.decide(c);
    this.sense(c);
    c.turn = c.thr = 0;
    c.pilot(c, this.t);
  }
  // 育つとき、近くの粒が飛んできて体になる
  grow(c) {
    if (c.pick && this.nf) {
      let b = 0, bd = 1e9;
      for (let i = 0; i < this.nf; i++) {
        const d = (this.fx[i] - c.x) ** 2 + (this.fz[i] - c.z) ** 2;
        if (d < bd) (bd = d), (b = i);
      }
      c.lastX = this.fx[b];
      c.lastZ = this.fz[b];
      this.delFree(b);
    }
    super.grow(c);
  }
  moveFree(dt) {
    if (this.drift) for (let i = 0; i < this.nf; i++) this.drift(i, dt);
    super.moveFree(dt);
    // 皿の外へは出ない
    const m = this.rim - 0.2;
    for (let i = 0; i < this.nf; i++) {
      const d = Math.hypot(this.fx[i], this.fz[i]);
      if (d <= m) continue;
      this.fx[i] *= m / d;
      this.fz[i] *= m / d;
      this.fvx[i] *= -0.5;
      this.fvz[i] *= -0.5;
    }
  }
  step() {
    this.before?.(this.t);
    super.step();
    for (const c of this.list) {
      const d = Math.hypot(c.x, c.z), m = this.rim + 0.4 - c.rad * 0.5;
      if (d <= m) continue;
      // 皿のふちに当たると、水におされて向きがそれる（本物の海のふちと同じ）
      const nx = c.x / d, nz = c.z / d, vn = c.vx * nx + c.vz * nz, ca = Math.cos(c.th), sa = Math.sin(c.th);
      c.x = nx * m;
      c.z = nz * m;
      if (vn > 0) {
        c.vx -= nx * vn;
        c.vz -= nz * vn;
      }
      this.bump(c, nx, nz, ca, sa);
      if (!c.pilot) this.deflect(c, nx, nz, ca, sa);
    }
  }
}

// ---- 台本で使う舵取り（動かすのはヒレの力だけ。水の抵抗も本物と同じ） ----
export function seek(c, x, z, thr = 0.6) {
  const d = wrap(Math.atan2(z - c.z, x - c.x) - c.th);
  c.turn = Math.max(-1, Math.min(1, d * 1.5 - c.om * 0.3));
  c.thr = thr * Math.max(0.15, Math.cos(d));
  return Math.hypot(x - c.x, z - c.z);
}
export function head(c, th, thr = 0.6) {
  const d = wrap(th - c.th);
  c.turn = Math.max(-1, Math.min(1, d * 1.5 - c.om * 0.3));
  c.thr = thr;
}
