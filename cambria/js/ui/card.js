// card.js — 選んだ生き物の札
import { app, pinGenome, lifeNow, savePref } from '../app.js';
import { h, btn, xbtn, years, pct } from './dom.js';
import { sprite } from './sprite.js';
import { LIFE } from '../sim/history.js';
import { TYPE_JA, NTYPE, SYM_JA, S, nConn, FIN } from '../sim/genome.js';
import { TYPE_COL } from '../gfx/palette.js';
import { hueHex } from './dom.js';
import { reflexes } from '../sim/seeds.js';
import { sfx } from '../core/audio.js';
import { partIcon } from '../guide/particon.js';
import { toggleAuto } from './hud.js';

const U = app.ui;
const KEYS = ['core', 'skin', 'fin', 'eye', 'fang', 'shell', 'leaf', 'spine'];
export const typeColor = (t, hue) => (t === 1 ? hueHex(hue) : TYPE_COL[KEYS[t]][1]);
export const DEAD_JA = { starve: '飢えて粒に還った', age: '寿命をまっとうした', eaten: '食べられた', hand: '粒に還った' };

export function cellList(B, hue) {
  return h('div.cells', null, ...Array.from({ length: NTYPE }, (_, t) => (B.cnt[t] ? h('span.s', null, h('i', { style: { '--c': typeColor(t, hue) } }), `${TYPE_JA[t]}${B.cnt[t]}`) : null)));
}
// おすと、その粒のはたらきの説明が開く
export function cellButtons(B, hue) {
  return h('div.cellb', null, ...Array.from({ length: NTYPE }, (_, t) => (B.cnt[t] ? h('button.s', { type: 'button', 'aria-label': `${TYPE_JA[t]}${B.cnt[t]}個。はたらきの説明を見る`, onclick: () => (sfx('tap'), U.openGuide(1, t)) }, partIcon(t, hue), `${TYPE_JA[t]}${B.cnt[t]}`) : null)));
}

export function openCard(c) {
  closeCard(true);
  app.sel = c;
  if (app.auto) toggleAuto(false);
  const v = app.R.view;
  v.follow = c;
  v.ease = 6;
  if (v.td > 110) v.td = 62;
  sfx('pick');
  const E = (U.cardEl = { more: false });
  E.tile = h('div.tile', null, sprite(c.g, 46));
  E.nm = h('div.nm');
  E.sub = h('div.s.note');
  E.g1 = h('i', { style: { '--c': '#ff7a3c' } });
  E.g2 = h('i', { style: { '--c': '#4fb0a8' } });
  E.diet = h('div.diet', { role: 'img' });
  E.fact = h('div.s');
  E.more = h('div', { hidden: true });
  E.box = h(
    'section#card.sheet',
    { 'aria-label': '選んだ生き物' },
    h('div.hd', null, E.tile, h('div.grow', null, E.nm, E.sub, h('div.gauge', null, h('span.s', null, '活力'), E.g1), h('div.gauge', null, h('span.s', null, '育ち'), E.g2))),
    h('div.s.note', { style: { 'margin-top': 'calc(5*var(--d))' } }, '活力をどこから得ているか'),
    E.diet,
    E.fact,
    E.more,
    h(
      'div.acts',
      null,
      btn('', '先祖', () => U.openLineage(c), 'line'),
      btn('', '脳', () => U.openBrain(c), 'brain'),
      btn('', '標本に', () => {
        const ok = pinGenome(c.g, c.sp.name || '名もなき生物', years(app.world.t));
        U.toast(ok ? '標本にした。種づくりで使える' : 'もう標本にある');
        sfx(ok ? 'pick' : 'no');
      }, 'pin'),
      (E.bm = btn('', 'くわしく', () => {
        E.more.hidden = !E.more.hidden;
        E.bm.classList.toggle('on', !E.more.hidden);
        updateCard(true);
        lift();
      }, 'book'))
    ),
    xbtn(() => closeCard())
  );
  U.root.append(E.box);
  U.cap.hidden = true;
  updateCard(true);
  lift();
}
function lift() {
  const E = U.cardEl;
  if (!E || innerWidth >= 720) return;
  const hh = E.box.offsetHeight;
  app.R.view.toff = (hh / innerHeight) * 0.42;
  U.side.style.bottom = hh + 12 + 'px';
  U.dock.style.visibility = 'hidden';
}
export function closeCard(quiet) {
  if (!U.cardEl) return;
  U.cardEl.box.remove();
  U.cardEl = null;
  app.sel = null;
  app.R.view.follow = null;
  app.R.view.toff = 0;
  U.side.style.bottom = '';
  U.dock.style.visibility = '';
  if (!quiet) sfx('close');
}
U.closeCard = closeCard;

const DIET = [['#58d26b', '光'], ['#d9c7ff', '粒'], ['#ff5d5d', '狩り']];
export function dietBar(el, s) {
  const t = s[0] + s[1] + s[2];
  el.replaceChildren(...DIET.map(([c], i) => h('i', { style: { background: c, width: t ? (s[i] / t) * 100 + '%' : '0' } })));
  el.setAttribute('aria-label', DIET.map(([, n], i) => `${n}${t ? Math.round((s[i] / t) * 100) : 0}%`).join(' '));
  return t ? DIET.map(([, n], i) => [n, s[i] / t]).filter((q) => q[1] >= 0.005).map(([n, v]) => `${n}${pct(v)}`).join('　') : 'まだ何も得ていない';
}

export function updateCard(force) {
  const E = U.cardEl, c = app.sel;
  if (!E || !c) return;
  const w = app.world, sp = c.sp, k = lifeNow(c), l = LIFE[k];
  const dead = !!c.dead;
  E.nm.replaceChildren(sp.name || '名前のない系統', h('span.chip', { style: { '--c': l.color } }, l.ja), c.tag ? h('span.chip', { style: { '--c': '#9dff6a' } }, `種:${w.tags.get(c.tag)?.name}`) : '');
  E.sub.textContent = dead ? DEAD_JA[c.dead] || '粒に還った' : `第${c.gen}世代　${years(c.age)}　同じ種${sp.pop}匹${c.sick > 0 ? '　病気' : ''}`;
  E.g1.style.setProperty('--v', dead ? 0 : Math.max(0, Math.min(1, (c.E + c.gut) / (c.Emax + c.gutMax))));
  E.g2.style.setProperty('--v', dead ? 0 : c.nc / c.B.n);
  E.fact.textContent = dietBar(E.diet, [c.inL, c.inE, c.inH]);
  if (!E.more.hidden && (force || !E.mt || performance.now() - E.mt > 900)) {
    E.mt = performance.now();
    const s = c.g.s, B = c.B;
    const r = c.push > 0 || B.cnt[FIN] ? reflexes(c.w, 4) : [];
    const kv = [
      ['速さ', c.spd.toFixed(1)],
      ['体の粒', `${c.nc}/${B.n}`],
      ['しとめた', `${c.kills}匹`],
      ['子', `${c.kids}匹`],
      ['すむ深さ', s[S.DEP] < 0.33 ? '浅瀬' : s[S.DEP] < 0.66 ? '中ほど' : '深海'],
      ['消化', s[S.DIET] > 0.66 ? '肉むき' : s[S.DIET] > 0.33 ? 'なんでも' : '粒むき'],
      ['つながり', `${nConn(c.g)}本`],
      ['学ぶ力', pct(c.lr)],
    ];
    E.more.replaceChildren(
      h('div.hr'),
      h('div.s.note', { style: { margin: '0 0 calc(4*var(--d))' } }, `体の粒（おすと、はたらきの説明が出る）`),
      cellButtons(B, s[S.HUE]),
      h('div.s.note', { style: { margin: 'calc(4*var(--d)) 0' } }, `体の形は${SYM_JA[c.g.sym]}`),
      h('dl.kv.s', null, ...kv.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])),
      h('div.s.note', { style: { margin: 'calc(6*var(--d)) 0 calc(2*var(--d))' } }, '身についたくせ（脳のつながりから読みとったもの）'),
      r.length ? h('ul.refl.s', null, ...r.map((q) => h('li', null, q))) : h('div.s', null, B.cnt[FIN] ? 'まだない。脳は白紙' : 'ヒレがないので、脳は使われていない'),
      h('label.row.s', { style: { 'margin-top': 'calc(6*var(--d))', 'min-height': '36px' } }, h('input', { type: 'checkbox', checked: app.prefs.sight, onchange: (e) => { app.prefs.sight = e.target.checked; savePref(); } }), '見えている範囲を海に表示する')
    );
  }
}
