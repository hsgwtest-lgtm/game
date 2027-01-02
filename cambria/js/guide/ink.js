// ink.js — 説明の上に重ねる、ドットの書きこみ（名札・引き出し線・目もり・指・ボタン）
import { h, dotPx, text, line, FONT, FONT10, FONTB } from '../ui/dom.js';
import { iconCanvas } from '../ui/icons.js';

const INK = '#0a1226', CREAM = '#f4e6bc';
const HAND = [
  '.....##........',
  '....#++#.......',
  '....#++#.......',
  '....#++#.......',
  '....#++###.....',
  '....#++#++##...',
  '.##.#++#++#+##.',
  '#++##++++++#++#',
  '#+++#+++++++++#',
  '.#++#+++++++++#',
  '..#++++++++++o#',
  '..#+++++++++oo#',
  '...#+++++++oo#.',
  '...#++++++ooo#.',
  '....#oooooo##..',
  '....#########..',
];

export class Ink {
  constructor() {
    this.cv = h('canvas.ink', { 'aria-hidden': 'true' });
    this.g = this.cv.getContext('2d');
    this.size();
  }
  size() {
    const d = (this.d = dotPx());
    this.W = this.cv.width = Math.ceil(innerWidth / d);
    this.H = this.cv.height = Math.ceil(innerHeight / d);
    this.cv.style.width = this.W * d + 'px';
    this.cv.style.height = this.H * d + 'px';
    this.g.imageSmoothingEnabled = false;
  }
  begin(view) {
    this.v = view;
    this.g.clearRect(0, 0, this.W, this.H);
    this.g.globalAlpha = 1;
  }
  // 海の位置 → 画面のドット
  at(x, y, z) {
    const q = this.v.project(x, y, z);
    return [(q.u * innerWidth) / this.d, (q.v * innerHeight) / this.d];
  }
  rect(x, y, w, hh, c) {
    this.g.fillStyle = c;
    this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(hh));
  }
  text(s, x, y, col = CREAM, font = FONT10, align = 'left') {
    text(this.g, s, x, y, col, font, align);
  }
  // ふちどりのある文字
  out(s, x, y, col = CREAM, font = FONT10, align = 'center', ink = INK) {
    const g = this.g;
    x = Math.round(x);
    y = Math.round(y);
    for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) text(g, s, x + a, y + b, ink, font, align);
    text(g, s, x, y, col, font, align);
  }
  wide(s, font = FONT10) {
    this.g.font = font;
    return Math.ceil(this.g.measureText(s).width);
  }
  // 名札（中心 x、上 y）
  tag(s, x, y, { bg = INK, col = CREAM, font = FONT10, edge = null, icon = null, ink = INK } = {}) {
    const big = font !== FONT10, H = big ? 17 : 14, iw = icon ? 12 : 0, w = this.wide(s, font) + 8 + iw, x0 = Math.round(Math.max(2, Math.min(this.W - w - 2, x - w / 2)));
    y = Math.round(y);
    if (edge) {
      this.rect(x0 - 2, y - 1, w + 4, H + 2, INK);
      this.rect(x0 - 1, y - 2, w + 2, H + 4, INK);
      this.rect(x0 - 1, y, w + 2, H, edge);
      this.rect(x0, y - 1, w, H + 2, edge);
    }
    this.rect(x0, y, w, H, bg);
    if (icon) this.g.drawImage(iconCanvas(icon, ink === INK && bg === INK ? CREAM : ink, '#ff7a3c'), x0 + 3, y + Math.floor((H - 12) / 2));
    text(this.g, s, x0 + 4 + iw + (icon ? 1 : 0), y + (big ? 13 : 11), col, font, 'left');
    return { x: x0, y, w, h: H };
  }
  // 引き出し線つきの名札。(px, py) をさし、(x, y) に札を置く
  call(s, px, py, x, y, o = {}) {
    if (o.big) o = { font: FONTB, ...o };
    const up = y < py, c = o.line || o.edge || CREAM, y1 = up ? y + (o.big ? 18 : 15) : y - 1;
    line(this.g, px, py, x, y1, INK, 3);
    line(this.g, px, py, x, y1, c, 1);
    this.rect(px - 2, py - 2, 5, 5, INK);
    this.rect(px - 1, py - 1, 3, 3, c);
    return this.tag(s, x, y, o);
  }
  // 目もり（0〜1）
  bar(x, y, v, { w = 26, col = '#ff7a3c', label = null } = {}) {
    x = Math.round(x - w / 2);
    y = Math.round(y);
    this.rect(x - 1, y, w + 2, 5, INK);
    this.rect(x, y - 1, w, 7, INK);
    this.rect(x, y + 1, w, 3, '#173a60');
    this.rect(x, y + 1, Math.round(w * Math.max(0, Math.min(1, v))), 3, col);
    if (label) this.out(label, x + w / 2, y - 3, CREAM);
  }
  // 指。(x, y) が指先
  hand(x, y, { down = false, flip = false, t = 0 } = {}) {
    x = Math.round(x);
    y = Math.round(y);
    if (down) {
      const q = (t * 2.2) % 1;
      this.ring(x, y, 7, INK, 3);
      this.ring(x, y, 7, '#fff27a', 2);
      this.ring(x, y, 9 + q * 9, '#fff27a');
    }
    const g = this.g, k = 2, o = down ? -1 : 4;
    for (let j = 0; j < HAND.length; j++)
      for (let i = 0; i < 15; i++) {
        const c = HAND[j][i];
        if (c === '.') continue;
        g.fillStyle = c === '#' ? INK : c === 'o' ? '#dcc48c' : '#fdfdf4';
        g.fillRect(x + (flip ? 5.5 - i : i - 6.5) * k, y + j * k + o, k, k);
      }
  }
  ring(x, y, r, c, w = 1) {
    const g = this.g, n = Math.max(12, Math.round(r * 5));
    g.fillStyle = c;
    let lx = null, ly = null;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, u = Math.round(x + Math.cos(a) * r), v = Math.round(y + Math.sin(a) * r);
      if (u === lx && v === ly) continue;
      g.fillRect(u, v, w, w);
      lx = u;
      ly = v;
    }
  }
  // 点線の道すじ
  dots(x0, y0, x1, y1, c, { gap = 4, t = 0, size = 2 } = {}) {
    const l = Math.hypot(x1 - x0, y1 - y0), g = this.g;
    g.fillStyle = c;
    for (let s = (t * 10) % gap; s < l; s += gap) g.fillRect(Math.round(x0 + ((x1 - x0) * s) / l), Math.round(y0 + ((y1 - y0) * s) / l), size, size);
  }
  arrow(x0, y0, x1, y1, c, w = 3) {
    const a = Math.atan2(y1 - y0, x1 - x0), g = this.g;
    for (const [q, k] of [[INK, w + 2], [c, w]]) {
      line(g, x0, y0, x1, y1, q, k);
      for (const s of [2.45, -2.45]) line(g, x1, y1, x1 + Math.cos(a + s) * 7, y1 + Math.sin(a + s) * 7, q, k);
    }
  }
  icon(name, x, y, k = 1, c1 = CREAM, c2 = '#ff7a3c') {
    this.g.drawImage(iconCanvas(name, c1, c2), Math.round(x - 6 * k), Math.round(y - 6 * k), 12 * k, 12 * k);
  }
  img(cv, x, y, k = 1) {
    this.g.drawImage(cv, Math.round(x - (cv.width * k) / 2), Math.round(y - (cv.height * k) / 2), cv.width * k, cv.height * k);
  }
}
export { INK, CREAM, FONT, FONT10, FONTB };
