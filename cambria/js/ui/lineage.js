// lineage.js — 先祖をたどる。最初の祖先から今の1匹まで、粒が集まって形を変えていくようすを見る
import { app } from '../app.js';
import { h, icon, xbtn, btn, years, dragX, clamp } from './dom.js';
import { pushMorph } from '../gfx/specimen.js';
import { buildBody, distance, nConn, NTYPE, TYPE_JA, S, MUT_JA, SYM_JA } from '../sim/genome.js';
import { cellList } from './card.js';
import { sfx } from '../core/audio.js';

const U = app.ui;

// 体が変わった世代だけを、見やすい数にしぼる
export function keyframes(chain, max = 64) {
  const K = [chain[0]];
  for (let i = 1; i < chain.length; i++) {
    const a = K[K.length - 1], b = chain[i];
    const A = buildBody(a.g), B = buildBody(b.g);
    if (A === B) continue;
    let same = A.n === B.n;
    if (same) for (let k = 0; k < A.n && same; k++) if (A.q[k] !== B.q[k] || A.r[k] !== B.r[k] || A.t[k] !== B.t[k]) same = false;
    if (!same) K.push(b);
  }
  const last = chain[chain.length - 1];
  if (K[K.length - 1] !== last && buildBody(K[K.length - 1].g) !== buildBody(last.g)) K.push(last);
  while (K.length > max) {
    // 変化のいちばん小さい所から間引く
    let bi = -1, bd = 1e9;
    for (let i = 1; i < K.length - 1; i++) {
      const d = distance(K[i - 1].g, K[i + 1].g) + Math.random() * 0.01;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    K.splice(bi, 1);
  }
  return K;
}

function diffText(a, b) {
  const A = buildBody(a), B = buildBody(b), out = [];
  for (let t = 1; t < NTYPE; t++) {
    const d = B.cnt[t] - A.cnt[t];
    if (!d) continue;
    if (!A.cnt[t]) out.push(`${TYPE_JA[t]}が生まれた`);
    else if (!B.cnt[t]) out.push(`${TYPE_JA[t]}を失った`);
    else out.push(`${TYPE_JA[t]}${d > 0 ? '+' : ''}${d}`);
  }
  if (a.sym !== b.sym) out.push(SYM_JA[b.sym] + 'に');
  return out.length ? out.slice(0, 4).join('・') : '粒の並びが変わった';
}

export function openLineage(c, rec) {
  const w = app.world;
  const chain = w.hist.ancestry(rec ? { rec } : c).filter((r) => r.g);
  const K = keyframes(chain);
  const wasMode = app.mode;
  let u = 0, play = true, hold = 0.6, last = -1;
  const N = K.length - 1;
  const name = (c && c.sp.name) || (rec && rec.sp && rec.sp.name) || '名前のない系統';
  const t1 = h('b'), t2 = h('div.s', { style: { color: '#8fb4c0' } }), t3 = h('div'), cells = h('div');
  const bar = h('div.range', { role: 'slider', 'aria-label': '世代' }), fill = h('u'), knob = h('i');
  // 器官が生まれた所に印
  bar.append(fill);
  for (let i = 1; i <= N; i++) {
    const A = buildBody(K[i - 1].g), B = buildBody(K[i].g);
    for (let t = 2; t < NTYPE; t++)
      if (!A.cnt[t] && B.cnt[t]) {
        bar.append(h('em', { style: { left: (i / N) * 100 + '%' } }));
        break;
      }
  }
  bar.append(knob);
  const bp = h('button', { type: 'button', 'aria-label': '再生', style: { width: '44px', height: '44px', display: 'grid', 'place-items': 'center' }, onclick: () => { sfx('tap'); if (!play && u >= N) u = 0; play = !play; ui(); } }, icon('pause', '#f4e6bc'));
  const close = () => {
    el.remove();
    app.mode = wasMode;
    app.scene = null;
    app.modal = null;
    const v = app.R.view;
    Object.assign(v, keep);
    v.jump();
    U.root.classList.remove('hide');
  };
  const el = h(
    'section#lin.stage.clear',
    null,
    h('div.sh', null, h('h2', null, `${name}のあゆみ`, h('div.s', { style: { color: '#8fb4c0', 'font-weight': 400 } }, `最初の祖先から第${K[N].gen}世代まで・体の変化${N}回`)), xbtn(close, '#f4e6bc')),
    h('div.ft', null, h('div.stepinfo', null, t1, t2, t3, cells), h('div.row', null, bp, bar))
  );
  const ui = () => {
    const i = Math.min(N, Math.round(u));
    bp.replaceChildren(icon(play ? 'pause' : 'play', '#f4e6bc'));
    fill.style.width = knob.style.left = (N ? u / N : 1) * 100 + '%';
    if (i === last) return;
    last = i;
    const r = K[i], B = buildBody(r.g);
    t1.textContent = i === 0 ? 'すべての祖先' : `第${r.gen}世代`;
    t2.textContent = `${years(r.t)}・粒${B.n}・脳のつながり${r.alive ? nConn(r.g) : r.conn}本`;
    t3.textContent = i === 0 ? '核1つと膜3つ。指示も本能もない' : diffText(K[i - 1].g, r.g);
    cells.replaceChildren(cellList(B, r.g.s[S.HUE]));
    if (i) sfx('morph', (i * 2) % 24);
  };
  dragX(bar, (p, ty) => {
    play = false;
    u = p * N;
    if (ty === 'pointerup') u = Math.round(u);
    ui();
  });
  const v = app.R.view;
  const keep = { tx: v.tx, ty: v.ty, tz: v.tz, td: v.td, tyaw: v.tyaw, tpitch: v.tpitch, toff: v.toff };
  Object.assign(v, { tx: 0, ty: 0, tz: 0, td: 46, tyaw: 0.3, tpitch: 0.8, toff: 0.1 });
  v.jump();
  app.mode = 'lineage';
  app.modal = close;
  U.news.replaceChildren();
  U.root.classList.add('hide');
  U.over.append(el);
  sfx('open');
  let spin = 1.2, rad = 4;
  app.scene = {
    drag(du, dv) {
      v.tyaw -= du * 4;
      v.tpitch = clamp(v.tpitch + dv * 3, 0.25, 1.5);
    },
    pinch(k) {
      v.td = clamp(v.td * k, 22, 130);
      this.man = true;
    },
    frame(dt, R) {
      if (play) {
        if (hold > 0) hold -= dt;
        else {
          const sp = clamp(N / 14, 0.9, 3.2);
          const a = Math.floor(u);
          u = Math.min(N, u + dt * sp);
          if (Math.floor(u) !== a) {
            u = Math.floor(u);
            hold = clamp(9 / N, 0.1, 0.7);
          }
          if (u >= N) play = false;
        }
        ui();
      }
      spin += dt * 0.35;
      const i = Math.min(N, Math.floor(u)), f = u - i;
      const g0 = K[i].g, g1 = K[Math.min(N, i + 1)].g;
      const want = Math.max(buildBody(g0).rad, buildBody(g1).rad);
      rad += (want - rad) * Math.min(1, dt * 3);
      if (!this.man) v.td = 24 + rad * 9;
      const C = R.cloud;
      C.begin();
      pushMorph(C, g0, g1, f, { th: -1.57 + spin, time: R.time, id: 0.5 });
      C.end(30);
      R.render(null, 1, dt);
    },
  };
  ui();
}
U.openLineage = openLineage;
export { MUT_JA, btn };
