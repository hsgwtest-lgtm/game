// app.js — ゲーム全体の状態と、いろいろな画面から使う操作
import { World, HZ, DT } from './sim/world.js';
import { packWorld, unpackWorld } from './sim/save.js';
import { lifeOf } from './sim/history.js';
import { store, loadPrefs, savePrefs } from './core/store.js';
import { genomeToStr, strToGenome } from './sim/genome.js';

export const app = {
  world: null,
  R: null, // 描画
  mode: 'boot', // title / sea / lineage / tree …
  speed: 1, // 1, 4, 16, 64(最速)
  paused: false,
  auto: true, // おまかせ観察
  sel: null, // 選んだ個体
  tool: null, // 手に持っている道具
  planting: null, // 植えようとしている種
  pure: false, // 表示を消して海だけ見る
  prefs: loadPrefs({ pixel: 4, sound: true, music: true, sight: true, seen: false, seeds: [], pins: [] }),
  ui: {}, // 各画面の部品
  busy: false,
  rate: 0, // 実際に進んでいる速さ（倍）
};
export const savePref = () => savePrefs(app.prefs);

const KEY = 'sea';
export async function hasSave() {
  const s = await store.get(KEY + ':meta');
  return s || null;
}
let saving = false;
export async function saveSea() {
  const w = app.world;
  if (!w || saving || !app.playing) return false;
  saving = true;
  try {
    const o = packWorld(w);
    const ok = await store.set(KEY, o);
    if (ok) await store.set(KEY + ':meta', { t: w.t, pop: w.list.length, gen: w.maxGen, sp: w.hist.all.length, at: Date.now() });
    return ok;
  } catch (e) {
    console.error(e);
    return false;
  } finally {
    saving = false;
  }
}
export async function loadSea() {
  const o = await store.get(KEY);
  return o ? unpackWorld(o) : null;
}
export function newSea(seed = (Math.random() * 1e9) | 0) {
  const w = new World({ seed, matter: 5000 });
  w.begin();
  return w;
}
export async function presetSea() {
  const r = await fetch('data/sea.json');
  if (!r.ok) throw new Error('データを読みこめませんでした');
  const w = unpackWorld(await r.json());
  w.preset = true;
  return w;
}

export function setWorld(w) {
  app.world = w;
  app.sel = null;
  app.tool = null;
  app.planting = null;
  app.R.setSea(w.sea);
  app.R.view.follow = null;
}

// ---- 標本（気に入った生き物の設計図） ----
export function pinGenome(g, name, from = '') {
  const s = genomeToStr(g);
  const P = app.prefs.pins;
  if (P.some((p) => p.s === s)) return false;
  P.unshift({ s, name, from, at: Date.now() });
  if (P.length > 60) P.pop();
  savePref();
  return true;
}
const gc = new Map();
export function pinned(i) {
  const p = app.prefs.pins[i];
  if (!p) return null;
  let g = gc.get(p.s);
  if (!g) gc.set(p.s, (g = strToGenome(p.s)));
  return g;
}

export const lifeNow = (c) => c.life5 ?? lifeOf(c);
export { HZ, DT };
