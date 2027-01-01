// brain.js — 生き物の脳。小さなニューラルネット（左右対称）と、一生のあいだの学習
//   入力（目・におい・光・体の調子）→ 中間の神経8つ → 旋回と推力
//   学習は「欲」で決まる心地よさを手がかりにした強化学習（REINFORCE＋適格度トレース）
import { NE, NO, NH, W_E, W_O, W_R, W_V, W_U, W_DT, W_DS, NW, WMAX, ND } from './genome.js';

// 入力の並び
export const IE = { CH: 0, SMELL: 16, SMELL_F: 17, ENERGY: 18, PAIN: 19, GROWN: 20, LIGHT: 21, LIGHT_F: 22, BUMP: 23, CLOCK: 24, BIAS: 25 };
export const IO = { CH: 0, SMELL: 8, LIGHT: 9, BUMP: 10 };
export const CH_JA = ['えさ', 'よその生き物', '牙や棘をもつ相手', '仲間'];
const SIDE4 = ['前', '前よこ', '後よこ', '後'];
export const E_JA = [];
for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) E_JA.push(`${CH_JA[k]}（${SIDE4[j]}）`);
E_JA.push('におい', 'においの前後差', '活力', '痛み', '育ちぐあい', '明るさ', '明るさの前後差', 'ぶつかり', '体内時計', 'いつも');
export const O_JA = [];
for (let k = 0; k < 4; k++) O_JA.push(`${CH_JA[k]}の左右差（前）`, `${CH_JA[k]}の左右差（後）`);
O_JA.push('においの左右差', '明るさの左右差', 'ぶつかりの左右差');

export const out = new Float32Array(2); // [旋回, 推力] の生の値

// 考える。h は「そのまま」、m は「左右を鏡にうつした」中間の神経
export function think(w, xe, xo, h, m) {
  let zt = 0, zs = 0;
  for (let k = 0; k < NH; k++) {
    let a = 0, b = 0;
    let p = W_E + k * NE;
    for (let i = 0; i < NE; i++) a += w[p + i] * xe[i];
    p = W_O + k * NO;
    for (let i = 0; i < NO; i++) b += w[p + i] * xo[i];
    const r = w[W_R + k];
    const hk = Math.tanh(a + b + r * h[k]);
    const mk = Math.tanh(a - b + r * m[k]);
    h[k] = hk;
    m[k] = mk;
    zt += w[W_V + k] * (hk - mk);
    zs += w[W_U + k] * (hk + mk);
  }
  for (let i = 0; i < NO; i++) zt += w[W_DT + i] * xo[i];
  for (let i = 0; i < NE; i++) zs += w[W_DS + i] * xe[i];
  out[0] = zt;
  out[1] = zs;
}

// 学習: いまの行動がどの重みのおかげかを e（適格度）にためる
export function trace(w, xe, xo, h, m, nt, ns, e, lambda) {
  for (let i = 0; i < NW; i++) {
    const v = e[i];
    if (v !== 0) e[i] = v < 1e-5 && v > -1e-5 ? 0 : v * lambda;
  }
  for (let i = 0; i < NO; i++) e[W_DT + i] += nt * xo[i];
  for (let i = 0; i < NE; i++) e[W_DS + i] += ns * xe[i];
  for (let k = 0; k < NH; k++) {
    const hk = h[k], mk = m[k];
    e[W_V + k] += nt * (hk - mk);
    e[W_U + k] += ns * (hk + mk);
    const v = w[W_V + k], u = w[W_U + k];
    if (v === 0 && u === 0) continue;
    const gh = 1 - hk * hk, gm = 1 - mk * mk;
    const A = (nt * v + ns * u) * gh, B = (-nt * v + ns * u) * gm;
    const a = A + B, b = A - B;
    let p = W_E + k * NE;
    for (let i = 0; i < NE; i++) e[p + i] += a * xe[i];
    p = W_O + k * NO;
    for (let i = 0; i < NO; i++) e[p + i] += b * xo[i];
  }
}

// 心地よさが「いつもよりどれだけ良かったか」で重みを動かす
export function learn(w, e, adv, rate) {
  const k = rate * adv;
  for (let i = 0; i < NW; i++) {
    if (e[i] === 0) continue;
    let d = k * e[i];
    if (d > 0.1) d = 0.1;
    else if (d < -0.1) d = -0.1;
    const v = w[i] + d;
    w[i] = v > WMAX ? WMAX : v < -WMAX ? -WMAX : v;
  }
}

export const newState = () => ({ xe: new Float32Array(NE), xo: new Float32Array(NO), h: new Float32Array(NH), m: new Float32Array(NH) });
export { ND };
