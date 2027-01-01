// specimen.js — 標本を見る画面。1体の体を大きく浮かべ、祖先から今までの姿を粒で変形させる
import { lookOf, skinColor } from './cloud.js';
import { buildBody, S, key } from '../sim/genome.js';

// 2つの体の粒を対応づける（同じ場所どうし→近いものどうし）
const pairs = new WeakMap();
function pairOf(A, B) {
  let m = pairs.get(A);
  if (!m) pairs.set(A, (m = new Map()));
  let p = m.get(B);
  if (p) return p;
  const at = new Map();
  for (let i = 0; i < A.n; i++) at.set(key(A.q[i], A.r[i]), i);
  const from = new Int16Array(B.n).fill(-1), used = new Uint8Array(A.n);
  for (let j = 0; j < B.n; j++) {
    const i = at.get(key(B.q[j], B.r[j]));
    if (i !== undefined) {
      from[j] = i;
      used[i] = 1;
    }
  }
  for (let j = 0; j < B.n; j++) {
    if (from[j] >= 0) continue;
    let b = -1, bd = 9;
    for (let i = 0; i < A.n; i++) {
      if (used[i]) continue;
      const d = Math.hypot(A.x[i] - B.x[j], A.y[i] - B.y[j]) + (A.t[i] === B.t[j] ? 0 : 1.2);
      if (d < bd) {
        bd = d;
        b = i;
      }
    }
    if (b >= 0) {
      from[j] = b;
      used[b] = 1;
    }
  }
  p = { from, used };
  m.set(B, p);
  return p;
}

const hs = (i, k) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// g0 から g1 へ f(0..1) だけ変わった姿を、雲（CellCloud）に積む
export function pushMorph(C, g0, g1, f, { x = 0, y = 0, z = 0, th = 0, scale = 1, time = 0, id = 0.5, spin = 0, flash = 0 } = {}) {
  const A = buildBody(g0), B = buildBody(g1);
  const LA = lookOf(A), LB = lookOf(B);
  const e = f * f * (3 - 2 * f);
  const swimA = A.cnt[2] > 0 ? 1 : 0, swimB = B.cnt[2] > 0 ? 1 : 0;
  const sw = swimA + (swimB - swimA) * e;
  const ca = Math.cos(th), sa = Math.sin(th);
  const ha = C.hue(g0.s[S.HUE]), hb = C.hue(g1.s[S.HUE]);
  const ph = time * 4.2;
  const put = (px, py, pz, nx, ny, tk, ty, rgb, s, k, fl) => {
    const X = (px * ca - py * sa) * scale, Z = (px * sa + py * ca) * scale;
    C.push(x + X, y + pz * scale, z + Z, nx * ca - ny * sa, nx * sa + ny * ca, tk, ty, rgb, fl, s * scale, ph + k * 0.3, sw, id);
  };
  const pos = (Q, L, i, s) => {
    let by = Q.y[i];
    if (s > 0) by += Math.sin(ph - (L.maxx - Q.x[i]) * 0.55) * L.wave[i] * 0.66 * s;
    return [Q.x[i], by, L.dist[i] * (1 - s) * 0.3 + (L.thick[i] - 0.45) * 0.2 + Math.sin(time * 0.9) * 0.15];
  };
  if (f <= 0 || A === B) {
    for (let i = 0; i < A.n; i++) {
      const p = pos(A, LA, i, swimA);
      const ty = A.t[i];
      put(p[0], p[1], p[2], A.nx[i], A.ny[i], LA.thick[i], ty, ty === 1 || ty === 3 ? skinColor(ha, g0, A, i) : ha, 1, i, flash);
    }
    return;
  }
  const P = pairOf(A, B);
  for (let j = 0; j < B.n; j++) {
    const q = pos(B, LB, j, swimB), i = P.from[j], ty = B.t[j];
    const hue = [ha[0] + (hb[0] - ha[0]) * e, ha[1] + (hb[1] - ha[1]) * e, ha[2] + (hb[2] - ha[2]) * e];
    if (i >= 0) {
      const p = pos(A, LA, i, swimA);
      const t2 = e < 0.5 ? A.t[i] : ty;
      const chg = A.t[i] !== ty ? Math.max(0, 1 - Math.abs(e - 0.5) * 4) * 0.9 : 0;
      put(p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e, p[2] + (q[2] - p[2]) * e, A.nx[i] + (B.nx[j] - A.nx[i]) * e, A.ny[i] + (B.ny[j] - A.ny[i]) * e, LA.thick[i] + (LB.thick[j] - LA.thick[i]) * e, t2, t2 === 1 || t2 === 3 ? skinColor(hue, g1, B, j) : hue, 1, j, chg);
    } else {
      // 新しい粒は、まわりから飛んできて加わる
      const a = hs(j, 1) * 6.283, d = 5 + hs(j, 2) * 7, r = 1 - e;
      put(q[0] + Math.cos(a) * d * r, q[1] + Math.sin(a) * d * r, q[2] + (hs(j, 3) - 0.2) * 5 * r, B.nx[j], B.ny[j], LB.thick[j], ty, ty === 1 || ty === 3 ? skinColor(hue, g1, B, j) : hue, 0.35 + 0.65 * e, j, (1 - e) * 0.6);
    }
  }
  for (let i = 0; i < A.n; i++) {
    if (P.used[i]) continue;
    // なくなる粒は、散っていく
    const p = pos(A, LA, i, swimA), a = hs(i, 4) * 6.283, d = 6 + hs(i, 5) * 7;
    if (e > 0.97) continue;
    put(p[0] + Math.cos(a) * d * e, p[1] + Math.sin(a) * d * e, p[2] + (hs(i, 6) - 0.3) * 6 * e, A.nx[i], A.ny[i], LA.thick[i], A.t[i], ha, 1 - e, i, 0);
  }
}
