// misc.js — あそびかた・メニュー・時をとばす・課題・はじめの案内
import { app, savePref, saveSea, HZ } from '../app.js';
import { h, icon, xbtn, btn, years } from './dom.js';
import { setSound, snd, sfx } from '../core/audio.js';
import { LIFE, ERA_JA } from '../sim/history.js';
import { LIFE_ICON } from './hud.js';
import { typeColor } from './card.js';
import { TYPE_JA } from '../sim/genome.js';

const U = app.ui;

const PARTS = ['ほかの粒をまとめる中心。こわれると死ぬ', 'ただよう粒を取りこみ、消化する。活力もためる', '水をおして泳ぐ。なければ海底にすわる', '遠くを見る。つく向きだけが見える', '相手の粒を食いちぎる。ヒレの力で深く刺さる', 'かたくて重い。かみつきをはね返す', '光で活力をつくる。じっとしているほどよく働く', 'ぶつかってきた相手に刺さる'];

export function openHelp() {
  const close = () => el.remove();
  const el = h(
    'div.modal',
    null,
    h(
      'div.box',
      null,
      h('h3', null, 'これは何？'),
      h('p', null, '粒が集まってできた生き物の海。はじめは、核1つと膜3つの同じ生き物だけ。脳はまっ白。'),
      h('p', null, '「こう進化しなさい」という指示も、点数も、ゴールもない。子を残すとき、設計図の写しまちがいが少し起こる。うまく生きのびた形だけが残る。それだけで、捕食者も、殻で守るものも、速く逃げるものも、光で生きるものも、勝手に生まれてくる。'),
      h('p', null, '海の粒の数はいつも同じ。食べるとは粒をうばうこと、死ぬとは粒に戻ること。'),
      h('h3', null, '見かた'),
      h('ul.refl', null, ...['1本指で動かす。2本指で寄る・回す・かたむける', '生き物をタップすると札が出て、追いかける', '「先祖」で、最初の祖先から今までの姿の変化を見る', '右上の数字で時間を速める。≫は最速、その右は時をとばす', '「手を出す」で環境を変える。「種を植える」で自分の種を放す'].map((t) => h('li', null, t))),
      h('h3', null, '体の粒は8種類'),
      h('div.refl.s', null, ...TYPE_JA.map((n, t) => h('div.row', { style: { 'align-items': 'flex-start' } }, h('i.dot', { style: { '--c': typeColor(t, 0.55), 'margin-top': 'calc(2*var(--d))' } }), h('b', { style: { width: 'calc(24*var(--d))', flex: 'none' } }, n), h('span', null, PARTS[t])))),
      h('h3', null, 'くらし方の色'),
      h('p.s.note', null, '見る側があとから分けたもの。生き物は自分の種類を知らない。'),
      h('div.refl.s', { style: { 'margin-top': 'calc(3*var(--d))' } }, ...LIFE.map((l, i) => h('div.row', null, icon(LIFE_ICON[i], '#0a1226', '#0a1226'), h('span.chip', { style: { '--c': l.color } }, l.ja), h('span', null, l.long)))),
      h('div.acts2', null, btn('.go', 'とじる', close))
    )
  );
  U.over.append(el);
  sfx('open');
}

export function openMenu() {
  U.closeCard?.(true);
  const P = app.prefs;
  const close = () => {
    el.remove();
    app.modal = null;
  };
  const seg = (vals, get, set) => {
    const s = h('div.seg');
    const f = () => s.replaceChildren(...vals.map(([n, v]) => h('button' + (get() === v ? '.on' : ''), { type: 'button', onclick: () => { set(v); savePref(); sfx('tap'); f(); } }, n)));
    f();
    return s;
  };
  const el = h(
    'section.sheet',
    null,
    h('div.sh', null, icon('menu', '#0a1226'), h('h2', null, 'メニュー'), xbtn(close)),
    h(
      'div.sc',
      null,
      h('div.acts2', { style: { display: 'grid', gap: 'calc(6*var(--d))' } }, btn('', 'あそびかた', openHelp, 'help'), btn('', '観察の課題', () => { close(); openGoals(); }, 'star')),
      h('h3', null, 'ドットの大きさ'),
      seg([['細かい', 3], ['ふつう', 4], ['粗い', 6]], () => P.pixel, (v) => { P.pixel = v; U.resize(); }),
      h('h3', null, '音'),
      seg([['なし', 0], ['効果音だけ', 1], ['効果音と曲', 2]], () => (!P.sound ? 0 : P.music ? 2 : 1), (v) => { P.sound = v > 0; P.music = v > 1; snd.music = P.music; setSound(P.sound); }),
      h('div.hr'),
      h('p.s.note', { style: { 'margin-bottom': 'calc(6*var(--d))' } }, '海は1分ごとと、画面をとじるときに、この端末へ自動で保存される。'),
      btn('.wide', 'はじめの画面にもどる', async () => { close(); await saveSea(); U.toTitle(); }, 'back')
    )
  );
  app.modal = close;
  U.root.append(el);
  sfx('open');
}

// ---- 時をとばす ----
export function openSkip() {
  U.closeCard?.(true);
  const close = () => {
    el.remove();
    app.modal = null;
  };
  const el = h(
    'div.modal',
    { onclick: (e) => e.target === el && close() },
    h(
      'div.box',
      null,
      h('b', null, '時をとばす'),
      h('p.s.note', { style: { margin: 'calc(4*var(--d)) 0 calc(8*var(--d))' } }, '海の中で本当に起こることを、見せずに計算だけ進める。とちゅうで止められる。'),
      h('div', { style: { display: 'grid', gap: 'calc(6*var(--d))' } }, ...[['少し（200万年）', 200], ['しばらく（1,000万年）', 1000], ['ずっと先（5,000万年）', 5000]].map(([n, v]) => btn('', n, () => { close(); runSkip(v); }, 'skip')), btn('.dk', 'やめる', close))
    )
  );
  app.modal = close;
  U.root.append(el);
  sfx('open');
}
function runSkip(sec) {
  const w = app.world, t0 = w.t, t1 = t0 + sec;
  const a = { all: w.hist.all.length, gen: w.maxGen, log: w.hist.log.length, pop: w.list.length };
  const lastLog = w.hist.log[w.hist.log.length - 1];
  let stop = false;
  const big = h('b', { style: { 'font-size': 'calc(24*var(--d))', 'line-height': 'calc(30*var(--d))', display: 'block' } }), sub = h('div.s.note'), bar = h('i'), feed = h('div.s', { style: { height: 'calc(68*var(--d))', overflow: 'hidden' } });
  const act = h('div.acts2', null, btn('', 'ここで止める', () => (stop = true)));
  const box = h('div.box', null, big, sub, h('div.skipbar', null, bar), feed, act);
  const el = h('div.modal', null, box);
  U.over.append(el);
  app.skipping = true;
  let seen = lastLog;
  const tick = () => {
    const s = performance.now();
    while (w.t < t1 && !stop && performance.now() - s < 26) {
      for (let i = 0; i < 4 && w.t < t1; i++) w.step();
      w.events.length = 0;
    }
    big.textContent = years(w.t);
    sub.textContent = `${ERA_JA[w.hist.era?.key || 'dawn']}・第${w.maxGen}世代・${w.list.length}匹`;
    bar.style.width = ((w.t - t0) / sec) * 100 + '%';
    const L = w.hist.log, k = L.lastIndexOf(seen);
    for (const e of L.slice(k + 1)) {
      const q = U.sayLog(e);
      feed.prepend(h('div', { style: e.big ? { 'font-weight': 700 } : {} }, q.t));
      while (feed.children.length > 6) feed.lastChild.remove();
    }
    seen = L[L.length - 1] || seen;
    if (w.t < t1 && !stop) return requestAnimationFrame(tick);
    app.skipping = false;
    const sp = w.hist.all.length - a.all;
    act.replaceChildren(
      h('p', null, `${years(w.t - t0)}が過ぎた。新しい種が${sp}、世代は${w.maxGen - a.gen}進んだ。`),
      btn('.go', '海を見る', () => { el.remove(); U.director.reset(); }, 'eye', '#1a0c0c', '#fdfdf4'),
      btn('', '系統樹を見る', () => { el.remove(); U.openTree(); }, 'tree')
    );
    sfx('first');
    saveSea();
  };
  requestAnimationFrame(tick);
}

// ---- 観察の課題 ----
export const GOALS = [
  ['hunt', 'はじめての捕食を見とどける', (w) => w.hist.first.kill],
  ['era3', '3つの時代を見る', (w) => w.hist.eras.length >= 3],
  ['sp10', '10種が同時にくらす海にする', (w) => w.hist.species.filter((s) => s.named).length >= 10],
  ['all5', '5つのくらし方がすべてそろう', (w) => w.hist.line.length && w.hist.line[w.hist.line.length - 1].life.every((v) => v > 0)],
  ['giant', '粒30以上の巨大な体を見つける', (w) => w.hist.best.size >= 30],
  ['eyes', '目が4つ以上の生き物を見つける', (w) => w.list.some((c) => c.B.cnt[3] >= 4)],
  ['learn', '自分で学ぶ生き物が、半分をこえる', (w) => w.list.length > 30 && w.list.filter((c) => c.lr > 0.1).length > w.list.length / 2],
  ['seed10', '自分の種を10世代つなぐ', (w) => [...w.tags.values()].some((t) => t.gen >= 10)],
  ['seed40', '自分の種を40匹まで増やす', (w) => [...w.tags.values()].some((t) => t.peak >= 40)],
  ['seedhunt', '自分の種から、捕食するものが出る', (w) => w.list.some((c) => c.tag && c.life5 === 0)],
  ['regrow', '大量絶滅のあと、8種までもどす', (w) => w.hist.log.some((e) => (e.type === 'crash' || e.type === 'meteor') && w.t - e.t > 30) && w.hist.species.filter((s) => s.named).length >= 8],
  ['g100', '100世代をこえる', (w) => w.maxGen >= 100],
  ['y1', '1億年つづける', (w) => w.t >= 10000],
];
export function checkGoals() {
  const w = app.world, D = (app.prefs.goals ||= {});
  if (!w || !app.playing || app.modal || app.mode !== 'sea') return;
  for (const [id, t, f] of GOALS) {
    if (D[id] || app.prefs.already?.includes(id)) continue;
    let ok = false;
    try {
      ok = f(w);
    } catch {}
    if (!ok) continue;
    D[id] = Date.now();
    savePref();
    if (app.mode === 'sea') {
      U.toast(`課題達成: ${t}`);
      sfx('first');
    }
    break;
  }
}
// 進んだ海をひらいたとき、はじめから満たされている課題は数えない
export function skipGoals(w) {
  app.prefs.already = w?.preset
    ? GOALS.filter(([, , f]) => {
        try {
          return f(w);
        } catch {
          return false;
        }
      }).map(([id]) => id)
    : [];
  savePref();
}
export function openGoals() {
  const D = app.prefs.goals || {};
  const close = () => {
    el.remove();
    app.modal = null;
  };
  const el = h('section.sheet.full', null, h('div.sh', null, icon('star', '#0a1226'), h('h2', null, `観察の課題　${GOALS.filter(([id]) => D[id]).length}/${GOALS.length}`), xbtn(close)), h('div.sc', null, h('p.s.note', null, 'やらなくてもいい、観察のめあて。'), ...GOALS.map(([id, t]) => h('div.log', { style: { 'grid-template-columns': 'auto 1fr' } }, icon(D[id] ? 'check' : 'eye', D[id] ? '#ff3f5e' : '#dcc48c', '#dcc48c'), h('div', { style: D[id] ? {} : { color: 'var(--brown)' } }, t)))));
  app.modal = close;
  U.root.append(el);
  sfx('open');
}

// ---- はじめの案内 ----
export function tips() {
  const S = [
    ['これが最初の生き物。', '核1つと膜3つだけ。脳は白紙で、指示も目標もない。'],
    ['ただよう粒が食べ物。', '粒がたまると体が育ち、子を残す。そのとき設計図が少しだけ変わる。'],
    ['時間を速めてみよう。', '右上の数字が速さ。しばらく進めると、ヒレや葉をもつものが現れはじめる。'],
    ['見ているだけでいい。', '右下のフィルムは「おまかせ観察」。見どころを探して、字幕をつけてくれる。'],
  ];
  let i = 0;
  const a = h('b'), b = h('p'), n = btn('', 'つぎへ', () => (++i < S.length ? show() : end()));
  const el = h('div#tip', null, a, b, h('div.row', null, h('span.s.note.grow', null, ''), n));
  const end = () => {
    el.remove();
    U.tip = null;
    U.cap.style.visibility = '';
    app.prefs.seen = true;
    savePref();
  };
  const show = () => {
    a.textContent = S[i][0];
    b.textContent = S[i][1];
    el.querySelector('.note').textContent = `${i + 1}/${S.length}`;
    n.querySelector('span').textContent = i === S.length - 1 ? 'はじめる' : 'つぎへ';
  };
  U.cap.style.visibility = 'hidden';
  show();
  U.root.append(el);
  U.tip = end;
}
export { HZ };
