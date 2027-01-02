// particon.js — 粒1種類ずつの絵（12×12 のドット絵）。海での見た目に合わせてある
//   k=ふち a=暗い b=ふつう c=明るい w=白 s=白のかげ
import { TYPE_COL, hueRamp, hex } from '../gfx/palette.js';

const P = [
  // 核
  ['....kkkk....', '..kkaaaakk..', '.kaabbbbaak.', '.kabbccbbak.', 'kaabccccbaak', 'kabccwwccbak', 'kabccwwccbak', 'kaabccccbaak', '.kabbccbbak.', '.kaabbbbaak.', '..kkaaaakk..', '....kkkk....'],
  // 膜
  ['....kkkk....', '..kkbbbbkk..', '.kbcccbbbbk.', '.kbcccbbbbk.', 'kbbccbbbbbak', 'kbbbbbbbbbak', 'kbbbbbbbbbak', 'kbbbbbbbbaak', '.kbbbbbbaak.', '.kabbbbaaak.', '..kkaaaakk..', '....kkkk....'],
  // ヒレ
  ['........kkk.', '......kkccck', '....kkccccbk', '...kcccbbbk.', '..kccbbbbk..', '..kcbbbbbk..', '.kbbbbbbk...', '.kbbbbkk....', 'kabbbk......', 'kaabk.......', '.kkk........', '............'],
  // 目
  ['....kkkk....', '..kkwwwwkk..', '.kwwwwwwwwk.', '.kwwwkkkwwk.', 'kwwwkkkkkwwk', 'kwwwkwwkkwwk', 'kwwwkwwkkwsk', 'kwwwkkkkkwsk', '.kwwwkkkwsk.', '.kwwwwwwssk.', '..kksssskk..', '....kkkk....'],
  // 牙
  ['..........kk', '.........kck', '........kcck', '.......kccbk', '......kccbk.', '.....kccbbk.', '....kccbbk..', '...kcbbbbk..', '..kabbbbk...', '.kaaabbk....', '.kaaaak.....', '..kkkk......'],
  // 殻
  ['....kkkk....', '..kkcccckk..', '.kccccccbbk.', 'kccccbbbbbbk', 'kccbbbbbbbak', 'kcbbkkkkbbak', 'kcbkbbbbkbak', 'kbbbbbbbbbak', 'kbbkkkkkkaak', '.kbbbbbbaak.', '..kkaaaakk..', '....kkkk....'],
  // 葉
  ['.....kkkk...', '...kkcccbk..', '..kcccbbbk..', '.kkkbbbbakkk', 'kcccbkkkkccb', 'kccbbbkcccbk', 'kcbbbbkccbbk', 'kbbbbakbbbak', '.kbbakkbbak.', '..kkkcbkkk..', '....kbbak...', '.....kkk....'],
  // 棘
  ['..........kk', '.........kck', '........kck.', '.......kcbk.', '......kcbk..', '.....kcbk...', '....kbbk....', '...kbbk.....', '..kabbk.....', '.kaabk......', '.kaak.......', '..kk........'],
];
// 海をただよう粒（からっぽ・活力のある粒・ちぎれた粒）
const SEA = ['.kk.........', 'kggk....kk..', 'kggk...kddk.', '.kk....kddk.', '........kk..', '...kkk......', '..kpppk.....', '..kpppk..kk.', '..kpppk.kggk', '...kkk..kggk', '.kk......kk.', 'kddk........'];
const KEYS = ['core', 'skin', 'fin', 'eye', 'fang', 'shell', 'leaf', 'spine'];
const cache = new Map();

// t: 0〜7 は体の粒、8 は海の粒。hue は膜の色
export function partCanvas(t, hue = 0.14) {
  const k = t + ':' + Math.round(hue * 64);
  let cv = cache.get(k);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = 12;
  const g = cv.getContext('2d'), q = t === 1 ? hueRamp(hue).map(hex) : TYPE_COL[KEYS[t]] || ['', '', ''];
  const col = { k: '#0a1226', a: q[0], b: q[1], c: q[2], w: '#fdfdf4', s: '#c2ccd2', g: '#b9f06a', d: '#566b85', p: '#ff8f80' };
  (P[t] || SEA).forEach((row, y) => {
    for (let x = 0; x < 12; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      g.fillStyle = col[ch];
      g.fillRect(x, y, 1, 1);
    }
  });
  cache.set(k, cv);
  return cv;
}
const urls = new Map();
export function partIcon(t, hue, scale = 1) {
  const cv = partCanvas(t, hue), i = new Image();
  let u = urls.get(cv);
  if (!u) urls.set(cv, (u = cv.toDataURL()));
  i.src = u;
  i.className = 'ic';
  i.alt = '';
  i.draggable = false;
  if (scale !== 1) i.style.setProperty('--k', scale);
  return i;
}
