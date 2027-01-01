// hud.js — 海の上にのる表示（時代・速さ・くらし方の帯・お知らせ・下のドック）
import { app, savePref } from '../app.js';
import { h, icon, btn, years, hueHex } from './dom.js';
import { LIFE, ERA_JA } from '../sim/history.js';
import { sprite } from './sprite.js';
import { sfx } from '../core/audio.js';
import { setSpeed } from './flow.js';

const U = app.ui;
export const LIFE_ICON = ['fang', 'shield', 'leaf', 'fast', 'food'];

export function buildHud(root, open) {
  U.eraName = h('b', null, '');
  U.eraAge = h('span.s', null, '');
  U.era = h('button#era.plate', { type: 'button', onclick: () => (sfx('open'), open('log')) }, U.eraName, U.eraAge);
  U.spd = [];
  const sp = (v, label, ic, aria) => {
    const b = h('button', { type: 'button', 'aria-label': aria, onclick: () => (sfx('tap'), v === 'skip' ? open('skip') : setSpeed(v)) }, ic ? icon(ic, '#f4e6bc', '#f4e6bc') : label);
    b.v = v;
    b.ic = ic;
    U.spd.push(b);
    return b;
  };
  U.speed = h('div#speed', { role: 'group', 'aria-label': '時間の速さ' }, sp(0, '', 'pause', '止める'), sp(1, '1', null, '1倍'), sp(4, '4', null, '4倍'), sp(16, '16', null, '16倍'), sp(64, '', 'fast', '最速'), sp('skip', '', 'skip', '時をとばす'));
  U.top = h('div#top', null, U.era, U.speed);
  U.bar = h('div#mixbar');
  U.seg = LIFE.map((l, i) => {
    const s = h('span', { style: { background: l.color, width: '20%' } });
    s.ic = icon(LIFE_ICON[i], '#0a1226', '#0a1226');
    s.ic.style.setProperty('--k', 0.8333);
    U.bar.append(s);
    return s;
  });
  U.mix = h('button#mix', { type: 'button', 'aria-label': 'くらし方の割合。タップでグラフ', onclick: () => (sfx('open'), open('graph')) }, U.bar);
  U.news = h('div#news');
  U.capTile = h('div.tile');
  U.capT = h('div.t');
  U.cap = h('div#cap', { hidden: true }, U.capTile, U.capT);
  U.bAuto = h('button', { type: 'button', 'aria-label': 'おまかせ観察', onclick: () => (sfx('tap'), toggleAuto()) }, icon('film', '#f4e6bc', '#ff7a3c'));
  U.bPure = h('button', { type: 'button', 'aria-label': '海だけを見る', onclick: () => (sfx('tap'), setPure(true)) }, icon('eye', '#f4e6bc', '#6af0ff'));
  U.side = h('div#side', null, U.bPure, U.bAuto);
  const dk = (id, ic, label) => {
    const b = h('button', { type: 'button', onclick: () => (sfx('open'), open(id)) }, icon(ic, '#f4e6bc', '#ff7a3c'), h('span.s', null, label));
    return b;
  };
  U.dock = h('nav#dock', { 'aria-label': 'メニュー' }, dk('tools', 'hand', '手を出す'), dk('seeds', 'seed', '種を植える'), dk('tree', 'tree', '系統樹'), dk('book', 'book', '記録'), dk('menu', 'menu', 'メニュー'));
  root.append(U.top, U.mix, U.news, U.cap, U.side, U.dock);
}

export function toggleAuto(v = !app.auto) {
  app.auto = v;
  U.bAuto.classList.toggle('on', v);
  if (!v) U.cap.hidden = true;
  else {
    U.director?.reset();
    U.closeCard?.();
  }
}
export function setPure(v) {
  app.pure = v;
  document.body.classList.toggle('pure', v);
  if (v) {
    U.closeCard?.();
    if (!app.auto) toggleAuto(true);
    U.toast?.('画面をタップで元にもどる');
  }
}

let lastBar = '';
export function updateHud() {
  const w = app.world;
  if (!w) return;
  const e = w.hist.era;
  U.eraName.textContent = ERA_JA[e ? e.key : 'dawn'];
  U.eraAge.textContent = `${years(w.t)}・第${w.maxGen}世代`;
  const n = [0, 0, 0, 0, 0];
  for (const c of w.list) n[c.life5 ?? 4]++;
  const t = w.list.length || 1;
  const k = n.join();
  if (k !== lastBar) {
    lastBar = k;
    const W = U.bar.clientWidth / app.dot;
    n.forEach((v, i) => {
      const s = U.seg[i], q = (v / t) * W;
      s.style.width = (v / t) * 100 + '%';
      s.hidden = !v;
      s.replaceChildren(...(q > 26 ? [s.ic] : []), q > 74 ? `${LIFE[i].ja}${v}` : q > 13 ? String(v) : '');
    });
  }
  for (const b of U.spd) {
    const on = b.v === 0 ? app.paused : !app.paused && b.v === app.speed;
    if (b.on !== on) {
      b.on = on;
      b.classList.toggle('on', on);
      if (b.ic) b.replaceChildren(icon(b.ic, on ? '#0a1226' : '#f4e6bc', on ? '#0a1226' : '#f4e6bc'));
    }
  }
}

// ---- お知らせ ----
const WHY = ['飢え', '寿命', '捕食'];
const FIRST = {
  fin: ['fast', 'はじめて「ヒレ」をもつ体が生まれた'],
  eye: ['eye', 'はじめて「目」をもつ体が生まれた'],
  fang: ['fang', 'はじめて「牙」をもつ体が生まれた'],
  shell: ['shield', 'はじめて「殻」をもつ体が生まれた'],
  leaf: ['leaf', 'はじめて「葉」をもつ体が生まれた'],
  spine: ['star', 'はじめて「棘」をもつ体が生まれた'],
  sym: ['star', '花のような放射対称の体が生まれた'],
};
export function sayLog(e) {
  const n = e.name ? `「${e.name}」` : e.type === 'record' ? '（名前のない系統）' : '';
  switch (e.type) {
    case 'species': return { ic: 'tree', t: `新しい種${n}`, sub: e.from ? `「${e.from}」から分かれた` : '', c: '#4fb0a8' };
    case 'first': return e.what === 'kill' ? { ic: 'fang', t: `はじめての捕食。${n || 'ある生き物'}が${e.to ? `「${e.to}」` : '相手'}を食べた`, c: '#ff5d5d' } : { ic: FIRST[e.what][0], t: FIRST[e.what][1], c: '#fff27a' };
    case 'record': return { ic: 'star', t: e.what === 'size' ? `最大の体（粒${e.v}）${n}` : e.what === 'speed' ? `最速の記録 ${n}` : `${n}の1匹が${e.v}匹をしとめた`, c: '#f2b84b' };
    case 'extinct': return { ic: 'skull', t: `${n}が絶滅`, sub: `${years(e.span)}つづいた。おもな死因は${WHY[e.why]}`, c: '#8f92a0' };
    case 'crash': return { ic: 'skull', t: `大量絶滅。${e.from}匹が${e.v}匹に`, c: '#ff3f5e' };
    case 'era': return { ic: 'sun', t: `${ERA_JA[e.era]}が始まった`, c: '#ff7a3c' };
    case 'plague': return { ic: 'germ', t: `流行り病が${n}に広がる`, c: '#a86ad8' };
    case 'hatch': return { ic: 'egg', t: `眠っていた卵から${n}がよみがえった`, sub: `${years(e.ago)}まえの卵`, c: '#6af0ff' };
    case 'plant': return { ic: 'seed', t: `あなたの種${n}を植えた`, c: '#9dff6a' };
    case 'seedend': return { ic: 'seed', t: `あなたの種${n}が絶えた`, sub: `${years(e.span)}、${e.gen}世代つづいた`, c: '#8f92a0' };
    case 'meteor': return { ic: 'meteor', t: `隕石が落ちた。${e.v}匹が粒に還った`, c: '#ff7a3c' };
    case 'genesis': return { ic: 'star', t: '粒から、原始の生き物がまた生まれた', c: '#9dff6a' };
  }
  return { ic: 'star', t: e.type, c: '#fff' };
}
let lastSp = 0;
export function news(e) {
  const now = performance.now();
  const q = sayLog(e);
  if (!e.big) {
    if (e.type === 'species' || e.type === 'extinct' || e.type === 'record') {
      if (now - lastSp < (app.speed > 4 ? 6500 : 2500)) return;
    }
    lastSp = now;
  }
  const s = { first: 'first', species: 'species', extinct: 'extinct', crash: 'extinct', era: 'first', hatch: 'species', plant: 'plant', seedend: 'extinct', meteor: 'meteor' }[e.type];
  if (s && app.mode === 'sea') sfx(s);
  if (app.mode !== 'sea') return;
  const b = h('button' + (e.big ? '.big' : ''), { type: 'button', style: { '--c': q.c }, onclick: () => (sfx('tap'), U.jumpLog?.(e)) }, e.g ? sprite(e.g, 20) : icon(q.ic, e.big ? '#0a1226' : '#f4e6bc', q.c), h('span', null, q.t));
  U.news.append(b);
  while (U.news.children.length > 2) U.news.firstChild.remove();
  setTimeout(() => b.classList.add('out'), e.big ? 6500 : 4200);
  setTimeout(() => b.remove(), e.big ? 6900 : 4600);
}
export { btn, hueHex, savePref };
