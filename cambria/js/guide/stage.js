// stage.js — 説明の舞台。水そうの計算を進め、本物と同じ絵で描き、その上に書きこみを重ねる
import { app, DT } from '../app.js';
import { dotPx, clamp } from '../ui/dom.js';
import { Ink, FONTB } from './ink.js';
import { Tank } from '../sim/tank.js';
import { hueRamp } from '../gfx/palette.js';
import { S } from '../sim/genome.js';
import { sfx } from '../core/audio.js';

const FADE = 0.28;

export class Stage {
  constructor() {
    this.ink = new Ink();
    this.scene = null;
    this.act = 0;
    this.pause = false;
    this.rc = { left: 0, top: 0, width: innerWidth, height: innerHeight };
    this.onStep = null; // 説明文が進んだとき
    Object.assign(this, { w: null, cur: null, cast: null, cam: null, pf: null, pops: [], sparks: [], T: 0, acc: 0, al: 1, rate: 1, dt: 0, loop: 0, base: 0, note: -1 });
    this.own = new Set(Object.keys(this).concat('own'));
  }
  // 見せる場所（画面の中の四角）
  fit(rc) {
    this.rc = rc;
    this.ink.size();
    if (this.scene) this.frameCam(true);
  }
  play(scene, act = 0) {
    this.scene = scene;
    this.loop = 0;
    this.begin(act);
  }
  begin(i) {
    // 前の場面で使った覚え書きを消す
    for (const k of Object.keys(this)) if (!this.own.has(k)) delete this[k];
    const a = (this.cur = this.scene.acts[i]), R = app.R;
    this.act = i;
    this.T = 0;
    this.acc = 0;
    this.al = 1;
    this.rate = 1;
    this.pops = [];
    this.sparks = [];
    this.pf = null;
    this.base = 0; // この場面の前までの説明文の数
    for (let k = 0; k < i; k++) this.base += this.scene.acts[k].say.length;
    const w = (this.w = new Tank({ rim: 9, seed: 5, ...(typeof a.sea === 'function' ? a.sea() : a.sea) }));
    this.cast = {};
    R.flash = 0;
    a.set?.(this, w);
    R.openTank(w.sea);
    this.cam = { span: 16.5, tall: 15, pitch: 1, yaw: 0, x: 0, z: 0.4, up: 1, ...a.cam };
    this.frameCam(true);
    this.note = -1;
    this.sayAt(0);
  }
  // 水そうが、見せる場所にちょうど入るように寄る
  frameCam(jump) {
    const v = app.R.view, c = this.cam, r = this.rc, k = innerHeight / (2 * Math.tan(0.24434609));
    v.follow = null;
    v.ease = c.ease ?? 7;
    v.td = Math.max((k * c.span) / r.width, (k * c.tall) / r.height);
    v.tpitch = c.pitch;
    v.tyaw = c.yaw;
    v.tx = c.x;
    v.tz = c.z;
    v.ty = app.R.bed.floorY(c.x, c.z) + c.up;
    v.toff = 0.5 - (r.top + r.height / 2) / innerHeight;
    v.offX = 0.5 - (r.left + r.width / 2) / innerWidth;
    if (jump) v.jump();
  }
  // 説明文は、決めた時刻か、決めたことが起きたときに進む
  sayAt(T) {
    const s = this.cur.say;
    let n = Math.max(0, this.note);
    while (n + 1 < s.length && (typeof s[n + 1][0] === 'function' ? s[n + 1][0](this, T) : T >= s[n + 1][0])) n++;
    if (n === this.note) return;
    this.note = n;
    this.onStep?.(this.base + n);
  }
  frame(dt) {
    const R = app.R, w = this.w, a = this.cur;
    if (this.pause) dt = 0;
    this.dt = dt;
    this.acc += dt * this.rate;
    let n = 0;
    while (this.acc >= DT && n++ < 90) {
      w.step();
      a.tick?.(this, w);
      this.react(w);
      this.acc -= DT;
    }
    if (this.acc > DT) this.acc = 0;
    this.T += dt;
    this.al = clamp(this.acc / DT, 0, 1);
    const T = this.T;
    this.sayAt(T);
    a.cue?.(this, T, dt);
    this.frameCam(false);
    R.dim = clamp(Math.min(T / FADE, (a.len - T) / FADE), 0, 1);
    R.marks.length = 0;
    a.look?.(this, R, T);
    R.render(w, this.al, dt);
    const K = this.ink;
    K.begin(R.view);
    K.cv.style.opacity = R.dim < 1 ? R.dim : '';
    a.ink?.(this, K, T);
    this.drawPops(K, dt);
    if (T >= a.len) {
      const k = (this.act + 1) % this.scene.acts.length;
      if (!k) this.loop++;
      this.begin(k);
    }
  }
  // 起きたことを光にする（本物の海と同じ）
  react(w) {
    const R = app.R, fast = this.rate > 4; // 早送りのあいだは、光をひかえめに
    for (const e of w.events) {
      if (fast && (e.k !== 'birth' || w.tick % 5)) continue;
      if (e.k === 'bite') {
        R.effect(3, e.x, e.z, 3.4, 0.28, 1, 0.75, 0.5);
        if (!this.loop) sfx('bite', 0.6);
      } else if (e.k === 'birth') {
        const c = w.byId.get(e.id), q = c ? hueRamp(c.g.s[S.HUE])[1] : [1, 1, 1];
        R.effect(1, e.x, e.z, 7, 0.55, q[0] * 0.8, q[1] * 0.8, q[2] * 0.8);
        if (!this.loop) sfx('birth', 0.5);
      } else if (e.k === 'death') R.effect(2, e.x, e.z, 8, 0.5, 1, 0.5, 0.45);
      this.cur.on?.(this, e, w);
    }
    w.events.length = 0;
  }
  // ---- 場面を書くときの小道具 ----
  // 見せる場所（画面のドットで）
  get box() {
    const r = this.rc, d = this.ink.d;
    return { x: r.left / d, y: r.top / d, w: r.width / d, h: r.height / d };
  }
  // 見せる場所の中の割合（0〜1）→ ドット
  at(x, y) {
    const b = this.box;
    return [b.x + b.w * x, b.y + b.h * y];
  }
  // 指の下の、海底の位置
  ground(f) {
    const r = this.rc;
    return app.R.view.ground((r.left + r.width * f.x) / innerWidth, (r.top + r.height * f.y) / innerHeight, (x, z) => app.R.bed.floorY(x, z));
  }
  // 1本指で海を動かす（本物と同じ動き方）
  drag(f) {
    const q = this.pf;
    this.pf = f;
    if (!f.down || !q?.down) return;
    const v = app.R.view, r = this.rc;
    v.pan(((f.x - q.x) * r.width) / innerWidth, ((f.y - q.y) * r.height) / innerHeight);
    this.cam.x = v.tx;
    this.cam.z = v.tz;
  }
  // 2本の指（中心, ひらき, 角度）
  two(K, x, y, d, a, on, down) {
    if (!on) return;
    const [u, v] = this.at(x, y), r = (this.box.w * d) / 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
    if (down) K.dots(u - c, v + s, u + c, v - s, '#fff27a', { gap: 6 });
    K.hand(u - c, v + s, { down, flip: true, t: this.T });
    K.hand(u + c, v - s, { down, t: this.T });
  }
  // 生き物の画面での位置（up: 高さの上のせ）
  pos(c, up = 0) {
    const f = app.R.flyOf.get(c);
    return f && f.x !== undefined ? this.ink.at(f.x, f.y + up, f.z) : [-99, -99];
  }
  // 体の k 番めの粒の位置（海の座標）
  cell(c, k) {
    const f = app.R.flyOf.get(c), th = c.pth + (c.th - c.pth) * this.al, ca = Math.cos(th), sa = Math.sin(th);
    return [(f?.x ?? c.x) + c.B.x[k] * ca - c.B.y[k] * sa, f?.y ?? 0, (f?.z ?? c.z) + c.B.x[k] * sa + c.B.y[k] * ca];
  }
  // その種類の粒のうち、画面でいちばん上（up）か下にあるもの
  find(c, t, up = true) {
    let b = -1, bd = 1e9;
    for (let k = 0; k < c.B.n; k++) {
      if (c.B.t[k] !== t || c.hp[k] <= 0) continue;
      const z = this.cell(c, k)[2] * (up ? 1 : -1);
      if (z < bd) (bd = z), (b = k);
    }
    return b;
  }
  // 浮かんで消えるひとこと
  pop(s, x, y, z, col = '#fff27a', o = {}) {
    this.pops.push({ s, x, y, z, col, t: 0, dur: 0.9, font: FONTB, ...o });
  }
  // 取りこんだ粒が、核へ流れていく光
  spark(x, y, z, c, col = '#e9ffb8') {
    this.sparks.push({ x, y, z, c, col, t: 0 });
  }
  // 葉から立ちのぼる光の粒
  glint(x, y, z, col = '#e9ffb8') {
    this.pops.push({ s: null, x, y, z, col, t: 0, dur: 0.8 });
  }
  drawPops(K, dt) {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.t += dt;
      if (p.t > p.dur) {
        this.pops.splice(i, 1);
        continue;
      }
      const q = p.t / p.dur, [x, y] = K.at(p.x, p.y, p.z);
      if (q > 0.75 && Math.floor(p.t * 24) % 2) continue;
      if (!p.s) {
        // 葉から立ちのぼる活力
        const v = Math.round(y - q * 26), u = Math.round(x + Math.sin(p.t * 7 + p.x * 3) * 2);
        K.rect(u - 2, v - 1, 5, 3, '#0a1226');
        K.rect(u - 1, v - 2, 3, 5, '#0a1226');
        K.rect(u - 1, v, 3, 1, p.col);
        K.rect(u, v - 1, 1, 3, p.col);
        continue;
      }
      K.out(p.s, x, y - 6 - (1 - (1 - q) ** 3) * 14, p.col, p.font);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.t += dt * 2;
      if (p.t >= 1 || p.c.dead) {
        this.sparks.splice(i, 1);
        continue;
      }
      const f = app.R.flyOf.get(p.c);
      if (!f) continue;
      const e = p.t * p.t * (3 - 2 * p.t), [x, y] = K.at(p.x + (f.x - p.x) * e, p.y + (f.y + 1 - p.y) * e, p.z + (f.z - p.z) * e);
      K.rect(x - 2, y - 2, 5, 5, '#0a1226');
      K.rect(x - 1, y - 1, 3, 3, p.col);
    }
  }
  // 活力の目もりを、体の上に出す
  gauge(K, c, label = null, up = 2.6, o = {}) {
    if (c.dead) return;
    const f = app.R.flyOf.get(c);
    if (!f) return;
    const [x] = K.at(f.x, f.y, f.z), [, y] = K.at(f.x, f.y + up, f.z - c.rad * 0.7);
    K.bar(x, y, o.max ? c.E / o.max : (c.E + c.gut) / (c.Emax + c.gutMax), { label, ...o });
  }
  get px() {
    return dotPx();
  }
}
