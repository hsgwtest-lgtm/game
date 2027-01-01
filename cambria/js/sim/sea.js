// sea.js — 海の環境（地形・光・流れ・岩・熱水）。生き物は1匹も置かない
import { RNG } from '../core/rng.js';

export const R = 76; // 海の半径
export const LG = 64; // 光・高さの格子
export const FG = 33; // 流れの格子
const LS = (2 * R + 4) / (LG - 1); // 格子の間隔
const FS = (2 * R + 4) / (FG - 1);
const O = -R - 2;

function makeNoise(rng) {
  const P = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) P[i] = rng.next() * 2 - 1;
  const at = (x, y) => P[((x & 31) * 32 + (y & 31)) & 1023];
  const f = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, oct = 3) => {
    let s = 0, k = 1, n = 0;
    for (let o = 0; o < oct; o++) {
      s += f(x, y) * k;
      n += k;
      x *= 2.03;
      y *= 2.03;
      k *= 0.5;
    }
    return s / n;
  };
}

const sm = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};

export class Sea {
  constructor(seed = 1) {
    this.seed = seed;
    this.h = new Float32Array(LG * LG); // 海底の高さ（0=浅い、-1=深い）
    this.l0 = new Float32Array(LG * LG); // もとの明るさ
    this.l = new Float32Array(LG * LG); // いまの明るさ（道具で変えられる）
    this.fx = new Float32Array(FG * FG); // 海流
    this.fz = new Float32Array(FG * FG);
    this.ux = new Float32Array(FG * FG); // 指で起こした流れ（だんだん消える）
    this.uz = new Float32Array(FG * FG);
    this.push = 0;
    this.rocks = []; // {x,z,r,h}
    this.vents = []; // {x,z}
    this.sun = 1; // 季節や道具でゆれる全体の明るさ
    this.level = 0; // 海の深さのゆらぎ
    this.gen(seed);
  }
  gen(seed) {
    const rng = new RNG(seed * 7919 + 13);
    const noise = makeNoise(rng);
    const ang = rng.next() * 6.283;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const lx = ca * 20, lz = sa * 20; // 浅瀬の中心
    for (let j = 0; j < LG; j++) {
      for (let i = 0; i < LG; i++) {
        const x = O + i * LS, z = O + j * LS;
        const d = Math.hypot(x - lx, z - lz);
        const n = noise(x * 0.035 + 9, z * 0.035 + 4);
        const a = (x * ca + z * sa) / R; // 浅い側 1、深い側 -1
        let h = 1 - sm(6, 74, d + n * 26);
        h = h * 0.82 + 0.18 * sm(-1, 0.9, a + n * 0.4);
        const k = j * LG + i;
        this.h[k] = h - 1;
        this.l0[k] = 0.05 + 0.95 * sm(0.12, 0.72, h + noise(x * 0.07, z * 0.07 + 30, 2) * 0.1);
      }
    }
    this.l.set(this.l0);
    // 岩: いくつかの群れにして置く（すきまは小さな生き物の隠れ家になる）
    const fields = 5;
    for (let f = 0; f < fields; f++) {
      const a = ang + 0.9 + f * (6.283 / fields) + rng.gauss() * 0.3;
      const d = R * rng.range(0.32, 0.78);
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      const n = 5 + rng.int(6);
      for (let k = 0; k < n; k++) {
        const r = rng.range(1.6, 4.2);
        this.addRock(cx + rng.gauss() * 8, cz + rng.gauss() * 8, r, rng);
      }
    }
    // 熱水: 暗い側に3つ
    for (let k = 0; k < 3; k++) {
      const v = this.newVent(rng);
      if (v) this.vents.push(v);
    }
    // 海流: 渦をいくつか重ねる（わき出しも吸いこみもない流れ）
    const psi = (x, z) => {
      const d = Math.hypot(x, z) / R;
      const edge = 1 - sm(0.72, 1, d);
      return (noise(x * 0.022 + 50, z * 0.022 + 50, 2) * 40 + (x * x + z * z) * 0.0016) * edge;
    };
    const e = 0.5;
    for (let j = 0; j < FG; j++)
      for (let i = 0; i < FG; i++) {
        const x = O + i * FS, z = O + j * FS;
        this.fx[j * FG + i] = (psi(x, z + e) - psi(x, z - e)) / (2 * e);
        this.fz[j * FG + i] = -(psi(x + e, z) - psi(x - e, z)) / (2 * e);
      }
  }
  // 熱水のわく場所をさがす（暗くて、ほかの熱水や岩からはなれた所）
  newVent(rng) {
    for (let t = 0; t < 80; t++) {
      const a = rng.next() * 6.283, d = R * Math.sqrt(rng.next()) * 0.86;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (this.light(x, z) > 0.28) continue;
      if (this.vents.some((v) => Math.hypot(v.x - x, v.z - z) < 30)) continue;
      if (this.rocks.some((v) => Math.hypot(v.x - x, v.z - z) < v.r + 3)) continue;
      return { x, z };
    }
    return null;
  }
  addRock(x, z, r, rng) {
    const d = Math.hypot(x, z);
    if (d > R - 2) return null;
    const k = { x, z, r, h: 0.6 + (rng ? rng.next() : Math.random()) * 0.8 };
    this.rocks.push(k);
    this.rockGrid = null;
    return k;
  }
  // 岩を探しやすくする表
  rocksNear(x, z) {
    if (!this.rockGrid) {
      this.rockGrid = new Map();
      for (const k of this.rocks) {
        const m = k.r + 8;
        for (let i = Math.floor((k.x - m) / 12); i <= Math.floor((k.x + m) / 12); i++)
          for (let j = Math.floor((k.z - m) / 12); j <= Math.floor((k.z + m) / 12); j++) {
            const q = i * 100 + j;
            if (!this.rockGrid.has(q)) this.rockGrid.set(q, []);
            this.rockGrid.get(q).push(k);
          }
      }
    }
    return this.rockGrid.get(Math.floor(x / 12) * 100 + Math.floor(z / 12));
  }
  sample(a, x, z) {
    let u = (x - O) / LS, v = (z - O) / LS;
    u = u < 0 ? 0 : u > LG - 1.001 ? LG - 1.001 : u;
    v = v < 0 ? 0 : v > LG - 1.001 ? LG - 1.001 : v;
    const i = u | 0, j = v | 0;
    u -= i;
    v -= j;
    const k = j * LG + i;
    return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + LG] * (1 - u) + a[k + LG + 1] * u) * v;
  }
  light(x, z) {
    return this.sample(this.l, x, z) * this.sun;
  }
  height(x, z) {
    return this.sample(this.h, x, z);
  }
  // 日なた・日かげをつくる
  paintLight(x, z, rad, amt) {
    for (let j = 0; j < LG; j++)
      for (let i = 0; i < LG; i++) {
        const d = Math.hypot(O + i * LS - x, O + j * LS - z);
        if (d > rad) continue;
        const k = j * LG + i;
        const v = this.l[k] + amt * (1 - (d / rad) ** 2);
        this.l[k] = v < 0.02 ? 0.02 : v > 1 ? 1 : v;
      }
    this.lightDirty = true;
  }
  // 指でなぞって流れを起こす
  pushFlow(x, z, dx, dz, rad = 14) {
    for (let j = 0; j < FG; j++)
      for (let i = 0; i < FG; i++) {
        const d = Math.hypot(O + i * FS - x, O + j * FS - z);
        if (d > rad) continue;
        const k = j * FG + i, f = 1 - (d / rad) ** 2;
        this.ux[k] = Math.max(-9, Math.min(9, this.ux[k] + dx * f));
        this.uz[k] = Math.max(-9, Math.min(9, this.uz[k] + dz * f));
      }
    this.push = 1;
  }
  step(dt, t) {
    this.sun = (this.sunBase ?? 1) * (1 + 0.1 * Math.sin(t * 0.045));
    if (this.push > 0) {
      const k = Math.exp(-dt * 0.35);
      let m = 0;
      for (let i = 0; i < this.ux.length; i++) {
        this.ux[i] *= k;
        this.uz[i] *= k;
        m = Math.max(m, Math.abs(this.ux[i]), Math.abs(this.uz[i]));
      }
      if (m < 0.02) {
        this.push = 0;
        this.ux.fill(0);
        this.uz.fill(0);
      }
    }
  }
}

export const FLOW = { O, FS, FG };
