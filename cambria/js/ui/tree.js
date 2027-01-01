// tree.js — 系統樹。下が昔、上が今。太さは数、色はくらし方
import { app, pinGenome } from '../app.js';
import { h, icon, xbtn, btn, years, dotPx, text, clamp, FONT10, hueHex } from './dom.js';
import { LIFE, ERA_JA } from '../sim/history.js';
import { spriteURL, sprite } from './sprite.js';
import { dietBar } from './card.js';
import { sfx } from '../core/audio.js';
import { buildBody } from '../sim/genome.js';

const U = app.ui;
const imgs = new Map();
function img(g, size) {
  const u = spriteURL(g, size);
  let i = imgs.get(u);
  if (!i) {
    i = new Image();
    i.src = u;
    imgs.set(u, i);
    if (imgs.size > 400) imgs.delete(imgs.keys().next().value);
  }
  return i;
}

// 種を横のレーンに割りあてる（親に近い、あいている所）
export function layout(all, now) {
  const A = all.slice().sort((a, b) => a.t0 - b.t0);
  const lanes = new Map(); // レーン番号 → [[t0,t1],...]
  const free = (l, a, b) => {
    const q = lanes.get(l);
    return !q || q.every(([x, y]) => b < x || a > y);
  };
  const out = new Map();
  let mn = 0, mx = 0;
  for (const s of A) {
    const t1 = s.t1 < 0 ? now + 1e6 : s.t1 + 6;
    const base = s.anc && out.has(s.anc) ? out.get(s.anc) : 0;
    let l = null;
    for (let d = s.anc ? 1 : 0; d < 400 && l === null; d++) {
      const f = (s.id & 1 ? 1 : -1) * d;
      if (free(base + f, s.t0, t1)) l = base + f;
      else if (free(base - f, s.t0, t1)) l = base - f;
    }
    l ??= mx + 1;
    if (!lanes.has(l)) lanes.set(l, []);
    lanes.get(l).push([s.t0, t1]);
    out.set(s, l);
    mn = Math.min(mn, l);
    mx = Math.max(mx, l);
  }
  // 使っていないレーンをつめる
  const used = [...lanes.keys()].sort((a, b) => a - b), pos = new Map(used.map((l, i) => [l, i]));
  for (const [s, l] of out) out.set(s, pos.get(l));
  return { lane: out, n: used.length };
}

export function openTree(focus) {
  const w = app.world, H = w.hist;
  const was = app.mode;
  const cv = h('canvas.fill', { 'aria-label': '系統樹' });
  const popBox = h('div');
  const close = () => {
    el.remove();
    app.mode = was;
    app.modal = null;
    U.treeTick = null;
  };
  const sub = h('div.s', { style: { color: '#8fb4c0', 'font-weight': 400 } });
  const el = h('section.stage', null, h('div.sh', null, h('h2', null, '系統樹', sub), xbtn(close, '#f4e6bc')), cv, popBox);
  app.mode = 'tree';
  app.modal = close;
  U.over.append(el);
  sfx('open');

  let all = H.all.filter((s) => s.peak >= 5 || s.t1 < 0), L = layout(all, w.t), key = '';
  const LW = 30; // レーンの幅（ドット）
  const V = { x: 0, y: 0, sx: 1, sy: 1 };
  let W = 1, Hh = 1, sel = focus || null, first = true;
  const X = (l) => (l + 0.5) * LW * V.sx - V.x;
  const Y = (t) => Hh - 26 - t * V.sy - V.y;
  const fit = () => {
    const d = dotPx();
    W = cv.width = Math.floor(cv.clientWidth / d);
    Hh = cv.height = Math.floor(cv.clientHeight / d);
  };
  const home = () => {
    V.sx = clamp(W / (L.n * LW), 0.5, 1);
    V.sy = Math.max(0.02, (Hh - 76) / Math.max(60, w.t));
    V.x = (L.n * LW * V.sx - W) / 2;
    V.y = 0;
    const live = all.filter((s) => s.t1 < 0);
    if (L.n * LW * V.sx > W && live.length) {
      const m = live.reduce((a, s) => a + L.lane.get(s), 0) / live.length;
      V.x = (m + 0.5) * LW * V.sx - W / 2;
    }
    if (sel && L.lane.has(sel)) V.x = (L.lane.get(sel) + 0.5) * LW * V.sx - W / 2;
  };
  const wid = (n) => Math.max(1, Math.min(LW * V.sx * 0.9, Math.sqrt(n) * 1.5 * V.sx));
  const draw = () => {
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const k2 = H.all.length + ':' + H.species.length;
    if (k2 !== key) {
      key = k2;
      all = H.all.filter((s) => s.peak >= 5 || s.t1 < 0);
      const ox = sel && L.lane.has(sel) ? X(L.lane.get(sel)) : null;
      L = layout(all, w.t);
      if (ox !== null && L.lane.has(sel)) V.x += X(L.lane.get(sel)) - ox;
      sub.textContent = `下が昔、上が今。生きている種${H.species.filter((s) => s.named).length}・これまでに${H.all.length}`;
    }
    g.fillStyle = '#060a18';
    g.fillRect(0, 0, W, Hh);
    // 時代の帯
    const E = H.eras;
    for (let i = 0; i < E.length; i++) {
      const y1 = Y(E[i].t), y0 = Y(E[i + 1] ? E[i + 1].t : w.t);
      if (y1 < 0 || y0 > Hh) continue;
      g.fillStyle = i % 2 ? '#0e1c38' : '#0a1226';
      g.fillRect(0, Math.round(y0), W, Math.round(y1) - Math.round(y0));
      if (y1 - y0 > 13) text(g, ERA_JA[E[i].key], 4, Math.min(Hh - 30, y1 - 4), '#3c6d86');
    }
    // 時間の目もり
    const span = (Hh - 60) / V.sy, st = [30, 60, 120, 300, 600, 1200, 3000, 6000, 12000, 30000].find((s) => span / s < 7) || 60000;
    for (let t = 0; t <= w.t; t += st) {
      const y = Math.round(Y(t));
      if (y < 0 || y > Hh) continue;
      g.fillStyle = '#122a4c';
      for (let x = 0; x < W; x += 4) g.fillRect(x, y, 2, 1);
      text(g, years(t), W - 3, y - 2, '#566170', FONT10, 'right');
    }
    // 枝
    for (const s of all) {
      const x = X(L.lane.get(s)), y0 = Y(s.t0);
      if (s.anc && L.lane.has(s.anc)) {
        const px = X(L.lane.get(s.anc));
        if (Math.max(x, px) > -20 && Math.min(x, px) < W + 20 && y0 > -4 && y0 < Hh + 4) {
          g.fillStyle = '#3c6d86';
          g.fillRect(Math.round(Math.min(x, px)), Math.round(y0), Math.round(Math.abs(x - px)) + 1, 1);
        }
      }
    }
    for (const s of all) {
      const x = X(L.lane.get(s));
      if (x < -LW || x > W + LW) continue;
      const hs = s.hist, col = LIFE[s.life].color;
      const t1 = s.t1 < 0 ? w.t : s.t1;
      let pt = s.t0, pn = 1;
      const seg = (a, b, n) => {
        const ya = Y(a), yb = Y(b);
        if (ya < 0 || yb > Hh) return;
        const q = wid(n);
        g.fillRect(Math.round(x - q / 2), Math.round(yb), Math.max(1, Math.round(q)), Math.max(1, Math.round(ya) - Math.round(yb) + 1));
      };
      g.fillStyle = s.t1 < 0 ? col : mixInk(col);
      for (let i = 0; i < hs.length; i += 2) {
        seg(pt, hs[i], Math.max(1, (pn + hs[i + 1]) / 2));
        pt = hs[i];
        pn = hs[i + 1];
      }
      seg(pt, t1, Math.max(1, pn));
      if (s === sel) {
        g.fillStyle = '#fdfdf4';
        const q = wid(s.peak) / 2 + 2;
        g.fillRect(Math.round(x - q), Math.round(Y(t1)), 1, Math.round(Y(s.t0) - Y(t1)));
        g.fillRect(Math.round(x + q), Math.round(Y(t1)), 1, Math.round(Y(s.t0) - Y(t1)));
      }
    }
    // 姿
    const big = V.sx > 0.62;
    for (const s of all) {
      const x = X(L.lane.get(s));
      if (x < -20 || x > W + 20) continue;
      if (s.t1 < 0) {
        const y = Y(w.t);
        if (y > -30 && y < Hh + 30) {
          const q = big ? 26 : 18, im = img(liveG(w, s), q);
          if (im.complete) g.drawImage(im, Math.round(x - q / 2), Math.round(y - q - 3));
          if (big) text(g, String(s.pop), x, y - q - 5, '#f4e6bc', FONT10, 'center');
        }
      } else {
        const y = Y(s.t1);
        if (y > 0 && y < Hh) {
          g.fillStyle = '#8f92a0';
          for (const [a, b] of [[-2, -2], [-1, -1], [0, 0], [1, 1], [2, 2], [2, -2], [1, -1], [-1, 1], [-2, 2]]) g.fillRect(Math.round(x + a), Math.round(y - 4 + b), 1, 1);
        }
      }
      if (V.sy * (Math.max(0, (s.t1 < 0 ? w.t : s.t1) - s.t0)) > 34 && V.sx > 0.5) {
        const im = img(s.g, 18), y = Y(s.t0) - 20;
        if (im.complete && y > -20 && y < Hh) g.drawImage(im, Math.round(x - 9), Math.round(y));
      }
    }
  };
  const show = (s) => {
    sel = s;
    popBox.replaceChildren();
    if (!s) return;
    const d = h('div.diet'), live = w.list.find((c) => c.sp === s);
    const dt = dietBar(d, s.share);
    popBox.append(
      h(
        'div.pop',
        null,
        h('div.row', { style: { 'align-items': 'flex-start' } }, h('div.tile', null, sprite(live ? live.g : s.g, 46)), h('div.grow', null, h('b', null, s.name), ' ', h('span.chip', { style: { '--c': LIFE[s.life].color } }, LIFE[s.life].ja), h('div.s.note', null, s.t1 < 0 ? `いま${s.pop}匹（最大${s.peak}匹）` : `絶滅。${years(s.t1 - s.t0)}つづいた（最大${s.peak}匹）`), h('div.s.note', null, `${years(s.t0)}に${s.anc ? `「${s.anc.name}」から分かれた` : '生まれた'}`))),
        d,
        h('div.s', null, dt),
        h(
          'div.acts',
          { style: { 'grid-template-columns': 'repeat(3,1fr)' } },
          btn(live ? '' : '', '会いに行く', () => { if (!live) return U.toast('もう海にはいない'); close(); U.openCard(live); }, 'target'),
          btn('', '先祖', () => (live ? U.openLineage(live) : U.toast('子孫が絶えた種は、先祖をたどれない')), 'line'),
          btn('', '標本に', () => U.toast(pinGenome(live ? live.g : s.g, s.name, years(w.t)) ? '標本にした' : 'もう標本にある'), 'pin')
        ),
        xbtn(() => show(null))
      )
    );
  };
  // 操作
  const P = new Map();
  let mv = 0, pin = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    P.set(e.pointerId, [e.clientX, e.clientY]);
    mv = P.size > 1 ? 99 : 0;
    pin = null;
  });
  cv.addEventListener('pointermove', (e) => {
    const p = P.get(e.pointerId);
    if (!p) return;
    const d = dotPx(), dx = (e.clientX - p[0]) / d, dy = (e.clientY - p[1]) / d;
    p[0] = e.clientX;
    p[1] = e.clientY;
    if (P.size === 1) {
      mv += Math.abs(dx) + Math.abs(dy);
      V.x -= dx;
      V.y -= dy;
    } else if (P.size === 2) {
      const [a, b] = [...P.values()], D = Math.hypot(a[0] - b[0], a[1] - b[1]), r = cv.getBoundingClientRect();
      const mx = ((a[0] + b[0]) / 2 - r.left) / d, my = ((a[1] + b[1]) / 2 - r.top) / d;
      if (pin) zoom(D / pin.D, mx, my), (V.x -= mx - pin.mx), (V.y -= my - pin.my);
      pin = { D, mx, my };
    }
    bound();
  });
  const zoom = (k, mx, my) => {
    const l = (mx + V.x) / V.sx, t = (Hh - 26 - V.y - my) / V.sy;
    V.sx = clamp(V.sx * k, 0.12, 1.6);
    V.sy = clamp(V.sy * k, 0.004, 8);
    V.x = l * V.sx - mx;
    V.y = Hh - 26 - t * V.sy - my;
  };
  const bound = () => {
    const m = L.n * LW * V.sx;
    V.x = clamp(V.x, -W * 0.6, Math.max(0, m - W * 0.4));
    V.y = clamp(V.y, -Math.max(0, w.t * V.sy - Hh * 0.4) - 40, Hh * 0.5);
  };
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = cv.getBoundingClientRect(), d = dotPx();
    zoom(Math.exp(-e.deltaY * 0.0015), (e.clientX - r.left) / d, (e.clientY - r.top) / d);
    bound();
  }, { passive: false });
  const up = (e) => {
    if (!P.has(e.pointerId)) return;
    P.delete(e.pointerId);
    pin = null;
    if (e.type !== 'pointerup' || mv > 6 || P.size) return;
    const r = cv.getBoundingClientRect(), d = dotPx(), x = (e.clientX - r.left) / d, y = (e.clientY - r.top) / d;
    let b = null, bd = 13;
    for (const s of all) {
      const q = Math.abs(X(L.lane.get(s)) - x), y1 = Y(s.t1 < 0 ? w.t : s.t1) - (s.t1 < 0 ? 34 : 8), y0 = Y(s.t0) + 4;
      if (y < y1 || y > y0) continue;
      if (q < bd) {
        bd = q;
        b = s;
      }
    }
    sfx(b ? 'pick' : 'close');
    show(b);
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  U.treeTick = () => {
    if (first || cv.clientWidth !== W * dotPx()) {
      const a = Math.floor(cv.clientWidth / dotPx()), b = Math.floor(cv.clientHeight / dotPx());
      if (first || a !== W || b !== Hh) fit();
    }
    if (first) {
      first = false;
      home();
    }
    draw();
  };
  U.treeTick();
  if (sel) show(sel);
}
const liveG = (w, s) => {
  if (s.lg && w.t - s.lt < 20) return s.lg;
  const c = w.list.find((q) => q.sp === s);
  s.lg = c ? c.g : s.g;
  s.lt = w.t;
  return s.lg;
};
const mx = new Map();
function mixInk(c) {
  let m = mx.get(c);
  if (!m) {
    const a = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), b = [14, 28, 56];
    m = '#' + a.map((v, i) => Math.round(v * 0.45 + b[i] * 0.55).toString(16).padStart(2, '0')).join('');
    mx.set(c, m);
  }
  return m;
}
U.openTree = openTree;
export { icon, hueHex, buildBody };
