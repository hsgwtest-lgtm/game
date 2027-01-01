// powers.js — ユーザーが海に手を出す道具。粒の総数は変えない（動かす・活力を足すだけ）
import { R } from './sea.js';
import { hueDist } from './genome.js';

export const POWERS = [
  { id: 'food', icon: 'food', ja: '栄養', note: 'タップした所に粒を集めて、活力を満たす' },
  { id: 'sun', icon: 'sun', ja: '日なた', note: 'なぞった所を明るくする。葉のある生物が育つ' },
  { id: 'shade', icon: 'shade', ja: '日かげ', note: 'なぞった所を暗くする' },
  { id: 'rock', icon: 'rock', ja: '岩', note: '岩を置く（岩をタップすると消える）。かべやかくれ家になる' },
  { id: 'wave', icon: 'wave', ja: '潮', note: 'なぞった向きに流れを起こす' },
  { id: 'tongs', icon: 'tongs', ja: 'つまむ', note: '生き物を指で運ぶ' },
  { id: 'vent', icon: 'vent', ja: '熱水', note: '暗い海にも活力がわく場所をつくる' },
  { id: 'germ', icon: 'germ', ja: '流行り病', note: '近くの生き物が病気になる。似た色どうしで広がる' },
  { id: 'meteor', icon: 'meteor', ja: '隕石', note: '海を打つ。しばらく日ざしも弱くなる' },
];

// 栄養: 近くに粒を集めて活力を満たす
export function powerFood(w, x, z) {
  const rng = w.rng;
  for (let k = 0; k < 40; k++) {
    // 遠くの、活力の少ない粒を運んでくる
    let b = -1, be = 9;
    for (let q = 0; q < 6; q++) {
      const i = rng.int(w.nf);
      if (w.fe[i] < be) {
        be = w.fe[i];
        b = i;
      }
    }
    if (b < 0) break;
    const a = rng.next() * 6.283, d = Math.sqrt(rng.next()) * 6;
    w.fx[b] = x + Math.cos(a) * d;
    w.fz[b] = z + Math.sin(a) * d;
    w.fy[b] = 5 + rng.next() * 6;
    w.fvy[b] = -1;
    w.fvx[b] = w.fvz[b] = 0;
    w.fe[b] = 0.9;
    w.fk[b] = 0;
  }
  w.bloom(x, z, 7, 0.85);
}

export function powerRock(w, x, z) {
  const s = w.sea;
  const i = s.rocks.findIndex((k) => Math.hypot(k.x - x, k.z - z) < k.r + 0.6);
  if (i >= 0) {
    s.rocks.splice(i, 1);
    s.rockGrid = null;
    s.ventDirty = true;
    return 'off';
  }
  if (s.rocks.length >= 90) return 'full';
  s.addRock(x, z, 2.2 + w.rng.next() * 1.8, w.rng);
  return 'on';
}

export function powerVent(w, x, z) {
  const s = w.sea;
  if (s.vents.length >= 6) s.vents.shift();
  s.vents.push({ x, z });
  s.ventDirty = true;
}

export function powerGerm(w, x, z) {
  let b = null, bd = 14;
  for (const c of w.list) {
    const d = Math.hypot(c.x - x, c.z - z) - c.rad;
    if (d < bd && !c.sick) {
      bd = d;
      b = c;
    }
  }
  if (!b) return 0;
  const s = w.outbreak(b);
  let n = 1;
  for (const c of w.list) if (c !== b && Math.hypot(c.x - x, c.z - z) < 10 && hueDist(c.g.s[0], s.key) < 0.055) w.infect(c, s), n++;
  return n;
}

export function powerMeteor(w, x, z) {
  let n = 0;
  for (const c of w.list) {
    const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
    if (d < 11 + c.rad * 0.4) {
      w.kill(c, 'hand');
      n++;
    } else if (d < 34) {
      const k = (1 - d / 34) * 26;
      c.vx += (dx / d) * k;
      c.vz += (dz / d) * k;
      c.om += (w.rng.next() - 0.5) * 6;
      c.pain += 0.5;
    }
  }
  for (let i = w.list.length - 1; i >= 0; i--) if (w.list[i].dead) w.remove(i);
  for (let i = 0; i < w.nf; i++) {
    const dx = w.fx[i] - x, dz = w.fz[i] - z, d = Math.hypot(dx, dz) + 0.1;
    if (d < 40) {
      const k = (1 - d / 40) * 20;
      w.fvx[i] += (dx / d) * k;
      w.fvz[i] += (dz / d) * k;
      w.fvy[i] = k * 0.5;
    }
  }
  w.winter = w.t + 75;
  w.hist.note('meteor', { big: true, v: n });
  return n;
}

// 指で運ぶ
export function grabNear(w, x, z, reach = 4) {
  let b = null, bd = reach;
  for (const c of w.list) {
    const d = Math.hypot(c.x - x, c.z - z) - c.rad * 0.8;
    if (d < bd) {
      bd = d;
      b = c;
    }
  }
  return b;
}
export function carry(c, x, z) {
  const q = Math.hypot(x, z), m = R - c.rad;
  if (q > m) {
    x *= m / q;
    z *= m / q;
  }
  c.px = c.x = x;
  c.pz = c.z = z;
  c.vx = c.vz = 0;
}
