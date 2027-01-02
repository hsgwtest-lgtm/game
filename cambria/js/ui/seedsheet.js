// seedsheet.js — 種を植える: 体のもと・学習方針（何を心地よいと感じるか）・学び方を決めて海に放す
import { app, savePref, pinned } from '../app.js';
import { h, icon, xbtn, btn, years, dotCanvas, dragX, clamp, hueHex, hueHex3, text, FONT10 } from './dom.js';
import { sprite } from './sprite.js';
import { BODIES, POLICIES, DRIVE_NOTE, SEED_N, BED_T, genomeFrom, seedGenome, plant, reflexes } from '../sim/seeds.js';
import { DRIVE_JA, ND, TYPE_JA, buildBody, Genome, S, HX, HY, FIN, EYE, FANG, genomeToStr, strToGenome } from '../sim/genome.js';
import { habitsOf, effectOf } from '../sim/history.js';
import { typeColor, cellList } from './card.js';
import { bar, dropTool } from './powersheet.js';
import { toggleAuto } from './hud.js';
import { sfx } from '../core/audio.js';
import { partIcon } from '../guide/particon.js';

const U = app.ui;
const NAMES = ['コハク', 'ミナモ', 'ツムギ', 'ホシノコ', 'アワユキ', 'ナギ', 'ヒスイ', 'トモシビ', 'ユラギ', 'シズク', 'カゲロウ', 'ハジメ'];

const polName = (t) => (t.lr < 0.02 ? '学ばない' : POLICIES.find((p) => p.d.every((v, i) => Math.abs(v - t.drives[i]) < 0.01))?.ja || '自分で決めた方針');
// 海のほかの泳ぐ生き物と比べて、どこがちがうか
function habits(t) {
  if (app.world.t - t.t0 < 20) return h('div.s', null, '海のほかの生き物とくらべて、観察中…');
  const x = (r) => (r >= 10 ? '10倍以上' : r.toFixed(1) + '倍'), e = effectOf(app.world, t), q = habitsOf(app.world, t, e?.i);
  return [
    e ? h('div.s', null, h('b', null, '方針の表れ '), e.ok ? `${e.ja}（海の平均の${x(e.r)}）` : e.ja ? `まだない。いまは${e.ja}（海の平均の${x(e.r)}）` : 'まだない。海の平均とほとんど同じ') : null,
    q.length ? h('div.s', null, h('b', null, e ? 'ほかには ' : '海の平均とくらべて '), q.map(([n, r]) => `${n}（${x(r)}）`).join('、')) : null,
  ];
}

function bed(id) {
  const w = app.world, b = w.beds.find((q) => q.tag === id);
  return b ? h('div.s', null, h('span.chip', { style: { '--c': '#9dff6a' } }, '苗床'), ` のこり${years(b.t1 - w.t)}`) : null;
}

// ---- あなたの種の一覧 ----
export function openSeeds() {
  U.closeCard?.(true);
  const w = app.world;
  const body = h('div.sc');
  const close = () => {
    el.remove();
    app.modal = null;
    U.recTick = null;
  };
  const el = h('section.sheet', null, h('div.sh', null, icon('seed', '#0a1226', '#ff7a3c'), h('h2', null, 'あなたの種'), xbtn(close)), body);
  const list = h('div');
  const fill = () => {
    const T = [...w.tags].reverse();
    list.replaceChildren(
      ...T.map(([id, t]) => {
        const c = w.list.find((q) => q.tag === id && q.full) || w.list.find((q) => q.tag === id);
        const cv = h('canvas');
        const r = c && c.B.cnt[FIN] ? reflexes(c.w, 2) : [];
        const row = h(
          'div.seedrow',
          null,
          h('div.tile', null, sprite(c ? c.g : t.g, 36)),
          h(
            'div',
            null,
            h('div.row', null, h('b.grow', null, t.name), h('span.chip', { style: { '--c': t.pop ? '#9dff6a' : '#b29468' } }, t.pop ? `${t.pop}匹` : '絶えた')),
            bed(id),
            h('div.s.note', null, t.pop ? `${years(w.t - t.t0)}・第${t.gen}世代・最大${t.peak}匹` : `${years(t.t1 - t.t0)}つづいた・${t.gen}世代・最大${t.peak}匹`),
            cv,
            h('div.s', null, h('b', null, '方針 '), polName(t)),
            c && t.pop ? habits(t) : null,
            r.length ? h('div.s', null, h('b', null, '身についたくせ '), r.join('、')) : null,
            h('div.row', { style: { 'margin-top': 'calc(4*var(--d))' } }, t.pop ? btn('', '会いに行く', () => { const q = w.list.find((a) => a.tag === id && a.full) || w.list.find((a) => a.tag === id); close(); if (q) U.openCard(q); }, 'target') : null, btn('', 'もう一度植える', () => { close(); openSeedEditor({ again: t }); }, 'seed'))
          )
        );
        requestAnimationFrame(() => {
          const g = dotCanvas(cv, 22), W = cv.width, H = t.hist;
          g.fillStyle = '#0e1c38';
          g.fillRect(0, 0, W, 22);
          const mx = Math.max(5, ...H);
          g.fillStyle = hueHex(t.hue);
          for (let x = 0; x < W; x++) {
            const v = H[Math.floor((x / W) * H.length)] || 0, q = Math.round((v / mx) * 20);
            g.fillRect(x, 22 - q, 1, q);
          }
          text(g, `最大${mx}`, W - 2, 9, '#8fb4c0', FONT10, 'right');
        });
        return row;
      })
    );
  };
  body.replaceChildren(
    btn('.go.wide', '新しい種をつくる', () => { close(); openSeedEditor(); }, 'plus', '#1a0c0c'),
    h('p.s.note', { style: { margin: 'calc(7*var(--d)) 0' } }, w.tags.size ? '植えたあとは、命令できない。どう生きるかは種しだい。' : '体のもとと「学習方針」を決めて、海に植えられる。方針は命令ではなく、何を心地よいと感じるか。その気持ちを手がかりに、生き物が自分で動き方を学んでいく。'),
    list
  );
  app.modal = close;
  U.root.append(el);
  sfx('open');
  fill();
  let k = 0;
  U.recTick = () => ++k % 60 === 0 && !app.paused && fill();
}
U.openSeeds = openSeeds;

// ---- 種づくり ----
export function openSeedEditor(o = {}) {
  const c = {
    name: NAMES[(Math.random() * NAMES.length) | 0],
    hue: [0.0, 0.92, 0.1, 0.8][(Math.random() * 4) | 0],
    body: 1,
    g: null,
    gname: '',
    blankBrain: false,
    drives: [...POLICIES[1].d],
    pol: 'eat',
    lr: 0.6,
    lam: 0.85,
    rate: 1,
    draw: null,
  };
  if (o.pin !== undefined) {
    c.g = pinned(o.pin);
    c.gname = app.prefs.pins[o.pin].name;
    c.body = -1;
    c.hue = c.g.s[S.HUE];
    if (c.g.s[S.LR] < 0.02) c.pol = 'eat';
  }
  if (o.again) {
    const t = o.again;
    Object.assign(c, { name: t.name, hue: t.hue, g: t.g, gname: '前と同じ体', body: -1, drives: [...t.drives], lr: t.lr, lam: t.lam, rate: t.rate, pol: '' });
  }
  const close = () => {
    el.remove();
    app.modal = null;
  };
  const cfg = () => ({ name: c.name.trim() || 'ななし', hue: c.hue, body: c.body === -2 ? c.draw : c.body >= 0 ? BODIES[c.body] : null, g: c.body === -1 ? c.g : null, blankBrain: c.blankBrain, drives: c.drives, lr: c.lr, lam: c.lam, rate: c.rate, dep: 0.45 });
  const prev = h('div.tile', { style: { width: 'calc(64*var(--d))', height: 'calc(64*var(--d))' } }), sum = h('div.grow');
  // 体と方針がかみ合っていないときの、ひとこと
  const hint = (B) => {
    const t = !B.cnt[FIN] ? (c.drives.some((v) => v) ? 'ヒレがないので、方針は動きに出ない' : '') : c.drives[1] >= 1 && !B.cnt[FANG] ? '牙がないので、かみつけない' : c.drives[2] >= 1 && !B.cnt[EYE] ? '目がないので、牙をもつ相手に気づけない' : c.drives[5] >= 1 && !B.cnt[EYE] ? '目がないので、仲間を見分けられない' : '';
    return t ? h('div.s', { style: { color: '#b0201f' } }, t) : null;
  };
  const preview = () => {
    const g = seedGenome(cfg()), B = buildBody(g);
    prev.replaceChildren(sprite(g, 58));
    sum.replaceChildren(...[h('b', null, c.name || 'ななし'), cellList(B, c.hue), h('div.s.note', null, B.cnt[FIN] ? `粒${B.n}・泳げる` : `粒${B.n}・動けない（海底にすわる）`), hint(B)].filter(Boolean));
  };
  // 体のもと
  const bodies = h('div.pick.p5');
  const hexBox = h('div');
  const showBodies = () => {
    const it = BODIES.map((b, i) => h('button' + (c.body === i ? '.on' : ''), { type: 'button', onclick: () => { c.body = i; c.g = null; sfx('tap'); upd(); } }, sprite(genomeFrom(b, c.hue), 30), h('span.s', null, b.ja)));
    if (c.g) it.push(h('button' + (c.body === -1 ? '.on' : ''), { type: 'button', onclick: () => { c.body = -1; sfx('tap'); upd(); } }, sprite(c.g, 30), h('span.s', null, c.gname.slice(0, 6))));
    it.push(h('button' + (c.body === -2 ? '.on' : ''), { type: 'button', onclick: () => { if (!c.draw) c.draw = drawFrom(c.body >= 0 ? BODIES[c.body] : BODIES[1]); c.body = -2; sfx('tap'); upd(); } }, icon('plus', '#f4e6bc', '', 2), h('span.s', null, '描く')));
    if (app.prefs.pins.length) it.push(h('button', { type: 'button', onclick: () => pickPin((i) => { c.g = pinned(i); c.gname = app.prefs.pins[i].name; c.body = -1; c.hue = c.g.s[S.HUE]; upd(); }) }, icon('pin', '#f4e6bc', '#ff7a3c', 2), h('span.s', null, '標本から')));
    bodies.replaceChildren(...it);
    hexBox.replaceChildren();
    if (c.body === -2) hexEditor(hexBox, c, preview);
    if (c.body === -1 && c.g?.w) hexBox.append(h('div.seg', { style: { 'margin-top': 'calc(6*var(--d))' } }, ...[['脳も受けつぐ', false], ['脳は白紙にもどす', true]].map(([n, v]) => h('button' + (c.blankBrain === v ? '.on' : ''), { type: 'button', onclick: () => { c.blankBrain = v; sfx('tap'); upd(); } }, n))));
  };
  // 学習方針
  const pols = h('div.pick');
  const note = h('p.s.note', { style: { margin: 'calc(5*var(--d)) 0' } });
  const sl = [];
  const sliders = h('div');
  for (let i = 0; i < ND; i++) {
    const u = h('u'), k = h('i'), b = h('div.bar', { role: 'slider', 'aria-label': DRIVE_JA[i] }, u, k);
    const set = () => {
      const v = c.drives[i], p = (v + 2) / 4;
      k.style.left = p * 100 + '%';
      u.style.left = Math.min(0.5, p) * 100 + '%';
      u.style.width = Math.abs(p - 0.5) * 100 + '%';
      u.classList.toggle('neg', v < 0);
    };
    dragX(b, (p, ty) => {
      c.drives[i] = clamp(Math.round((p * 4 - 2) * 4) / 4, -2, 2);
      c.pol = '';
      set();
      if (ty === 'pointerup') {
        sfx('tap');
        showPol();
        preview();
      }
      note.textContent = `${DRIVE_JA[i]}: ${DRIVE_NOTE[i]}のが${c.drives[i] > 0 ? '好き' : c.drives[i] < 0 ? 'きらい' : '気にならない'}（${c.drives[i] > 0 ? '+' : ''}${c.drives[i]}）`;
    });
    sl.push(set);
    sliders.append(h('div.slide', null, h('span', null, DRIVE_JA[i]), b));
  }
  const showPol = () => {
    pols.replaceChildren(...POLICIES.map((p) => h('button' + (c.pol === p.id ? '.on' : ''), { type: 'button', onclick: () => { c.pol = p.id; c.drives = [...p.d]; note.textContent = p.note; sfx('tap'); showPol(); sl.forEach((f) => f()); preview(); } }, h('span.s', null, p.ja))));
  };
  note.textContent = POLICIES.find((p) => p.id === c.pol)?.note || '左に動かすと「きらい」、右に動かすと「好き」';
  // 学び方
  const seg = (vals, k) => {
    const s = h('div.seg');
    const f = () => s.replaceChildren(...vals.map(([n, v]) => h('button' + (Math.abs(c[k] - v) < 0.01 ? '.on' : ''), { type: 'button', onclick: () => { c[k] = v; sfx('tap'); f(); } }, n)));
    f();
    return s;
  };
  const hues = h('div.hues');
  const showHue = () => hues.replaceChildren(...Array.from({ length: 14 }, (_, i) => i / 14).map((v) => h('button' + (Math.abs(v - c.hue) < 0.036 ? '.on' : ''), { type: 'button', 'aria-label': '色', style: { '--c': hueHex(v) }, onclick: () => { c.hue = v; sfx('tap'); upd(); } })));
  const name = h('input.in', { type: 'text', maxlength: 10, value: c.name, 'aria-label': '名前', oninput: (e) => { c.name = e.target.value; preview(); } });
  const upd = () => {
    showBodies();
    showHue();
    preview();
  };
  const el = h(
    'section.sheet.full',
    null,
    h('div.sh', null, icon('seed', '#0a1226', '#ff7a3c'), h('h2', null, '種づくり'), xbtn(close)),
    h(
      'div.sc',
      null,
      h('div.row', null, prev, sum),
      h('h3', null, '1. 体のもと'),
      bodies,
      hexBox,
      h('h3', null, '2. 学習方針（何を心地よいと感じるか）'),
      pols,
      note,
      sliders,
      h('h3', null, '3. 学び方'),
      h('div.s', null, '一生のあいだに学ぶ速さ'),
      seg([['学ばない', 0], ['ゆっくり', 0.3], ['はやい', 0.6], ['とても速い', 1]], 'lr'),
      h('div.s', { style: { 'margin-top': 'calc(5*var(--d))' } }, '学んだことを子に'),
      seg([['伝えない', 0], ['半分伝える', 0.5], ['ほぼ伝える', 0.85]], 'lam'),
      h('div.s', { style: { 'margin-top': 'calc(5*var(--d))' } }, '体と脳の変異'),
      seg([['小さい', 0.5], ['ふつう', 1], ['大きい', 2]], 'rate'),
      h('h3', null, '4. 色と名前'),
      hues,
      h('div', { style: { height: 'calc(6*var(--d))' } }),
      name,
      h('p.s.note', { style: { margin: 'calc(8*var(--d)) 0' } }, `植えると${SEED_N}匹が生まれる。はじめは「苗床」に守られ、栄養もわく。${years(BED_T)}で苗床は消え、あとは自分の力で生きていく。`),
      btn('.go.wide', '植える場所をえらぶ', () => {
        const q = cfg();
        close();
        startPlant(q);
      }, 'seed', '#1a0c0c', '#9dff6a')
    )
  );
  app.modal = close;
  U.root.append(el);
  sfx('open');
  showPol();
  sl.forEach((f) => f());
  upd();
}
U.openSeedEditor = openSeedEditor;

export function startPlant(cfg) {
  app.planting = cfg;
  if (app.auto) toggleAuto(false);
  bar('seed', `「${cfg.name}」を植える`, '海のどこかをタップ。明るい浅瀬、暗い深海、熱水のそば…');
  // どこにでも植えられるように、海ぜんたいを見せる
  const v = app.R.view;
  v.follow = null;
  v.ease = 5;
  Object.assign(v, { tx: 0, tz: 0, td: v.maxDist * 0.84, tpitch: 1.02 });
}
export function plantAt(x, z) {
  const w = app.world, cfg = app.planting;
  if (Math.hypot(x, z) > 75) return U.toast('海の中をタップ');
  cfg.dep = clamp(-w.sea.height(x, z), 0, 1);
  const id = plant(w, cfg, x, z);
  dropTool();
  sfx('plant');
  const c = hueHex3(cfg.hue)[1], rgb = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  for (let i = 0; i < 3; i++) app.R.effect(1, x, z, 14 + i * 9, 0.8 + i * 0.25, ...rgb);
  app.mySeed = id;
  const q = w.list.find((a) => a.tag === id);
  const v = app.R.view;
  v.tx = x;
  v.tz = z;
  v.td = 62;
  if (q) setTimeout(() => !app.sel && app.mode === 'sea' && !q.dead && U.openCard(q), 1600);
}

function pickPin(fn) {
  const P = app.prefs.pins;
  const el = h('div.modal', { onclick: (e) => e.target === el && el.remove() }, h('div.box', null, h('b', null, '標本から選ぶ'), h('div.zu', { style: { 'margin-top': 'calc(8*var(--d))' } }, ...P.map((p, i) => { const g = pinned(i); return g && h('button', { type: 'button', onclick: () => { el.remove(); sfx('pick'); fn(i); } }, h('div.tile', { style: { '--c': '#ff7a3c' } }, sprite(g, 42)), h('div.s', null, p.name)); })), h('div.acts2', null, btn('', 'とじる', () => el.remove()))));
  U.root.append(el);
}

// ---- 体を自分で描く（六角のます目に粒を置く） ----
const drawFrom = (b) => ({ sym: b.sym || 0, c: b.c.map((q) => [...q]) });
function hexEditor(box, c, done) {
  const cv = h('canvas#hex');
  let ty = 1;
  const RAD = 5;
  const pal = h('div.pick', { style: { 'margin-top': 'calc(5*var(--d))' } });
  const showPal = () => pal.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 0].map((t) => h('button' + (ty === t ? '.on' : ''), { type: 'button', onclick: () => { ty = t; sfx('tap'); showPal(); } }, t ? partIcon(t, c.hue, 1.5) : icon('x', '#f4e6bc', '', 1.5), h('span.s', null, t ? TYPE_JA[t] : '消す'))));
  const sym = h('div.seg', { style: { 'margin-top': 'calc(5*var(--d))' } });
  const showSym = () => sym.replaceChildren(...[['左右対称', 0], ['花形（6つ）', 1], ['花形（3つ）', 2]].map(([n, v]) => h('button' + (c.draw.sym === v ? '.on' : ''), { type: 'button', onclick: () => { c.draw.sym = v; sfx('tap'); showSym(); draw(); done(); } }, n)));
  const H = 172;
  let g, W, u;
  // 頭が上になるように置く
  const at = (q, r) => [W / 2 + HY(r) * u, H / 2 - HX(q, r) * u];
  const draw = () => {
    g = dotCanvas(cv, H);
    W = cv.width;
    u = Math.min(15, Math.floor(H / (RAD * 2 + 1.6)));
    g.fillStyle = '#0e1c38';
    g.fillRect(0, 0, W, H);
    const B = buildBody(genomeFrom(c.draw, c.hue)), m = new Map();
    for (let i = 0; i < B.n; i++) m.set(B.q[i] + ',' + B.r[i], B.t[i]);
    for (let q = -RAD; q <= RAD; q++)
      for (let r = -RAD; r <= RAD; r++) {
        if (Math.abs(q + r) > RAD) continue;
        const [x, y] = at(q, r), t = m.get(q + ',' + r), s = Math.round(u * 0.8);
        g.fillStyle = t === undefined ? '#173a60' : typeColor(t, c.hue);
        const k = t === undefined ? 3 : s;
        g.fillRect(Math.round(x - k / 2) + 1, Math.round(y - k / 2), k - 2, k);
        g.fillRect(Math.round(x - k / 2), Math.round(y - k / 2) + 1, k, k - 2);
        if (t === 3) {
          g.fillStyle = '#0a1226';
          g.fillRect(Math.round(x - 2), Math.round(y - 3), 4, 4);
        }
      }
    text(g, '頭', W / 2, 9, '#8fb4c0', FONT10, 'center');
  };
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    let b = null, bd = u * u;
    for (let q = -RAD; q <= RAD; q++)
      for (let s = -RAD; s <= RAD; s++) {
        if (Math.abs(q + s) > RAD || (!q && !s)) continue;
        const [a, d] = at(q, s), k = (a - x) ** 2 + (d - y) ** 2;
        if (k < bd) {
          bd = k;
          b = [q, s];
        }
      }
    if (!b) return;
    let [q, s] = b;
    const L = c.draw.c;
    // 対称の写しもふくめて、今ある遺伝子を探す
    const eq = (k) => {
      let [a, d] = [k[0], k[1]];
      if (c.draw.sym === 0) return (a === q && d === s) || (a + d === q && -d === s);
      const st = c.draw.sym === 1 ? 1 : 2;
      for (let i = 0; i < 6; i += st) {
        if (a === q && d === s) return true;
        for (let j = 0; j < st; j++) [a, d] = [-d, a + d];
      }
      return false;
    };
    const i = L.findIndex(eq);
    if (ty === 0) {
      if (i >= 0) L.splice(i, 1);
    } else if (i >= 0) L[i][2] = ty;
    else {
      if (c.draw.sym === 0 && s < 0) [q, s] = [q + s, -s];
      L.push([q, s, ty]);
    }
    sfx('tap');
    draw();
    done();
  });
  box.append(h('p.s.note', { style: { margin: 'calc(6*var(--d)) 0 calc(4*var(--d))' } }, 'ます目をタップして粒を置く。核や、ほかの粒とつながっている粒だけが体になる。'), cv, pal, btn('.wide', '粒のはたらきを見る', () => U.openGuide(1, ty), 'help'), sym);
  showPal();
  showSym();
  requestAnimationFrame(draw);
}
export { Genome, savePref, genomeToStr, strToGenome };
