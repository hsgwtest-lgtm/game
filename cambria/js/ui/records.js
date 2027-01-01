// records.js — 記録: 年表・図鑑・グラフ
import { app, pinGenome, pinned, savePref } from '../app.js';
import { h, icon, xbtn, btn, years, dotCanvas, text, line, FONT10, dragX } from './dom.js';
import { LIFE, ERA_JA } from '../sim/history.js';
import { DRIVE_JA } from '../sim/genome.js';
import { sprite } from './sprite.js';
import { sayLog } from './hud.js';
import { sfx } from '../core/audio.js';

const U = app.ui;
let tab = 'log', zf = 'live', gk = 1;

export function openRecords(t) {
  if (t) tab = t;
  U.closeCard?.(true);
  const body = h('div.sc');
  const close = () => {
    el.remove();
    app.modal = null;
    U.recTick = null;
  };
  const T = [['log', '年表'], ['zukan', '図鑑'], ['graph', 'グラフ']];
  const tabs = h('div.tabs', null, ...T.map(([id, n]) => h('button', { type: 'button', onclick: () => { tab = id; sfx('tap'); show(); } }, n)));
  const el = h('section.sheet.full', null, h('div.sh', null, icon('book', '#0a1226', '#ff7a3c'), h('h2', null, '観察の記録'), xbtn(close)), tabs, body);
  const show = () => {
    [...tabs.children].forEach((b, i) => b.classList.toggle('on', T[i][0] === tab));
    body.scrollTop = 0;
    U.recTick = null;
    ({ log: logTab, zukan: zukanTab, graph: graphTab })[tab](body, close);
  };
  app.modal = close;
  U.root.append(el);
  sfx('open');
  show();
}
U.openRecords = openRecords;

function logTab(body, close) {
  const w = app.world, L = w.hist.log.slice().reverse();
  let big = body.big ?? false;
  const list = h('div');
  const fill = () => {
    const A = L.filter((e) => !big || e.big).slice(0, 160);
    list.replaceChildren(
      ...A.map((e) => {
        const q = sayLog(e);
        return h('button.log' + (e.big ? '.big' : ''), { type: 'button', onclick: () => { close(); U.jumpLog(e); } }, h('time.s', null, years(e.t)), h('div.tile', null, e.g ? sprite(e.g, 24) : icon(q.ic, q.c, '#ff7a3c')), h('div', null, q.t, q.sub ? h('div.s.note', null, q.sub) : null));
      })
    );
    if (!A.length) list.append(h('p.note', null, 'まだ何も起きていない。海を進めると、ここに出来事が並ぶ。'));
  };
  body.replaceChildren(h('div.seg', { style: { 'margin-bottom': 'calc(6*var(--d))' } }, ...[['すべて', false], ['大きな出来事', true]].map(([n, v]) => h('button' + (big === v ? '.on' : ''), { type: 'button', onclick: (ev) => { big = v; sfx('tap'); for (const b of ev.target.parentNode.children) b.classList.toggle('on', b === ev.target); fill(); } }, n))), list);
  fill();
}

function zukanTab(body, close) {
  const w = app.world;
  const fs = [['live', '生きている'], ['gone', '絶滅'], ['pin', '標本']];
  const grid = h('div');
  const seg = h('div.seg', { style: { 'margin-bottom': 'calc(8*var(--d))' } });
  const fill = () => {
    seg.replaceChildren(...fs.map(([id, n]) => h('button' + (zf === id ? '.on' : ''), { type: 'button', onclick: () => { zf = id; sfx('tap'); fill(); } }, n)));
    if (zf === 'pin') {
      const P = app.prefs.pins;
      grid.replaceChildren(
        P.length
          ? h('div.zu', null, ...P.map((p, i) => { const g = pinned(i); return g ? h('button', { type: 'button', onclick: () => pinPop(p, g, i) }, h('div.tile', { style: { '--c': '#ff7a3c' } }, sprite(g, 46)), h('div.s', null, p.name)) : null; }))
          : h('p.note', null, '標本はまだない。生き物の札や系統樹で「標本に」を押すと、体と脳の設計図がここに残る。別の海へ植えることもできる。')
      );
      return;
    }
    const A = w.hist.all.filter((s) => (zf === 'live' ? s.t1 < 0 : s.t1 >= 0)).sort((a, b) => (zf === 'live' ? b.pop - a.pop : b.peak - a.peak)).slice(0, 120);
    grid.replaceChildren(
      h('p.s.note', { style: { 'margin-bottom': 'calc(5*var(--d))' } }, `これまでに見つかった種 ${w.hist.all.length}。名前は見た目からつけている。`),
      A.length
        ? h('div.zu', null, ...A.map((s) => h('button' + (s.t1 >= 0 ? '.gone' : ''), { type: 'button', onclick: () => { close(); U.openTree(s); } }, h('div.tile', { style: { '--c': LIFE[s.life].color } }, sprite(s.t1 < 0 ? (w.list.find((c) => c.sp === s) || s).g : s.g, 46)), h('div.s', null, s.name), h('div.s.note', null, s.t1 < 0 ? `${s.pop}匹` : `最大${s.peak}匹`))))
        : h('p.note', null, zf === 'live' ? 'まだ名前のついた種はない。' : '絶滅した種はまだない。')
    );
  };
  const pinPop = (p, g, i) => {
    sfx('pick');
    const el = h('div.modal', { onclick: (e) => e.target === el && el.remove() }, h('div.box', null, h('div.row', null, h('div.tile', { style: { width: 'calc(56*var(--d))', height: 'calc(56*var(--d))' } }, sprite(g, 50)), h('div', null, h('b', null, p.name), h('div.s.note', null, p.from ? `${p.from}の海でとった標本` : '標本'))), h('div.acts2', null, btn('.go', 'この標本から種をつくる', () => { el.remove(); close(); U.openSeedEditor({ pin: i }); }, 'seed', '#1a0c0c', '#9dff6a'), btn('', '標本を捨てる', () => { app.prefs.pins.splice(i, 1); savePref(); el.remove(); fill(); }, 'x'), btn('', 'とじる', () => el.remove()))));
    U.root.append(el);
  };
  body.replaceChildren(seg, grid);
  fill();
}

const KIND = [
  ['数', 0, 'いま海にいる生き物の数', (v) => v],
  ['体の大きさ', 1, '1匹の粒の数（平均）', (v) => v.toFixed(1)],
  ['速さ', 2, '泳ぐ速さ（平均）', (v) => v.toFixed(2)],
  ['牙', 3, '体にしめる牙の割合', (v) => (v * 100).toFixed(1) + '%'],
  ['殻と棘', 4, '体にしめる殻と棘の割合', (v) => (v * 100).toFixed(1) + '%'],
  ['目', 5, '1匹の目の数（平均）', (v) => v.toFixed(2)],
  ['葉', 6, '体にしめる葉の割合', (v) => (v * 100).toFixed(1) + '%'],
  ['脳', 7, '脳のつながりの数（平均）', (v) => v.toFixed(1)],
  ['学ぶ力', 8, '一生のあいだに学ぶ速さ（平均）', (v) => (v * 100).toFixed(0) + '%'],
  ['種', 9, '名前のある種の数', (v) => v],
];
function graphTab(body) {
  const w = app.world, H = w.hist;
  const c1 = h('canvas.chart'), c2 = h('canvas.chart'), c3 = h('canvas.chart');
  const i1 = h('div.s.note'), i2 = h('div.s.note'), i3 = h('div.s.note');
  const kinds = h('div.row.wrap');
  let cur = null;
  const DC = ['#9dff6a', '#ff5d5d', '#f2b84b', '#fff27a', '#6af0ff', '#ffd2e4', '#8f92e0'];
  const pickK = () =>
    kinds.replaceChildren(
      ...KIND.map(([n], i) => h('button.chip', { type: 'button', style: { '--c': i === gk ? '#0a1226' : '#dcc48c', '--ci': i === gk ? '#f4e6bc' : '#0a1226', 'line-height': '30px', padding: '0 calc(7*var(--d))' }, onclick: () => { gk = i; sfx('tap'); pickK(); draw(); } }, n))
    );
  pickK();
  body.replaceChildren(
    h('h3', null, 'くらし方の移り変わり'),
    i1,
    c1,
    h('div.lg', null, ...LIFE.map((l) => h('span.s', null, h('i.dot', { style: { '--c': l.color } }), l.ja))),
    h('p.s.note', null, '海の粒を、どのくらし方の生き物がどれだけ占めているか。分けているのは見る側で、生き物には何も教えていない。'),
    h('h3', null, '体と脳の移り変わり'),
    kinds,
    h('div', { style: { height: 'calc(5*var(--d))' } }),
    i2,
    c2,
    h('h3', null, '欲の移り変わり'),
    i3,
    c3,
    h('div.lg', null, ...DRIVE_JA.map((n, i) => h('span.s', null, h('i.dot', { style: { '--c': DC[i] } }), n))),
    h('p.s.note', null, '何を心地よいと感じるか（生まれつきの好み）の平均。最初はすべて0で、役に立つ好みだけが残っていく。')
  );
  const axis = (g, W, Ht) => {
    const n = Math.max(1, w.t), st = [30, 60, 120, 300, 600, 1200, 3000, 6000, 12000, 30000].find((s) => n / s < 5) || 60000;
    for (let t = st; t < n; t += st) {
      const x = Math.round((t / n) * W);
      g.fillStyle = '#122a4c';
      for (let y = 0; y < Ht - 10; y += 3) g.fillRect(x, y, 1, 1);
      text(g, years(t), x, Ht - 1, '#566170', FONT10, 'center');
    }
  };
  const draw = () => {
    const L = H.line, n = L.length, T = Math.max(1, w.t);
    {
      const g = dotCanvas(c1, 110), W = c1.width, Q = 98;
      g.fillStyle = '#0e1c38';
      g.fillRect(0, 0, W, 110);
      let j = 0;
      for (let x = 0; x < W; x++) {
        const t = (x / W) * T;
        while (j < n - 1 && L[j + 1].t <= t) j++;
        const e = L[j];
        if (!e || e.t > t + H.step * 2) continue;
        const s = e.life.reduce((a, b) => a + b, 0) || 1;
        let y = Q;
        for (const k of [4, 3, 2, 1, 0]) {
          const q = Math.round((e.life[k] / s) * Q);
          g.fillStyle = LIFE[k].color;
          g.fillRect(x, y - q, 1, q);
          y -= q;
        }
      }
      axis(g, W, 110);
      const e = cur !== null ? L[cur] : L[n - 1];
      if (cur !== null && e) {
        g.fillStyle = '#fdfdf4';
        g.fillRect(Math.round((e.t / T) * W), 0, 1, Q);
      }
      if (e) {
        const s = e.life.reduce((a, b) => a + b, 0) || 1;
        i1.textContent = `${years(e.t)}　` + LIFE.map((l, k) => `${l.ja}${Math.round((e.life[k] / s) * 100)}%`).join(' ');
      }
    }
    const plot = (cv, Ht, get, cols, lo0, zero) => {
      const g = dotCanvas(cv, Ht), W = cv.width, Q = Ht - 14;
      g.fillStyle = '#0e1c38';
      g.fillRect(0, 0, W, Ht);
      let lo = lo0, hi = -1e9;
      for (const e of L) for (let k = 0; k < cols.length; k++) (lo = Math.min(lo, get(e, k))), (hi = Math.max(hi, get(e, k)));
      if (!(hi > lo)) hi = lo + 1;
      const yy = (v) => Q - ((v - lo) / (hi - lo)) * (Q - 8);
      axis(g, W, Ht);
      if (zero) {
        g.fillStyle = '#3c6d86';
        for (let x = 0; x < W; x += 2) g.fillRect(x, Math.round(yy(0)), 1, 1);
      }
      cols.forEach((c, k) => {
        let px = null, py = 0;
        const step = Math.max(1, Math.floor(n / W));
        for (let i = 0; i < n; i += step) {
          const x = (L[i].t / T) * W, y = yy(get(L[i], k));
          if (px !== null) line(g, px, py, x, y, c);
          px = x;
          py = y;
        }
      });
      return [lo, hi, yy, W, Q, g];
    };
    {
      const K = KIND[gk];
      const r = plot(c2, 96, (e) => e.v[K[1]], ['#ff7a3c'], gk === 0 ? 0 : 0);
      const e = cur !== null ? L[cur] : L[n - 1];
      if (e) {
        i2.textContent = `${K[2]}　${years(e.t)}: ${K[3](e.v[K[1]])}`;
        r[5].fillStyle = '#fff27a';
        r[5].fillRect(Math.round((e.t / T) * r[3]) - 2, Math.round(r[2](e.v[K[1]])) - 2, 4, 4);
      }
    }
    plot(c3, 84, (e, k) => e.d[k], DC, -0.05, true);
    const e = cur !== null ? L[cur] : L[n - 1];
    if (e) {
      const m = e.d.map((v, i) => [v, DRIVE_JA[i]]).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0];
      i3.textContent = Math.abs(m[0]) < 0.02 ? `${years(e.t)}: まだ好みはほとんどない` : `${years(e.t)}: いちばん強い気持ちは、${m[1]}のが${m[0] > 0 ? '好き' : 'きらい'}（${m[0] > 0 ? '+' : ''}${m[0].toFixed(2)}）`;
    }
  };
  for (const c of [c1, c2, c3])
    dragX(c, (p, ty) => {
      const t = p * w.t;
      cur = H.line.reduce((b, e, i) => (Math.abs(e.t - t) < Math.abs(H.line[b].t - t) ? i : b), 0);
      if (ty === 'pointerup') setTimeout(() => ((cur = null), draw()), 2500);
      draw();
    });
  requestAnimationFrame(draw);
  let k = 0;
  U.recTick = () => {
    if (++k % 40 === 0 && !app.paused && cur === null) draw();
  };
}
export { ERA_JA, pinGenome };
