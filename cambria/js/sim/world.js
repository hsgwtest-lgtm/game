// world.js — 粒の海のシミュレーション本体（描画とは独立。Node でも動く）
//   ・海にある粒の総数はいつも同じ。食べる＝粒をうばう、育つ＝粒を積む、死ぬ＝粒に戻る
//   ・生き物に点数や目標は与えない。動けて、食べられて、子を残せたものだけが残る
import { RNG } from '../core/rng.js';
import { Sea, R, FLOW } from './sea.js';
import { buildBody, mutate, ancestor, hueDist, S, FIN, EYE, FANG, SHELL, LEAF, SPINE, NW, ND, NE, NO, NH } from './genome.js';
import { think, trace, learn, out, IE, IO } from './brain.js';
import { History } from './history.js';

export const DT = 1 / 20; // 1コマ = 0.05秒
export const HZ = 20;
export const MAX_CREATURES = 360;

// 粒の種類ごとの性質       核    膜    ヒレ   目    牙    殻    葉    棘
export const MASS = Float32Array.from([1.0, 0.9, 0.8, 0.8, 1.2, 1.5, 0.7, 0.9]);
export const HP = Float32Array.from([3.0, 1.3, 1.0, 0.9, 1.5, 5.5, 0.9, 1.6]);
const ARMOR = Float32Array.from([0.1, 0, 0, 0, 0.05, 0.95, 0, 0.15]);
export const KEEP = Float32Array.from([0, 0.0075, 0.0085, 0.004, 0.014, 0.0025, 0.0055, 0.004]); // 生きているだけで減る活力
const STORE = Float32Array.from([1.0, 0.85, 0.35, 0.6, 0.45, 0.35, 0.45, 0.3]); // ためられる活力
const ABSORB = [1, 1, 0, 1, 0, 0, 0, 0]; // ただよう粒を取りこめるか
export const TUNE = {
  FINF: 11.0, // ヒレ1つの力
  BIG: 32, // 体の大きさと燃費
  BASE: 0.07, // 生きているだけで使う活力（体の大きさによらない分）
  FINC: 0.007, // ヒレ1つの疲れ
  DRAG: 0.003, // 速く泳ぐほどかかる疲れ（力 × 速さ）
  LEAF: 0.13, // 葉1つの光合成（じっとしているほど光を集められる）
  STILL: 0.9, // この速さで泳ぐと光合成は半分になる
  GUT: 0.14, // 膜1つが1秒に消化できる活力
  GROW: 0.5, // 粒を1つ積むのに使う活力
  MEAT: 1.15, // 食いちぎった粒の活力
  PEXP: 1.4, // 粒むきの消化の、とくい・ふとくいの差
  MEXP: 1.1, // 肉むきの消化の、とくい・ふとくいの差
  MBASE: 0.05, // 粒むきの体が、肉から得られる割合
  SHAL: 0.01, // 浅瀬に入れる体の大きさ（大きな泳ぎ手ほど、深さがいる）
  RECHARGE: 0.025, // 日なたの粒が活力をためる速さ
  VENT: 3, // 熱水1つが1秒にふき出す粒
  BLOOM: 0.4, // 1秒に起こるブルーム（粒の大発生）の回数
  SHADE: 0.45, // 葉どうしの日かげ
  SELF: 0.04, // 自分の葉でできる日かげ
  SNOW: 40, // マリンスノー（1秒にふる粒）
  LOW: 1.8, // 海底の生き物に届く粒の高さ
  SOUP: 0.55, // はじまりの海の粒の活力（原初のスープ）
  DEPTH: 0.8, // 深さが合わないときの疲れ
  LRATE: 0.018, // 学ぶ速さ
  LOOK: 2, // 向きの手がかりの強さ
  TRACE: 0.92, // 行動とその結果を結びつける長さ（約1秒）
};

const GC = 1.25; // 粒の格子
const GO = -R - 3;
const GN = Math.ceil((2 * R + 6) / GC);
const VC = 14; // 生き物の格子
const VN = Math.ceil((2 * R + 6) / VC);
const DC = 3; // においの格子
const DN = Math.ceil((2 * R + 6) / DC);
const NCELL = 20000;
// 苗床の強さ（終わりに近づくと、だんだん弱まる）
export const bedPow = (b, t) => Math.max(0, Math.min(1, (b.t1 - t) / 110));
const SIG0 = [0.1, 0.05, 0.03, 0.01, 0.1, 0.02, 0.01]; // 心地よさのものさし（小さすぎる変化は無視する）
const SENSE0 = 3; // 目がなくても、水のふるえで感じとれる距離

let nextId = 1;
export const setNextId = (v) => {
  nextId = Math.max(nextId, v);
};
export const peekNextId = () => nextId;

export class Creature {
  constructor(g, x, z, th) {
    const B = buildBody(g);
    this.id = nextId++;
    this.g = g;
    this.B = B;
    this.w = g.w; // いま使っている重み（学ぶ個体は自分用の写しを持つ）
    this.x = this.px = x;
    this.z = this.pz = z;
    this.th = this.pth = th;
    this.vx = 0;
    this.vz = 0;
    this.om = 0;
    this.hp = new Float32Array(B.n);
    this.at = new Float32Array(B.n); // 粒がくっついた時刻
    this.ax = new Float32Array(B.n); // どこから飛んできたか
    this.az = new Float32Array(B.n);
    this.cd = new Float32Array(B.n); // 牙・棘の次に使える時刻
    this.nc = 0;
    this.E = 1; // 活力
    this.Emax = 2;
    this.gut = 0; // おなかの中の、まだ消化していない活力
    this.gutMax = 1;
    this.dig = 0.1;
    this.sick = 0; // 病気の残り時間
    this.yolk = 0; // 種がもって生まれる栄養
    this.strain = null;
    this.immune = null;
    this.res = 0; // 体にまだ積んでいない粒
    this.age = 0;
    this.old = 1; // 老い（活力の減りやすさ）
    this.stress = 0; // 深さが合わないつらさ
    this.stingT = -9;
    this.life = 42 + 13 * Math.sqrt(B.n);
    this.gen = 0;
    this.parent = 0;
    this.fam = 0;
    this.tag = 0; // ユーザーの種の印
    this.sp = null;
    this.rec = null;
    this.dead = '';
    this.growT = 0;
    this.repT = 0;
    this.lastX = x;
    this.lastZ = z;
    // 体から計算する値
    this.mass = 1;
    this.inertia = 1;
    this.push = 0;
    this.turnP = 0;
    this.kf = 1;
    this.kl = 1;
    this.kw = 1;
    this.leaf = 0;
    this.keep = 0;
    this.nfang = 0;
    this.nspine = 0;
    this.nshell = 0;
    this.eyeR = new Float32Array(6);
    this.maxR = 0;
    this.absorb = 0;
    this.dirty = true;
    // 感覚と脳
    this.xe = new Float32Array(NE);
    this.xo = new Float32Array(NO);
    this.h = new Float32Array(NH);
    this.m = new Float32Array(NH);
    this.turn = 0;
    this.thr = 1;
    this.pain = 0;
    this.bumpF = 0;
    this.bumpS = 0;
    this.near = false;
    this.biteT = -9;
    this.hurtT = -9;
    this.eatT = -9;
    // 学習
    const s = g.s;
    this.lr = s[S.LR];
    this.rep = s[S.REP];
    // 消化のとくい・ふとくい（両方はできない）
    this.effP = 0.15 + 0.85 * Math.pow(1 - s[S.DIET], TUNE.PEXP);
    this.effM = TUNE.MBASE + (1 - TUNE.MBASE) * Math.pow(s[S.DIET], TUNE.MEXP);
    this.tr = null;
    this.sm = new Float32Array(ND); // 欲ごとの、いつもの心地よさ
    this.sv = new Float32Array(ND); // と、そのばらつき
    this.nl = 0; // 学んだ回数
    this.hd = new Float32Array(6); // 好きなものが、左右どちら側にあるか
    this.lth = th;
    this.hm = new Float32Array(6);
    this.hv = new Float32Array(6);
    this.nk = this.id; // 気まぐれを続ける時計
    this.n0 = 0;
    this.n1 = 0;
    this.sig = new Float32Array(ND);
    this.joy = 0;
    this.prey = this.fear = this.kinNear = 0;
    this.lk1 = this.lk2 = this.lk5 = 0;
    this.o1 = this.o2 = this.o5 = this.q1 = this.q2 = this.q5 = 0;
    this.kinP = 0;
    this.lit = 0.35;
    this.p1 = this.p2 = this.p4 = this.p5 = 0;
    this.p3 = -1;
    this.cells = null; // 探検した場所のおぼえ
    if (this.lr > 0.02) {
      this.w = g.w.slice();
      this.tr = new Float32Array(NW);
    }
    // くらしの記録
    this.inL = 0;
    this.inE = 0;
    this.inH = 0;
    this.dist = 0;
    this.kills = 0;
    this.kids = 0;
    this.torn = 0;
    this.spd = 0;
  }
}

export class World {
  constructor({ seed = 1, matter = 6000, rate = 1, sea = null } = {}) {
    this.seed = seed;
    this.rng = new RNG(seed);
    this.sea = sea || new Sea(seed);
    this.M = matter;
    this.rate = rate; // 変異の強さ（放射線）
    this.t = 0;
    this.tick = 0;
    this.list = [];
    this.byId = new Map();
    // ただよう粒
    this.nf = 0;
    const M = matter + 64;
    this.fx = new Float32Array(M);
    this.fz = new Float32Array(M);
    this.fy = new Float32Array(M);
    this.fvx = new Float32Array(M);
    this.fvz = new Float32Array(M);
    this.fvy = new Float32Array(M);
    this.fe = new Float32Array(M);
    this.fk = new Uint8Array(M);
    // 格子
    this.head = new Int32Array(GN * GN);
    this.next = new Int32Array(NCELL);
    this.cx = new Float32Array(NCELL);
    this.cz = new Float32Array(NCELL);
    this.co = new Int32Array(NCELL);
    this.cs = new Uint8Array(NCELL);
    this.ncell = 0;
    this.vhead = new Int32Array(VN * VN);
    this.vnext = new Int32Array(MAX_CREATURES + 64);
    this.qx = new Float64Array(MAX_CREATURES + 64); // 位置と大きさの写し（近くを探す計算を速くする）
    this.qz = new Float64Array(MAX_CREATURES + 64);
    this.qr = new Float64Array(MAX_CREATURES + 64);
    this.dens = new Float32Array(DN * DN);
    this.dtmp = new Float32Array(DN * DN);
    this.shade = new Float32Array(DN * DN);
    this.events = []; // 描画・音・カメラへのお知らせ
    this.tags = new Map(); // ユーザーの種
    this.hist = new History(this);
    this.maxGen = 0;
    this.births = 0;
    this.deaths = { starve: 0, age: 0, eaten: 0, hand: 0 };
    this.nextTag = 1;
    this.winter = 0;
    this.strainId = 0;
    this.bank = []; // 海底で眠っている卵（休眠卵）
    this.beds = []; // 植えた種の苗床
    this.hatchT = 300;
    this.calm = false; // true なら自然のゆらぎ（気候・病気）を止める
    this.spring = true; // 生き物が減りすぎたとき、粒から原始の生き物が生まれるか（説明用の水そうでは false）
    this.bud = new Float64Array(8); // 活力の出入りの合計 [光合成, 粒, 狩り, 維持, 泳ぎ, 成長, つらさ]
  }

  // ---- 1秒ごとの自然のゆらぎ: 流行り病・気候・熱水 ----
  nature() {
    const L = this.list, rng = this.rng, sea = this.sea, t = this.t;
    if (this.calm) return;
    // 気候はゆっくり変わる（日ざしと、海の深さ）
    sea.sunBase = (this.sunSet ?? 1) * (1 + 0.18 * Math.sin(t / 143 + this.seed) * Math.sin(t / 89 + this.seed * 2.1));
    if (this.winter > t) sea.sunBase *= 0.35; // 隕石のあとの冬
    sea.level = 0.16 * Math.sin(t / 260 + this.seed * 1.7);
    // 熱水は、いつか枯れて別の場所にわく
    if (rng.next() < 1 / 420 && sea.vents.length) {
      const k = rng.int(sea.vents.length);
      const v = sea.newVent(rng);
      if (v) {
        sea.vents[k] = v;
        sea.ventDirty = true;
        this.emit('vent', { x: v.x, z: v.z });
      }
    }
    // 休眠卵: 海底に残った卵が、ずっとあとになってかえることがある
    if (rng.next() < 1 / 10 && this.hist.species.length) {
      const sp = rng.pick(this.hist.species);
      const c = L.find((q) => q.sp === sp && q.full);
      if (c && !c.tag) this.layEgg(c);
    }
    if (t > this.hatchT) {
      this.hatchT = t + rng.range(50, 110);
      const old = this.bank.filter((e) => t - e.t > 200);
      if (old.length && L.length < MAX_CREATURES - 40) this.hatch(rng.pick(old));
    }
    // 病気: 似た色（近い仲間）が密集しているほど広がる
    let sick = 0;
    for (const c of L) {
      if (c.sick <= 0) continue;
      sick++;
      c.sick--;
      const s = c.strain;
      if (c.sick <= 0) {
        c.strain = null;
        continue;
      }
      const a0 = Math.max(0, ((c.x - 6 - GO) / VC) | 0), a1 = Math.min(VN - 1, ((c.x + 6 - GO) / VC) | 0);
      const b0 = Math.max(0, ((c.z - 6 - GO) / VC) | 0), b1 = Math.min(VN - 1, ((c.z + 6 - GO) / VC) | 0);
      for (let b = b0; b <= b1; b++)
        for (let a = a0; a <= a1; a++)
          for (let i = this.vhead[b * VN + a]; i >= 0; i = this.vnext[i]) {
            const o = L[i];
            if (!o || o === c || o.dead || o.sick > 0) continue;
            const dx = o.x - c.x, dz = o.z - c.z, m = 3.5 + o.rad + c.rad;
            if (dx * dx + dz * dz > m * m || rng.next() > 0.4) continue;
            this.infect(o, s);
          }
    }
    if (!sick && L.length > 30 && rng.next() < L.length / 9000) {
      const c = L[rng.int(L.length)];
      this.outbreak(c);
    }
  }
  layEgg(c) {
    const e = { g: c.g, t: this.t, rec: c.rec, sp: c.sp, gen: c.gen };
    c.rec.nk++; // 卵があるあいだは、祖先の記録を残す
    this.bank.push(e);
    // 海底に残れる卵の数には限りがある。同じ種の卵が多いものから流されていく
    if (this.bank.length > 90) {
      const n = new Map();
      let m = 0, sp = null;
      for (const b of this.bank) {
        const k = (n.get(b.sp) || 0) + 1;
        n.set(b.sp, k);
        if (k > m) (m = k), (sp = b.sp);
      }
      const q = this.bank.map((b, i) => (b.sp === sp ? i : -1)).filter((i) => i >= 0);
      this.dropEgg(m > 1 ? q[this.rng.int(q.length)] : this.rng.int(this.bank.length));
    }
  }
  dropEgg(i) {
    const e = this.bank[i];
    this.bank.splice(i, 1);
    this.hist.release(e.rec);
  }
  hatch(e) {
    const rng = this.rng;
    // 育ちやすい深さの場所をさがす
    let x = 0, z = 0, bd = 9;
    for (let q = 0; q < 24; q++) {
      const a = rng.next() * 6.283, d = R * Math.sqrt(rng.next()) * 0.92;
      const u = Math.cos(a) * d, v = Math.sin(a) * d;
      const k = Math.abs(-this.sea.height(u, v) - e.g.s[S.DEP]) + rng.next() * 0.1;
      if (k < bd) {
        bd = k;
        x = u;
        z = v;
      }
    }
    let n = 0;
    for (let q = 0; q < 6; q++) {
      const a = rng.next() * 6.283, d = 2 + rng.next() * 6;
      const g = q === 0 ? e.g : mutate(e.g, rng, this.rate * 0.5).g;
      const c = this.spawn(g, x + Math.cos(a) * d, z + Math.sin(a) * d, { cells: Math.max(4, Math.round(g.s[S.EGG])), E: 2.4, from: e });
      if (c) n++;
    }
    if (n) {
      const lost = e.sp.pop <= n && e.sp.named;
      this.emit('hatch', { x, z });
      if (lost) this.hist.note('hatch', { name: e.sp.name, sp: e.sp.id, ago: this.t - e.t });
    }
    const i = this.bank.indexOf(e);
    if (i >= 0) this.dropEgg(i);
  }
  outbreak(c) {
    const s = { key: c.g.s[S.HUE], id: ++this.strainId, n: 0, dead: 0, sp: c.sp.named ? c.sp.name : '', t: this.t };
    this.infect(c, s, true);
    return s;
  }
  infect(o, s, force = false) {
    if (!force) {
      if (hueDist(o.g.s[S.HUE], s.key) > 0.055) return;
      if (o.immune && o.immune.includes(s.id)) return;
    }
    o.sick = 16;
    o.strain = s;
    (o.immune ||= []).push(s.id);
    s.key += (((o.g.s[S.HUE] - s.key + 1.5) % 1) - 0.5) * 0.15;
    s.n++;
    if (s.n === 15) {
      this.hist.note('plague', { name: o.sp.name || s.sp, sp: o.sp.id });
      this.emit('plague', { x: o.x, z: o.z });
    }
  }

  emit(k, o) {
    if (this.events.length < 400) {
      o.k = k;
      this.events.push(o);
    }
  }

  // ---- はじまり ----
  begin(nAnc = 70) {
    for (let i = 0; i < this.M; i++) {
      const a = this.rng.next() * 6.283, d = R * Math.sqrt(this.rng.next()) * 0.97;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      this.addFree(x, z, TUNE.SOUP + (this.rng.next() - 0.5) * 0.3, 0);
    }
    const g = ancestor(this.rng);
    for (let i = 0; i < nAnc; i++) {
      const a = this.rng.next() * 6.283, d = R * Math.sqrt(this.rng.next()) * 0.9;
      const h = ancestor(this.rng);
      h.s[S.HUE] = g.s[S.HUE] + this.rng.gauss() * 0.004;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      h.s[S.DEP] = Math.min(1, Math.max(0, -this.sea.height(x, z)));
      this.spawn(h, x, z, { cells: 4, E: 1.6 });
    }
  }
  addFree(x, z, e, kind, vx = 0, vz = 0, y = -1, vy = 0) {
    const i = this.nf;
    if (i >= this.fx.length) return -1;
    this.nf++;
    this.fx[i] = x;
    this.fz[i] = z;
    this.fy[i] = y >= 0 ? y : this.rng.next() * 5;
    this.fvx[i] = vx;
    this.fvz[i] = vz;
    this.fvy[i] = vy;
    this.fe[i] = e;
    this.fk[i] = kind;
    return i;
  }
  delFree(i) {
    const j = --this.nf;
    if (i === j) return;
    this.fx[i] = this.fx[j];
    this.fz[i] = this.fz[j];
    this.fy[i] = this.fy[j];
    this.fvx[i] = this.fvx[j];
    this.fvz[i] = this.fvz[j];
    this.fvy[i] = this.fvy[j];
    this.fe[i] = this.fe[j];
    this.fk[i] = this.fk[j];
  }

  // 生き物を1体あらわす（使う粒は、ただよう粒からとる）
  spawn(g, x, z, { cells = 3, E = 1.5, parent = null, ev = 0, tag = 0, take = true, th, from = null } = {}) {
    if (this.list.length >= MAX_CREATURES) return null;
    // 岩の中では生まれない
    for (const o of this.sea.rocksNear(x, z) || []) {
      const dx = x - o.x, dz = z - o.z, m = o.r + 2, d = Math.hypot(dx, dz) || 0.1;
      if (d < m) {
        x = o.x + (dx / d) * m;
        z = o.z + (dz / d) * m;
      }
    }
    const c = new Creature(g, x, z, th ?? this.rng.next() * 6.283);
    const B = c.B;
    const k = Math.max(1, Math.min(cells, B.n));
    for (let i = 0; i < k; i++) {
      c.hp[i] = HP[B.t[i]];
      c.at[i] = this.t;
      c.ax[i] = parent ? parent.x : x + (this.rng.next() - 0.5) * 7;
      c.az[i] = parent ? parent.z : z + (this.rng.next() - 0.5) * 7;
    }
    c.nc = k;
    c.E = E;
    c.born = this.t;
    c.repT = this.t + 2;
    if (parent) {
      c.gen = parent.gen + 1;
      c.parent = parent.id;
      c.fam = parent.id;
      c.tag = parent.tag;
      if (c.gen > this.maxGen) this.maxGen = c.gen;
    }
    if (from) c.gen = from.gen + 1;
    if (tag) c.tag = tag;
    if (take) this.takeFree(k, x, z);
    this.list.push(c);
    this.byId.set(c.id, c);
    this.hist.born(c, parent, ev, from);
    this.refresh(c);
    return c;
  }
  // ただよう粒を k 個とる（近いものを優先したいが、数十個だけ見て選ぶ）
  takeFree(k, x, z) {
    for (let n = 0; n < k && this.nf > 0; n++) {
      let best = -1, bd = 1e9;
      for (let t = 0; t < 40; t++) {
        const i = this.rng.int(this.nf);
        const d = (this.fx[i] - x) ** 2 + (this.fz[i] - z) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      this.delFree(best);
    }
  }

  // ---- 体の値を計算しなおす（粒がふえた・へったとき）----
  refresh(c) {
    const B = c.B, hp = c.hp, n = B.n;
    let mass = 0, I = 1.2, push = 0, turnP = 0, leaf = 0, keep = TUNE.BASE, Emax = 1.6, nc = 0;
    let minx = 9, maxx = -9, miny = 9, maxy = -9, nf = 0, ns = 0, nsh = 0, ab = 0;
    const eye = c.eyeR;
    eye.fill(0);
    for (let i = 0; i < n; i++) {
      if (hp[i] <= 0) continue;
      nc++;
      const t = B.t[i], x = B.x[i], y = B.y[i];
      mass += MASS[t];
      I += MASS[t] * (x * x + y * y + 0.3);
      keep += KEEP[t] * (1 + 0.22 * B.depth[i]); // 体の奥の粒ほど、養うのに活力がいる
      Emax += STORE[t];
      if (x < minx) minx = x;
      if (x > maxx) maxx = x;
      if (y < miny) miny = y;
      if (y > maxy) maxy = y;
      if (ABSORB[t]) ab += t === EYE ? 0.7 : 1; // 目の粒も膜でおおわれている
      if (t === FIN) {
        // 後ろがあいているヒレほど水をよく押す
        const b = i * 6;
        let open = 0;
        const k3 = B.nb[b + 3], k2 = B.nb[b + 2], k4 = B.nb[b + 4];
        if (k3 < 0 || hp[k3] <= 0) open += 0.4;
        if (k2 < 0 || hp[k2] <= 0) open += 0.2;
        if (k4 < 0 || hp[k4] <= 0) open += 0.2;
        const e = 0.2 + open;
        push += e;
        turnP += e * (0.35 + 0.42 * Math.abs(y) + 0.2 * Math.abs(x));
      } else if (t === LEAF) leaf++;
      else if (t === FANG) nf++;
      else if (t === SPINE) ns++;
      else if (t === SHELL) nsh++;
      else if (t === EYE) {
        // あいている側だけが見える
        let ox = 0, oy = 0, op = 0;
        for (let d = 0; d < 6; d++) {
          const k = B.nb[i * 6 + d];
          if (k < 0 || hp[k] <= 0) {
            ox += DX[d];
            oy += DY[d];
            op++;
          }
        }
        if (op) {
          const l = Math.hypot(ox, oy);
          if (l < 0.3) {
            for (let d = 0; d < 6; d++) eye[d] += 0.5;
          } else {
            ox /= l;
            oy /= l;
            for (let d = 0; d < 6; d++) {
              const dot = ox * DX[d] + oy * DY[d];
              if (dot > 0.45) eye[d] += dot;
            }
          }
        }
      }
    }
    c.nc = nc;
    c.mass = mass;
    c.inertia = I;
    c.push = push;
    c.turnP = turnP;
    c.leaf = leaf;
    c.keep = keep * (1 + nc / TUNE.BIG); // 大きすぎる体は燃費が悪い
    c.Emax = Emax;
    c.nfang = nf;
    c.nspine = ns;
    c.nshell = nsh;
    c.absorb = ab;
    const W = maxy - miny + 1, L = maxx - minx + 1;
    c.gutMax = 0.7 + 0.42 * ab;
    c.dig = 0.12 + TUNE.GUT * ab;
    c.kf = 0.4 + 0.25 * W + 0.05 * L + 0.03 * mass;
    c.kl = 0.55 + 0.34 * L;
    c.kw = 1.6 + 0.9 * I;
    c.rad = Math.max(maxx, -minx, maxy, -miny) + 0.5;
    c.maxR = 0;
    for (let d = 0; d < 6; d++) {
      eye[d] = SENSE0 + (eye[d] > 0 ? Math.min(25, 13 * Math.pow(eye[d], 0.5)) : 0);
      if (eye[d] > c.maxR) c.maxR = eye[d];
    }
    c.full = nc >= n * 0.92;
    c.dirty = false;
    if (c.E > Emax) c.E = Emax;
  }

  // ---- においの地図（粒の活力の濃さ）と葉のかげ ----
  buildFields() {
    const D = this.dens, T = this.dtmp, N = DN;
    T.fill(0);
    for (let i = 0; i < this.nf; i++) {
      const a = ((this.fx[i] - GO) / DC) | 0, b = ((this.fz[i] - GO) / DC) | 0;
      T[b * N + a] += this.fe[i];
    }
    for (let j = 1; j < N - 1; j++)
      for (let i = 1; i < N - 1; i++) {
        const k = j * N + i;
        D[k] = (T[k] * 2 + T[k - 1] + T[k + 1] + T[k - N] + T[k + N]) * 0.1;
      }
    const H = this.shade;
    for (let k = 0; k < H.length; k++) H[k] = 0;
    for (const c of this.list) {
      if (!c.leaf) continue;
      const a = ((c.x - GO) / DC) | 0, b = ((c.z - GO) / DC) | 0;
      const k = b * N + a;
      H[k] += c.leaf;
      if (k > N && k < H.length - N - 1) {
        H[k - 1] += c.leaf * 0.5;
        H[k + 1] += c.leaf * 0.5;
        H[k - N] += c.leaf * 0.5;
        H[k + N] += c.leaf * 0.5;
      }
    }
  }
  smell(x, z) {
    let u = (x - GO) / DC - 0.5, v = (z - GO) / DC - 0.5;
    u = u < 0 ? 0 : u > DN - 2 ? DN - 2 : u;
    v = v < 0 ? 0 : v > DN - 2 ? DN - 2 : v;
    const i = u | 0, j = v | 0, k = j * DN + i, D = this.dens;
    u -= i;
    v -= j;
    return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + DN] * (1 - u) + D[k + DN + 1] * u) * v;
  }

  buildVision() {
    const H = this.vhead, N = this.vnext, L = this.list;
    H.fill(-1);
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      const a = ((c.x - GO) / VC) | 0, b = ((c.z - GO) / VC) | 0;
      const k = b * VN + a;
      c.vi = i;
      N[i] = H[k];
      H[k] = i;
    }
  }

  isKin(a, b) {
    if (a.parent === b.id || b.parent === a.id || (a.fam && a.fam === b.fam)) return true;
    return hueDist(a.g.s[S.HUE], b.g.s[S.HUE]) < a.g.s[S.TOL];
  }

  // ---- 感じる ----
  sense(c) {
    const xe = c.xe, xo = c.xo;
    xe.fill(0);
    xo.fill(0);
    const ca = Math.cos(c.th), sa = Math.sin(c.th);
    // におい（体のまわり4か所の濃さ）
    const r = c.rad + 1.2;
    const s0 = this.smell(c.x, c.z);
    const sf = this.smell(c.x + ca * r, c.z + sa * r), sb = this.smell(c.x - ca * r, c.z - sa * r);
    const sl = this.smell(c.x - sa * r, c.z + ca * r), sr = this.smell(c.x + sa * r, c.z - ca * r);
    xe[IE.SMELL] = s0 > 2 ? 1 : s0 * 0.5;
    xe[IE.SMELL_F] = tan3((sf - sb) * 1.6);
    xo[IO.SMELL] = tan3((sl - sr) * 1.6);
    // 光
    const sea = this.sea;
    const l0 = sea.light(c.x, c.z);
    c.lit = l0;
    if (c.p3 < 0) c.p3 = l0;
    xe[IE.LIGHT] = l0;
    xe[IE.LIGHT_F] = tan3((sea.light(c.x + ca * 3, c.z + sa * 3) - sea.light(c.x - ca * 3, c.z - sa * 3)) * 6);
    xo[IO.LIGHT] = tan3((sea.light(c.x - sa * 3, c.z + ca * 3) - sea.light(c.x + sa * 3, c.z - ca * 3)) * 6);
    // 体の調子
    xe[IE.ENERGY] = (c.E + c.gut) / (c.Emax + c.gutMax);
    xe[IE.PAIN] = c.pain > 1 ? 1 : c.pain;
    xe[IE.GROWN] = c.nc / c.B.n;
    xe[IE.BUMP] = c.bumpF;
    xo[IO.BUMP] = c.bumpS;
    xe[IE.CLOCK] = Math.sin(6.283 * (this.t * c.g.s[S.CLK] * 0.5 + c.id * 0.37));
    xe[IE.BIAS] = 1;
    // 目
    c.kinNear = 0;
    c.fear = 0;
    c.prey = 0;
    c.lk1 = c.lk2 = c.lk5 = 0; // よその生き物・牙・仲間が、左右どちら側にいるか
    c.o1 = c.o2 = c.o5 = 0; // いま気にしている相手
    c.kinP = 0;
    c.seen = null;
    if (c.maxR > 0) {
      const eye = c.eyeR;
      sec.fill(0);
      for (let d = 0; d < 6; d++) {
        const er = eye[d];
        if (er <= 0) continue;
        const dx = ca * DX[d] - sa * DY[d], dz = sa * DX[d] + ca * DY[d];
        // 近くは水のふるえとにおいで、遠くは目で感じる
        const r1 = c.rad * 0.5 + SENSE0;
        let v = this.smell(c.x + dx * r1, c.z + dz * r1) * 0.5;
        if (er > SENSE0) {
          for (let k = 1; k <= 3; k++) {
            const q = SENSE0 + ((er - SENSE0) * k) / 3.1;
            v += this.smell(c.x + dx * q, c.z + dz * q) * (0.62 - k * 0.12);
          }
        }
        sec[d] = v > 1 ? 1 : v;
      }
      const rr = c.maxR;
      const a0 = Math.max(0, ((c.x - rr - GO) / VC) | 0), a1 = Math.min(VN - 1, ((c.x + rr - GO) / VC) | 0);
      const b0 = Math.max(0, ((c.z - rr - GO) / VC) | 0), b1 = Math.min(VN - 1, ((c.z + rr - GO) / VC) | 0);
      let bd = 1e9, kp = 0;
      for (let b = b0; b <= b1; b++)
        for (let a = a0; a <= a1; a++) {
          for (let i = this.vhead[b * VN + a]; i >= 0; i = this.vnext[i]) {
            const o = this.list[i];
            if (o === c || !o || o.dead) continue;
            const dx = o.x - c.x, dz = o.z - c.z, far = rr + o.rad;
            let d = dx * dx + dz * dz;
            if (d > far * far) continue;
            d = Math.sqrt(d) - o.rad * 0.7;
            const fx = dx * ca + dz * sa, fy = -dx * sa + dz * ca;
            // 60度きざみの向き
            const s = Math.abs(fy) <= Math.abs(fx) * 0.57735 ? (fx > 0 ? 0 : 3) : fx > 0 ? (fy > 0 ? 1 : 5) : fy > 0 ? 2 : 4;
            const er = eye[s];
            if (d >= er) continue;
            const p = d <= 0 ? 1 : 1 - d / er;
            // だれなのか（仲間か、武器をもつか）は、目で見てはじめてわかる
            const clear = er > SENSE0 + 1;
            const side = (p * fy) / (Math.sqrt(dx * dx + dz * dz) + 0.1);
            if (clear && this.isKin(c, o)) {
              if (p > sec[18 + s]) sec[18 + s] = p;
              if (p > kp) {
                kp = c.kinP = p;
                c.lk5 = side;
                c.o5 = o.id;
              }
              c.kinNear += p;
            } else {
              if (p > sec[6 + s]) sec[6 + s] = p;
              if (p > c.prey) {
                c.prey = p;
                c.lk1 = side;
                c.o1 = o.id;
              }
              const arm = o.nfang + o.nspine;
              if (arm > 0 && clear) {
                const f = p * (0.5 + 0.5 * Math.min(1, arm / 4));
                if (f > sec[12 + s]) sec[12 + s] = f;
                if (o.nfang && f > c.fear) {
                  c.fear = f;
                  c.lk2 = side;
                  c.o2 = o.id;
                }
              }
              if (d < bd) {
                bd = d;
                c.seen = o;
              }
            }
          }
        }
      for (let k = 0; k < 4; k++) {
        const p = k * 6;
        xe[k * 4] = sec[p];
        xe[k * 4 + 1] = sec[p + 1] + sec[p + 5];
        xe[k * 4 + 2] = sec[p + 2] + sec[p + 4];
        xe[k * 4 + 3] = sec[p + 3];
        xo[k * 2] = sec[p + 1] - sec[p + 5];
        xo[k * 2 + 1] = sec[p + 2] - sec[p + 4];
      }
    }
  }

  // ---- 考える・学ぶ ----
  decide(c) {
    this.sense(c);
    const s = c.g.s, rng = this.rng;
    if (c.tr) {
      // いまの心地よさ = 欲 × できごと
      //   近づいた・はなれた、という変化も手がかりにする（学びが早くなる）
      //   相手が入れかわったときの変化は、自分の動きのせいではないので数えない
      const g = c.sig;
      const s1 = c.o1 === c.q1, s2 = c.o2 === c.q2, s5 = c.o5 === c.q5;
      c.q1 = c.o1;
      c.q2 = c.o2;
      c.q5 = c.o5;
      if (s1) g[1] += (c.prey - c.p1) * 0.9;
      g[2] -= c.fear * 0.03;
      if (s2) g[2] -= (c.fear - c.p2) * 1.2;
      g[3] += (c.lit - c.p3) * 9 + (c.lit - 0.35) * 0.04;
      if (s5) g[5] += (c.kinP - c.p5) * 1.5;
      g[5] += Math.min(c.kinNear, 2) * 0.04;
      c.p1 = c.prey;
      c.p2 = c.fear;
      c.p3 = c.lit;
      c.p5 = c.kinP;
      if (c.push > 0) g[6] -= c.thr * c.thr * 0.06;
      const ck = ((((c.x - GO) / 7) | 0) * 64 + (((c.z - GO) / 7) | 0)) | 0;
      if (!c.cells) {
        c.cells = [];
        c.mx = c.x;
        c.mz = c.z;
      }
      // 探検: さっきまでいた所から、遠ざかっていくほど心地よい
      c.mx += (c.x - c.mx) * 0.016;
      c.mz += (c.z - c.mz) * 0.016;
      const far = Math.hypot(c.x - c.mx, c.z - c.mz);
      g[4] += (far - c.p4) * 1.5 + far * 0.01;
      c.p4 = far;
      if (!c.cells.includes(ck)) {
        c.cells.push(ck);
        if (c.cells.length > 24) c.cells.shift();
        g[4] += 0.2;
      }
      // どの欲も同じ強さで効くように、「いつもよりどれだけ良いか」を欲ごとにそろえてから足す
      let r = 0, adv = 0;
      const n = ++c.nl, a = n < 60 ? 1 / (n + 1) : 1 / 60; // はじめは早く「いつも」をつかむ
      for (let d = 0; d < ND; d++) {
        const k = s[S.D + d], q = g[d] - c.sm[d];
        r += k * g[d];
        g[d] = 0;
        c.sm[d] += q * a;
        c.sv[d] += (q * q - c.sv[d]) * a;
        const z = q / (Math.sqrt(c.sv[d]) + SIG0[d]);
        adv += k * (z > 4 ? 4 : z < -4 ? -4 : z);
      }
      // 向きの手がかり: 好きなもののいる側へ向きを変えられたら、心地よい（きらいなものからは、そむけられたら）
      const turned = c.th - c.lth, H = c.hd, M = c.hm, V = c.hv, o = c.xo;
      c.lth = c.th;
      for (let d = 0; d < 6; d++) {
        const k = s[S.D + d];
        if (k === 0 || d === 4) continue;
        const q = H[d] * turned - M[d]; // さっき感じた「どちら側か」× 自分が曲がった分
        M[d] += q * a;
        V[d] += (q * q - V[d]) * a;
        const z = q / (Math.sqrt(V[d]) + 0.002);
        adv += k * TUNE.LOOK * (z > 3 ? 3 : z < -3 ? -3 : z);
      }
      H[0] = o[IO.SMELL] + (o[0] + 0.5 * o[1]) * 0.5;
      H[1] = c.lk1;
      H[2] = -c.lk2;
      H[3] = o[IO.LIGHT];
      H[5] = c.lk5;
      c.joy = c.joy * 0.95 + r * 0.05;
      if (n > 12) learn(c.w, c.tr, adv * 0.5, c.lr * TUNE.LRATE);
    }
    think(c.w, c.xe, c.xo, c.h, c.m);
    if (c.tr) {
      // 学ぶ個体は「気まぐれ」を 0.4 秒つづけてみて、心地よければそれを覚える
      if (++c.nk % 4 === 0) {
        c.n0 = rng.gauss();
        c.n1 = rng.gauss();
      }
      trace(c.w, c.xe, c.xo, c.h, c.m, c.n0, c.n1, c.tr, TUNE.TRACE);
      const u = Math.tanh(out[0]) + c.n0 * 0.35, v = 1 + Math.tanh(out[1]) + c.n1 * 0.35;
      c.turn = u > 1 ? 1 : u < -1 ? -1 : u;
      c.thr = v > 2 ? 2 : v < 0 ? 0 : v;
    } else {
      c.turn = Math.tanh(out[0] + rng.gauss() * 0.1);
      c.thr = 1 + Math.tanh(out[1] + rng.gauss() * 0.1);
    }
  }

  // ---- 1コマ進める ----
  step() {
    const dt = DT, L = this.list, rng = this.rng, tune = TUNE;
    this.t += dt;
    const tick = ++this.tick;
    const t = this.t;
    const sea = this.sea;
    sea.step(dt, t);
    if (tick % 4 === 1) this.buildFields();
    if (sea.vents.length || tune.BLOOM || this.beds.length) this.supply(dt);
    this.buildVision();

    // 生き物: 考えて動く
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      if (c.dead) continue;
      c.px = c.x;
      c.pz = c.z;
      c.pth = c.th;
      if (c.dirty) this.refresh(c);
      const swim = c.push > 0;
      // ヒレのない体は海底にすわる（脳はたまにしか動かない）
      if (swim ? ((tick + c.id) & 1) === 0 : (tick + c.id) % 20 === 0) this.decide(c);
      c.age += dt;
      const ca = Math.cos(c.th), sa = Math.sin(c.th);
      // 水の流れ
      let wx = 0, wz = 0;
      if (swim || sea.push) {
        flowAt(sea, c.x, c.z);
        const k = swim ? 1 : 0.15;
        wx = fl[0] * k;
        wz = fl[1] * k;
      }
      const rx = c.vx - wx, rz = c.vz - wz;
      let vf = rx * ca + rz * sa, vl = -rx * sa + rz * ca;
      const F = swim ? c.push * tune.FINF * c.thr : 0;
      const im = 1 / (c.mass * 0.34 + 0.5);
      // 前後は流れやすく、横はすべりにくい
      vf += (F - c.kf * vf * (1 + Math.abs(vf) * 0.16)) * im * dt;
      const dl = c.kl * (1 + Math.abs(vl) * 0.3) * im * dt;
      vl *= dl > 1 ? 0 : 1 - dl;
      if (!swim) {
        vf *= 0.8;
        vl *= 0.8;
        if (vf * vf + vl * vl < 1e-4) vf = vl = 0;
      }
      c.vx = wx + vf * ca - vl * sa;
      c.vz = wz + vf * sa + vl * ca;
      const tq = swim ? c.turn * c.turnP * tune.FINF * (0.55 + 0.45 * c.thr) : 0;
      c.om += ((tq - c.kw * c.om * 0.75) / c.inertia) * dt * 2.2;
      if (!swim) c.om = c.om < 0.01 && c.om > -0.01 ? 0 : c.om * 0.86;
      c.om = c.om > 5 ? 5 : c.om < -5 ? -5 : c.om;
      c.th += c.om * dt;
      c.x += c.vx * dt;
      c.z += c.vz * dt;
      const sp = Math.abs(vf);
      c.spd += (sp - c.spd) * 0.015;
      c.dist += sp * dt;
      c.pain = c.pain > 0.01 ? c.pain * 0.95 : 0;
      c.bumpF = c.bumpF > 0.02 ? c.bumpF * 0.86 : 0;
      c.bumpS = c.bumpS > 0.02 || c.bumpS < -0.02 ? c.bumpS * 0.86 : 0;
      c.near = false;
      // 海のふち
      const d2 = c.x * c.x + c.z * c.z, lim = R - c.rad * 0.6;
      if (d2 > lim * lim) {
        const d = Math.sqrt(d2), nx = c.x / d, nz = c.z / d;
        c.x = nx * lim;
        c.z = nz * lim;
        const vn = c.vx * nx + c.vz * nz;
        if (vn > 0) {
          c.vx -= nx * vn;
          c.vz -= nz * vn;
        }
        this.bump(c, nx, nz, ca, sa);
        this.deflect(c, nx, nz, ca, sa);
      }
      // 岩
      const rk = swim || vf || vl || (tick + c.id) % 20 === 0 ? sea.rocksNear(c.x, c.z) : null;
      if (rk)
        for (const o of rk) {
          const dx = c.x - o.x, dz = c.z - o.z, m = o.r + c.rad * 0.72;
          const q = dx * dx + dz * dz;
          if (q < m * m && q > 1e-6) {
            const d = Math.sqrt(q), nx = dx / d, nz = dz / d;
            c.x = o.x + nx * m;
            c.z = o.z + nz * m;
            const vn = c.vx * nx + c.vz * nz;
            if (vn < 0) {
              c.vx -= nx * vn;
              c.vz -= nz * vn;
            }
            this.bump(c, -nx, -nz, ca, sa);
            this.deflect(c, -nx, -nz, ca, sa);
          }
        }
      // 活力の出入り
      let use = c.keep * c.old * (1 + tune.DEPTH * c.stress);
      this.bud[3] += c.keep * c.old * dt;
      this.bud[6] += (use - c.keep * c.old) * dt;
      if (swim) {
        const q = c.push * c.thr * (tune.FINC * c.thr + tune.DRAG * c.spd);
        use += q;
        this.bud[4] += q * dt;
      }
      if (c.sick > 0) use += 0.05 + c.keep * 1.3;
      if (c.tr) {
        use += 0.004;
        if (c.sig[6] < -9) c.sig[6] = -9;
      }
      if (c.leaf) {
        const a = ((c.x - GO) / DC) | 0, b = ((c.z - GO) / DC) | 0;
        const sh = this.shade[b * DN + a] - c.leaf;
        const still = 1 + (c.spd / tune.STILL) ** 2;
        const g = (tune.LEAF * c.leaf * sea.light(c.x, c.z)) / ((1 + tune.SHADE * (sh > 0 ? sh : 0) + tune.SELF * c.leaf) * still);
        c.E += g * dt;
        c.inL += g * dt;
        this.bud[0] += g * dt;
      }
      if (c.yolk > 0) {
        c.yolk -= 0.2 * dt;
        c.E += 0.2 * dt;
      }
      // 消化: おなかの中身が、膜の数に応じた速さで活力になる
      if (c.gut > 0) {
        let q = c.dig * dt;
        if (q > c.gut) q = c.gut;
        c.gut -= q;
        c.E += q;
      }
      c.E -= use * dt;
      if (c.E > c.Emax) c.E = c.Emax;
      if (c.age > c.life * 1.7) this.kill(c, 'age');
      else if (c.E < 0) this.starve(c);
      else {
        // 育つ
        if (c.res > 0 && c.nc < c.B.n && t > c.growT && c.E > tune.GROW * 1.25) this.grow(c);
        // 子を残す
        if (c.full && t > c.repT && c.E > c.Emax * c.rep) this.breed(c);
        // けがをなおす
        if ((tick + c.id) % 10 === 0) {
          const q = c.age / c.life;
          c.old = 1 + q * q * q * q * q * q;
          const dp = Math.abs(-sea.height(c.x, c.z) + sea.level - c.g.s[S.DEP]) - 0.1;
          c.stress = dp > 0 ? Math.min(1.5, dp / 0.3) : 0;
          if (c.push > 0 && tune.SHAL) {
            const q = Math.min(0.5, c.nc * tune.SHAL) + sea.height(c.x, c.z) - sea.level;
            if (q > 0) c.stress += Math.min(2.5, q / 0.1);
          }
          if (c.E > c.Emax * 0.3) this.heal(c);
        }
      }
    }

    // 苗床には、ほかの生き物は入れない（外へおし出される）
    for (const b of this.beds) {
      const bp = bedPow(b, t);
      for (const c of L) {
        if (c.tag === b.tag) continue;
        const dx = c.x - b.x, dz = c.z - b.z, m = b.r + c.rad * 0.8, q = dx * dx + dz * dz;
        if (q >= m * m) continue;
        const d = Math.sqrt(q) || 0.1, k = Math.min(0.35, (m - d) * 0.12) * bp;
        c.x += (dx / d) * k;
        c.z += (dz / d) * k;
        if (c.push > 0 && bp > 0.3) this.deflect(c, -dx / d, -dz / d, Math.cos(c.th), Math.sin(c.th));
      }
    }

    this.buildCells();
    this.contacts();
    this.moveFree(dt);

    // 死んだ生き物を粒に戻す
    for (let i = L.length - 1; i >= 0; i--) if (L[i].dead) this.remove(i);

    // 生き物が減りすぎたら、粒から原始の生き物が生まれる
    if (tick % HZ === 0) {
      if (this.spring && L.length < 14 && this.nf > 300) {
        for (let k = 0; k < 10; k++) {
          const q = rng.int(this.nf);
          const c = this.spawn(ancestor(rng), this.fx[q], this.fz[q], { cells: 4, E: 1.6 });
          if (c) c.wild = true;
        }
        this.emit('genesis', {});
        this.hist.note('genesis');
      }
      this.nature();
      this.hist.tick();
    }
  }

  bump(c, nx, nz, ca, sa) {
    const f = nx * ca + nz * sa, l = -nx * sa + nz * ca;
    if (f > c.bumpF) c.bumpF = f;
    c.bumpS = l;
  }

  // かべに当たると、水におされて向きがそれる
  deflect(c, nx, nz, ca, sa) {
    const f = nx * ca + nz * sa, l = -nx * sa + nz * ca;
    if (f > -0.25) c.om += (l >= 0 ? -1 : 1) * (0.25 + Math.max(0, f)) * 1.1;
  }

  grow(c) {
    const B = c.B, hp = c.hp;
    for (let i = 0; i < B.n; i++) {
      if (hp[i] > 0) continue;
      let ok = i === 0;
      for (let d = 0; d < 6 && !ok; d++) {
        const k = B.nb[i * 6 + d];
        if (k >= 0 && hp[k] > 0) ok = true;
      }
      if (!ok) continue;
      hp[i] = HP[B.t[i]] * 0.6;
      c.at[i] = this.t;
      c.ax[i] = c.lastX;
      c.az[i] = c.lastZ;
      c.res--;
      c.E -= TUNE.GROW;
      this.bud[5] += TUNE.GROW;
      c.nc++;
      c.growT = this.t + 0.28;
      this.refresh(c);
      return;
    }
  }
  heal(c) {
    const B = c.B, hp = c.hp;
    for (let i = 0; i < B.n; i++) {
      if (hp[i] <= 0) continue;
      const m = HP[B.t[i]];
      if (hp[i] < m) {
        hp[i] = Math.min(m, hp[i] + 0.16);
        c.E -= 0.02;
      }
    }
  }
  starve(c) {
    // 体の端の粒から手ばなして、しのぐ
    for (let i = c.B.n - 1; i > 0; i--) {
      if (c.hp[i] > 0) {
        c.hp[i] = 0;
        c.nc--;
        c.E += 0.3;
        this.dropCell(c, i, 0, 0);
        c.dirty = true;
        this.detach(c);
        return;
      }
    }
    this.kill(c, 'starve');
  }
  worldOf(c, i) {
    const ca = Math.cos(c.th), sa = Math.sin(c.th);
    const x = c.B.x[i], y = c.B.y[i];
    wp[0] = c.x + x * ca - y * sa;
    wp[1] = c.z + x * sa + y * ca;
  }
  dropCell(c, i, e, kind) {
    this.worldOf(c, i);
    const rng = this.rng;
    this.addFree(wp[0], wp[1], e, kind, c.vx * 0.4 + rng.gauss() * 1.3, c.vz * 0.4 + rng.gauss() * 1.3, 1.5 + rng.next(), 1 + rng.next() * 2);
  }
  // 核とつながっていない粒は離れていく
  detach(c) {
    const B = c.B, hp = c.hp, n = B.n;
    seen.fill(0, 0, n);
    stack[0] = 0;
    seen[0] = 1;
    let sp = 1;
    while (sp) {
      const i = stack[--sp];
      for (let d = 0; d < 6; d++) {
        const k = B.nb[i * 6 + d];
        if (k >= 0 && !seen[k] && hp[k] > 0) {
          seen[k] = 1;
          stack[sp++] = k;
        }
      }
    }
    for (let i = 1; i < n; i++)
      if (hp[i] > 0 && !seen[i]) {
        hp[i] = 0;
        c.nc--;
        this.dropCell(c, i, TUNE.MEAT, 1);
      }
    c.dirty = true;
  }

  // 子を残す: 粒と活力を分けて、遺伝子を写す（ここで写しまちがいが起こる）
  breed(c) {
    const s = c.g.s;
    const egg = Math.max(1, Math.min(Math.round(s[S.EGG]), c.B.n));
    if (c.res < egg) return;
    if (this.list.length >= MAX_CREATURES) return;
    const cost = egg * TUNE.GROW * 0.9;
    const give = (c.E - cost) * s[S.INV];
    if (give < 0.5 || c.E - cost - give < 0.25) return;
    // 学んだことを子に伝える割合
    let pg = c.g;
    if (c.tr && s[S.LAM] > 0.02) {
      pg = c.g.clone();
      const a = s[S.LAM], w = pg.w, l = c.w;
      for (let i = 0; i < NW; i++) {
        const d = l[i] - w[i];
        if (d !== 0 && (w[i] !== 0 || Math.abs(d) > 0.04)) w[i] += d * a;
      }
    }
    const tag = c.tag ? this.tags.get(c.tag) : null;
    const { g, ev } = mutate(pg, this.rng, this.rate * (tag ? tag.rate : 1));
    const B = buildBody(g);
    const th = c.th + 3.1416 + this.rng.gauss() * 0.5;
    // ヒレのない体の子は、胞子のように少し離れた所へただよっていく
    const d = c.rad + 1.2 + (c.push > 0 ? 0 : 2 - Math.log(1 - this.rng.next() * 0.95) * 4);
    let x = c.x + Math.cos(th) * d, z = c.z + Math.sin(th) * d;
    const q = Math.hypot(x, z);
    if (q > R - 1) {
      x *= (R - 1) / q;
      z *= (R - 1) / q;
    }
    const k = Math.min(egg, B.n);
    const b = this.spawn(g, x, z, { cells: k, E: give, parent: c, ev, take: false, th });
    if (!b) return;
    b.vx = c.vx * 0.3 + Math.cos(th) * 2;
    b.vz = c.vz * 0.3 + Math.sin(th) * 2;
    c.res -= k;
    c.E -= cost + give;
    this.bud[5] += cost;
    c.kids++;
    c.repT = this.t + 1.6;
    this.births++;
    this.emit('birth', { x, z, id: b.id, p: c.id });
  }

  // 海がいっぱいのとき、いちばん弱っている1体をゆずってもらう
  cull() {
    let b = null, v = 9;
    for (const c of this.list) {
      if (c.dead || c.tag) continue;
      const q = c.E / c.Emax + c.nc * 0.01;
      if (q < v) {
        v = q;
        b = c;
      }
    }
    if (!b) return;
    this.kill(b, 'hand');
    this.remove(this.list.indexOf(b));
  }

  kill(c, why, by = null) {
    if (c.dead) return;
    c.dead = why;
    c.by = by;
  }
  remove(i) {
    const c = this.list[i], L = this.list;
    const last = L.pop();
    if (last !== c) L[i] = last;
    this.byId.delete(c.id);
    this.deaths[c.dead] = (this.deaths[c.dead] || 0) + 1;
    const n = c.nc + c.res;
    const e = Math.min(1, TUNE.MEAT + Math.max(0, c.E + c.gut) / Math.max(1, n));
    for (let k = 0; k < c.B.n; k++)
      if (c.hp[k] > 0) {
        this.dropCell(c, k, e, 1);
      }
    for (let k = 0; k < c.res; k++) this.addFree(c.x + this.rng.gauss(), c.z + this.rng.gauss(), e, 1, this.rng.gauss(), this.rng.gauss(), 1.5, 1);
    c.nc = 0;
    this.emit('death', { x: c.x, z: c.z, n, why: c.dead, id: c.id });
    this.hist.died(c);
  }

  // ---- 体の粒を格子に入れる ----
  buildCells() {
    const H = this.head, N = this.next, L = this.list, cx = this.cx, cz = this.cz, co = this.co, cs = this.cs;
    H.fill(-1);
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      if (c.dead) continue;
      const B = c.B, hp = c.hp, bx = B.x, by = B.y;
      const ca = Math.cos(c.th), sa = Math.sin(c.th);
      for (let k = 0; k < B.n; k++) {
        if (hp[k] <= 0) continue;
        if (n >= NCELL) break;
        const x = c.x + bx[k] * ca - by[k] * sa, z = c.z + bx[k] * sa + by[k] * ca;
        cx[n] = x;
        cz[n] = z;
        co[n] = i;
        cs[n] = k;
        const a = ((x - GO) / GC) | 0, b = ((z - GO) / GC) | 0;
        if (a >= 0 && a < GN && b >= 0 && b < GN) {
          const g = b * GN + a;
          N[n] = H[g];
          H[g] = n;
        } else N[n] = -1;
        n++;
      }
    }
    this.ncell = n;
    // ほかの体と重なりそうな生き物だけ印をつける
    const V = this.vhead, W = this.vnext, X = this.qx, Z = this.qz, Q = this.qr, n1 = L.length;
    V.fill(-1);
    for (let i = 0; i < n1; i++) {
      const c = L[i];
      X[i] = c.x;
      Z[i] = c.z;
      Q[i] = c.dead ? -99 : c.rad + 0.4;
      const g = (((c.z - GO) / VC) | 0) * VN + (((c.x - GO) / VC) | 0);
      W[i] = V[g];
      V[g] = i;
    }
    for (let i = 0; i < n1; i++) {
      const x = X[i], z = Z[i], q = Q[i];
      if (q < 0) continue;
      const a = ((x - GO) / VC) | 0, b = ((z - GO) / VC) | 0;
      const a1 = a + 1 < VN ? a + 1 : a, b1 = b + 1 < VN ? b + 1 : b, a0 = a > 0 ? a - 1 : 0, b0 = b > 0 ? b - 1 : 0;
      let hit = false;
      for (let v = b0; v <= b1; v++)
        for (let u = a0; u <= a1; u++)
          for (let j = V[v * VN + u]; j >= 0; j = W[j]) {
            if (j <= i) continue;
            const dx = X[j] - x, dz = Z[j] - z, m = Q[j] + q;
            if (m > 0 && dx * dx + dz * dz < m * m) {
              hit = true;
              L[j].near = true;
            }
          }
      if (hit) L[i].near = true;
    }
  }

  // ---- ぶつかる・かみつく・刺す ----
  contacts() {
    const H = this.head, N = this.next, L = this.list, cx = this.cx, cz = this.cz, co = this.co, cs = this.cs;
    const t = this.t;
    for (let n = 0; n < this.ncell; n++) {
      const i = co[n], c = L[i];
      if (!c.near || c.dead) continue;
      const k = cs[n];
      if (c.hp[k] <= 0) continue;
      const ty = c.B.t[k];
      const armed = (ty === FANG || ty === SPINE) && t > c.cd[k];
      let x = cx[n], z = cz[n];
      let reach = 0.92;
      if (armed) {
        const ca = Math.cos(c.th), sa = Math.sin(c.th);
        const nx = c.B.nx[k] * ca - c.B.ny[k] * sa, nz = c.B.nx[k] * sa + c.B.ny[k] * ca;
        const q = ty === FANG ? 0.45 : 0.6;
        x += nx * q;
        z += nz * q;
        reach = ty === FANG ? 1.0 : 1.05;
      }
      const gx = (x - GO) / GC - 0.5, gz = (z - GO) / GC - 0.5;
      const a0 = gx | 0, b0 = gz | 0;
      let hit = -1, hd = reach * reach;
      for (let b = b0; b <= b0 + 1; b++) {
        if (b < 0 || b >= GN) continue;
        for (let a = a0; a <= a0 + 1; a++) {
          if (a < 0 || a >= GN) continue;
          for (let m = H[b * GN + a]; m >= 0; m = N[m]) {
            const j = co[m];
            if (j === i) continue;
            const o = L[j];
            if (o.dead || o.hp[cs[m]] <= 0) continue;
            const dx = cx[m] - x, dz = cz[m] - z, d2 = dx * dx + dz * dz;
            if (d2 < hd) {
              hd = d2;
              hit = m;
            }
          }
        }
      }
      if (hit < 0) continue;
      const o = L[co[hit]], ok = cs[hit];
      // おしあう
      let dx = cx[n] - cx[hit], dz = cz[n] - cz[hit];
      const d = Math.sqrt(dx * dx + dz * dz) || 1e-3;
      if (d < 0.95) {
        dx /= d;
        dz /= d;
        const p = (0.95 - d) * 0.35;
        const ma = o.mass / (o.mass + c.mass), mb = 1 - ma;
        c.x += dx * p * ma;
        c.z += dz * p * ma;
        o.x -= dx * p * mb;
        o.z -= dz * p * mb;
        const rv = (c.vx - o.vx) * dx + (c.vz - o.vz) * dz;
        if (rv < 0) {
          const im = -rv * 0.3;
          c.vx += dx * im * ma;
          c.vz += dz * im * ma;
          o.vx -= dx * im * mb;
          o.vz -= dz * im * mb;
        }
        const ca = Math.cos(c.th), sa = Math.sin(c.th);
        this.bump(c, -dx * 0.7, -dz * 0.7, ca, sa);
      }
      if (!armed || this.isKin(c, o)) continue;
      if (ty === FANG) {
        // おなかがいっぱいなら、かまない
        if (c.gut < c.gutMax || c.res < this.capOf(c)) this.bite(c, k, o, ok);
      }
      else this.sting(c, k, o, ok);
    }
  }

  bite(c, k, o, ok) {
    c.cd[k] = this.t + 0.36;
    c.biteT = this.t;
    c.E -= 0.02;
    // かみつくと、はなれない（おたがいの動きが引きずられる）
    const a = 0.65 / (c.mass + o.mass), dx = o.vx - c.vx, dz = o.vz - c.vz;
    c.vx += dx * a * o.mass;
    c.vz += dz * a * o.mass;
    o.vx -= dx * a * c.mass;
    o.vz -= dz * a * c.mass;
    // かむ力: 大きな体ほど強い。ただしヒレで押しこめない体の牙は、浅くしか刺さらない
    const dmg = (0.5 + 0.28 * Math.sqrt(c.mass)) * (0.22 + 0.78 * Math.min(1, c.push * 0.7));
    this.hurt(o, ok, dmg, c, true);
    // 棘にかみつくと牙が欠ける
    if (o.B.t[ok] === SPINE) this.hurt(c, k, 1.2, o, false);
  }
  sting(c, k, o, ok) {
    // 棘は、相手がぶつかってくる勢いで刺さる（自分から突いても、ほとんど刺さらない）
    const v = Math.sqrt(o.vx * o.vx + o.vz * o.vz);
    c.cd[k] = this.t + 0.45;
    c.stingT = this.t;
    if (v < 0.5) return;
    this.hurt(o, ok, Math.min(1.8, v * 0.42), c, false);
  }
  hurt(o, k, dmg, by, eat) {
    const ty = o.B.t[k];
    let d = dmg - ARMOR[ty];
    if (d < 0.04) d = 0.04;
    o.hp[k] -= d;
    o.pain += d * 0.6;
    o.hurtT = this.t;
    o.sig[2] -= d * 0.8;
    if (eat) by.sig[1] += Math.min(d, 1) * 0.5;
    if (o.hp[k] > 0) return;
    // 粒が1つちぎれた
    o.hp[k] = 0;
    o.nc--;
    o.torn++;
    o.dirty = true;
    this.worldOf(o, k);
    const x = wp[0], z = wp[1];
    const cap = this.capOf(by);
    if (eat && (by.res < cap || by.gut < by.gutMax)) {
      // 粒といっしょに、体にたくわえた活力も少しうばう
      const st = Math.max(0, o.E + o.gut) / (o.nc + 1);
      o.E -= st;
      const g = Math.min((TUNE.MEAT + st) * by.effM, by.gutMax + 1 - by.gut);
      by.gut += g;
      by.inH += g;
      this.bud[2] += g;
      by.sig[1] += 1;
      by.lastX = x;
      by.lastZ = z;
      by.eatT = this.t;
      if (by.res < cap) by.res++;
      else this.addFree(x, z, 0, 0, 0, 0, 1.5, 1);
    } else this.addFree(x, z, TUNE.MEAT, 1, this.rng.gauss() * 1.5, this.rng.gauss() * 1.5, 1.8, 1.5);
    this.emit('bite', { x, z, by: by.id, to: o.id, t: ty });
    if (k === 0) {
      this.kill(o, 'eaten', by);
      by.kills++;
      // たくわえていた活力の一部を得る
      const e = Math.min(Math.max(0, o.E + o.gut) * 0.35 * by.effM, by.gutMax + 1 - by.gut);
      if (e > 0 && eat) {
        by.gut += e;
        o.E -= e;
        by.inH += e;
      }
      this.hist.hunted(by, o);
    } else this.detach(o);
  }
  capOf(c) {
    return Math.round(c.g.s[S.EGG]) + (c.nc < c.B.n ? 2 : 1);
  }

  // ---- ただよう粒 ----
  moveFree(dt) {
    const { fx, fz, fy, fvx, fvz, fvy, fe, fk, sea, rng, head: H, next: N, cx, cz, co, cs, list: L } = this;
    const half = this.tick & 1;
    const re = TUNE.RECHARGE * 2 * dt;
    const lim = R - 1;
    for (let i = 0; i < this.nf; i++) {
      fx[i] += fvx[i] * dt;
      fz[i] += fvz[i] * dt;
      fy[i] += fvy[i] * dt;
      fvy[i] = fvy[i] * 0.955 - 0.018;
      if (fy[i] < 0.3) {
        fy[i] = 0.3;
        fvy[i] = 0.25 + rng.next() * 0.5;
      }
      const d2 = fx[i] * fx[i] + fz[i] * fz[i];
      if (d2 > lim * lim) {
        const q = lim / Math.sqrt(d2);
        fx[i] *= q;
        fz[i] *= q;
      }
      if ((i & 1) !== half) continue;
      // 流れに乗る
      flowAt(sea, fx[i], fz[i]);
      fvx[i] += (fl[0] - fvx[i]) * 0.1 + (rng.next() - 0.5) * 0.9;
      fvz[i] += (fl[1] - fvz[i]) * 0.1 + (rng.next() - 0.5) * 0.9;
      // 日なたでは活力をためる。暗い所では少しずつ失う
      const l = sea.light(fx[i], fz[i]);
      let e = fe[i];
      if (fk[i] === 0) {
        if (e < 0.5) e += re * l * (0.5 - e) * 2;
        if (e > 0.02) e -= 0.0009 * dt * 2;
      } else {
        e -= 0.012 * dt * 2;
        if (e < 0.16) fk[i] = 0;
      }
      fe[i] = e;
      // だれかの膜にふれたら、取りこまれる
      const gx = (fx[i] - GO) / GC - 0.5, gz = (fz[i] - GO) / GC - 0.5;
      const a0 = gx | 0, b0 = gz | 0;
      let best = -1, bd = 0.9;
      const high = fy[i] > TUNE.LOW;
      for (let b = b0; b <= b0 + 1; b++) {
        if (b < 0 || b >= GN) continue;
        for (let a = a0; a <= a0 + 1; a++) {
          if (a < 0 || a >= GN) continue;
          for (let m = H[b * GN + a]; m >= 0; m = N[m]) {
            const o = L[co[m]];
            if (!o || o.dead || !ABSORB[o.B.t[cs[m]]]) continue;
            if (high && o.push <= 0) continue; // 海底にすわる体には、上をただよう粒は届かない
            const dx = cx[m] - fx[i], dz = cz[m] - fz[i], q = dx * dx + dz * dz;
            if (q < bd) {
              bd = q;
              best = m;
            }
          }
        }
      }
      if (best < 0) continue;
      const c = L[co[best]];
      const cap = this.capOf(c);
      if (c.res < cap) {
        c.res++;
        c.lastX = fx[i];
        c.lastZ = fz[i];
        const g = Math.min(e * (fk[i] ? c.effM : c.effP), c.gutMax - c.gut);
        if (g > 0) {
          c.gut += g;
          this.bud[1] += g;
          if (fk[i] === 1 && this.t - c.stingT < 4) c.inH += g;
          else c.inE += g;
          c.sig[0] += g * 1.6;
        }
        c.eatT = this.t;
        this.delFree(i);
        i--;
      } else if (e > 0.12 && c.gut < c.gutMax && (fk[i] ? c.effM : c.effP) > 0.25) {
        const g = Math.min(e * (fk[i] ? c.effM : c.effP), c.gutMax - c.gut);
        c.gut += g;
        if (fk[i] && this.t - c.stingT < 4) c.inH += g;
        else c.inE += g;
        this.bud[1] += g;
        c.sig[0] += g * 1.6;
        c.eatT = this.t;
        fe[i] = 0;
        fk[i] = 0;
      }
    }
  }

  // ---- 活力のもと: 熱水と、日なたで起こるブルーム（粒の大発生）----
  supply(dt) {
    const { fx, fz, fy, fvx, fvz, fvy, fe, fk, sea, rng } = this;
    for (const v of sea.vents) {
      if (rng.next() < TUNE.VENT * dt && this.nf > 20) {
        let b = -1, be = 2;
        for (let q = 0; q < 8; q++) {
          const i = rng.int(this.nf);
          if (fe[i] < be) {
            be = fe[i];
            b = i;
          }
        }
        const a = rng.next() * 6.283;
        fx[b] = v.x + Math.cos(a) * 0.8;
        fz[b] = v.z + Math.sin(a) * 0.8;
        fvx[b] = Math.cos(a) * rng.range(1, 5);
        fvz[b] = Math.sin(a) * rng.range(1, 5);
        fy[b] = 1;
        fvy[b] = rng.range(3, 7);
        fe[b] = 0.95;
        fk[b] = 0;
      }
    }
    // 苗床: ユーザーが種を植えた所には、しばらく栄養がわく
    for (let k = this.beds.length - 1; k >= 0; k--) {
      const v = this.beds[k];
      if (this.t > v.t1) this.beds.splice(k, 1);
      else if (rng.next() < 7 * bedPow(v, this.t) * dt && this.nf > 20) {
        let b = -1, be = 0.5;
        for (let q = 0; q < 8; q++) {
          const i = rng.int(this.nf);
          if (fe[i] < be) {
            be = fe[i];
            b = i;
          }
        }
        if (b < 0) continue;
        const a = rng.next() * 6.283, d = Math.sqrt(rng.next()) * v.r * 0.75;
        fx[b] = v.x + Math.cos(a) * d;
        fz[b] = v.z + Math.sin(a) * d;
        fvx[b] = fvz[b] = 0;
        fy[b] = 0.6;
        fvy[b] = rng.range(0.5, 2);
        fe[b] = 0.9;
        fk[b] = 0;
      }
    }
    // マリンスノー: 海底の粒が巻きあげられ、上から雪のようにふってくる
    let m = TUNE.SNOW * dt;
    while (m > 0 && this.nf > 20) {
      if (m < 1 && rng.next() > m) break;
      m--;
      let b = -1, be = 0.35;
      for (let q = 0; q < 5; q++) {
        const i = rng.int(this.nf);
        if (fe[i] < be) {
          be = fe[i];
          b = i;
        }
      }
      if (b < 0) continue;
      const a = rng.next() * 6.283, d = R * Math.sqrt(rng.next()) * 0.97;
      fx[b] = Math.cos(a) * d;
      fz[b] = Math.sin(a) * d;
      fy[b] = rng.range(6, 9);
      fvy[b] = -0.3;
      fe[b] = 0.62;
      fk[b] = 0;
    }
    if (rng.next() < TUNE.BLOOM * dt) {
      // 明るい所ほど起こりやすい
      for (let q = 0; q < 12; q++) {
        const a = rng.next() * 6.283, d = R * Math.sqrt(rng.next()) * 0.95;
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (rng.next() > sea.light(x, z)) continue;
        this.bloom(x, z, rng.range(6, 11), 0.75);
        break;
      }
    }
  }
  bloom(x, z, rad, e) {
    const { fx, fz, fe, fk } = this;
    let n = 0;
    for (let i = 0; i < this.nf; i++) {
      const dx = fx[i] - x, dz = fz[i] - z;
      if (dx * dx + dz * dz < rad * rad && fe[i] < e) {
        fe[i] = e;
        fk[i] = 0;
        n++;
      }
    }
    this.emit('bloom', { x, z, r: rad, n });
  }

  // ---- 粒の数の確かめ（いつも M のはず）----
  countMatter() {
    let n = this.nf;
    for (const c of this.list) n += c.nc + c.res;
    return n;
  }
}

const DX = Float32Array.from([1, 0.5, -0.5, -1, -0.5, 0.5]);
const DY = Float32Array.from([0, 0.8660254, 0.8660254, 0, -0.8660254, -0.8660254]);
const sec = new Float32Array(24);
const wp = new Float32Array(2);
const seen = new Uint8Array(128);
const stack = new Int32Array(256);
const tan3 = (x) => (x > 1 ? 1 : x < -1 ? -1 : x);

const fl = new Float32Array(2);
const FO = FLOW.O, FSt = FLOW.FS, FGn = FLOW.FG;
export function flowAt(sea, x, z) {
  let u = (x - FO) / FSt, v = (z - FO) / FSt;
  u = u < 0 ? 0 : u > FGn - 1.01 ? FGn - 1.01 : u;
  v = v < 0 ? 0 : v > FGn - 1.01 ? FGn - 1.01 : v;
  const i = u | 0, j = v | 0, k = j * FGn + i;
  u -= i;
  v -= j;
  const a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v;
  const f = sea.fx, g = sea.fz;
  fl[0] = f[k] * a + f[k + 1] * b + f[k + FGn] * c + f[k + FGn + 1] * d;
  fl[1] = g[k] * a + g[k + 1] * b + g[k + FGn] * c + g[k + FGn + 1] * d;
  if (sea.push) {
    const p = sea.ux, q = sea.uz;
    fl[0] += p[k] * a + p[k + 1] * b + p[k + FGn] * c + p[k + FGn + 1] * d;
    fl[1] += q[k] * a + q[k + 1] * b + q[k + FGn] * c + q[k + FGn + 1] * d;
  }
  return fl;
}
export { R };
