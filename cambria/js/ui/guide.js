// guide.js — あそびかた。小さな水そうの実演を見ながら、遊び方と粒のはたらきを知る画面
import { app } from '../app.js';
import { h, icon, xbtn, btn } from './dom.js';
import { Stage } from '../guide/stage.js';
import { PARTS, ME } from '../guide/parts.js';
import { HOWTO } from '../guide/howto.js';
import { partIcon } from '../guide/particon.js';
import { MASS, HP, KEEP } from '../sim/world.js';
import { sfx } from '../core/audio.js';

const U = app.ui;
const TABS = [['あそびかた', HOWTO], ['粒のはたらき', PARTS]];

// 粒の性質を5段階の目もりにする（計算に使っている数字そのものから作る）
const lv = (v) => Math.max(0, Math.min(5, Math.round(v)));
const SPEC = [
  ['重さ', (t) => lv((MASS[t] - 0.5) * 5)],
  ['かたさ', (t) => lv(1 + (4 * Math.log(HP[t] / 0.9)) / Math.log(5.5 / 0.9))],
  ['養う活力', (t) => lv((KEEP[t] / 0.014) * 5)],
];

let stage = null;

// tab: 0 あそびかた / 1 粒のはたらき、at: 何番めから見るか（粒なら種類の番号）
export function openGuide(tab = 0, at = 0) {
  if (U.guide) return;
  stage ||= new Stage();
  const R = app.R, v = R.view;
  // あとで元の画面に戻すための控え。うしろの海は、見ているあいだ止まっている
  const keep = { mode: app.mode, scene: app.scene, modal: app.modal, hid: U.root.classList.contains('hide'), follow: v.follow, ease: v.ease, view: { tx: v.tx, ty: v.ty, tz: v.tz, td: v.td, tyaw: v.tyaw, tpitch: v.tpitch, toff: v.toff } };
  const under = [...U.over.children].filter((e) => !e.hidden); // 下にある画面（はじめの画面など）はかくす
  let cur = null;

  const tabs = h('div.gt', { role: 'tablist' });
  const area = h('div.ga', { role: 'img' });
  const ic = h('div.tile'), nm = h('b'), no = h('span.s'), role = h('p');
  const play = h('button.gp', { type: 'button', onclick: () => pause() });
  const say = h('ol.gs'), bars = h('div.gb.s'), chips = h('div.gc'), note = h('p.s.note');
  const prev = btn('', '前へ', () => go(tab, at - 1), 'back'), next = btn('.go', 'つぎへ', () => go(tab, at + 1), 'next', '#1a0c0c');
  const card = h('div.gk', null, h('div.gh', null, ic, h('div.grow', null, h('div.row', null, nm, no), role), play), say, bars, note, chips, h('div.gn', null, prev, next));
  const close = () => {
    el.remove();
    removeEventListener('resize', fit);
    watch?.disconnect();
    app.scene = keep.scene;
    app.mode = keep.mode;
    app.modal = keep.modal;
    R.closeTank();
    v.offX = 0;
    Object.assign(v, keep.view, { follow: keep.follow, ease: keep.ease });
    v.jump();
    for (const e of under) e.hidden = false;
    if (!keep.hid) U.root.classList.remove('hide');
    U.guide = null;
  };
  const el = h('section#guide.stage.clear', { 'aria-label': 'あそびかた' }, stage.ink.cv, h('div.gx', null, tabs, xbtn(close, '#f4e6bc')), area, card);

  const pause = (on = !stage.pause) => {
    stage.pause = on;
    play.setAttribute('aria-label', on ? '動かす' : '止める');
    play.replaceChildren(icon(on ? 'play' : 'pause', '#0a1226', '', 1.5));
  };
  const fit = () => {
    const r = area.getBoundingClientRect();
    stage.fit({ left: r.left, top: r.top, width: r.width, height: r.height });
  };
  // 説明文の行数が変わったり、端末を回したりして、見せる場所の大きさが変わったとき
  const watch = window.ResizeObserver && new ResizeObserver(() => fit());
  const go = (t, i) => {
    const L = TABS[t][1];
    if (i < 0) return t ? go(0, HOWTO.length - 1) : undefined;
    if (i >= L.length) return t ? close() : go(1, 0);
    tab = t;
    at = i;
    cur = L[i];
    tabs.replaceChildren(...TABS.map(([n], k) => h('button' + (k === t ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': String(k === t), onclick: () => k !== tab && (sfx('tap'), go(k, 0)) }, n)));
    ic.replaceChildren(cur.t !== undefined ? partIcon(cur.t, ME, 2) : icon(cur.icon, '#f4e6bc', '#ff7a3c', 2));
    nm.textContent = cur.name;
    no.textContent = `${i + 1}/${L.length}`;
    role.textContent = cur.role;
    const S = cur.acts.flatMap((a) => a.say);
    area.setAttribute('aria-label', `${cur.name}の実演。${S.map((q) => q[1]).join('。')}`);
    say.classList.toggle('many', S.length > 3);
    say.replaceChildren(...S.map(([, q, c], k) => h('li', null, h('i', c ? { style: { background: c } } : null, c ? '' : String(k + 1)), h('span', null, q))));
    bars.hidden = !(cur.t < 8);
    if (cur.t < 8) bars.replaceChildren(...SPEC.map(([n, f]) => h('span', null, n, h('u', { role: 'img', 'aria-label': `5段階の${f(cur.t)}` }, ...[1, 2, 3, 4, 5].map((k) => h('i' + (k <= f(cur.t) ? '.on' : '')))))));
    note.textContent = cur.note || '';
    note.hidden = !cur.note;
    chips.replaceChildren(...L.map((q, k) => h('button' + (k === i ? '.on' : ''), { type: 'button', 'aria-label': q.name, onclick: () => (sfx('tap'), go(tab, k)) }, q.t !== undefined ? partIcon(q.t, ME) : icon(q.icon, '#0a1226', '#c9542a'), h('span.s', null, q.short || q.name))));
    prev.disabled = !t && !i;
    next.lastChild.textContent = i + 1 < L.length ? 'つぎへ' : t ? 'とじる' : '粒のはたらきへ';
    pause(false);
    stage.play(cur);
    fit();
  };
  stage.onStep = (k) => [...say.children].forEach((e, i) => e.classList.toggle('on', i === k));

  // 実演の上では、横になぞると前後へ、タップで止める・動かす
  let x0 = null, y0 = 0;
  area.addEventListener('pointerdown', (e) => {
    x0 = e.clientX;
    y0 = e.clientY;
    area.setPointerCapture?.(e.pointerId);
  });
  area.addEventListener('pointercancel', () => (x0 = null));
  area.addEventListener('pointerup', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      sfx('tap');
      if (dx < 0 && tab && at === PARTS.length - 1) return;
      go(tab, at + (dx < 0 ? 1 : -1));
    } else if (Math.abs(dx) + Math.abs(dy) < 12) {
      sfx('tap');
      pause();
    }
  });

  app.mode = 'guide';
  app.modal = close;
  app.scene = {
    frame: (dt) => stage.frame(dt),
    key(k) {
      if (k === 'Escape') close();
      else if (k === 'ArrowRight') go(tab, at + 1);
      else if (k === 'ArrowLeft') go(tab, at - 1);
      else if (k === ' ') pause();
    },
  };
  for (const e of under) e.hidden = true;
  U.news?.replaceChildren();
  U.root.classList.add('hide');
  U.over.append(el);
  U.guide = { close, go, stage };
  addEventListener('resize', fit);
  sfx('open');
  go(tab, at);
  watch?.observe(area);
}
U.openGuide = openGuide;
