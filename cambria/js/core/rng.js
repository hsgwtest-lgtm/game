// rng.js — 種（シード）つき乱数。同じシードなら同じ並びになる
export class RNG {
  constructor(seed = 1) {
    this.s = (seed >>> 0) || 1;
  }
  // 0以上1未満（mulberry32）
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) {
    return a + (b - a) * this.next();
  }
  int(n) {
    return (this.next() * n) | 0;
  }
  pick(a) {
    return a[(this.next() * a.length) | 0];
  }
  // 平均0・標準偏差1の正規分布
  gauss() {
    let u = this.next();
    if (u < 1e-9) u = 1e-9;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * this.next());
  }
}

// 文字列 → シード
export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
