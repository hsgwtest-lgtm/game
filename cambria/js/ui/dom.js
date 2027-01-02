// dom.js — 画面部品をつくる小道具
import { icon } from './icons.js';
import { hueRamp, hex } from '../gfx/palette.js';
import { sfx } from '../core/audio.js';

export function h(spec, props, ...kids) {
  const [tag, ...rest] = spec.split(/(?=[.#])/);
  const e = document.createElement(tag || 'div');
  for (const r of rest) r[0] === '.' ? e.classList.add(r.slice(1)) : (e.id = r.slice(1));
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    kids.unshift(props);
    props = null;
  }
  for (const k in props || {}) {
    const v = props[k];
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const s in v) e.style.setProperty(s, v[s]);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}
export const btn = (cls, label, fn, ic, c1, c2) =>
  h('button.btn' + cls, { type: 'button', onclick: (ev) => (sfx('tap'), fn(ev)) }, ic ? icon(ic, c1 || '#0a1226', c2 || '#c9542a') : null, label ? h('span', null, label) : null);
export const xbtn = (fn, c = '#0a1226') => h('button.x', { type: 'button', 'aria-label': 'とじる', onclick: () => (sfx('close'), fn()) }, icon('x', c));

// 時間: 海の1秒 = 1万年
export function years(t) {
  const m = Math.floor(t);
  if (m < 10000) return `${m.toLocaleString('ja-JP')}万年`;
  return `${(m / 10000).toFixed(2)}億年`;
}
export const hueHex = (v) => hex(hueRamp(v)[1]);
export const hueHex3 = (v) => hueRamp(v).map(hex);
export const pct = (v) => Math.round(v * 100) + '%';
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 画面のドットに合わせたキャンバス（1ドット = CSS の --d）
export function dotCanvas(cv, hDots) {
  const d = dotPx();
  const w = Math.max(40, Math.floor(cv.clientWidth / d)), H = hDots || Math.max(20, Math.floor(cv.clientHeight / d));
  if (cv.width !== w) cv.width = w;
  if (cv.height !== H) cv.height = H;
  if (hDots) cv.style.height = `calc(${hDots} * var(--d))`;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  return g;
}
let D = 1.3333;
export const setDot = (v) => {
  D = v;
  document.documentElement.style.setProperty('--d', v + 'px');
};
export const dotPx = () => D;
// キャンバスのドット文字
export const FONT = '12px PM12,monospace', FONT10 = '10px PM10,PM12,monospace', FONTB = 'bold 12px PM12,monospace';
// 文字のふちがにじまないように、いちど小さな絵にして、点のあり・なしをはっきりさせてから置く（同じ文字は使い回す）
const stamps = new Map();
const BASE = 15;
function stamp(s, font, col) {
  const k = font + col + '|' + s;
  let c = stamps.get(k);
  if (c) return c;
  if (stamps.size > 700) stamps.clear();
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  g.font = font;
  const w = Math.round(g.measureText(s).width);
  cv.width = w + 4;
  cv.height = 20;
  g.font = font; // 大きさを変えると、設定が消える
  g.textBaseline = 'alphabetic';
  g.fillText(s, 2, BASE);
  const d = g.getImageData(0, 0, cv.width, 20), q = d.data;
  for (let i = 3; i < q.length; i += 4) q[i] = q[i] > 115 ? 255 : 0;
  g.putImageData(d, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = col;
  g.fillRect(0, 0, cv.width, 20);
  c = { cv, w };
  stamps.set(k, c);
  return c;
}
export function text(g, s, x, y, col, font = FONT10, align = 'left') {
  s = String(s);
  if (!s) return;
  const c = stamp(s, font, col);
  g.drawImage(c.cv, Math.round(x) - 2 - (align === 'center' ? Math.round(c.w / 2) : align === 'right' ? c.w : 0), Math.round(y) - BASE);
}
export function line(g, x0, y0, x1, y1, col, w = 1) {
  // にじまない線（ドットを1つずつ打つ）
  g.fillStyle = col;
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx - dy, n = 0;
  const o = w >> 1;
  while (n++ < 3000) {
    g.fillRect(x0 - o, y0 - o, w, w);
    if (x0 === x1 && y0 === y1) break;
    const q = e * 2;
    if (q > -dy) {
      e -= dy;
      x0 += sx;
    }
    if (q < dx) {
      e += dx;
      y0 += sy;
    }
  }
}
// 横にすべらせるつまみ
export function dragX(el, fn) {
  const at = (ev) => {
    const r = el.getBoundingClientRect();
    fn(clamp((ev.clientX - r.left) / r.width, 0, 1), ev.type);
  };
  el.addEventListener('pointerdown', (ev) => {
    el.setPointerCapture(ev.pointerId);
    at(ev);
    ev.preventDefault();
  });
  el.addEventListener('pointermove', (ev) => {
    if (el.hasPointerCapture(ev.pointerId)) at(ev);
  });
  el.addEventListener('pointerup', at);
}
export { icon };
