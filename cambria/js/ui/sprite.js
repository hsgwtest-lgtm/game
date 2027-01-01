// sprite.js — 体の設計図を、小さなドット絵（上から見た姿・頭が上）にする
import { buildBody, S, CORE, SKIN, FIN, EYE, FANG, SHELL, LEAF, SPINE } from '../sim/genome.js';
import { TYPE_COL, hueRamp, hex } from '../gfx/palette.js';

const INK = '#060a18';
const cache = new WeakMap();

export function drawBody(g, size) {
  const B = buildBody(g);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  // 体が入るいちばん大きい粒の大きさを選ぶ
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < B.n; i++) {
    const r = B.t[i] === SPINE || B.t[i] === FIN ? 1.9 : B.t[i] === FANG ? 1.3 : 0.6;
    x0 = Math.min(x0, B.x[i] - Math.max(0.6, -B.nx[i] * r));
    x1 = Math.max(x1, B.x[i] + Math.max(0.6, B.nx[i] * r));
    y0 = Math.min(y0, B.y[i] - Math.max(0.6, -B.ny[i] * r));
    y1 = Math.max(y1, B.y[i] + Math.max(0.6, B.ny[i] * r));
  }
  const span = Math.max(x1 - x0, y1 - y0);
  let u = Math.floor((size - 2) / span);
  u = Math.max(1, Math.min(size > 40 ? 6 : 5, u));
  // 頭（+x）を上に
  const mx = (y0 + y1) / 2, my = (x0 + x1) / 2;
  const PX = (i) => Math.round(size / 2 + (B.y[i] - mx) * u), PY = (i) => Math.round(size / 2 - (B.x[i] - my) * u);
  const ramp = hueRamp(g.s[S.HUE]).map(hex);
  const pat = g.s[S.PAT];
  const px = (x, y, w, h, col) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  const ball = (x, y, s, col) => {
    const a = Math.floor(s / 2);
    if (s <= 2) {
      px(x - a, y - a, s, s, col[1]);
      return;
    }
    px(x - a + 1, y - a, s - 2, s, col[1]);
    px(x - a, y - a + 1, s, s - 2, col[1]);
    px(x - a + 1, y - a + s - 1, s - 2, 1, col[0]);
    px(x - a + s - 1, y - a + 1, 1, s - 2, col[0]);
    px(x - a + 1, y - a + 1, s > 4 ? 2 : 1, 1, col[2]);
  };
  const ray = (i, len, col, thin) => {
    const x = PX(i), y = PY(i), dx = B.ny[i], dy = -B.nx[i], n = Math.max(2, Math.round(len * u));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const w = Math.max(1, Math.round((thin ? 0.34 : 0.62) * u * (1 - t * 0.8)));
      c.fillStyle = t > 0.66 ? col[2] : t > 0.25 ? col[1] : col[0];
      c.fillRect(Math.round(x + dx * k - w / 2), Math.round(y + dy * k - w / 2), w, w);
    }
  };
  const s = u + (u > 2 ? 1 : 0);
  // のびる器官 → 体 → 目 の順
  for (let i = 0; i < B.n; i++) {
    const t = B.t[i];
    if (t === FIN) ray(i, 1.7, TYPE_COL.fin);
    else if (t === SPINE) ray(i, 1.8, TYPE_COL.spine, true);
  }
  for (let i = 0; i < B.n; i++) {
    const t = B.t[i], x = PX(i), y = PY(i);
    if (t === SKIN || t === EYE) {
      const k = pat >= 0.25 && pat < 0.5 ? Math.sin(B.x[i] * 2.1 + pat * 20) > 0.25 : pat >= 0.5 && pat < 0.75 ? Math.sin(Math.abs(B.y[i]) * 3.2 + pat * 20) > 0.2 : false;
      ball(x, y, s, k ? [INK, ramp[0], ramp[1]] : ramp);
    } else if (t === LEAF) ball(x, y, s, TYPE_COL.leaf);
    else if (t === SHELL) ball(x, y, s, TYPE_COL.shell);
    else if (t === FANG) ray(i, 1.15, TYPE_COL.fang);
  }
  for (let i = 0; i < B.n; i++) {
    const t = B.t[i], x = PX(i), y = PY(i);
    if (t === CORE) ball(x, y, s, TYPE_COL.core);
    else if (t === EYE) {
      const a = Math.floor(s / 2);
      if (s < 3) {
        px(x - a, y - a, s, s, '#f4f7f2');
        px(x, y, 1, 1, INK);
      } else {
        px(x - a + 1, y - a, s - 2, s, '#fdfdf4');
        px(x - a, y - a + 1, s, s - 2, '#fdfdf4');
        const q = Math.max(1, Math.round(s * 0.42));
        px(Math.round(x + B.ny[i] * s * 0.22 - q / 2), Math.round(y - B.nx[i] * s * 0.22 - q / 2), q, q, INK);
      }
    }
  }
  // 暗いふち
  const d = c.getImageData(0, 0, size, size), o = new Uint8ClampedArray(d.data);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      if (o[k + 3]) continue;
      const on = (a, b) => a >= 0 && b >= 0 && a < size && b < size && o[(b * size + a) * 4 + 3];
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) {
        d.data[k] = 6;
        d.data[k + 1] = 10;
        d.data[k + 2] = 24;
        d.data[k + 3] = 255;
      }
    }
  c.putImageData(d, 0, 0);
  return cv;
}

// 同じ体の絵は使い回す（文字列のURLで返す）
export function spriteURL(g, size = 32) {
  const B = buildBody(g);
  let m = cache.get(B);
  if (!m) cache.set(B, (m = new Map()));
  const k = size + ':' + Math.round(g.s[S.HUE] * 64);
  let u = m.get(k);
  if (!u) {
    u = drawBody(g, size).toDataURL();
    m.set(k, u);
  }
  return u;
}
export function sprite(g, size = 32, cls = '') {
  const i = new Image();
  i.src = spriteURL(g, size);
  i.className = 'spr ' + cls;
  i.style.setProperty('--s', size);
  i.alt = '';
  i.draggable = false;
  return i;
}
