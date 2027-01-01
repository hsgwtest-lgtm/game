// title.js — はじめの画面。題字も、粒が集まってできる
import { app, hasSave, loadSea, newSea, presetSea, setWorld, saveSea } from '../app.js';
import { h, btn, years, dotPx } from './dom.js';
import { oklch } from '../gfx/palette.js';
import { sfx, unlock } from '../core/audio.js';
import { openHelp, skipGoals } from './misc.js';

const U = app.ui;

function logo(cv) {
  // 12ドットの文字を読みとって、1ドット＝1つの粒にする
  const t = document.createElement('canvas');
  const s1 = 'つぶ', s2 = 'カンブリア';
  t.width = 130;
  t.height = 30;
  const g = t.getContext('2d', { willReadFrequently: true });
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff';
  g.font = 'bold 12px PM12,monospace';
  const put = (s, x, y) => {
    for (const ch of s) {
      g.fillText(ch, x, y);
      x += 12;
    }
  };
  put(s1 + s2, 2, 12);
  const d = g.getImageData(0, 0, 130, 30).data, P = [];
  for (let y = 0; y < 30; y++)
    for (let x = 0; x < 130; x++)
      if (d[(y * 130 + x) * 4 + 3] > 120) {
        const k = (x - 2) / 84, a = Math.random() * 6.283, r = 30 + Math.random() * 90;
        const c = x < 26 ? [0.84, 0.12, 128] : [0.82, 0.13, 205 - k * 130];
        const q = oklch(c[0] - (y / 12) * 0.14, c[1], c[2]).map((v) => Math.round(v * 255));
        P.push({ x, y, sx: Math.cos(a) * r, sy: Math.sin(a) * r, d: Math.random() * 0.7 + k * 0.5, c: `rgb(${q})`, lo: `rgb(${q.map((v) => Math.round(v * 0.45))})`, j: Math.random() * 6.28 });
      }
  const t0 = performance.now();
  const S = 3;
  return () => {
    const dot = dotPx(), W = Math.floor(cv.clientWidth / dot), Hh = 52;
    if (cv.width !== W) cv.width = W;
    if (cv.height !== Hh) cv.height = Hh;
    cv.style.height = Hh * dot + 'px';
    const q = cv.getContext('2d'), T = (performance.now() - t0) / 1000;
    q.clearRect(0, 0, W, Hh);
    const ox = Math.floor((W - 84 * S) / 2) - 2 * S, oy = 8;
    for (const sh of [1, 0])
      for (const p of P) {
        let e = (T - p.d) / 1.1;
        e = e < 0 ? 0 : e > 1 ? 1 : e;
        if (e <= 0) continue;
        const r = (1 - e) ** 3;
        const wob = e >= 1 ? Math.sin(T * 1.6 + p.x * 0.18) * 1.1 : 0;
        const x = Math.round(ox + p.x * S + p.sx * r), y = Math.round(oy + p.y * S + p.sy * r + wob);
        q.fillStyle = sh ? '#060a18' : p.c;
        if (sh) q.fillRect(x - 1, y, 5, 4);
        else {
          q.fillRect(x, y, 3, 3);
          q.fillStyle = p.lo;
          q.fillRect(x + 2, y + 2, 1, 1);
        }
      }
  };
}

export async function openTitle() {
  app.mode = 'title';
  app.playing = false;
  const cv = h('canvas#logo', { role: 'img', 'aria-label': 'つぶカンブリア' });
  const meta = await hasSave();
  const go = async (f, first, keep) => {
    if (app.busy) return;
    app.busy = true;
    unlock();
    sfx('plant');
    try {
      const w = await f();
      if (w) setWorld(w);
      if (!keep) skipGoals(w);
      el.remove();
      U.titleTick = null;
      app.mode = 'sea';
      app.playing = true;
      app.paused = false;
      app.speed = 1;
      U.enter(first);
      saveSea();
    } catch (e) {
      console.error(e);
      U.toast('海をひらけなかった。もう一度ためして');
    }
    app.busy = false;
  };
  const fresh = () => {
    const start = () => go(async () => newSea(), true);
    if (!meta) return start();
    const m = h('div.modal', null, h('div.box', null, h('b', null, '新しい海をはじめる？'), h('p', { style: { 'margin-top': 'calc(6*var(--d))' } }, `いまの海（${years(meta.t)}・第${meta.gen}世代）は消えます。標本は残ります。`), h('div.acts2', null, btn('.go', '新しい海をはじめる', () => { m.remove(); start(); }, null), btn('', 'やめる', () => m.remove()))));
    U.over.append(m);
  };
  const el = h(
    'section#title',
    null,
    cv,
    h('p.tag', null, 'だれも命令しない、進化の海'),
    h(
      'div.menu',
      null,
      meta ? btn('.go.wide', `つづきを見る（${years(meta.t)}・${meta.pop}匹）`, () => go(loadSea, false, true), 'play', '#1a0c0c') : btn('.go.wide', '最初の生き物からはじめる', fresh, 'play', '#1a0c0c'),
      h('div.two', null, meta ? btn('', '最初から', fresh, 'star') : btn('', '進んだ海へ', () => go(presetSea), 'tank', '#0a1226', '#46b04a'), btn('', 'あそびかた', () => openHelp(), 'help')),
      meta ? btn('.dk.wide', '進化の進んだ海へ', () => { const m = h('div.modal', null, h('div.box', null, h('p', null, `いまの海（${years(meta.t)}）のかわりに、進化の進んだ海をひらきます。いまの海は消えます。`), h('div.acts2', null, btn('.go', 'ひらく', () => { m.remove(); go(presetSea); }), btn('', 'やめる', () => m.remove())))); U.over.append(m); }, 'tank', '#f4e6bc', '#9dff6a') : null
    )
  );
  U.over.append(el);
  await document.fonts?.load('bold 12px PM12', 'つぶカンブリア').catch(() => {});
  const f = logo(cv);
  U.titleTick = f;
}
