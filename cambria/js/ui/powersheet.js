// powersheet.js — 「手を出す」: 道具を選んで、海に使う
import { app } from '../app.js';
import { h, icon, xbtn, btn } from './dom.js';
import { POWERS, powerFood, powerRock, powerVent, powerGerm, powerMeteor, grabNear, carry } from '../sim/powers.js';
import { sfx } from '../core/audio.js';
import { toggleAuto } from './hud.js';

const U = app.ui;

export function openPowers() {
  U.closeCard?.(true);
  const w = app.world;
  const close = () => {
    el.remove();
    app.modal = null;
  };
  const seg = (vals, get, set) => {
    const s = h('div.seg');
    const f = () => s.replaceChildren(...vals.map(([n, v]) => h('button' + (get() === v ? '.on' : ''), { type: 'button', onclick: () => { set(v); sfx('tap'); f(); } }, n)));
    f();
    return s;
  };
  const el = h(
    'section.sheet',
    null,
    h('div.sh', null, icon('hand', '#0a1226', '#ff7a3c'), h('h2', null, '手を出す'), xbtn(close)),
    h(
      'div.sc',
      null,
      h('p.s.note', { style: { 'margin-bottom': 'calc(8*var(--d))' } }, '生き物に命令はできない。変えられるのは、まわりの環境だけ。'),
      h('div.grid3', null, ...POWERS.map((p) => h('button.tool', { type: 'button', onclick: () => { close(); takeTool(p); } }, icon(p.icon, '#f4e6bc', '#ff7a3c'), p.ja))),
      h('h3', null, icon('ray', '#0a1226', '#ff7a3c'), '変異の起こりやすさ（放射線）'),
      seg([['少ない', 0.5], ['ふつう', 1], ['多い', 2], ['とても多い', 4]], () => w.rate, (v) => (w.rate = v)),
      h('p.s.note', { style: { 'margin-top': 'calc(3*var(--d))' } }, '多いほど新しい形が次々に生まれるが、こわれた体も増える。'),
      h('h3', null, icon('sun', '#0a1226', '#ff7a3c'), '日ざし'),
      seg([['弱い', 0.6], ['ふつう', 1], ['強い', 1.35]], () => w.sunSet ?? 1, (v) => (w.sunSet = v)),
      h('h3', null, icon('wave', '#0a1226', '#ff7a3c'), '自然のゆらぎ（気候・流行り病・休眠卵）'),
      seg([['あり', false], ['なし', true]], () => !!w.calm, (v) => { w.calm = v; if (v) { w.sea.sunBase = w.sunSet ?? 1; w.sea.level = 0; } })
    )
  );
  app.modal = close;
  U.root.append(el);
  sfx('open');
}
U.openPowers = openPowers;

export function takeTool(p) {
  app.tool = p;
  app.planting = null;
  if (app.auto) toggleAuto(false);
  bar(p.icon, p.ja, p.note);
  app.R.bed.mat.uniforms.uMode.value = p.id === 'sun' || p.id === 'shade' ? 1 : 0;
}
export function bar(ic, title, note) {
  U.toolbar?.remove();
  U.toolbar = h('div#toolbar', null, icon(ic, '#1a0c0c', '#fff27a', 2), h('p.s', null, h('b', null, title), h('br'), note), btn('', 'おわる', dropTool));
  U.root.append(U.toolbar);
  U.side.hidden = true;
}
export function dropTool() {
  app.tool = null;
  app.planting = null;
  U.toolbar?.remove();
  U.toolbar = null;
  U.side.hidden = false;
  app.R.bed.mat.uniforms.uMode.value = 0;
}
U.dropTool = dropTool;

// 道具を使う。ph: 'tap' / 'down' / 'move' / 'up'
let held = null, lx = 0, lz = 0, acc = 0;
export function useTool(ph, p) {
  const w = app.world, id = app.tool?.id, R = app.R;
  if (!p || !id) return false;
  const { x, z } = p;
  const out = Math.hypot(x, z) > 78;
  if (ph === 'tap') {
    if (out) return true;
    if (id === 'food') {
      powerFood(w, x, z);
      R.effect(1, x, z, 16, 0.7, 0.5, 0.9, 0.3);
      sfx('food');
    } else if (id === 'rock') {
      const r = powerRock(w, x, z);
      sfx(r === 'full' ? 'no' : 'tap');
      if (r === 'full') U.toast('岩はこれ以上置けない');
      R.effect(1, x, z, 9, 0.4, 0.6, 0.6, 0.6);
    } else if (id === 'vent') {
      powerVent(w, x, z);
      R.effect(1, x, z, 18, 0.9, 1, 0.5, 0.2);
      sfx('plant');
    } else if (id === 'germ') {
      const n = powerGerm(w, x, z);
      R.effect(1, x, z, 18, 0.8, 0.7, 0.3, 1);
      sfx(n ? 'extinct' : 'no');
      if (!n) U.toast('近くに生き物がいない');
    } else if (id === 'meteor') {
      powerMeteor(w, x, z);
      R.flash = 1;
      R.effect(1, x, z, 90, 1.6, 1, 0.6, 0.2);
      R.effect(0, x, z, 50, 0.9, 1, 0.7, 0.4);
      R.view.shake = 1;
    } else if (id === 'sun' || id === 'shade') {
      w.sea.paintLight(x, z, 15, id === 'sun' ? 0.22 : -0.22);
      sfx('tap');
    } else if (id === 'tongs') U.toast('生き物を押さえたまま、指を動かす');
    else if (id === 'wave') U.toast('海を指でなぞる');
    return true;
  }
  if (ph === 'down') {
    lx = x;
    lz = z;
    acc = 0;
    if (id === 'tongs') {
      held = grabNear(w, x, z, 5);
      if (held) sfx('pick');
      return !!held;
    }
    return id === 'sun' || id === 'shade' || id === 'wave' || id === 'food';
  }
  if (ph === 'move') {
    const dx = x - lx, dz = z - lz, d = Math.hypot(dx, dz);
    if (id === 'tongs') {
      if (!held || held.dead) return false;
      carry(held, x, z);
      return true;
    }
    if (id === 'wave') {
      if (d > 0.8) {
        w.sea.pushFlow(x, z, dx * 1.1, dz * 1.1);
        R.effect(1, x, z, 7, 0.5, 0.3, 0.7, 0.8);
        lx = x;
        lz = z;
      }
      return true;
    }
    acc += d;
    if (d > 2.5) {
      lx = x;
      lz = z;
      if (out) return true;
      if (id === 'food') {
        if (acc > 9) {
          acc = 0;
          powerFood(w, x, z);
          R.effect(1, x, z, 14, 0.6, 0.5, 0.9, 0.3);
          sfx('food');
        }
      } else w.sea.paintLight(x, z, 13, id === 'sun' ? 0.09 : -0.09);
    }
    return true;
  }
  if (ph === 'up') {
    if (held) sfx('close');
    held = null;
  }
  return true;
}
export const isHolding = () => !!held;
export const dragsTool = () => ['sun', 'shade', 'wave', 'food', 'tongs'].includes(app.tool?.id);
