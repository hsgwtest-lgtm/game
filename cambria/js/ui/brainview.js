// brainview.js — 脳の中をのぞく。入力 → 中間の神経 → 旋回・推力 のつながりが、いま光るようすを見る
import { app } from '../app.js';
import { h, xbtn, dotCanvas, text, line, FONT10, clamp, btn } from './dom.js';
import { NE, NO, NH, W_E, W_O, W_V, W_U, W_DT, W_DS, nConn, S, ND, DRIVE_JA, FIN } from '../sim/genome.js';
import { reflexes } from '../sim/seeds.js';
import { sprite } from './sprite.js';
import { sfx } from '../core/audio.js';

const U = app.ui;
// 表示用に入力をまとめる: [名前, 色, [共通の入力], [左右差の入力]]
const GROUPS = [
  ['えさ', '#9dff6a', [0, 1, 2, 3], [0, 1]],
  ['よその生き物', '#6af0ff', [4, 5, 6, 7], [2, 3]],
  ['牙や棘の相手', '#ff5d5d', [8, 9, 10, 11], [4, 5]],
  ['仲間', '#ffd2e4', [12, 13, 14, 15], [6, 7]],
  ['におい', '#f2b84b', [16, 17], [8]],
  ['明るさ', '#fff27a', [21, 22], [9]],
  ['体の調子', '#ff7a3c', [18, 19, 20], []],
  ['ぶつかり', '#c2ccd2', [23], [10]],
  ['時計・いつも', '#8f92e0', [24, 25], []],
];

export function openBrain(c) {
  const cv = h('canvas', { style: { width: '100%', display: 'block' } });
  const info = h('div');
  const sub = h('span.s.note');
  const close = () => {
    el.remove();
    U.brainTick = null;
    app.modal = null;
  };
  const el = h('section.sheet.full', { style: { background: 'var(--navy)', color: 'var(--paper)' } }, h('div.sh', null, sprite(c.g, 24), h('h2', null, '脳の中 ', sub), xbtn(close, '#f4e6bc')), h('div.sc', null, cv, info));
  app.modal = close;
  U.root.append(el);
  sfx('open');

  const fillInfo = () => {
    const r = c.B.cnt[FIN] ? reflexes(c.w, 6) : [];
    const s = c.g.s, d = Array.from({ length: ND }, (_, i) => s[S.D + i]);
    const mx = Math.max(...d.map(Math.abs));
    info.replaceChildren(...[
      h('h3', null, '身についたくせ'),
      r.length ? h('ul.refl', null, ...r.map((q) => h('li', null, q))) : h('p.s', null, c.B.cnt[FIN] ? 'つながりがほとんどない。生まれつきの指示は何もなく、まっすぐ泳ぐだけ。' : 'ヒレがなく動けない体なので、脳は使われていない。'),
      h('h3', null, '欲（何を心地よいと感じるか）'),
      c.lr > 0.02 && mx > 0.05
        ? h('div.s', null, ...d.map((v, i) => (Math.abs(v) < 0.05 ? null : h('div.row', null, h('span', { style: { width: 'calc(62*var(--d))' } }, DRIVE_JA[i]), h('i', { style: { display: 'block', height: 'calc(6*var(--d))', width: `calc(${Math.abs(v) * 40}*var(--d))`, background: v > 0 ? '#ff7a3c' : '#4fb0a8' } }), v.toFixed(1)))))
        : h('p.s', null, 'この個体は、生きているあいだに学ばない。脳は生まれつきのまま。'),
      c.lr > 0.02 ? h('p.s', { style: { 'margin-top': 'calc(6*var(--d))' } }, `学ぶ速さ ${Math.round(c.lr * 100)}%　学んだことを子に伝える割合 ${Math.round(s[S.LAM] * 100)}%`) : null,
      h('p.s', { style: { 'margin-top': 'calc(8*var(--d))', color: '#8fb4c0' } }, '線の色: 橙は「強める」、青は「おさえる」つながり。太いほど強い。左右で同じ重みを使うので、右で覚えた反射は左でも働く。')
    ].filter(Boolean));
  };
  fillInfo();
  let n = 0;
  const draw = () => {
    const g = dotCanvas(cv, 236), W = cv.width, H = 236, w = c.w;
    g.fillStyle = '#060a18';
    g.fillRect(0, 0, W, H);
    sub.textContent = `つながり${nConn({ w })}本`;
    // 入力の値をまとめる
    const gy = (i) => 16 + i * 25, xI = 74, xH = Math.round(W * 0.58), xO = W - 42;
    const act = GROUPS.map(([, , e, o]) => {
      let m = 0;
      for (const i of e) m = Math.max(m, Math.abs(c.xe[i]) * (i === 25 ? 0.5 : 1));
      for (const i of o) m = Math.max(m, Math.abs(c.xo[i]));
      return clamp(m, 0, 1);
    });
    const hy = (k) => 24 + k * 27, oy = [74, 160];
    const wire = (x0, y0, x1, y1, v, a) => {
      if (Math.abs(v) < 0.12) return;
      const on = 0.25 + 0.75 * a;
      const col = v > 0 ? [255, 122, 60] : [70, 150, 220];
      line(g, x0, y0, x1, y1, `rgba(${col[0]},${col[1]},${col[2]},${on})`, Math.abs(v) > 1.6 ? 2 : 1);
    };
    // 入力→中間
    for (let k = 0; k < NH; k++) {
      GROUPS.forEach(([, , e, o], i) => {
        let v = 0;
        for (const q of e) if (Math.abs(w[W_E + k * NE + q]) > Math.abs(v)) v = w[W_E + k * NE + q];
        for (const q of o) if (Math.abs(w[W_O + k * NO + q]) > Math.abs(v)) v = w[W_O + k * NO + q];
        wire(xI, gy(i), xH - 5, hy(k), v, act[i]);
      });
      const ha = clamp(Math.abs(c.h[k]), 0, 1);
      wire(xH + 5, hy(k), xO - 6, oy[0], w[W_V + k], ha);
      wire(xH + 5, hy(k), xO - 6, oy[1], w[W_U + k], ha);
    }
    // 近道（入力→出力）
    GROUPS.forEach(([, , e, o], i) => {
      let v = 0, u = 0;
      for (const q of o) if (Math.abs(w[W_DT + q]) > Math.abs(v)) v = w[W_DT + q];
      for (const q of e) if (Math.abs(w[W_DS + q]) > Math.abs(u)) u = w[W_DS + q];
      wire(xI, gy(i), xO - 6, oy[0], v, act[i]);
      wire(xI, gy(i), xO - 6, oy[1], u, act[i]);
    });
    GROUPS.forEach(([name, col], i) => {
      const y = gy(i), a = act[i];
      text(g, name, xI - 8, y + 4, a > 0.1 ? '#f4e6bc' : '#566170', FONT10, 'right');
      g.fillStyle = '#122a4c';
      g.fillRect(xI - 4, y - 4, 8, 8);
      const r = Math.round(a * 8);
      g.fillStyle = col;
      g.fillRect(xI - 4, y + 4 - r, 8, r);
    });
    for (let k = 0; k < NH; k++) {
      const v = c.h[k], y = hy(k);
      g.fillStyle = '#226a86';
      g.fillRect(xH - 5, y - 5, 10, 10);
      g.fillStyle = v > 0 ? '#ff7a3c' : '#4696dc';
      const r = Math.round(Math.abs(v) * 4);
      g.fillRect(xH - r, y - r, r * 2, r * 2);
    }
    // 出力
    const O = (y, label, v, neg) => {
      g.fillStyle = '#226a86';
      g.fillRect(xO - 6, y - 6, 12, 12);
      const r = Math.round(Math.min(1, Math.abs(v)) * 5);
      g.fillStyle = v > 0 ? '#ff7a3c' : '#4696dc';
      g.fillRect(xO - r, y - r, r * 2, r * 2);
      text(g, label, xO, y - 11, '#f4e6bc', FONT10, 'center');
      text(g, neg, xO, y + 18, '#8fb4c0', FONT10, 'center');
    };
    O(oy[0], '曲がる', c.turn, c.turn > 0.15 ? '左へ' : c.turn < -0.15 ? '右へ' : 'まっすぐ');
    O(oy[1], '泳ぐ力', c.thr - 1, c.push > 0 ? `${c.thr.toFixed(1)}倍` : 'ヒレなし');
    text(g, '感じる', xI, 9, '#8fb4c0', FONT10, 'center');
    text(g, '神経', xH, 9, '#8fb4c0', FONT10, 'center');
    text(g, '動く', xO, 9, '#8fb4c0', FONT10, 'center');
    if (++n % 40 === 0) fillInfo();
  };
  U.brainTick = draw;
  draw();
}
U.openBrain = openBrain;
export { btn };
