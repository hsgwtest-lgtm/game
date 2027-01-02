// renderer.js — 描画の全体。小さな解像度で描いて、ドットのまま大きく表示する
import * as THREE from '../../lib/three.module.min.js';
import { CellCloud, MICRO, lookOf, skinColor } from './cloud.js';
import { Seabed } from './seabed.js';
import { View } from './camera.js';
import { MOTE_VS, MOTE_FS, GLOW_VS, GLOW_FS, SIGHT_VS, SIGHT_FS, SHAFT_VS, SHAFT_FS, POST_VS, POST_FS } from './shaders.js';
import { buildLUT } from './palette.js';
import { R } from '../sim/sea.js';
import { S } from '../sim/genome.js';
import { bedPow } from '../sim/world.js';

const G3 = THREE.GLSL3;
const MAXM = 9000;
const MAXG = 1400;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(1);
    r.autoClear = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    this.view = new View();
    this.pixel = 4; // 1ドット = 画面の何ピクセルか
    this.time = 0;
    this.flash = 0;
    this.dim = 1;

    this.shadowRT = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    this.cloud = new CellCloud();
    this.bed = new Seabed(this.shadowRT.texture);
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.scene.add(this.bed.group, this.cloud.mesh);
    this.shadowScene = new THREE.Scene();
    this.cloud.smat.uniforms.uS.value = 512 / (2 * (R + 4));
    this.shadowScene.add(this.cloud.smesh);
    this.initMotes();
    this.initGlow();
    this.initPost();
    this.flyOf = new WeakMap();
    this.fx = [];
    this.sel = null;
    this.marks = [];
    this.ids = 2;
  }

  initMotes() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    this.mp = new Float32Array(MAXM * 3);
    this.me = new Float32Array(MAXM * 2);
    this.aMp = new THREE.InstancedBufferAttribute(this.mp, 3).setUsage(THREE.DynamicDrawUsage);
    this.aMe = new THREE.InstancedBufferAttribute(this.me, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aMp);
    g.setAttribute('iE', this.aMe);
    g.instanceCount = 0;
    this.mgeo = g;
    this.mmat = new THREE.ShaderMaterial({ glslVersion: G3, vertexShader: MOTE_VS, fragmentShader: MOTE_FS, uniforms: { uPx: { value: 1 }, uTime: { value: 0 }, uBoost: { value: 1 } } });
    this.motes = new THREE.Points(g, this.mmat);
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);
  }

  initGlow() {
    this.glowScene = new THREE.Scene();
    const add = { glslVersion: G3, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false };
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    this.gp = new Float32Array(MAXG * 3);
    this.ga = new Float32Array(MAXG * 4);
    this.gc = new Float32Array(MAXG * 3);
    this.aGp = new THREE.InstancedBufferAttribute(this.gp, 3).setUsage(THREE.DynamicDrawUsage);
    this.aGa = new THREE.InstancedBufferAttribute(this.ga, 4).setUsage(THREE.DynamicDrawUsage);
    this.aGc = new THREE.InstancedBufferAttribute(this.gc, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aGp);
    g.setAttribute('iA', this.aGa);
    g.setAttribute('iC', this.aGc);
    g.instanceCount = 0;
    this.ggeo = g;
    this.ng = 0;
    this.gmat = new THREE.ShaderMaterial({ ...add, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { uPx: { value: 1 }, uAux: { value: null } } });
    const pts = new THREE.Points(g, this.gmat);
    pts.frustumCulled = false;
    this.glowScene.add(pts);
    // 目の範囲（説明の画面では、2体を見くらべるので2つ）
    this.sights = [0, 1].map(() => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({ ...add, vertexShader: SIGHT_VS, fragmentShader: SIGHT_FS, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3() }, uRad: { value: 10 }, uTh: { value: 0 }, uBody: { value: 1 }, uEye: { value: new Float32Array(6) }, uVal: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } } })
      );
      m.frustumCulled = false;
      m.visible = false;
      this.glowScene.add(m);
      return m;
    });
    // 光のすじ
    const sg = new THREE.InstancedBufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    sg.setIndex([0, 1, 2, 0, 2, 3]);
    this.shP = new THREE.InstancedBufferAttribute(new Float32Array(16 * 3), 3);
    this.shW = new THREE.InstancedBufferAttribute(new Float32Array(16 * 2), 2);
    sg.setAttribute('iPos', this.shP);
    sg.setAttribute('iW', this.shW);
    sg.instanceCount = 0;
    this.sgeo = sg;
    this.shmat = new THREE.ShaderMaterial({ ...add, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, side: THREE.DoubleSide, uniforms: { uRight: { value: this.view.right }, uTime: { value: 0 }, uSun: { value: 1 }, uAux: { value: null } } });
    this.shafts = new THREE.Mesh(sg, this.shmat);
    this.shafts.frustumCulled = false;
    this.glowScene.add(this.shafts);
  }

  initPost() {
    const lut = new THREE.DataTexture(buildLUT(), 1024, 32, THREE.RGBAFormat);
    lut.minFilter = lut.magFilter = THREE.NearestFilter;
    lut.needsUpdate = true;
    this.pmat = new THREE.ShaderMaterial({
      glslVersion: G3,
      vertexShader: POST_VS,
      fragmentShader: POST_FS,
      depthTest: false,
      depthWrite: false,
      uniforms: { tC: { value: null }, tA: { value: null }, tG: { value: null }, tL: { value: lut }, uTime: { value: 0 }, uDim: { value: 1 }, uFlash: { value: 0 }, uBg: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uFog: { value: new THREE.Vector3(0.05, 0.12, 0.22) } },
    });
    this.postScene = new THREE.Scene();
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pmat);
    q.frustumCulled = false;
    this.postScene.add(q);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  resize(cssW, cssH, dpr = Math.min(3, window.devicePixelRatio || 1)) {
    const P = Math.max(1, Math.round((this.pixel * dpr) / 3));
    const w = Math.ceil((cssW * dpr) / P), h = Math.ceil((cssH * dpr) / P);
    this.cssPx = P / dpr;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.r.setSize(w, h, false);
    this.canvas.style.width = (w * P) / dpr + 'px';
    this.canvas.style.height = (h * P) / dpr + 'px';
    for (const k of ['rt', 'grt']) this[k]?.dispose();
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.rt = new THREE.WebGLRenderTarget(w, h, { count: 2, ...near, depthBuffer: true });
    this.grt = new THREE.WebGLRenderTarget(w, h, { ...near, depthBuffer: false });
    const u = this.pmat.uniforms;
    u.tC.value = this.rt.textures[0];
    u.tA.value = this.rt.textures[1];
    u.tG.value = this.grt.texture;
    u.uRes.value.set(w, h);
    this.gmat.uniforms.uAux.value = this.rt.textures[1];
    this.shmat.uniforms.uAux.value = this.rt.textures[1];
    this.view.size(w, h);
  }

  setSea(sea) {
    this.bed.setSea(sea);
    this.setShafts(sea);
  }
  // 説明用の小さな水そうに切りかえる（もとの海の海底は、そのまま取っておく）
  openTank(sea) {
    if (!this.tank) this.tank = new Seabed(this.shadowRT.texture);
    this.tank.setSea(sea);
    if (this.bed !== this.tank) {
      this.main = this.bed;
      this.scene.remove(this.bed.group);
      this.scene.add(this.tank.group);
      this.bed = this.tank;
    }
    this.setShafts(sea);
    this.fx.length = this.marks.length = 0;
    for (const m of this.sights) m.visible = false;
  }
  closeTank() {
    if (this.bed !== this.tank) return;
    this.scene.remove(this.bed.group);
    this.bed = this.main;
    this.scene.add(this.bed.group);
    if (this.bed.sea) this.setShafts(this.bed.sea);
    this.fx.length = this.marks.length = 0;
    this.dim = 1;
    for (const m of this.sights) m.visible = false;
  }
  // 光のすじを、明るい所に立てる
  setShafts(sea) {
    let n = 0;
    const P = this.shP.array, W = this.shW.array;
    if (sea.shafts) {
      for (const [x, z, wd] of sea.shafts) {
        P[n * 3] = x;
        P[n * 3 + 1] = sea.height(x, z) * 13;
        P[n * 3 + 2] = z;
        W[n * 2] = wd;
        W[n * 2 + 1] = 0.5;
        n++;
      }
      this.sgeo.instanceCount = n;
      this.shP.needsUpdate = this.shW.needsUpdate = true;
      return;
    }
    let s = 77;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) / 16777216;
    for (let t = 0; t < 400 && n < 11; t++) {
      const a = rnd() * 6.283, d = R * Math.sqrt(rnd()) * 0.9, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (sea.l0 && sea.sample(sea.l0, x, z) < 0.72) continue;
      P[n * 3] = x;
      P[n * 3 + 1] = sea.height(x, z) * 13;
      P[n * 3 + 2] = z;
      W[n * 2] = 4 + rnd() * 9;
      W[n * 2 + 1] = rnd();
      n++;
    }
    this.sgeo.instanceCount = n;
    this.shP.needsUpdate = this.shW.needsUpdate = true;
  }

  // 光の印をひとつ置く
  glow(shape, x, y, z, t, size, pow, r, g, b) {
    const n = this.ng;
    if (n >= MAXG) return;
    this.gp[n * 3] = x;
    this.gp[n * 3 + 1] = y;
    this.gp[n * 3 + 2] = z;
    this.ga[n * 4] = shape;
    this.ga[n * 4 + 1] = t;
    this.ga[n * 4 + 2] = size;
    this.ga[n * 4 + 3] = pow;
    this.gc[n * 3] = r;
    this.gc[n * 3 + 1] = g;
    this.gc[n * 3 + 2] = b;
    this.ng = n + 1;
  }
  // 時間で消える効果
  effect(shape, x, z, size, dur, r, g, b, y = null) {
    if (this.fx.length > 220) this.fx.shift();
    this.fx.push({ shape, x, z, y: y ?? this.bed.floorY(x, z) + 2, size, t: 0, dur, r, g, b });
  }

  // ---- 生き物を粒にする ----
  fillWorld(w, alpha, dt) {
    const C = this.cloud, v = this.view, t = this.time, bed = this.bed;
    C.begin();
    const wide = v.dist > 190;
    const reach = v.dist * 0.62 + 16;
    const L = w.list;
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      const x = c.px + (c.x - c.px) * alpha, z = c.pz + (c.z - c.pz) * alpha;
      // ふわりと泳ぎだす／海底にすわる
      const want = c.push > 0 ? 1 : 0;
      let f = this.flyOf.get(c);
      if (f === undefined) {
        f = { fly: want, y: 0, ph: c.id * 1.7, id: 2 + (this.ids = (this.ids + 1) % 250) };
        this.flyOf.set(c, f);
      }
      f.fly += (want - f.fly) * Math.min(1, dt * 2);
      f.ph += dt * (1.5 + c.thr * 5.5 * want);
      const fy = bed.floorY(x, z);
      const hover = 2.3 + Math.min(2, c.B.n * 0.05) + Math.sin(t * 0.9 + c.id) * 0.3;
      const y = fy + 0.9 + (hover - 0.5) * f.fly;
      f.y = y;
      f.x = x;
      f.z = z;
      if (!wide) {
        const dx = x - v.x, dz = z - v.z;
        if (dx * dx + dz * dz > (reach + c.rad) ** 2) continue;
      }
      let th = c.pth + (c.th - c.pth) * alpha;
      const ca = Math.cos(th), sa = Math.sin(th);
      const B = c.B, K = lookOf(B), base = C.hue(c.g.s[S.HUE]);
      const hurt = Math.max(0, 1 - (w.t - c.hurtT) * 5) * 0.8;
      const bite = w.t - c.biteT < 0.14;
      const fl0 = (c.sick > 0 ? 3 : bite ? 2 : 0) + Math.min(0.95, hurt);
      const amp = 0.32 * f.fly * Math.min(1.5, c.thr);
      const id = f.id / 255;
      const up = (1 - f.fly) * 0.3;
      for (let k = 0; k < B.n; k++) {
        if (c.hp[k] <= 0) continue;
        const bx = B.x[k], ty = B.t[k];
        let by = B.y[k];
        const wv = K.wave[k];
        if (amp > 0.02) by += Math.sin(f.ph - (K.maxx - bx) * 0.55) * wv * amp * 2.2;
        let X = x + bx * ca - by * sa, Z = z + bx * sa + by * ca;
        // すわっている体は、花のように外側ほど高くひらく
        let Y = y + K.dist[k] * up + (K.thick[k] - 0.45) * 0.2;
        let s = 1;
        const age = w.t - c.at[k];
        if (age < 0.55) {
          // くっついたばかりの粒が、飛んで集まってくる
          const q = age / 0.55, e = 1 - (1 - q) * (1 - q);
          X = c.ax[k] + (X - c.ax[k]) * e;
          Z = c.az[k] + (Z - c.az[k]) * e;
          Y += Math.sin(q * 3.14) * 1.4;
          s = 0.45 + 0.55 * q;
        }
        const nx = B.nx[k], ny = B.ny[k];
        const rgb = ty === 1 || ty === 3 ? skinColor(base, c.g, B, k) : base;
        let fl = ty === 1 || fl0 >= 1 || hurt > 0 ? fl0 : 0;
        if (w.hi) fl = Math.min(0.95, fl % 1 + w.hi(c, k)) + Math.floor(fl); // 説明で注目させる粒
        C.push(X, Y, Z, nx * ca - ny * sa, nx * sa + ny * ca, K.thick[k], ty, rgb, fl, s, f.ph + k * 0.3, f.fly, id);
      }
    }
    w.extra?.(C, t); // 説明用の水そうに浮かべる、計算しない体
    C.end(v.dist > 300 ? 3 : v.dist > 170 ? 5 : v.dist > 95 ? 10 : v.dist > 48 ? 18 : MICRO);
  }

  fillMotes(w, alpha) {
    const P = this.mp, E = this.me, bed = this.bed, v = this.view;
    const a = (alpha - 1) * 0.05;
    let n = 0;
    const N = Math.min(w.nf, MAXM);
    const wide = v.dist > 190, rr = (v.dist * 0.62 + 10) ** 2;
    for (let i = 0; i < N; i++) {
      const x = w.fx[i] + w.fvx[i] * a, z = w.fz[i] + w.fvz[i] * a;
      if (!wide) {
        const dx = x - v.x, dz = z - v.z;
        if (dx * dx + dz * dz > rr) continue;
      }
      const o = n * 3;
      P[o] = x;
      P[o + 1] = bed.floorY(x, z) + w.fy[i];
      P[o + 2] = z;
      E[n * 2] = w.fe[i];
      E[n * 2 + 1] = w.fk[i];
      n++;
    }
    for (const q of [this.aMp, this.aMe]) {
      q.clearUpdateRanges();
      q.addUpdateRange(0, n * q.itemSize);
      q.needsUpdate = true;
    }
    this.mgeo.instanceCount = n;
  }

  fillGlow(w, dt) {
    this.ng = 0;
    const v = this.view;
    // 活力の高い粒のきらめき（寄ったときだけ）
    if (w && v.dist < 130) {
      const rr = (v.dist * 0.5) ** 2;
      let m = 0;
      for (let i = 0; i < w.nf && m < 500; i++) {
        if (w.fe[i] < 0.42) continue;
        const dx = w.fx[i] - v.x, dz = w.fz[i] - v.z;
        if (dx * dx + dz * dz > rr) continue;
        m++;
        const k = w.fk[i] ? 0 : 1;
        this.glow(0, w.fx[i], this.bed.floorY(w.fx[i], w.fz[i]) + w.fy[i], w.fz[i], 0, 1.5, 0.26 * w.fe[i], k ? 0.5 : 1, k ? 1 : 0.4, k ? 0.35 : 0.3);
      }
    }
    if (w) {
      for (const q of w.sea.vents) {
        const y = this.bed.floorY(q.x, q.z);
        const b = 0.8 + 0.2 * Math.sin(this.time * 7 + q.x);
        this.glow(0, q.x, y + 3.6, q.z, 0, 9, 0.55 * b, 1, 0.42, 0.14);
        this.glow(0, q.x, y + 4, q.z, 0, 3, 0.8 * b, 1, 0.75, 0.3);
      }
    }
    // 苗床: まわりから、みどりの光がのぼる
    const ub = this.bed.mat.uniforms.uBed.value;
    for (let i = 0; i < 3; i++) {
      const q = w && w.beds[w.beds.length - 1 - i];
      if (!q) {
        ub[i].w = 0;
        continue;
      }
      const s = Math.min(bedPow(q, w.t), Math.max(0, (w.t - q.t0) / 1.5));
      ub[i].set(q.x, q.z, q.r, s);
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * 6.283 + this.time * 0.05, x = q.x + Math.cos(a) * q.r, z = q.z + Math.sin(a) * q.r;
        const u = (this.time * 0.35 + k * 0.377) % 1;
        this.glow(0, x, this.bed.floorY(x, z) + 0.6 + u * 5, z, 0, 1.7, 0.75 * s * (1 - u), 0.5, 1, 0.35);
      }
    }
    if (w) for (const m of this.marks) this.glow(m.shape ?? 4, m.x, m.y, m.z, this.time * 1.2, m.size, m.pow ?? 1, ...m.rgb);
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      if (f.t > f.dur) {
        this.fx.splice(i, 1);
        continue;
      }
      this.glow(f.shape, f.x, f.y, f.z, f.t / f.dur, f.size, 1, f.r, f.g, f.b);
    }
    for (const q of [this.aGp, this.aGa, this.aGc]) {
      q.clearUpdateRanges();
      q.addUpdateRange(0, this.ng * q.itemSize);
      q.needsUpdate = true;
    }
    this.ggeo.instanceCount = this.ng;
  }

  // 目の範囲を見せる
  showSight(c, f, i = 0) {
    const m = this.sights[i], u = m.material.uniforms;
    if (!c || !f) {
      m.visible = false;
      return;
    }
    m.visible = true;
    u.uC.value.set(f.x, this.bed.floorY(f.x, f.z) + 1, f.z);
    u.uBody.value = c.rad * 0.7;
    u.uRad.value = c.maxR + c.rad + 1;
    u.uTh.value = c.pth;
    for (let d = 0; d < 6; d++) u.uEye.value[d] = c.eyeR[d];
    const xe = c.xe, xo = c.xo;
    // 左右に分けた入力を、6つの向きにもどす
    for (let d = 0; d < 6; d++) {
      const g = (k) => {
        const e = k * 4, o = k * 2;
        if (d === 0) return xe[e];
        if (d === 3) return xe[e + 3];
        const s = d === 1 || d === 2 ? 1 : -1;
        return d === 1 || d === 5 ? (xe[e + 1] + s * xo[o]) * 0.5 : (xe[e + 2] + s * xo[o + 1]) * 0.5;
      };
      u.uVal.value[d].set(g(1) * 0.5 + g(2), g(0) * 0.9 + g(3) * 0.5, g(1) * 0.5 + g(3));
    }
  }

  // ---- 1枚描く ----
  render(w, alpha, dt) {
    this.time += dt;
    const v = this.view, r = this.r;
    v.update(dt);
    const px = v.pxScale(this.h);
    if (w) {
      this.bed.sync();
      this.fillWorld(w, alpha, dt);
      this.fillMotes(w, alpha);
    } else this.mgeo.instanceCount = 0;
    this.fillGlow(w, dt);
    const cu = this.cloud.uni;
    cu.uPx.value = px;
    cu.uTime.value = this.time;
    this.mmat.uniforms.uPx.value = px;
    this.mmat.uniforms.uTime.value = this.time;
    this.mmat.uniforms.uBoost.value = v.dist > 260 ? 1.5 : 1.15;
    this.gmat.uniforms.uPx.value = px;
    const fu = this.bed.mat.uniforms;
    fu.uTime.value = this.time;
    fu.uSun.value = w ? w.sea.sun : 1;
    this.shmat.uniforms.uTime.value = this.time;
    this.shmat.uniforms.uSun.value = w ? w.sea.sun : 1;
    this.bed.group.visible = !!w;
    this.shafts.visible = !!w;
    if (!w) for (const m of this.sights) m.visible = false;

    r.setClearColor(0x000000, 0);
    if (w) {
      r.setRenderTarget(this.shadowRT);
      r.clear(true, false, false);
      r.render(this.shadowScene, this.postCam);
    }
    r.setRenderTarget(this.rt);
    r.clear(true, true, false);
    r.render(this.scene, v.cam);
    r.setRenderTarget(this.grt);
    r.clear(true, false, false);
    r.render(this.glowScene, v.cam);
    r.setRenderTarget(null);
    const pu = this.pmat.uniforms;
    pu.uTime.value = this.time;
    this.flash *= Math.exp(-dt * 2.2);
    pu.uFlash.value = this.flash;
    pu.uDim.value = this.dim;
    r.render(this.postScene, this.postCam);
  }
}
