// parts.js — 「粒のはたらき」の台本。1種類ずつ、本当に食べる・泳ぐ・かむようすを見せる
//   動きの台本は「どこへ向かうか」だけ。かむ強さ、はね返る殻、光合成の量などは、本物の海と同じ計算で決まる
import { CORE, SKIN, FIN, EYE, FANG, SHELL, LEAF, SPINE } from '../sim/genome.js';
import { seek, head } from '../sim/tank.js';
import { app } from '../app.js';

export const B = (c, sym = 0) => ({ sym, c });
export const ME = 0.42, FOE = 0.99, PREY = 0.19; // 見本・おそう側・おそわれる側の色

const RING = [[1, 0, SKIN], [0, 1, SKIN], [-1, 0, SKIN], [-1, 1, SKIN]]; // 核を囲む6つの膜
export const BODY = {
  ring2: B([[1, 0, SKIN], [1, 1, SKIN]], 1),
  blob: B([[1, 0, SKIN], [2, 0, SKIN], [1, 1, SKIN]], 1),
  fin0: B([...RING, [1, 1, EYE]]),
  fin2: B([...RING, [1, 1, EYE], [-2, 1, FIN]]),
  fin6: B([...RING, [1, 1, EYE], [-2, 1, FIN], [-1, 2, FIN], [-3, 2, FIN]]),
  seer: B([...RING, [-2, 1, FIN], [1, 1, EYE]]),
  blind: B([...RING, [-2, 1, FIN]]),
  open: B([[1, 0, SKIN], [0, 1, SKIN], [-1, 1, SKIN], [1, 1, EYE], [0, 2, SKIN]]), // うしろがあいて、核が見えている
  eater: B([...RING, [1, 1, FANG], [-2, 1, FIN], [-1, 2, EYE], [-2, 2, SKIN]]),
  biter: B([...RING, [-2, 1, FIN], [1, 1, FANG], [-1, 2, EYE]]),
  jaws: B([...RING, [-2, 1, FIN], [1, 1, FANG], [2, 0, FANG], [-1, 2, EYE]]),
  nofin: B([...RING, [1, 1, FANG], [-1, 2, EYE]]),
  lance: B([...RING, [-2, 1, FIN], [2, 0, SKIN], [3, 0, FANG], [1, 1, EYE]]),
  armor: B([[1, 0, SKIN], [2, 0, SHELL], [1, 1, SHELL]], 1),
  heavy: B([...RING, [-2, 1, FIN], [1, 1, EYE], [2, 0, SHELL], [0, 2, SHELL], [3, 0, SHELL], [-1, 2, SHELL], [-2, 2, SHELL]]),
  flower: B([[1, 0, SKIN], [2, 0, LEAF], [1, 1, LEAF]], 1),
  drifter: B([...RING, [-2, 1, FIN], [1, 1, EYE], [0, 2, LEAF], [-1, 2, LEAF], [-1, 3, LEAF]]),
  urchin: B([[1, 0, SKIN], [1, 1, SKIN], [2, 0, SKIN], [3, 0, SPINE], [2, 1, SPINE], [1, 2, SPINE]], 1),
};

// ---- 動きの台本 ----
export const hold = (c) => {
  c.turn = Math.max(-1, Math.min(1, -c.om));
  c.thr = 0;
};
// まっすぐ右へ（はじめの列からずれない）
const lane = (c, thr) => head(c, Math.max(-0.3, Math.min(0.3, (c.z0 - c.z) * 0.3)), thr);
// 頭をふりながら、かみつく
const gnaw = (w, c, q, thr) => seek(c, q.x, q.z + (Math.hypot(q.x - c.x, q.z - c.z) < c.rad + q.rad + 0.6 ? Math.sin(w.t * 5) * 2.2 : 0), thr);
const y0 = (c) => app.R.flyOf.get(c)?.y ?? -4;
// ただよう粒が、生き物へ流れていく
const pull = (w, c, v, from = 0) => (i) => {
  if (w.t < from || c.dead) return;
  const dx = c.x - w.fx[i], dz = c.z - w.fz[i], d = Math.hypot(dx, dz) || 1;
  w.fvx[i] += ((dx / d) * v - w.fvx[i]) * 0.2;
  w.fvz[i] += ((dz / d) * v - w.fvz[i]) * 0.2;
  w.fy[i] += (1 - w.fy[i]) * 0.06;
};
// その場にとどめる
const rest = (w) => (i) => {
  w.fvx[i] *= 0.5;
  w.fvz[i] *= 0.5;
};
// 取りこんだら、光が核へ流れて「+1」
export const ate = (s, c, txt = '+1', col = '#9dff6a') => {
  if (c.dead || c.eatT <= (c.seenEat ?? 0.9)) return;
  c.seenEat = c.eatT;
  const a = Math.atan2(c.lastZ - c.z, c.lastX - c.x), x = c.x + Math.cos(a) * c.rad * 0.9, z = c.z + Math.sin(a) * c.rad * 0.9;
  s.spark(x, y0(c), z, c);
  if (txt) s.pop(txt, x, y0(c) + 1, z, col);
};
// はじめに、その粒を光らせて名前をさす
const point = (name, who, t, from = 0.55, to = 2.2, dx = 30, dy = -44) => ({
  cue: (s, T) => {
    const c = s.cast[who];
    s.w.hi = T > from && T < to ? (q, k) => (q === c && q.B.t[k] === t && Math.sin((T - from) * 13) > 0 ? 0.75 : 0) : null;
  },
  ink: (s, K, T) => {
    const c = s.cast[who];
    if (T < from || T > to || c.dead) return;
    const k = s.find(c, t);
    if (k < 0) return;
    const [x, y] = K.at(...s.cell(c, k));
    K.call(name, x, y, x + dx, y + dy, { edge: '#ff7a3c', col: '#fff27a', big: true });
  },
});
// 生き物の上の名札
const label = (s, K, c, txt, up = 1.8, o = {}) => {
  if (c.dead) return;
  const f = app.R.flyOf.get(c);
  if (!f) return;
  const [x] = K.at(f.x, f.y, f.z), [, y] = K.at(f.x, f.y + up, f.z - c.rad * 0.8);
  K.tag(txt, x, y - 14, o);
};
const HOT = { edge: '#ff7a3c' };
// ヒレのうしろにできる水のうず
const wake = (s, w, c, k = 5) => {
  if (c.thr < 0.1 || (w.tick + c.id * 2) % k) return;
  for (let i = 0; i < c.B.n; i++) {
    if (c.B.t[i] !== FIN) continue;
    const ca = Math.cos(c.th), sa = Math.sin(c.th), bx = c.B.x[i] - 1.4, by = c.B.y[i] * 1.2;
    app.R.effect(1, c.x + bx * ca - by * sa, c.z + bx * sa + by * ca, 2.4, 0.7, 0.28, 0.5, 0.56, y0(c));
  }
};
// 葉から活力が立ちのぼる
const shine = (s, w, c, k = 3) => {
  if (w.tick % k) return;
  const L = [];
  for (let i = 0; i < c.B.n; i++) if (c.B.t[i] === LEAF) L.push(i);
  const i = L[w.rng.int(L.length)], a = Math.cos(c.th), b = Math.sin(c.th);
  s.glint(c.x + c.B.x[i] * a - c.B.y[i] * b, y0(c) + 0.6, c.z + c.B.x[i] * b + c.B.y[i] * a);
};
const both = (...f) => (s, K, T) => f.forEach((g) => g(s, K, T));

const P = {
  core: point('核', 'a', CORE, 0.6, 1.9, 34, -36),
  skin: point('膜', 'a', SKIN),
  fin: point('ヒレ', 'a', FIN, 0.55, 1.9, 24, -30),
  eye: point('目', 'a', EYE, 0.55, 2, 30, -30),
  fang: point('牙', 'a', FANG, 0.55, 2, 28, -38),
  shell: point('殻', 'b', SHELL, 0.55, 2, 34, -36),
  leaf: point('葉', 'a', LEAF, 0.55, 2, 28, -34),
  spine: point('棘', 'a', SPINE, 0.55, 2, 34, -30),
};

export const PARTS = [
  {
    id: 'core', t: CORE, name: '核', role: 'ほかの粒をまとめる、体の中心',
    acts: [
      {
        len: 5.6, say: [[0, '核のまわりに粒がつながって、体になる']],
        cam: { span: 14, tall: 12 },
        set(s, w) {
          w.sow(44, { e: 0.5, r: 8.5 });
          const c = (s.cast.a = w.put(BODY.seer, 0, 0.5, { hue: ME, th: -0.5, cells: 1, full: 1, pilot: hold }));
          c.pick = true;
          c.growT = 1.9;
        },
        tick(s) {
          const c = s.cast.a;
          c.res = 9;
          c.E = 2;
        },
        cue: P.core.cue,
        ink: P.core.ink,
      },
      {
        len: 7, say: [[0, '核をこわされると、生き物は死ぬ'], [(s) => s.end && s.w.t > s.end + 0.8, '体は粒に戻り、だれかの食べ物になる']],
        cam: { span: 15.5, tall: 12, x: -0.6 },
        set(s, w) {
          s.end = 0;
          w.sow(16, { e: 0.1, r: 8.5 });
          const a = (s.cast.a = w.put(BODY.open, 2, 0.5, { hue: ME, th: -0.1, pilot: hold }));
          for (let i = 1; i < a.B.n; i++) a.hp[i] = 9;
          const b = (s.cast.b = w.put(BODY.lance, -6.6, 1, { hue: FOE, cells: 11, full: 0.3, pilot: (c) => (a.dead ? (w.t > s.end + 1.2 ? seek(c, 2.6 + Math.cos(w.t * 1.7) * 1.6, 0.5 + Math.sin(w.t * 1.7) * 1.6, 0.3) : hold(c)) : w.t > 0.9 ? seek(c, a.x, a.z, 0.5) : hold(c)) }));
          w.before = (t) => {
            if (a.dead && !s.end) {
              s.end = t;
              w.drift = pull(w, b, 1.5, t + 1.2);
            }
          };
        },
        tick: (s) => s.end && ate(s, s.cast.b, null),
        ink(s, K) {
          const a = s.cast.a;
          if (a.dead) return;
          const [x, y] = K.at(...s.cell(a, 0));
          K.call('核', x, y, x - 30, y - 40, { edge: '#ff7a3c', col: '#fff27a', big: true });
        },
      },
    ],
  },
  {
    id: 'skin', t: SKIN, name: '膜', role: '食べて、消化して、活力をためる',
    acts: [
      {
        len: 9, say: [[0, 'ただよう粒が膜にふれると、取りこまれる'], [3.4, 'おなかで消化して、活力としてためる'], [6, '粒がたまると、体が育っていく']],
        cam: { span: 14, tall: 12 },
        set(s, w) {
          const c = (s.cast.a = w.put(BODY.ring2, 0, 0.6, { hue: ME, cells: 7, full: 0.06 }));
          c.growT = 6;
          for (let i = 0; i < 20; i++) {
            const a = i * 2.4, d = 3.6 + i * 0.27;
            w.addFree(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, 0.85, 0, 0, 0, 1 + (i % 3));
          }
          w.drift = pull(w, c, 1.05, 1);
        },
        tick: (s) => ate(s, s.cast.a),
        cue: P.skin.cue,
        ink: both(P.skin.ink, (s, K, T) => T > 2.3 && s.gauge(K, s.cast.a, '活力', 3, { w: 44 })),
      },
    ],
  },
  {
    id: 'fin', t: FIN, name: 'ヒレ', role: '水をおして泳ぐ',
    acts: [
      {
        len: 7.6, say: [[0, 'ヒレで水をおして、泳ぐ'], [3.2, '多いほど速い。そのぶん活力も使う'], [5.4, 'ヒレのない体は、海底にすわって動かない']],
        cam: { span: 17 },
        set(s, w) {
          w.sow(24, { e: 0.12 });
          const go = (end) => (c) => (w.t > 2 && c.x < end ? lane(c, 0.36) : hold(c));
          [['a', BODY.fin6, -5, 5.6], ['b', BODY.fin2, 0.2, 3.2], ['c', BODY.fin0, 5, 0]].forEach(([k, b, z, end]) => {
            s.cast[k] = w.put(b, z < -3 ? -5 : -5.6, z, { hue: ME, pilot: go(end) });
            s.cast[k].z0 = z;
          });
        },
        tick(s, w) {
          wake(s, w, s.cast.a);
          wake(s, w, s.cast.b);
        },
        cue: P.fin.cue,
        ink: both((s, K, T) => {
          if (T < 2) return;
          label(s, K, s.cast.a, 'ヒレ6つ');
          label(s, K, s.cast.b, 'ヒレ2つ');
          label(s, K, s.cast.c, 'ヒレなし', 1.8, T > 5.4 ? HOT : {});
        }, P.fin.ink),
      },
    ],
  },
  {
    id: 'eye', t: EYE, name: '目', role: '遠くのものに気づく',
    acts: [
      {
        len: 8.8, say: [[0, '目のある側だけ、遠くまで見える'], [(s, T) => T > 2.6 && s.cast.a.found, 'えさを見つけて、向かっていける'], [5.8, '目がないと、すぐ近くしか分からない']],
        cam: { span: 17 },
        set(s, w) {
          const heap = (x, z) => {
            for (let i = 0; i < 13; i++) w.addFree(x + Math.cos(i * 2.4) * 0.34 * Math.sqrt(i), z + Math.sin(i * 2.4) * 0.34 * Math.sqrt(i), 0.9, 0, 0, 0, 1.5);
          };
          heap(3.2, -7);
          heap(2.6, 7.5);
          w.drift = rest(w);
          s.cast.a = w.put(BODY.seer, -5.8, -3, {
            hue: ME,
            view: 0.3,
            pilot: (c) => {
              if (w.t < 2) return hold(c);
              if (c.xo[0] || c.xe[1] > 0.12) c.found = true; // 目の範囲に、えさが入った
              if (!c.found) return lane(c, 0.24);
              if (c.ok || seek(c, 3.2, -7, 0.34) < 0.9) (c.ok = true), hold(c);
            },
          });
          s.cast.b = w.put(BODY.blind, -6, 1.7, { hue: ME, view: 0.3, pilot: (c) => (w.t < 2 || c.x > 6 ? hold(c) : lane(c, 0.28)) });
          s.cast.a.z0 = -3;
          s.cast.b.z0 = 1.7;
        },
        tick(s, w) {
          ate(s, s.cast.a);
          wake(s, w, s.cast.a);
          wake(s, w, s.cast.b);
        },
        cue: P.eye.cue,
        look(s, R, T) {
          const { a, b } = s.cast;
          R.showSight(T > 0.6 ? a : null, R.flyOf.get(a), 0);
          R.showSight(T > 0.6 ? b : null, R.flyOf.get(b), 1);
        },
        ink: both((s, K, T) => {
          if (T < 2.1) return;
          label(s, K, s.cast.a, '目あり');
          label(s, K, s.cast.b, '目なし', 1.8, T > 5.8 ? HOT : {});
        }, P.eye.ink),
      },
    ],
  },
  {
    id: 'fang', t: FANG, name: '牙', role: '相手の粒を食いちぎる',
    acts: [
      {
        len: 7.6, say: [[0, '牙が当たると、相手の粒を食いちぎる'], [4.3, 'うばった粒は、自分の体と活力になる']],
        cam: { span: 14.5, tall: 12 },
        set(s, w) {
          w.sow(18, { e: 0.08 });
          const b = (s.cast.b = w.put(BODY.blob, 3.2, 0.5, { hue: PREY, th: 0.3 }));
          s.cast.a = w.put(BODY.eater, -4.6, 0.5, { hue: ME, cells: 11, full: 0.25, pilot: (c) => (w.t < 1.8 || b.dead ? hold(c) : gnaw(w, c, b, 0.5)) });
          const a = s.cast.a;
          a.growT = 4.1;
          w.before = () => {
            if (a.gut > 0.8) (a.gut -= 0.06), (a.E += 0.06);
            if (w.t < 4) a.res = Math.min(a.res, 5);
          };
        },
        tick: (s, w) => wake(s, w, s.cast.a),
        on(s, e) {
          if (e.k === 'bite') s.pop('+1', e.x, -2, e.z, '#ff9d8a');
        },
        cue: P.fang.cue,
        ink: both(P.fang.ink, (s, K, T) => T > 2.1 && s.gauge(K, s.cast.a, '活力', 2.4, { w: 36 })),
      },
      {
        len: 5.6, say: [[0, 'ヒレで押しこむほど、深く刺さる']],
        cam: { span: 16 },
        set(s, w) {
          w.sow(18, { e: 0.08 });
          const prey = (k, x, z) => (s.cast[k] = w.put(BODY.blob, x, z, { hue: PREY, th: 0.2 }));
          const p = prey('p', 2.4, -4), q = prey('q', 2.4, 4.6);
          s.cast.a = w.put(BODY.biter, -3.4, -4, { hue: ME, pilot: (c) => (w.t < 0.9 || p.dead ? hold(c) : seek(c, p.x, p.z, 0.45)) });
          const b = (s.cast.b = w.put(BODY.nofin, -1.9, 4.6, { hue: ME }));
          // ヒレのない体は押しこめない。相手にふれたままにする
          w.before = (t) => {
            if (t > 0.9 && !q.dead) b.x += Math.max(-0.07, Math.min(0.07, (q.x - 3.7 - b.x) * 0.2));
          };
        },
        on(s, e) {
          if (e.k === 'bite') s.pop('+1', e.x, -2, e.z, '#ff9d8a');
        },
        ink(s, K) {
          label(s, K, s.cast.a, 'ヒレあり', 2.4);
          label(s, K, s.cast.b, 'ヒレなし', 2.4);
        },
      },
    ],
  },
  {
    id: 'shell', t: SHELL, name: '殻', role: 'かみつきをはね返す、かたい守り',
    acts: [
      {
        len: 8.6, say: [[0, '殻のない体は、すぐに食いちぎられる'], [4.4, '殻はかたく、かみつきをはね返す']],
        cam: { span: 16 },
        set(s, w) {
          w.sow(18, { e: 0.08 });
          const a = (s.cast.a = w.put(BODY.blob, 3, -4.3, { hue: ME, th: 0.3 }));
          const b = (s.cast.b = w.put(BODY.armor, 3, 4.2, { hue: ME, th: 0.3 }));
          const foe = (k, q, z, from) => (s.cast[k] = w.put(BODY.jaws, -5.2, z, { hue: FOE, full: 0.4, pilot: (c) => (w.t < from || q.dead || w.t < (c.back ?? 0) ? hold(c) : gnaw(w, c, q, 0.55)) }));
          const p = foe('p', a, -4.3, 0.8);
          foe('q', b, 4.2, 1.7);
          w.before = () => (p.gut = p.res = 0); // いくらでも食べられる
        },
        tick(s, w) {
          const q = s.cast.q;
          // かたい殻に当たって、はじかれる
          if (w.t - q.biteT < 0.01 && w.t > (q.ring ?? 0)) {
            q.ring = w.t + 0.5;
            q.back = w.t + 0.45;
            q.vx = -3.4;
            s.pop('カン', q.x + 2.4, -1.6, q.z, '#fff27a');
            app.R.effect(2, q.x + 2.2, q.z, 5, 0.3, 1, 0.95, 0.5, y0(q));
          }
        },
        on(s, e) {
          if (e.k === 'bite' && e.z < 0) s.pop('-1', e.x, -2, e.z, '#ff5d5d');
        },
        cue: P.shell.cue,
        ink: both((s, K, T) => {
          if (T < 2.1) return;
          label(s, K, s.cast.a, '殻なし', 2);
          label(s, K, s.cast.b, '殻あり', 2, T > 4.4 ? HOT : {});
        }, P.shell.ink),
      },
      {
        len: 5.8, say: [[0, 'でも重い。殻が多いほど、泳ぎはおそい']],
        cam: { span: 17 },
        set(s, w) {
          w.sow(22, { e: 0.1 });
          const go = (c) => (w.t > 0.9 && c.x < 5.8 ? lane(c, 0.42) : hold(c));
          [['a', BODY.seer, -3.4], ['b', BODY.heavy, 3.6]].forEach(([k, b, z]) => {
            s.cast[k] = w.put(b, -5.6, z, { hue: ME, pilot: go });
            s.cast[k].z0 = z;
          });
        },
        tick(s, w) {
          wake(s, w, s.cast.a);
          wake(s, w, s.cast.b);
        },
        ink(s, K) {
          label(s, K, s.cast.a, '殻なし');
          label(s, K, s.cast.b, '殻だらけ');
        },
      },
    ],
  },
  {
    id: 'leaf', t: LEAF, name: '葉', role: '光で活力をつくる',
    acts: [
      {
        len: 7.2, say: [[0, '光があたると、葉が活力をつくる'], [3.9, '日かげでは、ほとんど働かない']],
        sea: { shine: (x) => 0.04 + 0.96 / (1 + Math.exp((x + 0.1) * 1.6)), shafts: [[-5.4, -2, 4], [-3.4, 1, 6], [-6, 3, 3]] },
        cam: { span: 16.5, tall: 13 },
        set(s, w) {
          w.sow(18, { e: 0.1 });
          s.cast.a = w.put(BODY.flower, -4, 0.6, { hue: ME, full: 0.04, th: 0.3 });
          s.cast.b = w.put(BODY.flower, 4.1, 0.6, { hue: ME, full: 0.15, th: 0.1 });
        },
        tick: (s, w) => w.t > 1 && shine(s, w, s.cast.a),
        cue: P.leaf.cue,
        ink: both((s, K, T) => {
          if (T < 2) return;
          s.gauge(K, s.cast.a, '日なた', 2.8, { w: 44, max: 5 });
          s.gauge(K, s.cast.b, '日かげ', 2.8, { w: 44, max: 5 });
        }, P.leaf.ink),
      },
      {
        len: 6.2, say: [[0, '泳ぎまわっていると、光を集めにくい']],
        sea: { light: 1, shafts: [[-5.6, -2, 4], [-3.2, 1, 5], [3, -2, 5], [5.5, 2, 4]] },
        cam: { span: 16.5, tall: 13 },
        set(s, w) {
          w.sow(18, { e: 0.1 });
          s.cast.a = w.put(BODY.drifter, -4.4, 1, { hue: ME, full: 0.05, th: -0.4, pilot: hold });
          s.cast.b = w.put(BODY.drifter, 2.4, -1.6, {
            hue: ME,
            full: 0.05,
            pilot: (c) => {
              const a = Math.atan2(c.z - 0.8, c.x - 2.6) + 1.3;
              seek(c, 2.6 + Math.cos(a) * 2, 0.8 + Math.sin(a) * 2, 0.34);
            },
          });
          s.cast.b.spd = 3; // ずっと泳いできた体
          s.cast.b.turnP *= 2.6; // せまい水そうの中で回れるように、小回りをきかせる
        },
        tick(s, w) {
          shine(s, w, s.cast.a, 4);
          wake(s, w, s.cast.b);
        },
        ink(s, K) {
          s.gauge(K, s.cast.a, 'じっとしている', 2.4, { w: 44, max: 3.2 });
          s.gauge(K, s.cast.b, '泳ぎまわる', 2.4, { w: 44, max: 3.2 });
        },
      },
    ],
  },
  {
    id: 'spine', t: SPINE, name: '棘', role: 'ぶつかってきた相手に刺さる',
    acts: [
      {
        len: 8.4, say: [[0, '体の外へのびる、細い針'], [2.1, 'ぶつかってきた勢いで、相手に刺さる'], [(s) => s.chip, 'かみついた牙も、欠けてしまう']],
        cam: { span: 16, tall: 13 },
        set(s, w) {
          s.chip = false;
          w.sow(18, { e: 0.08 });
          const a = (s.cast.a = w.put(BODY.urchin, 2.2, 0.5, { hue: ME }));
          const foe = (k, x, z, t) =>
            (s.cast[k] = w.put(BODY.biter, x, z, {
              hue: FOE,
              full: 0.6,
              th: Math.atan2(a.z - z, a.x - x),
              pilot: (c) => {
                if (w.t < t) return hold(c);
                if (c.torn > 1) c.run = true;
                if (c.run) return head(c, Math.atan2(c.z - a.z, c.x - a.x), 0.55);
                seek(c, a.x, a.z, 0.8);
              },
            }));
          foe('p', -5.6, -3.4, 2).growT = 99;
          foe('q', -5.4, 5, 4.4).growT = 99;
        },
        on(s, e) {
          if (e.k !== 'bite') return;
          const fang = e.t === FANG;
          if (fang) s.chip = true;
          s.pop(fang ? '牙が欠けた' : '-1', e.x, -2, e.z, fang ? '#fff27a' : '#ff5d5d', fang ? { dur: 1.3 } : {});
          app.R.effect(2, e.x, e.z, 4, 0.35, 0.85, 0.5, 1);
        },
        cue: P.spine.cue,
        ink: P.spine.ink,
      },
    ],
  },
  {
    id: 'sea', t: 8, name: 'ただよう粒', short: '海', role: '生き物の食べ物で、体の材料', note: '海にある粒の数は、いつも同じ。食べるとは粒をうばうこと、死ぬとは粒に戻ること。',
    acts: [
      {
        len: 10, say: [[0, '黄緑は、活力のある粒。これが食べ物'], [3.5, '食べられるとからっぽ。日なたで回復する'], [6.9, 'もも色は、ちぎれた体の粒。いずれ元に戻る']],
        cam: { span: 16.5, tall: 13.5 },
        sea: { shine: (x) => 0.3 + 0.7 / (1 + Math.exp((x + 3.2) * 1.4)), shafts: [[-6.4, -2, 3], [-5, 2, 5]] },
        set(s, w) {
          const a = (s.cast.a = w.put(BODY.seer, -2.6, 2.6, {
            hue: ME,
            th: -0.5,
            pilot: (c) => {
              if (w.t < 1.6) return hold(c);
              // いちばん近い、活力のある粒へ
              let b = -1, bd = 1e9;
              for (let i = 0; i < w.nf; i++) {
                if (w.fe[i] < 0.4 || w.fk[i] || w.fx[i] < -2.5) continue;
                const d = Math.hypot(w.fx[i] - c.x, w.fz[i] - c.z);
                if (d < bd) (bd = d), (b = i);
              }
              if (b >= 0 && w.t < 6.4) seek(c, w.fx[b], w.fz[b], 0.34);
              else hold(c);
            },
          }));
          s.cast.b = w.put(BODY.fin0, 4.8, 3.6, { hue: PREY, th: 2.6 });
          for (let i = 0; i < 15; i++) w.addFree(2.9 + Math.cos(i * 2.4) * Math.sqrt(i + 0.5) * 0.95, -3.2 + Math.sin(i * 2.4) * Math.sqrt(i + 0.5) * 0.72, 0.85, 0, 0, 0, 1.5);
          w.before = (t) => {
            a.res = 99; // もう育ちきっているので、活力だけをもらう
            a.gut = 0;
            if (t > 6.9 && !s.cast.b.dead) w.kill(s.cast.b, 'hand');
          };
          w.drift = (i) => {
            const e = w.fe[i];
            if (w.fk[i]) {
              w.fe[i] = Math.max(0.1, e - 0.012); // もも色の粒は、だんだん色を失う
              w.fvx[i] *= 0.98;
              w.fvz[i] *= 0.98;
              return;
            }
            w.fvx[i] *= 0.6;
            w.fvz[i] *= 0.6;
            if (w.t < 3.5) return;
            if (e < 0.3 && w.fx[i] > -4.6 + (i % 5) * 0.5) w.fvx[i] = -3.2 - (i % 3) * 0.6;
            else if (w.fx[i] < -2.4 && e < 0.8) w.fe[i] = e + 0.016;
          };
        },
        tick: (s) => ate(s, s.cast.a),
        ink(s, K, T) {
          const w = s.w, tip = (i, t, dx, dy, o) => {
            if (i < 0) return;
            const [x, y] = K.at(w.fx[i], app.R.bed.floorY(w.fx[i], w.fz[i]) + w.fy[i], w.fz[i]);
            K.call(t, x, y, x + dx, y + dy, o);
          };
          const find = (f) => {
            let b = -1, v = 1e9;
            for (let i = 0; i < w.nf; i++) if (f(i) && w.fz[i] < v) (v = w.fz[i]), (b = i);
            return b;
          };
          // からっぽの粒は小さくて暗いので、まるで囲む
          if (T > 3.7 && T < 6.8)
            for (let i = 0; i < w.nf; i++) {
              if (w.fe[i] > 0.3 || w.fk[i]) continue;
              const [x, y] = K.at(w.fx[i], app.R.bed.floorY(w.fx[i], w.fz[i]) + w.fy[i], w.fz[i]);
              K.ring(x, y, 4, '#8fb4c0');
            }
          if (T > 0.5 && T < 3.3) tip(find((i) => w.fe[i] > 0.5), '活力のある粒', 10, -34, { edge: '#9dff6a' });
          if (T > 3.9 && T < 5.4) tip(find((i) => w.fe[i] < 0.3 && !w.fk[i] && w.fx[i] < s.cast.a.x - 2.2), 'からっぽの粒', -6, 30, { edge: '#8fb4c0' });
          if (T > 5.5 && T < 6.8) tip(find((i) => w.fx[i] < -2.4 && w.fe[i] > 0.35), '日なたで回復', 30, -34, { edge: '#fff27a' });
          if (T > 7.3 && T < 9.7) tip(find((i) => w.fk[i]), 'ちぎれた体の粒', 0, -38, { edge: '#ff8f80' });
        },
      },
    ],
  },
];
