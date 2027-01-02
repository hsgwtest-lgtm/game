// seabed.js — 海底の箱庭（段々の地形・岩・熱水の煙突）
import * as THREE from '../../lib/three.module.min.js';
import { FLOOR_VS, FLOOR_FS } from './shaders.js';
import { R, LG } from '../sim/sea.js';

export const HS = 13; // 高さの倍率
const GS = 1.5; // 段のます目
const STEP = 0.75;
const BOTTOM = -20;

const hash = (x, y) => {
  let h = (Math.imul(x + 4099, 374761393) + Math.imul(y + 911, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

class Builder {
  constructor() {
    this.p = [];
    this.n = [];
    this.t = [];
    this.i = [];
  }
  quad(a, b, c, d, n, t) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    for (let q = 0; q < 4; q++) {
      this.n.push(...n);
      this.t.push(...t);
    }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // 箱（底はなし）
  box(x0, y0, z0, x1, y1, z1, r, rock, h) {
    const T = [0, r, rock, h], W = [1, r, rock, h];
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], T);
    this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], W);
    this.quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0], W);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], W);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], W);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 4));
    g.setIndex(this.i.length > 65000 || this.p.length / 3 > 65000 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}

export class Seabed {
  constructor(shadowTex) {
    this.group = new THREE.Group();
    this.lightTex = new THREE.DataTexture(new Uint8Array(LG * LG * 4), LG, LG, THREE.RGBAFormat);
    this.lightTex.magFilter = THREE.LinearFilter;
    this.lightTex.minFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FLOOR_VS,
      fragmentShader: FLOOR_FS,
      uniforms: { uLight: { value: this.lightTex }, uShadow: { value: shadowTex }, uTime: { value: 0 }, uSun: { value: 1 }, uR: { value: R }, uRim: { value: R }, uMode: { value: 0 }, uBed: { value: [0, 1, 2].map(() => new THREE.Vector4()) } },
      side: THREE.DoubleSide,
    });
    this.sea = null;
  }
  setSea(sea) {
    this.sea = sea;
    this.rim = sea.rim ?? R; // 説明用の水そうは、小さな円い海
    this.gs = sea.rim ? GS / 2 : GS;
    this.mat.uniforms.uRim.value = this.rim;
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      c.geometry.dispose();
    }
    this.floor = new THREE.Mesh(this.buildFloor(sea), this.mat);
    this.group.add(this.floor);
    this.rock = new THREE.Mesh(this.buildRocks(sea), this.mat);
    this.group.add(this.rock);
    this.nRock = sea.rocks.length;
    this.updateLight();
  }
  // なめらかな海底の高さ
  floorY(x, z) {
    return this.sea ? this.sea.height(x, z) * HS : -6;
  }
  cellY(i, j) {
    const x = (i + 0.5) * this.gs, z = (j + 0.5) * this.gs;
    if (x * x + z * z > (this.rim + 1.6) ** 2) return null;
    return Math.round((this.sea.height(x, z) * HS) / STEP) * STEP;
  }
  buildFloor(sea) {
    const b = new Builder(), gs = this.gs, N = Math.ceil((this.rim + 3) / gs), low = sea.base ?? BOTTOM;
    for (let j = -N; j < N; j++)
      for (let i = -N; i < N; i++) {
        const y = this.cellY(i, j);
        if (y === null) continue;
        const x0 = i * gs, x1 = x0 + gs, z0 = j * gs, z1 = z0 + gs, r = hash(i, j);
        b.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [0, 1, 0], [0, r, 0, y]);
        const side = (di, dj, n, a, c) => {
          let q = this.cellY(i + di, j + dj);
          if (q === null) q = low;
          if (q >= y) return;
          b.quad([a[0], q, a[1]], [c[0], q, c[1]], [c[0], y, c[1]], [a[0], y, a[1]], n, [1, r, 0, y]);
        };
        side(1, 0, [1, 0, 0], [x1, z1], [x1, z0]);
        side(-1, 0, [-1, 0, 0], [x0, z0], [x0, z1]);
        side(0, 1, [0, 0, 1], [x0, z1], [x1, z1]);
        side(0, -1, [0, 0, -1], [x1, z0], [x0, z0]);
      }
    return b.geo();
  }
  buildRocks(sea) {
    const b = new Builder();
    for (const k of sea.rocks) {
      const s = 0.75;
      const y = Math.round((sea.height(k.x, k.z) * HS) / STEP) * STEP - 1.5;
      const m = Math.ceil(k.r / s);
      const sx = Math.round(k.x * 31), sz = Math.round(k.z * 31);
      // 箱を積んだ、ごつごつした岩
      for (let j = -m; j <= m; j++)
        for (let i = -m; i <= m; i++) {
          const d = Math.hypot(i, j) * s;
          const e = k.r * (0.86 + 0.24 * hash(i * 3 + sx, j * 5 + sz));
          if (d > e) continue;
          const top = (1 - (d / e) ** 2.2) * k.r * k.h * 1.25 + 1.5 + hash(i + sx, j - sz) * 0.7;
          const h = Math.max(1.8, Math.round(top / s) * s);
          const x = Math.round(k.x / s) * s + i * s, z = Math.round(k.z / s) * s + j * s;
          b.box(x, y, z, x + s, y + h, z + s, hash(i * 7 + sx, j * 11 + sz), 1, y);
        }
    }
    for (const v of sea.vents) {
      const y = Math.round((sea.height(v.x, v.z) * HS) / STEP) * STEP;
      const q = [[0, 0, 3.4], [1, 0, 2.6], [-1, 0, 2.2], [0, 1, 2.9], [0, -1, 1.9], [1, 1, 1.2], [-1, -1, 1.0], [2, 0, 0.8], [-1, 1, 1.5], [0, 2, 0.9]];
      for (const [i, j, h] of q) b.box(v.x + i * 0.9 - 0.45, y - 1, v.z + j * 0.9 - 0.45, v.x + i * 0.9 + 0.45, y + h, v.z + j * 0.9 + 0.45, 0.1 + 0.3 * hash(i + 9, j + 5), 1, y);
    }
    if (!b.p.length) b.box(0, -50, 0, 0.1, -49, 0.1, 0, 1, 0);
    return b.geo();
  }
  // 岩や熱水が変わったら作りなおす
  sync() {
    const s = this.sea;
    if (!s) return;
    if (s.rocks.length !== this.nRock || s.ventDirty) {
      s.ventDirty = false;
      this.nRock = s.rocks.length;
      this.rock.geometry.dispose();
      this.rock.geometry = this.buildRocks(s);
    }
    if (s.lightDirty) {
      s.lightDirty = false;
      this.updateLight();
    }
  }
  updateLight() {
    const d = this.lightTex.image.data, l = this.sea.l;
    for (let i = 0; i < l.length; i++) {
      d[i * 4] = Math.round(l[i] * 255);
      d[i * 4 + 3] = 255;
    }
    this.lightTex.needsUpdate = true;
  }
}
