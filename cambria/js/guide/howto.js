// howto.js — 「あそびかた」の台本。指の動きと、そのとき海で起こることをいっしょに見せる
import { SKIN, FIN, FANG, SHELL, LEAF, SPINE, S, TYPE_JA, NTYPE, buildBody } from '../sim/genome.js';
import { genomeFrom, seedGenome, BODIES, POLICIES } from '../sim/seeds.js';
import { powerFood } from '../sim/powers.js';
import { seek } from '../sim/tank.js';
import { LIFE } from '../sim/history.js';
import { pushMorph } from '../gfx/specimen.js';
import { drawBody } from '../ui/sprite.js';
import { app } from '../app.js';
import { B, BODY, ME, FOE, PREY, hold, ate } from './parts.js';
import { KIN, KIN_NAME } from './kin.js';
import { partCanvas } from './particon.js';
import { INK, CREAM, FONTB, FONT10 } from './ink.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = (k) => ((k = clamp(k)), k * k * (3 - 2 * k));
const out = (k) => 1 - (1 - clamp(k)) ** 3;
const CORAL = '#ff7a3c', YEL = '#fff27a';

// 指の道すじ: [[時刻, x, y, 押しているか], …]（x, y は見せる場所の中の割合）
const path = (keys) => (T) => {
  let i = 0;
  while (i + 1 < keys.length && T >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], k = b === a ? 0 : ease((T - a[0]) / (b[0] - a[0]));
  return { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k, down: !!a[3], on: T >= keys[0][0] && T <= keys[keys.length - 1][0] };
};
const hand = (s, K, f, o = {}) => {
  if (!f.on) return;
  const [x, y] = s.at(f.x, f.y);
  K.hand(x, y, { down: f.down, t: s.T, ...o });
};
const floor = (x, z) => app.R.bed.floorY(x, z);

// ---- 見本の海: いろいろな生き物が、それぞれに暮らしている ----
const roam = (x, z, r, v, a = 0, dir = 1) => (c) => {
  const q = Math.atan2(c.z - z, c.x - x) + dir * 1.1;
  seek(c, x + Math.cos(q) * r, z + Math.sin(q) * r, v);
};
function town(s, w) {
  w.sow(90, { e: 0.3, spread: 0.5 });
  const P = (b, x, z, hue, o) => w.put(b, x, z, { hue, full: 0.9, ...o });
  P(BODY.flower, -7.5, 4.5, 0.36);
  P(BODY.flower, 9, -5.5, 0.3);
  P(BODY.urchin, 6.5, 5.5, 0.72);
  P(BODY.ring2, -3, 9, 0.12);
  P(BODY.ring2, -10, -2.5, 0.9);
  P(BODY.armor, 1, -10, 0.55);
  s.cast.a = P(BODY.seer, -1, -1, ME, { pilot: roam(0.5, 0, 3.6, 0.3) });
  P(BODY.fin6, 6, -1, 0.62, { pilot: roam(5, -2, 4.5, 0.3, 0, -1) });
  P(BODY.seer, -6, -6, 0.08, { pilot: roam(-5, -5, 3.4, 0.28) });
  P(BODY.biter, -2, 5, FOE, { pilot: roam(-1, 6.5, 4, 0.26, 0, -1) });
  // つかまえられない、ただの通りすがり
  for (const c of w.list) c.cd.fill(1e9);
}
const TOWN = { rim: 14, rocks: [[-5, 0.4, 1.9], [-3.4, 1.4, 1.3], [3.6, 8.6, 2.2], [9.8, 1.8, 2], [3, -6.4, 1.7], [-9.6, 7.6, 1.5]] };

// ---- 進化のしくみ: 1つの祖先から、少しずつちがう子へ ----
const KIDS = [
  // 角度, 子, そのあとの姿, くらし方（null なら生きのびられない）, 色
  { a: -100, kid: B([[1, 0, SKIN], [-1, 1, SKIN], [-2, 1, FIN]]), end: BODY.biter, life: 0, hue: 0.98 },
  { a: -48, kid: B([[1, 0, SKIN], [-1, 1, SKIN], [0, 1, SPINE]]), end: null, hue: 0.66 },
  { a: -10, kid: B([[1, 0, SKIN], [-1, 1, SKIN], [-1, 2, FIN]]), end: BODY.fin6, life: 3, hue: 0.62 },
  { a: 44, kid: B([[1, 0, SKIN], [-1, 1, SKIN], [0, 1, SHELL]]), end: B([[1, 0, SKIN], [2, 0, SHELL], [1, 1, SPINE]], 1), life: 1, hue: 0.13 },
  { a: 96, kid: B([[1, 0, SKIN], [-1, 1, SKIN], [-1, 0, FANG]]), end: null, hue: 0.8 },
  { a: 140, kid: B([[1, 0, SKIN], [-1, 1, SKIN], [0, 1, LEAF]]), end: BODY.flower, life: 2, hue: 0.4 },
  { a: 200, kid: B([[1, 0, SKIN], [-1, 1, SKIN], [0, 1, SKIN]]), end: BODY.ring2, life: 4, hue: 0.78 },
].map((k) => ({ ...k, a: (k.a * Math.PI) / 180, g1: genomeFrom(k.kid, 0.5 + (((k.hue - 0.5 + 1.5) % 1) - 0.5) * 0.3), g2: k.end && genomeFrom(k.end, k.hue) }));
const ANC = genomeFrom(BODIES[0], 0.5);

// ---- 札（生き物をえらんだときに出るもの）の小さな写し ----
function miniCard(s, K, c, k, press = -1) {
  const r = s.box, W = Math.min(214, r.w - 16), H = 84, x = Math.round(r.x + (r.w - W) / 2), y = Math.round(r.y + r.h - (H + 8) * out(k) + (1 - out(k)) * 14);
  K.rect(x - 1, y - 1, W + 2, H + 2, INK);
  K.rect(x, y, W, H, CREAM);
  K.rect(x + 5, y + 5, 38, 38, '#0e1c38');
  K.img((s.pic ||= drawBody(c.g, 34)), x + 24, y + 24);
  K.text(s.nm || 'ミドリヒレムシ', x + 49, y + 16, INK, FONTB);
  const l = LIFE[s.life ?? 4];
  K.rect(x + W - 34, y + 5, 28, 13, l.color);
  K.text(l.ja, x + W - 30, y + 15, INK, FONT10);
  [['活力', (c.E + c.gut) / (c.Emax + c.gutMax), CORAL], ['育ち', c.nc / c.B.n, '#4fb0a8']].forEach(([n, v, col], i) => {
    K.text(n, x + 49, y + 29 + i * 11, '#5c443c', FONT10);
    K.rect(x + 73, y + 23 + i * 11, W - 79, 5, '#dcc48c');
    K.rect(x + 73, y + 23 + i * 11, Math.round((W - 79) * clamp(v)), 5, col);
  });
  const bw = (W - 10 - 12) / 4;
  [['line', '先祖'], ['brain', '脳'], ['pin', '標本に'], ['book', 'くわしく']].forEach(([ic, n], i) => {
    const bx = Math.round(x + 5 + i * (bw + 4)), by = y + 48 + (press === i ? 1 : 0);
    K.rect(bx - 1, by - 1, bw + 2, 33, INK);
    K.rect(bx, by, bw, 31, press === i ? '#dcc48c' : '#fff8dc');
    K.icon(ic, bx + bw / 2, by + 9, 1, INK, '#c9542a');
    K.text(n, bx + bw / 2, by + 27, INK, FONT10, 'center');
  });
  return { x, y, W, H, btn: (i) => [x + 5 + i * (bw + 4) + bw / 2, y + 66] };
}

// ---- 右上の、時間のボタンの写し ----
const SPEEDS = [['pause'], ['1', 1], ['4', 4], ['16', 16], ['fast', 64], ['skip']];
function speedBar(s, K, on, y = 10) {
  const r = s.box, w = 30, x0 = Math.round(r.x + (r.w - w * 6) / 2), y0 = Math.round(r.y + y);
  K.rect(x0 - 1, y0 - 1, w * 6 + 2, 32, INK);
  SPEEDS.forEach(([n], i) => {
    K.rect(x0 + i * w, y0, w, 30, on === i ? CORAL : '#122a4c');
    if (n.length > 2) K.icon(n, x0 + i * w + w / 2, y0 + 15, 1, on === i ? INK : CREAM, on === i ? INK : CREAM);
    else K.text(n, x0 + i * w + w / 2, y0 + 20, on === i ? INK : '#8fb4c0', FONTB, 'center');
  });
  return (i) => [x0 + i * w + w / 2, y0 + 16];
}
// 手に持っている道具の札
const tool = (s, K, icon, name) => {
  const r = s.box;
  K.rect(r.x + 7, r.y + 7, 34, 34, INK);
  K.rect(r.x + 8, r.y + 8, 32, 32, CORAL);
  K.icon(icon, r.x + 24, r.y + 24, 2, '#1a0c0c', YEL);
  K.out(name, r.x + 46, r.y + 29, CREAM, FONTB, 'left');
};

const taps = (T, t, d = 0.28) => T >= t && T < t + d;
// 左は暗く、右へいくほど明るい海（種が学ぶようすを見る場面）
const SLOPE = { shine: (x) => 0.05 + 0.9 / (1 + Math.exp(-(x - 1) * 0.45)), shafts: [[6.5, -3, 5], [8.5, 2, 4], [5, 5, 5]] };

// ---- くらし方5つの見本（下の「くらし方の色」で使う） ----
const LIVES = [
  {
    cam: { span: 14, tall: 12, z: -0.6 },
    set(s, w) {
      w.sow(18, { e: 0.1 });
      const b = (s.cast.b = w.put(BODY.blob, 2.4, 1, { hue: PREY, th: 0.3 }));
      const a = (s.cast.a = w.put(BODY.biter, -2.9, 1, { hue: FOE, full: 0.4, pilot: (c) => (w.t < 0.5 ? hold(c) : seek(c, b.x, b.z + Math.sin(w.t * 5) * 2, 0.55)) }));
      w.before = () => (a.gut = a.res = 0);
    },
    on: (s, e) => e.k === 'bite' && s.pop('+1', e.x, -2, e.z, '#ff9d8a'),
  },
  {
    cam: { span: 14, tall: 12, z: -0.6 },
    set(s, w) {
      w.sow(18, { e: 0.1 });
      const b = (s.cast.b = w.put(B([[1, 0, SKIN], [2, 0, SHELL], [1, 1, SHELL], [2, 1, SPINE]], 1), 2, 1, { hue: 0.13, th: 0.3 }));
      s.cast.a = w.put(BODY.biter, -4.4, 1, { hue: FOE, full: 0.4, pilot: (c) => (w.t < 0.5 || w.t < (c.back ?? 0) ? hold(c) : seek(c, b.x, b.z, 0.6)) });
      s.cast.a.growT = 99;
    },
    tick(s, w) {
      const q = s.cast.a;
      if (w.t - q.hurtT < 0.01 || w.t - q.biteT < 0.01) {
        if (w.t < (q.ring ?? 0)) return;
        q.ring = w.t + 0.5;
        q.back = w.t + 0.45;
        q.vx = -2.6;
        s.pop('カン', q.x + 2.6, -1.6, q.z, YEL);
        app.R.effect(2, q.x + 2.4, q.z, 5, 0.3, 1, 0.95, 0.5, -3.4);
      }
    },
  },
  {
    sea: { light: 1, shafts: [[-3, -1, 5], [0.5, 2, 6], [3.6, -2, 4]] },
    cam: { span: 14, tall: 12, z: -0.6 },
    set(s, w) {
      w.sow(18, { e: 0.1 });
      s.cast.a = w.put(BODY.flower, -2.6, 0.4, { hue: 0.4, full: 0.3 });
      s.cast.b = w.put(BODY.flower, 3, 2, { hue: 0.34, full: 0.3, th: 1 });
    },
    tick(s, w) {
      if (w.tick % 2) return;
      const c = w.tick % 4 ? s.cast.a : s.cast.b, a = w.rng.next() * 6.28;
      s.glint(c.x + Math.cos(a) * 2, -3.8, c.z + Math.sin(a) * 2);
    },
  },
  {
    cam: { span: 17, tall: 13, z: -0.6 },
    set(s, w) {
      w.sow(60, { e: 0.7 });
      const a = (s.cast.a = w.put(BODY.fin6, -1.5, 1, { hue: 0.62, full: 0.8, pilot: (c) => (w.t < 0.5 ? hold(c) : roam(0.4, 0.6, 4.6, 0.62)(c)) }));
      s.cast.b = w.put(BODY.biter, -6, 3, { hue: FOE, full: 0.8, pilot: (c) => (w.t < 0.5 ? hold(c) : seek(c, a.x, a.z, 0.4)) });
      s.cast.b.cd.fill(1e9);
    },
    tick: (s) => ate(s, s.cast.a),
  },
  {
    cam: { span: 14, tall: 12, z: -0.6 },
    set(s, w) {
      w.sow(70, { e: 0.8 });
      const near = (c) => {
        let b = -1, bd = 1e9;
        for (let i = 0; i < w.nf; i++) {
          const d = Math.hypot(w.fx[i] - c.x, w.fz[i] - c.z);
          if (w.fe[i] > 0.4 && Math.hypot(w.fx[i], w.fz[i]) < 6 && d < bd) (bd = d), (b = i);
        }
        if (b < 0 || w.t < 0.5) hold(c);
        else seek(c, w.fx[b], w.fz[b], 0.2);
      };
      const a = (s.cast.a = w.put(BODY.seer, -2, 1, { hue: 0.78, full: 0.3, pilot: near }));
      const b = (s.cast.b = w.put(BODY.seer, 3, -1.4, { hue: 0.78, full: 0.3, th: 2, pilot: near }));
      w.before = () => (a.gut = b.gut = 0);
    },
    tick(s) {
      ate(s, s.cast.a);
      ate(s, s.cast.b);
    },
  },
];

export const HOWTO = [
  {
    id: 'evo', icon: 'egg', name: '進化のしくみ', short: 'しくみ', role: '命令も、点数も、ゴールもない', note: '姿は見本。どんな形が生まれるかは、海ごとに毎回ちがう。',
    acts: [
      {
        len: 13, say: [[0, 'はじめは、核1つと膜3つの体だけ'], [3, '子の設計図は、ときどき少しだけ変わる'], [6.4, '生きのびた形が増え、くらしが分かれていく']],
        cam: { span: 11, tall: 11, pitch: 1.12, z: 0.2 },
        set(s, w) {
          w.sow(36, { e: 0.3, spread: 0.5 });
          s.gone = 0;
          s.node = (k, T) => {
            const q = KIDS[k], t0 = 3.1 + k * 0.22, r1 = 3.5 * out((T - t0) / 0.9), m = q.end ? ease((T - 6.8 - (k % 3) * 0.25) / 2) : 0, r = r1 + m * 3.2;
            return { r, m, t0, x: Math.cos(q.a) * r, z: Math.sin(q.a) * r * 0.98 };
          };
          w.extra = (C, t) => {
            const T = s.T, y = -5.85 + 2.2;
            const s0 = Math.min(1, T / 0.5) * (1 - 0.3 * ease((T - 3) / 1));
            pushMorph(C, ANC, ANC, 0, { y, th: -1.57 + Math.sin(t * 0.6) * 0.2, scale: s0, time: t, id: 0.1, flash: T > 2.7 && T < 3.1 ? 0.6 : 0 });
            KIDS.forEach((q, k) => {
              const n = s.node(k, T);
              if (T < n.t0) return;
              if (!q.end && T > 5.2 + k * 0.12) return;
              const fl = T - n.t0 < 0.35 ? 0.7 : !q.end && T > 4.6 && Math.sin(T * 26) > 0 ? 0.7 : 0;
              pushMorph(C, q.g1, q.g2 || q.g1, n.m, { x: n.x, y, z: n.z, th: q.a, scale: (0.3 + 0.45 * out((T - n.t0) / 0.6)) * (1 - 0.12 * n.m), time: t + k, id: 0.2 + k * 0.09, flash: fl });
            });
          };
        },
        cue(s, T) {
          s.cam.span = 11 + 6.6 * ease((T - 6.3) / 1.6); // くらしが分かれるとき、引いて全体を見せる
          s.cam.tall = s.cam.span;
        },
        tick(s, w) {
          // 生きのびられなかった体は、粒に戻る
          KIDS.forEach((q, k) => {
            if (q.end || s.gone & (1 << k) || s.T < 5.2 + k * 0.12) return;
            s.gone |= 1 << k;
            const n = s.node(k, s.T);
            for (let i = 0; i < 6; i++) w.addFree(n.x + (w.rng.next() - 0.5), n.z + (w.rng.next() - 0.5), 0.8, 1, w.rng.gauss() * 1.6, w.rng.gauss() * 1.6, 2, 1.5);
            app.R.effect(2, n.x, n.z, 5, 0.4, 1, 0.5, 0.45);
          });
        },
        ink(s, K, T) {
          const y = -5.85 + 1, c = K.at(0, y, 0);
          KIDS.forEach((q, k) => {
            const n = s.node(k, T);
            if (T < n.t0 + 0.2) return;
            const dead = !q.end && T > 5.2 + k * 0.12, col = dead ? '#566170' : q.end && T > 7 ? LIFE[q.life].color : '#8fb4c0';
            const r0 = 1.7, r1 = Math.max(r0, n.r - (q.end ? 1.2 + n.m * 0.8 : 1.3)), p0 = K.at(Math.cos(q.a) * r0, y, Math.sin(q.a) * r0), p1 = K.at(Math.cos(q.a) * r1, y, Math.sin(q.a) * r1);
            K.dots(...p0, ...p1, col, { gap: 5, t: dead ? 0 : T * 0.8 });
            if (dead) {
              const [x, v] = K.at(n.x, y + 1, n.z);
              K.icon('x', x, v, 1, '#8792a0');
            } else if (q.end && T > 8.9) {
              const [x, v] = K.at(n.x, y + 3, n.z);
              K.tag(LIFE[q.life].ja, x, v - 30, { bg: LIFE[q.life].color, col: INK });
            }
          });
          if (T > 0.7 && T < 2.9) K.call('最初の生き物', ...K.at(0.5, y + 1.4, -0.3), c[0] + 34, c[1] - 74, { edge: CORAL, col: YEL });
          if (T > 3.9 && T < 6) K.out('ちがいは、ぐうぜん', c[0], s.box.y + 16, CREAM, FONTB);
        },
      },
    ],
  },
  {
    id: 'move', icon: 'hand', name: '海を動かす', short: '動かす', role: '指で、好きな所をのぞく',
    acts: [
      {
        len: 5.4, say: [[0, '1本指でなぞると、海が動く']],
        sea: TOWN, cam: { span: 19, x: -2, z: 1, ease: 30 },
        set: town,
        cue(s, T) {
          const f = (s.f = path([[0.5, 0.78, 0.62, 0], [0.9, 0.78, 0.62, 1], [2.1, 0.28, 0.5, 1], [2.3, 0.28, 0.5, 0], [2.9, 0.3, 0.28, 0], [3.1, 0.3, 0.28, 1], [4.4, 0.62, 0.66, 1], [4.7, 0.62, 0.66, 0], [5.2, 0.66, 0.7, 0]])(T));
          s.drag(f);
        },
        ink: (s, K) => hand(s, K, s.f),
      },
      {
        len: 5.2, say: [[0, '2本指をひらくと近づき、とじると遠ざかる']],
        sea: TOWN, cam: { span: 24, x: 0, z: 0.6, ease: 30 },
        set: town,
        cue(s, T) {
          const d = T < 0.9 ? 0.16 : T < 2.2 ? 0.16 + 0.44 * ease((T - 0.9) / 1.3) : T < 2.8 ? 0.6 : 0.6 - 0.44 * ease((T - 2.8) / 1.4);
          s.d = d;
          s.cam.span = clamp((24 * 0.17) / (d * 0.72 + 0.098), 8, 30);
        },
        ink: (s, K, T) => s.two(K, 0.5, 0.52, s.d, 0.5, T > 0.6 && T < 4.5, T > 0.9 && T < 4.3),
      },
      {
        len: 6, say: [[0, 'ひねると回り、上下にずらすと、かたむく']],
        sea: TOWN, cam: { span: 21, x: 0, z: 0.6, ease: 30 },
        set: town,
        cue(s, T) {
          const a = 1.5 * ease((T - 0.9) / 1.7), v = 0.24 * ease((T - 3.1) / 1) - 0.34 * ease((T - 4.2) / 1);
          s.a = a;
          s.v = v;
          s.cam.yaw = a;
          s.cam.pitch = clamp(1 - v * 2.4, 0.35, 1.45);
        },
        ink: (s, K, T) => s.two(K, 0.5, 0.48 - s.v * 0.6, 0.42, 0.5 - s.a, T > 0.6 && T < 5.6, T > 0.9 && T < 5.4),
      },
    ],
  },
  {
    id: 'pick', icon: 'target', name: '生き物をえらぶ', short: 'えらぶ', role: '気になる1匹を、近くで観察する',
    acts: [
      {
        len: 9.6, say: [[0, '気になる生き物をタップする'], [2.3, '札が出て、カメラが追いかける'], [5.4, '活力や育ち、くらし方、体の粒が分かる']],
        sea: TOWN, cam: { span: 17, x: 0, z: 1.2 },
        set(s, w) {
          town(s, w);
          s.pic = null;
          s.cast.a.gut = 0.4;
        },
        cue(s, T, dt) {
          const c = s.cast.a, f = app.R.flyOf.get(c);
          if (!f || f.x === undefined || T < 2.3) return;
          const k = Math.min(1, dt * 4);
          s.cam.x += (f.x - s.cam.x) * k;
          s.cam.z += (f.z + 2.6 - s.cam.z) * k;
          s.cam.span += (11.5 - s.cam.span) * Math.min(1, dt * 2.2);
        },
        look(s, R, T) {
          const c = s.cast.a, f = R.flyOf.get(c);
          if (T > 2.1 && f) R.marks.push({ x: f.x, y: f.y - 0.5, z: f.z, size: c.rad * 2.2 + 1.6, rgb: [0.95, 0.85, 0.4] });
          R.showSight(T > 2.6 ? c : null, f);
        },
        ink(s, K, T) {
          const c = s.cast.a;
          if (T > 2.3) miniCard(s, K, c, (T - 2.3) / 0.35);
          if (T > 0.4 && T < 2.7) {
            // 指が、泳いでいる生き物へのびる
            const [x, y] = s.pos(c, 0.5), [x0, y0] = s.at(0.82, 0.95), k = ease((T - 0.4) / 1.4);
            K.hand(x0 + (x - x0) * k, y0 + (y - y0) * k, { down: taps(T, 1.95), t: T });
          }
        },
      },
    ],
  },
  {
    id: 'line', icon: 'line', name: '先祖をたどる', short: '先祖', role: '最初の祖先から今まで、体の変化を見る', note: `見本は、「進んだ海」で本当に生まれた「${KIN_NAME}」。`,
    acts: [
      {
        len: 2.9, say: [[0, '札の「先祖」をおす']],
        sea: TOWN, cam: { span: 11.5 },
        set(s, w) {
          w.sow(40, { e: 0.3, spread: 0.5 });
          const g = kinGenome(KIN.length - 1);
          s.cast.a = w.put(null, 0, -1.6, { g, full: 0.8, th: -1.2 });
          s.pic = null;
          s.nm = KIN_NAME;
          s.life = 0;
        },
        look(s, R) {
          const c = s.cast.a, f = R.flyOf.get(c);
          if (f) R.marks.push({ x: f.x, y: f.y - 0.5, z: f.z, size: c.rad * 2.2 + 1.6, rgb: [0.95, 0.85, 0.4] });
        },
        ink(s, K, T) {
          const m = miniCard(s, K, s.cast.a, 1, taps(T, 1.7, 0.5) ? 0 : -1), [x, y] = m.btn(0), [x0, y0] = s.at(0.8, 0.98), k = ease((T - 0.3) / 1.2);
          K.hand(x0 + (x - x0) * k, y0 + (y - y0) * k, { down: taps(T, 1.7, 0.35), t: T });
        },
      },
      {
        len: 13, say: [[0, '最初の祖先から、体が変わっていく'], [8.7, 'つまみを動かすと、好きな世代にもどれる']],
        cam: { span: 11, tall: 11, pitch: 0.95, z: 0.8 },
        set(s, w) {
          w.sow(26, { e: 0.2, spread: 0.3, r: 8.5 });
          const N = KIN.length - 1;
          s.u = 0;
          s.knob = path([[9.1, 0.88, 1, 0], [9.6, 0.88, 1, 1], [11, 0.3, 1, 1], [12.4, 0.62, 1, 1], [12.8, 0.62, 1, 0]]);
          w.extra = (C, t) => {
            const i = Math.min(N, Math.floor(s.u)), g0 = kinGenome(i), g1 = kinGenome(Math.min(N, i + 1));
            pushMorph(C, g0, g1, s.u - i, { y: -5.85 + 2.6, th: -1.2 + Math.sin(t * 0.5) * 0.5, scale: 1, time: t, id: 0.3 });
          };
        },
        cue(s, T) {
          const N = KIN.length - 1, q = s.knob(T);
          if (T < 9.6) {
            // 変わるたびに、少し止まる
            const p = clamp((T - 0.9) / 7.3) * N, i = Math.floor(p);
            s.u = Math.min(N, i + ease((p - i - 0.25) / 0.6));
          } else s.u = clamp((q.x - 0.12) / 0.76) * N;
        },
        ink(s, K, T) {
          const r = s.box, N = KIN.length - 1, i = Math.round(s.u), x0 = r.x + r.w * 0.12, x1 = r.x + r.w * 0.88, y = Math.round(r.y + r.h - 40);
          const k = KIN[i];
          K.out(i ? `第${k[0]}世代` : 'すべての祖先', r.x + r.w / 2, r.y + 20, YEL, FONTB);
          K.out(i ? kinDiff(i) : '核1つと膜3つ', r.x + r.w / 2, r.y + 35, CREAM, FONT10);
          K.rect(x0 - 1, y - 3, x1 - x0 + 2, 6, INK);
          K.rect(x0, y - 2, x1 - x0, 4, '#173a60');
          const kx = x0 + ((x1 - x0) * s.u) / N;
          K.rect(x0, y - 2, kx - x0, 4, CORAL);
          K.rect(kx - 6, y - 10, 12, 20, INK);
          K.rect(kx - 5, y - 9, 10, 18, CREAM);
          const q = s.knob(T);
          if (q.on) K.hand(kx, y + 2, { down: q.down, t: T });
        },
      },
    ],
  },
  {
    id: 'time', icon: 'fast', name: '時間を進める', short: '時間', role: '海の1秒は、1万年', note: 'この水そうの中では、いま本当に進化が起きている。見るたびにちがう体が生まれる。',
    acts: [
      {
        len: 14, say: [[0, '数字が大きいほど、時間が速く進む'], [5.5, '≫は最速。右端は、時をまとめてとばす'], [10.4, '気がつくと、新しい体が生まれている']],
        sea: () => ({ rim: 10.5, light: 1, seed: 1 + Math.floor(Math.random() * 1e6) }),
        cam: { span: 19, tall: 18, z: -0.6 },
        set(s, w) {
          w.sow(230, { e: 0.6, spread: 0.4, r: 10 });
          for (let i = 0; i < 3; i++) {
            const g = ancestorLike(0.5 + i * 0.01);
            w.put(null, Math.cos(i * 2.1) * 3, Math.sin(i * 2.1) * 3, { g, full: 0.55 }).rep = g.s[S.REP]; // ここでは、本当に子を残す
          }
          // 水そうの粒に活力をおぎなう（本物の海では、日なたや熱水がこの役目をする）
          w.before = () => {
            for (let k = 0; k < 3; k++) {
              const i = w.rng.int(w.nf);
              if (w.fe[i] < 0.3) w.fe[i] = 0.7;
            }
          };
        },
        cue(s, T) {
          s.on = T < 1.5 ? 1 : T < 3.4 ? 2 : T < 5.6 ? 3 : T < 8.2 ? 4 : T < 10.4 ? 5 : 1;
          s.rate = T > 8.5 && T < 10.1 ? 125 : [1, 1, 4, 16, 40, 1][s.on];
          if (T > 10.4) s.cam.span = 19 - 3 * ease((T - 10.4) / 1.6);
        },
        ink(s, K, T) {
          const at = speedBar(s, K, s.on), r = s.box, w = s.w;
          const F = [[0.3, 1], [1.5, 2], [3.4, 3], [5.6, 4], [8.2, 5]];
          let i = 0;
          while (i + 1 < F.length && T > F[i + 1][0] - 0.6) i++;
          const a = at(F[Math.max(0, i - 1)][1]), b = at(F[i][1]), k = ease((T - F[i][0] + 0.6) / 0.5);
          if (T > 0.6 && T < 8.8) K.hand(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, { down: taps(T, F[i][0] - 0.05, 0.3), t: T });
          const cx = Math.round(r.x + r.w / 2);
          if (T > 8.5 && T < 10.4) {
            // 時をとばす窓の写し。このあいだも、計算は本当に進んでいる
            const W = 168, H = 62, x = cx - W / 2, y = Math.round(r.y + r.h * 0.5 - H / 2);
            K.rect(x - 2, y - 2, W + 4, H + 4, INK);
            K.rect(x, y, W, H, CREAM);
            K.text('時をとばしている', cx, y + 15, '#5c443c', FONT10, 'center');
            K.text(`${Math.floor(w.t)}万年`, cx, y + 34, INK, FONTB, 'center');
            K.rect(x + 12, y + 44, W - 24, 8, '#122a4c');
            K.rect(x + 12, y + 44, (W - 24) * clamp((T - 8.5) / 1.6), 8, CORAL);
            return;
          }
          K.out(`${Math.floor(w.t)}万年　${w.list.length}匹`, cx, r.y + r.h - 9, YEL, FONTB);
          if (T > 10.8) {
            // 生まれた器官をもつ生き物の数
            const n = [2, 3, 4, 5, 6, 7].map((t) => [t, w.list.filter((c) => c.B.cnt[t]).length]).filter((q) => q[1]);
            n.forEach(([t, v], k) => {
              const x = Math.round(cx + (k - (n.length - 1) / 2) * 40);
              K.rect(x - 18, r.y + 46, 37, 16, INK);
              K.img(partCanvas(t), x - 10, r.y + 54);
              K.text(String(v), x + 1, r.y + 58, CREAM, FONT10);
            });
          }
        },
      },
    ],
  },
  {
    id: 'hand', icon: 'food', name: '手を出す', short: '手出し', role: '命令はできない。変えられるのは、環境だけ',
    acts: [
      {
        len: 5.8, say: [[0, '「栄養」をまくと、食べる生き物が集まる']],
        sea: { rim: 11 }, cam: { span: 17 },
        set(s, w) {
          w.sow(70, { e: 0.06, r: 10.5 });
          s.hit = null;
          const go = (k, x, z, hue, b) =>
            (s.cast[k] = w.put(b, x, z, {
              hue,
              full: 0.3,
              th: k * 2,
              pilot: (c) => (s.hit && w.t > s.hit + 0.5 + k * 0.15 ? seek(c, 1 + Math.cos(k * 1.6) * 1.9, 0.5 + Math.sin(k * 1.6) * 1.9, Math.hypot(c.x - 1, c.z - 0.5) < 2.4 ? 0 : 0.45) : roam(x, z, 1.6, 0.14)(c)),
            }));
          go(0, -5.6, -4, ME, BODY.seer);
          go(1, 6, -5, 0.08, BODY.seer);
          go(2, -5, 6, 0.62, BODY.fin2);
          go(3, 5.8, 4.6, 0.85, BODY.seer);
        },
        tick(s, w) {
          if (!s.hit && s.T > 1.7) {
            s.hit = w.t;
            powerFood(w, 1, 0.5);
            app.R.effect(1, 1, 0.5, 16, 0.7, 0.5, 0.9, 0.3);
          }
          if (s.hit) for (const k in s.cast) ate(s, s.cast[k]);
        },
        ink(s, K, T) {
          tool(s, K, 'food', '栄養');
          const [x, y] = K.at(1, floor(1, 0.5) + 1, 0.5), [x0, y0] = s.at(0.9, 0.95), k = ease((T - 0.5) / 1.1) * (1 - ease((T - 2.3) / 0.7));
          if (T > 0.5 && T < 3) K.hand(x0 + (x - x0) * k, y0 + (y - y0) * k, { down: taps(T, 1.65, 0.35), t: T });
        },
      },
      {
        len: 5.8, say: [[0, '「日なた」でなぞると明るくなり、葉が育つ']],
        sea: { rim: 10, light: 0.06 }, cam: { span: 16.5, tall: 14 },
        set(s, w) {
          w.sow(50, { e: 0.1 });
          [[-4.6, 0.6], [0.2, 0.2], [4.8, 0.8]].forEach(([x, z], i) => {
            const c = (s.cast[i] = w.put(BODY.flower, x, z, { hue: ME, full: 0.1, cells: 7, th: i }));
            c.pick = true;
          });
          s.sun = path([[0.5, 0.1, 0.62, 0], [0.9, 0.12, 0.54, 1], [2.9, 0.88, 0.54, 1], [3.1, 0.88, 0.54, 0], [3.5, 0.95, 0.7, 0]]);
        },
        cue(s, T) {
          const f = (s.f = s.sun(T));
          if (!f.down) return;
          const g = s.ground(f);
          if (g) s.w.sea.paintLight(g.x, g.z + 0.5, 6, 0.09);
        },
        tick(s, w) {
          for (let i = 0; i < 3; i++) {
            const c = s.cast[i], lit = w.sea.light(c.x, c.z) > 0.5;
            c.res = lit ? 9 : 0;
            if (lit) c.E = Math.max(c.E, 1.2);
            if (lit && w.tick % 6 === i) s.glint(c.x + (w.rng.next() - 0.5) * 3, -3.6, c.z + (w.rng.next() - 0.5) * 3);
          }
        },
        ink(s, K) {
          tool(s, K, 'sun', '日なた');
          hand(s, K, s.f);
        },
      },
      {
        len: 7, say: [[0, '岩・潮・隕石など、道具はぜんぶで9つ']],
        sea: { rim: 12 }, cam: { span: 18 },
        set(s, w) {
          w.sow(80, { e: 0.25, spread: 0.3, r: 11.5 });
          s.n = 0;
          const P = (k, b, x, z, hue, o) => (s.cast[k] = w.put(b, x, z, { hue, full: 0.9, ...o }));
          P(0, BODY.seer, -4, 4, ME, { pilot: roam(-3, 3, 3, 0.25) });
          P(1, BODY.seer, 5, -4, 0.08, { pilot: roam(4, -3, 3.2, 0.25) });
          P(2, BODY.flower, 5.4, 5, 0.36);
          P(3, BODY.urchin, -6.4, -4.6, 0.72);
          P(4, BODY.ring2, 1, 8.5, 0.12);
          P(5, BODY.fin2, -7.6, 1, 0.62, { pilot: roam(-6.5, 2, 2, 0.22) });
        },
        tick(s, w) {
          const T = s.T, t = [0.8, 1.3, 4.6];
          if (s.n === 0 && T > t[0]) {
            s.n = 1;
            w.sea.addRock(0.6, -6.6, 2.4, w.rng);
            app.R.effect(1, 0.6, -6.6, 9, 0.4, 0.6, 0.6, 0.6);
          } else if (s.n === 1 && T > t[1]) {
            s.n = 2;
            w.sea.addRock(3.2, -8, 1.8, w.rng);
            app.R.effect(1, 3.2, -8, 8, 0.4, 0.6, 0.6, 0.6);
          } else if (s.n === 2 && T > t[2]) {
            s.n = 3;
            blast(s, w, 1, 1);
          }
          if (T > 2.2 && T < 3.8) {
            // 潮: 指の向きに、みんな流される
            for (const c of w.list) if (c.push > 0) c.vx += 0.5;
            for (let i = 0; i < w.nf; i++) w.fvx[i] += (6 - w.fvx[i]) * 0.12;
            if (w.tick % 5 === 0) app.R.effect(1, -7 + (T - 2.2) * 9, 1.5 + Math.sin(T * 5), 7, 0.5, 0.3, 0.7, 0.8);
          }
        },
        ink(s, K, T) {
          const n = T < 1.9 ? 0 : T < 4.1 ? 1 : 2;
          tool(s, K, ['rock', 'wave', 'meteor'][n], ['岩', '潮', '隕石'][n]);
          const spot = (x, z) => K.at(x, floor(x, z) + 1, z);
          if (T > 0.3 && T < 1.8) K.hand(...(T < 1.1 ? spot(0.6, -6.6) : spot(3.2, -8)), { down: taps(T, 0.75, 0.25) || taps(T, 1.25, 0.25), t: T });
          else if (T > 2 && T < 4) {
            const k = ease((T - 2.2) / 1.5), a = spot(-7, 1.5), b = spot(7, 1.5);
            K.hand(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, { down: T > 2.2 && T < 3.8, t: T });
          } else if (T > 4.2 && T < 5) K.hand(...spot(1, 1), { down: taps(T, 4.5, 0.3), t: T });
        },
      },
    ],
  },
  {
    id: 'seed', icon: 'seed', name: '種を植える', short: '種', role: '自分の生き物を、海に放す',
    acts: [
      {
        len: 6.2, say: [[0, '体のもとと「学習方針」をえらぶ']],
        sea: { rim: 9 }, cam: { span: 15, tall: 19, z: -3.6, pitch: 0.95 },
        set(s, w) {
          w.sow(26, { e: 0.3, spread: 0.4, r: 8.5 });
          s.b = -1;
          s.p = -1;
          s.pics = BODIES.map((b) => drawBody(genomeFrom(b, 0), 34));
        },
        tick(s, w) {
          if (s.b < 0 && s.T > 1.5) {
            s.b = 1;
            s.cast.a = w.put(BODIES[1], 0, 1.5, { hue: 0, th: -1.57, pilot: hold });
            app.R.effect(1, 0, 1.5, 9, 0.6, 0.9, 0.5, 0.5);
          }
          if (s.p < 0 && s.T > 3.4) s.p = 2;
        },
        ink(s, K, T) {
          const r = s.box, n = 4, w = Math.floor((r.w - 20 - (n - 1) * 6) / n), x0 = r.x + 10, y1 = r.y + 10, y2 = y1 + 64;
          const cell = (i, y, h, on) => {
            const x = x0 + i * (w + 6);
            K.rect(x - (on ? 3 : 1), y - (on ? 3 : 1), w + (on ? 6 : 2), h + (on ? 6 : 2), on ? CORAL : INK);
            K.rect(x, y, w, h, on ? '#226a86' : '#0e1c38');
            return x + w / 2;
          };
          for (let i = 0; i < n; i++) {
            const x = cell(i, y1, 52, s.b === i);
            K.img(s.pics[i], x, y1 + 20);
            K.text(BODIES[i].ja, x, y1 + 48, CREAM, FONT10, 'center');
          }
          const PS = ['eat', 'hunt', 'sun', 'roam'].map((id) => POLICIES.find((p) => p.id === id));
          PS.forEach((p, i) => K.text(p.ja, cell(i, y2, 24, s.p === i), y2 + 16, CREAM, FONT10, 'center'));
          const at = (i, y) => [x0 + i * (w + 6) + w / 2, y];
          const A = at(1, y1 + 30), C = at(2, y2 + 14), Z = s.at(0.9, 0.9);
          const k1 = ease((T - 0.4) / 0.9), k2 = ease((T - 2.3) / 0.9), k3 = ease((T - 4) / 0.8);
          const x = Z[0] + (A[0] - Z[0]) * k1 + (C[0] - A[0]) * k2 + (Z[0] - C[0]) * k3, y = Z[1] + (A[1] - Z[1]) * k1 + (C[1] - A[1]) * k2 + (Z[1] - C[1]) * k3;
          if (T > 0.4 && T < 4.7) K.hand(x, y, { down: taps(T, 1.45, 0.3) || taps(T, 3.35, 0.3), t: T });
          if (s.p >= 0 && s.cast.a) {
            const [u, v] = s.pos(s.cast.a, 2);
            K.tag('明るい所が、心地よい', u, v - 42, { edge: YEL });
          }
        },
      },
      {
        len: 5.4, say: [[0, '好きな所をタップ。10匹が生まれる']],
        sea: { rim: 12, ...SLOPE }, cam: { span: 19.5, tall: 17 },
        set(s, w) {
          w.sow(90, { e: 0.35, spread: 0.4, r: 11.5 });
          s.n = 0;
        },
        tick(s, w) {
          if (s.n || s.T < 1.7) return;
          s.n = 1;
          nest(s, w);
          for (let i = 0; i < 3; i++) app.R.effect(1, -4, 1, 14 + i * 9, 0.8 + i * 0.25, 1, 0.5, 0.5);
          w.beds.push({ x: -4, z: 1, r: 6.4, t0: w.t, t1: w.t + 240, tag: 1 });
        },
        ink(s, K, T) {
          const [x, y] = K.at(-4, floor(-4, 1) + 1, 1), [x0, y0] = s.at(0.85, 0.95), k = ease((T - 0.4) / 1.1) * (1 - ease((T - 2.4) / 0.6));
          if (T > 0.4 && T < 3) K.hand(x0 + (x - x0) * k, y0 + (y - y0) * k, { down: taps(T, 1.6, 0.35), t: T });
          if (T > 2.9) K.tag('はじめは、苗床が守ってくれる', x + 12, y - 118, { edge: '#9dff6a' });
        },
      },
      {
        len: 8.4, say: [[0, '方針を手がかりに、自分で動き方を学ぶ']],
        sea: { rim: 12, seed: 3, ...SLOPE }, cam: { span: 20.5, tall: 17, x: 1.4 },
        set(s, w) {
          w.sow(70, { e: 0.35, spread: 0.4, r: 11.5 });
          nest(s, w, true);
        },
        cue(s, T) {
          s.rate = T < 1.2 ? 1 : 7; // ここは早送り。学習の計算は本物
        },
        tick(s, w) {
          for (const c of w.list) c.E = c.Emax * 0.9;
        },
        ink(s, K, T) {
          const r = s.box, n = s.w.list.filter((c) => s.w.sea.light(c.x, c.z) > 0.45).length;
          K.tag(T < 1.2 ? '生まれたて' : `${Math.floor(s.w.t)}秒後`, r.x + 34, r.y + 8, { font: FONTB, edge: T < 1.2 ? null : YEL });
          K.out(`日なたにいる　${n}匹 / 10匹`, r.x + r.w / 2, r.y + r.h - 10, YEL, FONTB);
        },
      },
    ],
  },
  {
    id: 'life', icon: 'graph', name: 'くらし方の色', short: '色', role: '海の上の帯は、いまの割合', note: '見る人のために、あとから分けた呼び名。生き物は自分の種類を知らない。',
    acts: LIFE.map((l, i) => ({
      len: i === 3 ? 4.2 : 3.6, say: [[0, `${l.ja}：${l.long}`, l.color]],
      ...LIVES[i],
      ink(s, K, T) {
        mixBar(s, K, i, T);
        LIVES[i].ink?.(s, K, T);
      },
    })),
  },
];

// ---- くらし方の帯の写し ----
function mixBar(s, K, on, T) {
  const r = s.box, W = Math.round(r.w - 20), x0 = Math.round(r.x + 10), y = Math.round(r.y + 12), P = [0.17, 0.13, 0.32, 0.18, 0.2];
  K.rect(x0 - 1, y - 1, W + 2, 18, INK);
  let x = x0;
  LIFE.forEach((l, i) => {
    const w = i === 4 ? x0 + W - x : Math.round(W * P[i]), up = i === on ? 3 : 0;
    if (up) K.rect(x - 1, y - 4, w + 2, 24, INK);
    K.rect(x, y - up, w, 16 + up * 2, i === on || Math.sin(T * 6) > 2 ? l.color : mixHex(l.color));
    K.icon(['fang', 'shield', 'leaf', 'fast', 'food'][i], x + w / 2, y + 8, 1, INK, INK);
    if (i === on) {
      const cx = Math.round(x + w / 2);
      for (let k = 0; k < 5; k++) K.rect(cx - 4 + k, y + 22 + k, 9 - k * 2, 1, l.color);
      K.tag(l.ja, cx, y + 30, { bg: l.color, col: INK, font: FONTB });
    }
    x += w;
  });
}
const mixHex = (c) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.5 + 12).toString(16).padStart(2, '0')).join('');

// ---- 先祖の場面で使うもの ----
const kins = [];
function kinGenome(i) {
  if (!kins[i]) {
    const [, , hue, pat, c] = KIN[i];
    kins[i] = genomeFrom({ sym: 0, c }, hue);
    kins[i].s[S.PAT] = pat;
  }
  return kins[i];
}
function kinDiff(i) {
  const a = buildBody(kinGenome(i - 1)), b = buildBody(kinGenome(i)), o = [];
  for (let t = 1; t < NTYPE; t++) {
    const d = b.cnt[t] - a.cnt[t];
    if (d) o.push(!a.cnt[t] ? `${TYPE_JA[t]}が生まれた` : !b.cnt[t] ? `${TYPE_JA[t]}を失った` : `${TYPE_JA[t]}${d > 0 ? '+' : ''}${d}`);
  }
  return o.slice(0, 3).join('・') || '粒の並びが変わった';
}
// 祖先と同じ体・同じ性質（時間の場面では、本当に子を残して変わっていく）
function ancestorLike(hue) {
  const g = genomeFrom(BODIES[0], hue);
  g.s[S.EGG] = 3;
  g.s[S.INV] = 0.45;
  return g;
}
// 隕石（本物より、水そうに合わせて小さい）
function blast(s, w, x, z) {
  const R = app.R;
  for (const c of w.list) {
    const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 0.1;
    if (d < 5.2) w.kill(c, 'hand');
    else {
      c.vx += (dx / d) * 9;
      c.vz += (dz / d) * 9;
    }
  }
  for (let i = 0; i < w.nf; i++) {
    const dx = w.fx[i] - x, dz = w.fz[i] - z, d = Math.hypot(dx, dz) || 0.1, k = Math.max(0, 1 - d / 14) * 14;
    w.fvx[i] += (dx / d) * k;
    w.fvz[i] += (dz / d) * k;
    w.fvy[i] = k * 0.5;
  }
  R.flash = 0.9;
  R.view.shake = 0.8;
  R.effect(1, x, z, 40, 1.2, 1, 0.6, 0.2);
  R.effect(0, x, z, 24, 0.8, 1, 0.7, 0.4);
}

// ---- 種の場面で使うもの ----
function nest(s, w, all = false) {
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + 0.2, d = all ? 3.5 : 2.2 + (i % 3) * 1.3;
    const g = seedGenome({ body: BODIES[1], hue: 0, dep: 0.45, drives: [0, 0, 0, 2, 0, 0, 0], lr: 1, lam: 0.85 });
    const c = w.put(null, -4 + Math.cos(a) * d, 1 + Math.sin(a) * d, { g, full: 0.9, th: a * 2.3, from: all ? null : [-4, 1], pilot: all ? null : roam(-4, 1, 3.6, 0.1, 0, i % 2 ? 1 : -1) });
    c.tag = 1;
  }
}
