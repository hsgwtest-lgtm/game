// camera.js — 海をのぞくカメラ（動かす・回す・寄る・追いかける）
import * as THREE from '../../lib/three.module.min.js';

const FOV = 28;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class View {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(FOV, 0.46, 2, 1400);
    this.x = 0;
    this.y = -4;
    this.z = 0;
    this.dist = 230;
    this.yaw = 0.5;
    this.pitch = 0.92;
    // 目標（なめらかに近づく）
    this.tx = 0;
    this.ty = -4;
    this.tz = 0;
    this.td = 230;
    this.tyaw = 0.5;
    this.tpitch = 0.92;
    this.follow = null;
    this.ease = 7;
    this.offY = 0; // 画面の中心を上にずらす量（下のパネルをよける）
    this.toff = 0;
    this.offX = 0; // 左にずらす量（説明の画面だけで使う）
    this.shake = 0; // 画面のゆれ（隕石）
    this.right = new THREE.Vector3();
    this.w = 1;
    this.h = 1;
  }
  size(w, h) {
    this.w = w;
    this.h = h;
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  get maxDist() {
    // 海ぜんたいが入る距離
    const hf = Math.atan(Math.tan((FOV * Math.PI) / 360) * Math.min(1.1, this.w / this.h));
    return 86 / Math.tan(hf);
  }
  jump() {
    this.x = this.tx;
    this.y = this.ty;
    this.z = this.tz;
    this.dist = this.td;
    this.yaw = this.tyaw;
    this.pitch = this.tpitch;
    this.offY = this.toff;
  }
  update(dt) {
    const k = 1 - Math.exp(-dt * this.ease);
    const q = Math.hypot(this.tx, this.tz);
    if (q > 74) {
      this.tx *= 74 / q;
      this.tz *= 74 / q;
    }
    this.td = clamp(this.td, 11, this.maxDist);
    this.tpitch = clamp(this.tpitch, 0.3, 1.5);
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
    this.z += (this.tz - this.z) * k;
    this.dist *= Math.pow(this.td / this.dist, k);
    this.yaw += (this.tyaw - this.yaw) * k;
    this.pitch += (this.tpitch - this.pitch) * k;
    this.offY += (this.toff - this.offY) * (1 - Math.exp(-dt * 6));
    const c = this.cam, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    c.position.set(this.x + Math.sin(this.yaw) * cp * this.dist, this.y + sp * this.dist, this.z + Math.cos(this.yaw) * cp * this.dist);
    c.lookAt(this.x, this.y, this.z);
    // 注目点を画面の上寄りに
    let sx = 0, sy = 0;
    if (this.shake > 0.02) {
      // ドット単位でゆらす
      this.shake *= Math.exp(-dt * 2.6);
      this.st = (this.st || 0) + dt * 34;
      sx = Math.round(Math.sin(this.st * 1.3) * this.shake * 5);
      sy = Math.round(Math.sin(this.st * 1.9 + 1) * this.shake * 6);
    }
    if (sx || sy || Math.abs(this.offY) > 0.001 || this.offX) c.setViewOffset(this.w, this.h, this.offX * this.w + sx, this.offY * this.h + sy, this.w, this.h);
    else c.clearViewOffset();
    c.updateMatrixWorld();
    c.near = Math.max(1, this.dist - 190);
    c.far = this.dist + 260;
    c.updateProjectionMatrix();
    this.right.setFromMatrixColumn(c.matrixWorld, 0);
  }
  // 高さ1の位置で、世界の1が画面の何ドットか（距離で割る前）
  pxScale(h) {
    return h / (2 * Math.tan((FOV * Math.PI) / 360));
  }
  // 画面の点（0..1）→ 海底の位置
  ground(u, v, floorY) {
    const p = new THREE.Vector3(u * 2 - 1, 1 - v * 2, 0.5).unproject(this.cam);
    const o = this.cam.position, d = p.sub(o).normalize();
    let y = this.y;
    let x = 0, z = 0;
    for (let i = 0; i < 4; i++) {
      const t = (y - o.y) / d.y;
      if (t <= 0) return null;
      x = o.x + d.x * t;
      z = o.z + d.z * t;
      if (!floorY) break;
      y = floorY(x, z) + 1;
    }
    return { x, z };
  }
  project(x, y, z, out = new THREE.Vector3()) {
    out.set(x, y, z).project(this.cam);
    return { u: out.x * 0.5 + 0.5, v: 0.5 - out.y * 0.5, d: out.z };
  }
  pan(du, dv) {
    // 指の動きの分だけ海をずらす
    const s = (this.dist * 2 * Math.tan((FOV * Math.PI) / 360)) / 1;
    const ax = du * s * (this.w / this.h), ay = (dv * s) / Math.max(0.35, Math.sin(this.pitch));
    const c = Math.cos(this.yaw), n = Math.sin(this.yaw);
    this.tx -= ax * c + ay * n;
    this.tz -= -ax * n + ay * c;
  }
}
