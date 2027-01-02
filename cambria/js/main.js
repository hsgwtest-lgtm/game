// main.js — 起動と、毎フレームの流れ
import { Renderer } from './gfx/renderer.js';
import { app, setWorld, saveSea, presetSea, newSea, DT, lifeNow } from './app.js';
import { h, setDot, dotPx } from './ui/dom.js';
import { buildHud, updateHud, news, sayLog, toggleAuto, setPure } from './ui/hud.js';
import { setSpeed } from './ui/flow.js';
import { Director } from './ui/director.js';
import { bindInput } from './ui/input.js';
import { openCard, updateCard, closeCard } from './ui/card.js';
import './ui/brainview.js';
import './ui/lineage.js';
import './ui/tree.js';
import './ui/records.js';
import './ui/guide.js';
import { useTool, dragsTool, isHolding, dropTool } from './ui/powersheet.js';
import { plantAt } from './ui/seedsheet.js';
import { openTitle } from './ui/title.js';
import { openMenu, openSkip, tips, checkGoals } from './ui/misc.js';
import { unlock, suspend, snd, sfx, setSound } from './core/audio.js';
import { watchUpdate } from './core/update.js';
import { hueRamp } from './gfx/palette.js';
import { S } from './sim/genome.js';

const U = app.ui;
const cv = document.getElementById('sea');
U.root = h('div#panels', { style: { position: 'absolute', inset: 0, 'pointer-events': 'none' } });
U.over = h('div', { style: { position: 'absolute', inset: 0, 'pointer-events': 'none' } });
const ui = document.getElementById('ui');
ui.append(U.root, U.over);
const style = document.createElement('style');
style.textContent = '#panels>*,#ui>div>*{pointer-events:auto}#panels.hide>*{visibility:hidden}#panels>#cap,#panels>#news,#panels>#top{pointer-events:none}';
document.head.append(style);

const R = (app.R = new Renderer(cv));
U.sayLog = sayLog;

// ---- 画面の大きさ ----
function resize() {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const P = Math.max(dpr < 1.5 ? 2 : 1, Math.round((4 * dpr) / 3));
  setDot(P / dpr);
  app.dot = dotPx();
  R.pixel = dpr < 1.5 ? app.prefs.pixel * 1.7 : app.prefs.pixel;
  R.resize(innerWidth, innerHeight, dpr);
  U.refresh?.();
}
U.resize = resize;
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 250));

// ---- 画面を開く ----
const open = (id) => {
  if (app.mode !== 'sea') return;
  app.modal?.();
  dropTool();
  U.tip?.();
  U.tip = null;
  ({ tools: U.openPowers, seeds: U.openSeeds, tree: U.openTree, book: () => U.openRecords(), log: () => U.openRecords('log'), graph: () => U.openRecords('graph'), menu: openMenu, skip: openSkip })[id]();
};
buildHud(U.root, open);
U.refresh = updateHud;
U.openCard = openCard;
U.director = new Director();

let toastT = 0;
U.toast = (t) => {
  U.toastEl?.remove();
  U.toastEl = h('div#toast', { role: 'status' }, t);
  U.over.append(U.toastEl);
  clearTimeout(toastT);
  toastT = setTimeout(() => U.toastEl?.remove(), 2300);
};
// 年表やお知らせから、その生き物・種へ
U.jumpLog = (e) => {
  const w = app.world;
  let c = e.id && w.byId.get(e.id);
  if (!c && e.tag) c = w.list.find((q) => q.tag === e.tag);
  if (!c && e.sp) c = w.list.find((q) => q.sp.id === e.sp);
  if (c) return openCard(c);
  const s = e.sp && w.hist.all.find((q) => q.id === e.sp);
  if (s) return U.openTree(s);
  if (e.type === 'era') return U.openRecords('graph');
  U.toast('もう海にはいない');
};

// 海に入る
U.enter = (first) => {
  U.root.classList.remove('hide');
  U.news.replaceChildren();
  const w = app.world, v = R.view;
  app.auto = false;
  toggleAuto(true);
  if (first) {
    // 岩のそばでない、明るい所にいる1匹を見せる
    let c = w.list[0], bs = -1;
    for (const q of w.list) {
      if (w.sea.rocks.some((k) => Math.hypot(k.x - q.x, k.z - q.z) < k.r + 11)) continue;
      let s = w.sea.light(q.x, q.z) * 2;
      for (const o of w.list) if (o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 12) s += 0.5;
      if (s > bs) (bs = s), (c = q);
    }
    Object.assign(v, { tx: c.x, tz: c.z, ty: R.bed.floorY(c.x, c.z) + 1, td: 34, tyaw: 0.4, tpitch: 0.85 });
    U.director.look(c, v);
    v.td = 30;
    if (!app.prefs.seen) tips();
  }
  updateHud();
};
U.toTitle = () => {
  closeCard(true);
  app.modal?.();
  dropTool();
  setPure(false);
  U.root.classList.add('hide');
  U.cap.hidden = true;
  openTitle();
};

// ---- 操作 ----
const ground = (p) => R.view.ground(p.u, p.v, (x, z) => R.bed.floorY(x, z));
let toolDrag = false;
bindInput(cv, {
  first: unlock,
  down(p) {
    toolDrag = false;
    if (app.mode === 'sea' && app.tool && dragsTool()) toolDrag = useTool('down', ground(p));
  },
  drag(du, dv, p, rot) {
    if (app.scene) return app.scene.drag?.(du, dv);
    if (app.mode !== 'sea') return;
    if (toolDrag) return useTool('move', ground(p));
    const v = R.view;
    if (app.auto && !app.pure) toggleAuto(false);
    if (v.follow || rot || app.auto) {
      v.tyaw -= du * 4.2;
      v.tpitch += dv * 3;
    } else {
      v.ease = 14;
      v.pan(du, dv);
    }
  },
  pinch(k, a, du, dv) {
    if (app.scene) return app.scene.pinch?.(k);
    if (app.mode !== 'sea') return;
    const v = R.view;
    if (app.auto && !app.pure) toggleAuto(false);
    v.ease = 14;
    v.td *= k;
    v.tyaw += a; // ひねった向きに、海も回る
    v.tpitch += dv * 2.2;
    if (!v.follow) v.pan(du, 0);
  },
  up() {
    if (toolDrag) useTool('up', { x: 0, z: 0 });
    toolDrag = false;
  },
  cancel() {
    if (isHolding()) useTool('up', { x: 0, z: 0 });
    toolDrag = false;
  },
  tap(p, dbl) {
    if (app.mode !== 'sea') return;
    if (app.pure) return setPure(false);
    const g = ground(p);
    if (app.planting) return g && plantAt(g.x, g.z);
    if (app.tool) return g && useTool('tap', g);
    U.tip?.();
    U.tip = null;
    const c = hit(p);
    if (c) return openCard(c);
    if (app.sel) return closeCard();
    if (dbl && g) {
      const v = R.view;
      if (app.auto) toggleAuto(false);
      v.tx = g.x;
      v.tz = g.z;
      v.td = v.td > 60 ? v.td * 0.45 : 200;
    }
  },
  key(k) {
    if (app.scene) return app.scene.key?.(k);
    if (app.mode !== 'sea') return;
    if (k === ' ') setSpeed(0);
    else if (k === '1') setSpeed(1);
    else if (k === '2') setSpeed(4);
    else if (k === '3') setSpeed(16);
    else if (k === '4') setSpeed(64);
    else if (k === 'Escape') app.modal ? app.modal() : app.pure ? setPure(false) : closeCard();
  },
});
// タップした所の生き物
function hit(p) {
  const w = app.world, v = R.view;
  let b = null, bd = 1e9;
  for (const c of w.list) {
    const f = R.flyOf.get(c);
    if (!f || f.x === undefined) continue;
    const q = v.project(f.x, f.y, f.z);
    if (q.d > 1) continue;
    const r = Math.max(20, ((c.rad * v.pxScale(innerHeight)) / v.dist) * 0.9);
    const d = Math.hypot((q.u - p.u) * innerWidth, (q.v - p.v) * innerHeight);
    if (d < r + 6 && d / r < bd) {
      bd = d / r;
      b = c;
    }
  }
  return b;
}

// ---- 海で起きたことを、光と音にする ----
function react(w) {
  const E = w.events, v = R.view, near = (v.dist * 0.55) ** 2;
  const show = app.mode === 'sea' || app.mode === 'title';
  for (const e of E) {
    if (e.k === 'log') {
      if (app.playing) news(e.e);
      continue;
    }
    if (!show || e.x === undefined) continue;
    const dx = e.x - v.x, dz = e.z - v.z, in_ = dx * dx + dz * dz < near;
    if (!in_) continue;
    const vol = Math.max(0.15, 1 - v.dist / 260);
    if (e.k === 'bite') {
      R.effect(3, e.x, e.z, 3.4, 0.28, 1, 0.75, 0.5);
      if (app.speed < 16) sfx('bite', vol);
    } else if (e.k === 'birth') {
      const c = w.byId.get(e.id), q = c ? hueRamp(c.g.s[S.HUE])[1] : [1, 1, 1];
      R.effect(1, e.x, e.z, 7, 0.55, q[0] * 0.8, q[1] * 0.8, q[2] * 0.8);
      if (app.speed < 16) sfx('birth', vol);
    } else if (e.k === 'death') {
      if (e.why === 'eaten') R.effect(2, e.x, e.z, 8, 0.5, 1, 0.5, 0.45);
      if (app.speed < 16) sfx('death', vol);
    } else if (e.k === 'bloom' && e.n > 12) R.effect(1, e.x, e.z, e.r * 2, 1, 0.35, 0.7, 0.25);
    else if (e.k === 'hatch') R.effect(1, e.x, e.z, 18, 1, 0.4, 0.9, 1);
    else if (e.k === 'plague') R.effect(1, e.x, e.z, 22, 1.1, 0.65, 0.35, 0.9);
    else if (e.k === 'vent') R.effect(1, e.x, e.z, 22, 1.2, 1, 0.5, 0.2);
  }
  E.length = 0;
}

// ---- 毎フレーム ----
let last = performance.now(), acc = 0, hudT = 0, goalT = 0, saveT = 0, cost = 1.2, stepsSec = 0, secT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
  last = now;
  const w = app.world;
  if (app.skipping || !R.w) return;
  if (app.scene) {
    app.scene.frame(dt, R); // 先祖・あそびかたの画面。うしろの海は止まっている
    return;
  }
  let alpha = 1;
  if (w) {
    const run = app.mode === 'title' ? 1 : app.paused ? 0 : app.speed;
    if (run && !document.hidden) {
      const t0 = performance.now(), budget = run >= 64 ? 11.5 : 9;
      if (run >= 64) acc = 1e9;
      else acc += dt * run;
      let n = 0;
      while (acc >= DT) {
        w.step();
        acc -= DT;
        n++;
        if ((n & 1) === 0 || cost > 2) if (performance.now() - t0 > budget) break;
      }
      if (n) cost += ((performance.now() - t0) / n - cost) * 0.1;
      if (acc > DT * 3) acc = run >= 64 ? DT : DT * 1.5;
      stepsSec += n;
      alpha = run >= 64 ? 1 : Math.min(1, acc / DT);
    } else alpha = app.al ?? 1;
    app.al = alpha;
    react(w);
  }
  secT += dt;
  if (secT >= 1) {
    app.rate = (stepsSec * DT) / secT;
    stepsSec = 0;
    secT = 0;
  }
  const v = R.view;
  if (app.mode === 'title') {
    v.tyaw += dt * 0.035;
    U.titleTick?.();
  } else if (app.mode === 'sea') {
    if (app.auto && w) U.director.update(dt, w, v);
    else if (v.follow) {
      const c = v.follow, f = R.flyOf.get(c);
      if (f && f.x !== undefined && !c.dead) {
        v.tx = f.x;
        v.tz = f.z;
        v.ty = f.y;
      }
    } else v.ty = R.bed.floorY(v.tx, v.tz) + 1;
  }
  // 選んだ印・見えている範囲
  R.marks.length = 0;
  const c = app.sel;
  if (c && !c.dead) {
    const f = R.flyOf.get(c);
    if (f && f.x !== undefined) {
      R.marks.push({ x: f.x, y: f.y - 0.5, z: f.z, size: c.rad * 2.2 + 1.6, rgb: [0.95, 0.85, 0.4] });
      R.showSight(app.prefs.sight && !app.paused ? c : app.prefs.sight ? c : null, f);
    }
  } else R.showSight(null);
  // 自分の種には印
  if (w && w.tags.size && app.mode === 'sea' && !app.pure) {
    let n = 0;
    for (const q of w.list) {
      if (!q.tag || q === c || n > 90) continue;
      const f = R.flyOf.get(q);
      if (!f || f.x === undefined) continue;
      n++;
      R.marks.push({ shape: 2, x: f.x, y: f.y + 2.2 + q.rad * 0.5, z: f.z, size: Math.max(1.6, v.dist * 0.016), rgb: [0.7, 1, 0.45], pow: 0.9 });
    }
  }
  if (app.mode === 'tree') {
    U.treeTick?.();
  } else R.render(w, alpha, dt);
  // 表示の更新は控えめに
  hudT += dt;
  if (hudT > 0.24 && app.mode === 'sea') {
    hudT = 0;
    updateHud();
    updateCard();
    U.brainTick?.();
    snd.mood.pop = w.list.length;
    const e = w.hist.line[w.hist.line.length - 1];
    if (e) snd.mood.life = e.life;
  }
  U.recTick?.();
  goalT += dt;
  if (goalT > 1.5) {
    goalT = 0;
    checkGoals();
  }
  saveT += dt;
  if (saveT > 60 && app.playing) {
    saveT = 0;
    saveSea();
  }
}

document.addEventListener('visibilitychange', () => {
  suspend(document.hidden);
  if (document.hidden) saveSea();
  last = performance.now();
});
addEventListener('pagehide', () => saveSea());

// ---- 起動 ----
async function boot() {
  snd.on = app.prefs.sound;
  snd.music = app.prefs.music;
  setSound(snd.on);
  resize();
  try {
    await Promise.race([Promise.all([document.fonts.load('12px PM12', 'あ漢'), document.fonts.load('bold 12px PM12', 'あ漢'), document.fonts.load('10px PM10', 'あ漢')]), new Promise((ok) => setTimeout(ok, 2500))]);
  } catch {}
  let w;
  try {
    w = await presetSea();
  } catch {
    w = newSea(3);
  }
  setWorld(w);
  const v = R.view;
  Object.assign(v, { tx: 0, tz: 0, ty: -4, td: 230, tyaw: 0.6, tpitch: 0.72, toff: 0.02 });
  v.jump();
  U.root.classList.add('hide');
  await openTitle();
  requestAnimationFrame(frame);
  const b = document.getElementById('boot');
  b.classList.add('off');
  setTimeout(() => b.remove(), 500);
  watchUpdate(() => (app.scene || app.busy || app.modal || document.querySelector('.modal') ? '' : app.playing ? 'sea' : app.mode), U.toast);
}
window.__cambria = { app, R, U, lifeNow };
boot().catch((e) => {
  console.error(e);
  const b = document.getElementById('boot');
  if (b) b.innerHTML = '<p>この端末では海をひらけませんでした</p>';
});
