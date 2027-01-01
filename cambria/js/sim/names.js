// names.js — 見つかった種に、見た目から和名をつける
import { buildBody, S, FIN, EYE, FANG, SHELL, LEAF, SPINE } from './genome.js';

const HUES = [
  [0.03, 'アカ'],
  [0.09, 'ダイダイ'],
  [0.17, 'キ'],
  [0.26, 'ワカバ'],
  [0.42, 'ミドリ'],
  [0.53, 'アサギ'],
  [0.62, 'ソラ'],
  [0.7, 'アオ'],
  [0.79, 'スミレ'],
  [0.88, 'ムラサキ'],
  [0.96, 'モモ'],
  [1.01, 'アカ'],
];
export function hueName(h) {
  for (const [v, n] of HUES) if (h < v) return n;
  return 'アカ';
}
const KANSU = ['', 'ヒトツ', 'フタツ', 'ミツ', 'ヨツ', 'イツツ', 'ムツ', 'ナナツ', 'ヤツ'];

export function nameFor(g, sp, taken) {
  const B = buildBody(g), c = B.cnt, n = B.n;
  const parts = [];
  const f = (t) => c[t] / n;
  // 大きさ
  if (n >= 34) parts.push([2.2, 'オニ']);
  else if (n >= 22) parts.push([1.4, 'オオ']);
  else if (n <= 5) parts.push([0.9, 'チビ']);
  // 器官
  if (c[FANG]) parts.push([1 + f(FANG) * 5, c[FANG] >= 5 ? 'オオキバ' : 'キバ']);
  if (c[SPINE]) parts.push([0.9 + f(SPINE) * 5, c[SPINE] >= 6 ? 'ハリ' : 'トゲ']);
  if (c[SHELL]) parts.push([0.9 + f(SHELL) * 4.6, c[SHELL] >= 6 ? 'ヨロイ' : 'カラ']);
  if (c[EYE]) parts.push([0.8 + f(EYE) * 3.5, (c[EYE] < 9 ? KANSU[c[EYE]] : 'モモ') + 'メ']);
  if (c[FIN] >= 3) parts.push([0.5 + f(FIN) * 3.2, c[FIN] >= 7 ? 'オオビレ' : 'ハヤ']);
  if (B.len / B.wid > 1.9 && n > 7) parts.push([1.25, 'ナガ']);
  if (B.wid / B.len > 1.5 && n > 7) parts.push([1.15, 'ヒラ']);
  parts.sort((a, b) => b[0] - a[0]);
  // しめくくりの言葉（形とくらし）
  let noun;
  const fins = c[FIN] > 0;
  if (g.sym !== 0) noun = fins ? 'グルマ' : c[LEAF] / n > 0.25 ? 'バナ' : 'ボシ';
  else if (!fins) noun = c[LEAF] / n > 0.25 ? 'モ' : c[SHELL] / n > 0.25 ? 'ガイ' : c[FANG] ? 'グチ' : n <= 7 ? 'ツブ' : 'ダマ';
  else if (c[LEAF] / n > 0.3) noun = 'ハネモ';
  else if (c[SHELL] / n > 0.3) noun = 'カブト';
  else if (n >= 26) noun = c[FANG] >= 3 ? 'オロチ' : 'クジラ';
  else if (B.len / B.wid > 1.25) noun = 'ウオ';
  else if (n <= 8) noun = 'ムシ';
  else noun = 'エイ';
  // 「オオ」が重ならないように選ぶ
  const a = [];
  for (const [, w] of parts) {
    if (a.length >= 2) break;
    if (a.some((v) => v.startsWith('オ') && w.startsWith('オ'))) continue;
    a.push(w);
  }
  // 大きさの言葉は先頭に
  a.sort((x, y) => (/^(オニ|オオ|チビ)$/.test(y) ? 1 : 0) - (/^(オニ|オオ|チビ)$/.test(x) ? 1 : 0));
  const col = hueName(g.s[S.HUE]);
  let base = a.length ? a.join('') + noun : col + noun;
  if (a.length === 1) base = col + base;
  if (!taken.has(base)) return base;
  const b2 = col + a.join('') + noun;
  if (!taken.has(b2)) return b2;
  for (let k = 2; k < 999; k++) {
    const s = `${b2}${k}`;
    if (!taken.has(s)) return s;
  }
  return b2;
}
