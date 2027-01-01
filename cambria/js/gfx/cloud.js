// cloud.js — 生き物の体を「粒の集まり」として描く
import * as THREE from '../../lib/three.module.min.js';
import { CELL_VS, CELL_FS, SHADOW_VS, SHADOW_FS } from './shaders.js';
import { TYPE_RGB, hueRamp } from './palette.js';
import { S, FIN, FANG } from '../sim/genome.js';

export const MICRO = 30; // 1つの粒を、さらに小さな粒いくつで描くか
const MAX = 9000;

const flat = (k) => TYPE_RGB.map((a) => new THREE.Vector3(...(a ? a[k] : [1, 1, 1])));

export class CellCloud {
  constructor(max = MAX) {
    this.max = max;
    const g = new THREE.InstancedBufferGeometry();
    const mi = new Float32Array(MICRO), mr = new Float32Array(MICRO * 4);
    let s = 12345;
    const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
    for (let i = 0; i < MICRO; i++) {
      mi[i] = i;
      for (let k = 0; k < 4; k++) mr[i * 4 + k] = rnd();
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MICRO * 3), 3));
    g.setAttribute('mi', new THREE.BufferAttribute(mi, 1));
    g.setAttribute('mr', new THREE.BufferAttribute(mr, 4));
    const dyn = (arr, n, norm) => {
      const a = new THREE.InstancedBufferAttribute(arr, n, norm);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.pos = new Float32Array(max * 3);
    this.dir = new Float32Array(max * 4);
    this.col = new Float32Array(max * 4);
    this.st = new Float32Array(max * 4);
    this.aPos = dyn(this.pos, 3);
    this.aDir = dyn(this.dir, 4);
    this.aCol = dyn(this.col, 4);
    this.aSt = dyn(this.st, 4);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iDir', this.aDir);
    g.setAttribute('iCol', this.aCol);
    g.setAttribute('iSt', this.aSt);
    g.instanceCount = 0;
    this.geo = g;
    this.uni = {
      uPx: { value: 1 },
      uTime: { value: 0 },
      uCount: { value: MICRO },
      uCamPos: { value: new THREE.Vector3() },
      uL: { value: new THREE.Vector3(-0.45, 0.72, 0.52).normalize() },
      uTA: { value: flat(0) },
      uTB: { value: flat(1) },
      uTC: { value: flat(2) },
    };
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: CELL_VS, fragmentShader: CELL_FS, uniforms: this.uni });
    this.mesh = new THREE.Points(g, this.mat);
    this.mesh.frustumCulled = false;
    // 影用（真上から見た形だけ。粒1つにつき点1つ）
    const sg = new THREE.InstancedBufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    sg.setAttribute('iPos', this.aPos);
    sg.setAttribute('iSt', this.aSt);
    sg.instanceCount = 0;
    this.sgeo = sg;
    this.smat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SHADOW_VS, fragmentShader: SHADOW_FS, uniforms: { uR: { value: 76 }, uS: { value: 1 } }, depthTest: false, depthWrite: false });
    this.smesh = new THREE.Points(sg, this.smat);
    this.smesh.frustumCulled = false;
    this.n = 0;
    this.hues = new Map();
  }
  begin() {
    this.n = 0;
  }
  // x,y,z: 中心 / ox,oz: 外向き / th: 厚み / ty: 種類 / rgb / fl: 光り / s: 大きさ / ph: 拍子 / mv: 泳ぎ / id
  push(x, y, z, ox, oz, th, ty, rgb, fl, s, ph, mv, id) {
    const n = this.n;
    if (n >= this.max) return;
    const p = this.pos, d = this.dir, c = this.col, q = this.st;
    let o = n * 3;
    p[o] = x;
    p[o + 1] = y;
    p[o + 2] = z;
    o = n * 4;
    d[o] = ox;
    d[o + 1] = oz;
    d[o + 2] = th;
    d[o + 3] = ty;
    c[o] = rgb[0];
    c[o + 1] = rgb[1];
    c[o + 2] = rgb[2];
    c[o + 3] = fl;
    q[o] = s;
    q[o + 1] = ph;
    q[o + 2] = mv;
    q[o + 3] = id;
    this.n = n + 1;
  }
  end(micro = MICRO) {
    for (const a of [this.aPos, this.aDir, this.aCol, this.aSt]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    this.geo.instanceCount = this.n;
    this.sgeo.instanceCount = this.n;
    this.geo.setDrawRange(0, micro);
    this.uni.uCount.value = micro;
  }
  hue(h) {
    const k = Math.round(h * 256) & 255;
    let c = this.hues.get(k);
    if (!c) {
      c = hueRamp(k / 256)[1];
      this.hues.set(k, c);
    }
    return c;
  }
}

// 体のもようと厚み（同じ体なら使い回す）
const looks = new WeakMap();
export function lookOf(B) {
  let L = looks.get(B);
  if (!L) {
    const n = B.n;
    L = { thick: new Float32Array(n), wave: new Float32Array(n), dist: new Float32Array(n), minx: 0, maxx: 0 };
    for (let i = 0; i < n; i++) {
      L.minx = Math.min(L.minx, B.x[i]);
      L.maxx = Math.max(L.maxx, B.x[i]);
    }
    const len = Math.max(1, L.maxx - L.minx);
    for (let i = 0; i < n; i++) {
      L.thick[i] = 0.45 + B.depth[i] * 0.62;
      const t = (L.maxx - B.x[i]) / len; // 頭 0 → しっぽ 1
      L.wave[i] = t * t * Math.min(1, len / 6);
      L.dist[i] = Math.hypot(B.x[i], B.y[i]);
    }
    looks.set(B, L);
  }
  return L;
}

// もよう: 種の色に、しま・ぶち・背の濃淡をつける
const tmp = [0, 0, 0];
export function skinColor(base, g, B, i) {
  const p = g.s[S.PAT];
  let k = 1;
  const x = B.x[i], y = Math.abs(B.y[i]);
  if (p < 0.25) k = 1;
  else if (p < 0.5) k = Math.sin(x * 2.1 + p * 20) > 0.25 ? 0.68 : 1.06;
  else if (p < 0.75) k = Math.sin(y * 3.2 + p * 20) > 0.2 ? 0.7 : 1.05;
  else k = Math.sin(x * 12.9 + y * 7.7 + p * 40) > 0.45 ? 1.3 : 0.94;
  tmp[0] = Math.min(1, base[0] * k);
  tmp[1] = Math.min(1, base[1] * k);
  tmp[2] = Math.min(1, base[2] * k);
  return tmp;
}
export { FIN, FANG, THREE };
