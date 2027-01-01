// palette.js — 画面に使う色は、ここで決めた64色だけ（ドット絵のまとまりを出す）
const srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export function oklch(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    c01(srgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    c01(srgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    c01(srgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}
const lin = (x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
function oklab(r, g, b) {
  r = lin(r);
  g = lin(g);
  b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
export const hex = (c) => '#' + c.map((v) => Math.round(c01(v) * 255).toString(16).padStart(2, '0')).join('');
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// 海（深い紺→浅瀬の青緑）, 砂, 岩, 白黒
const BASE = [
  '#060a18', '#0a1226', '#0e1c38', '#122a4c', '#173a60', '#1c4f74', '#226a86', '#2f8a98', '#4fb0a8',
  '#3a2a2e', '#5c443c', '#856850', '#b29468', '#dcc48c', '#f4e6bc',
  '#1e2433', '#343d4e', '#566170', '#8792a0', '#c2ccd2', '#fdfdf4',
].map((h) => h.slice(0, 7));
const HUES = [18, 42, 68, 98, 132, 158, 192, 230, 262, 295, 325, 352];
const TONES = [
  [0.4, 0.105],
  [0.6, 0.155],
  [0.78, 0.15],
];
export const PALETTE = [...BASE.map(rgb)];
for (const h of HUES) for (const [L, C] of TONES) PALETTE.push(oklch(h > 80 && h < 120 ? L + 0.06 : L, C, h));
// あざやかな光の色
PALETTE.push(rgb('#fff27a'), rgb('#ff7a3c'), rgb('#ff3f5e'), rgb('#9dff6a'), rgb('#6af0ff'), rgb('#ffd2e4'), rgb('#e9ffb8'));

// 32×32×32 の早見表（どの色も、いちばん近い64色に置きかえる）
export function buildLUT() {
  const N = 32, lab = PALETTE.map((c) => oklab(...c));
  const data = new Uint8Array(N * N * N * 4);
  for (let b = 0; b < N; b++)
    for (let g = 0; g < N; g++)
      for (let r = 0; r < N; r++) {
        const c = oklab(r / 31, g / 31, b / 31);
        let bi = 0, bd = 9;
        for (let k = 0; k < lab.length; k++) {
          const q = lab[k];
          const d = (c[0] - q[0]) ** 2 * 1.3 + (c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2;
          if (d < bd) {
            bd = d;
            bi = k;
          }
        }
        const o = (g * N * N + b * N + r) * 4;
        const p = PALETTE[bi];
        data[o] = Math.round(p[0] * 255);
        data[o + 1] = Math.round(p[1] * 255);
        data[o + 2] = Math.round(p[2] * 255);
        data[o + 3] = 255;
      }
  return data; // 幅 1024（b×32+r）、高さ 32（g）
}

// 種の色（0..1）→ 表示の色あい。暗・中・明の3段
export function hueRamp(h) {
  const a = (h * 360 + 20) % 360;
  const y = a > 75 && a < 125 ? 0.05 : 0;
  return [oklch(0.42 + y, 0.11, a - 14), oklch(0.66 + y, 0.145, a), oklch(0.84 + y * 0.6, 0.1, a + 12)];
}
// 粒の種類ごとの色（膜だけは種の色になる）
export const TYPE_COL = {
  core: ['#b8452e', '#ffb13c', '#fff2a8'],
  fin: ['#1f6f9a', '#45c4e8', '#c8f6ff'],
  eye: ['#8fa0b0', '#f4f7f2', '#ffffff'],
  fang: ['#a82540', '#f0e8dc', '#ffffff'],
  shell: ['#6b4a2c', '#c9944a', '#f4d89a'],
  leaf: ['#1f6b3a', '#46b04a', '#b4ec6a'],
  spine: ['#54307e', '#a86ad8', '#f0ccff'],
};
export const TYPE_RGB = [null, null, TYPE_COL.fin, TYPE_COL.eye, TYPE_COL.fang, TYPE_COL.shell, TYPE_COL.leaf, TYPE_COL.spine].map((a) => (a ? a.map(rgb) : null));
TYPE_RGB[0] = TYPE_COL.core.map(rgb);
