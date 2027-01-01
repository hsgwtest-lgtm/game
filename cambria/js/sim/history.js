// history.js — 進化の観測係。種の分かれ目・系統樹・年表・時代・グラフの記録
//   ここは「見て記録する」だけで、生き物には何も教えない
import { distance, nConn, NTYPE, S, CORE, SKIN, FIN, EYE, FANG, SHELL, LEAF, SPINE, MUT_JA } from './genome.js';
import { nameFor } from './names.js';

export const SPLIT = 0.5; // 種の始祖からこれ以上はなれたら、新しい種とみなす
export const CONFIRM = 5; // この数まで増えたら「種」として名前をつける

// くらし方（観測された結果を、あとから人が分けたもの）
export const LIFE = [
  { id: 'hunt', ja: '捕食', long: 'ほかの生き物を食いちぎって育つ', color: '#ff5d5d' },
  { id: 'guard', ja: '守り', long: '殻や棘で身を守る', color: '#f2b84b' },
  { id: 'leaf', ja: '光合成', long: '葉で光をあびて生きる', color: '#58d26b' },
  { id: 'swift', ja: '俊足', long: 'すばやく泳いで粒を集め、逃げる', color: '#4fc3f7' },
  { id: 'graze', ja: '採食', long: 'ただよう粒を食べて生きる', color: '#d9c7ff' },
];
export const LIFE_I = { hunt: 0, guard: 1, leaf: 2, swift: 3, graze: 4 };

// 植えた種を、海のほかの泳ぐ生き物と比べるための数字
export const HABITS = [
  { more: 'よく食べる', less: 'あまり食べない', e: 0.03, f: (c) => c.inE / (c.age + 2) },
  { more: 'よく狩る', less: 'あまり狩らない', e: 0.02, f: (c) => c.inH / (c.age + 2) },
  { more: '明るい所にいる', less: '暗い所にいる', e: 0.04, f: (c) => c.lit },
  { more: '速く泳ぐ', less: 'ゆっくり泳ぐ', e: 0.2, f: (c) => c.spd },
  { more: '仲間のそばにいる', less: '仲間とはなれている', e: 0.06, f: (c) => c.kinNear },
  { more: '牙をもつ相手に近づく', less: '牙をもつ相手からはなれている', e: 0.03, f: (c) => c.fear },
  { more: '力いっぱい泳ぐ', less: 'あまり動かない', e: 0.1, f: (c) => c.thr },
];
// 欲 → それがいちばん表れる数字（食べる 狩る 身を守る 光 探検 群れる 休む）
const DRIVE_TO = [0, 1, 5, 2, 3, 4, 6];
const WANT = [1, 1, -1, 1, 1, 1, -1]; // その数字が大きいほど方針どおりなら 1、小さいほどなら -1
// いちばん強い欲が、行動に表れているか
export function effectOf(w, tag) {
  const a = tag.st, b = w.hist.norm;
  let k = 0;
  for (let d = 1; d < 7; d++) if (Math.abs(tag.drives[d]) > Math.abs(tag.drives[k])) k = d;
  if (!a || !b || !tag.drives[k]) return null;
  const i = DRIVE_TO[k], q = HABITS[i], r = (a[i] + q.e) / (b[i] + q.e);
  const dir = r > 1.12 ? 1 : r < 0.89 ? -1 : 0;
  return { i, r, ja: dir > 0 ? q.more : dir < 0 ? q.less : '', ok: dir === WANT[k] * Math.sign(tag.drives[k]) };
}
// 平均とのちがいが大きい順に [ことば, 倍率]
export function habitsOf(w, tag, skip, max = 2) {
  const a = tag.st, b = w.hist.norm;
  if (!a || !b) return [];
  return HABITS.map((q, i) => [q, (a[i] + q.e) / (b[i] + q.e)])
    .filter(([, r], i) => i !== skip && i !== 4 && (r > 1.25 || r < 0.8))
    .sort((x, y) => Math.abs(Math.log(y[1])) - Math.abs(Math.log(x[1])))
    .slice(0, max)
    .map(([q, r]) => [r > 1 ? q.more : q.less, r]);
}

const GUARD = 0.2; // 体の2割以上が殻か棘なら「守り」
// 記録から、いまのくらし方を読みとる
export function lifeOf(c) {
  const B = c.B, n = B.n;
  const tot = c.inL + c.inE + c.inH;
  const arm = (B.cnt[SHELL] + B.cnt[SPINE]) / n;
  if (tot > 0.8) {
    if (c.inH / tot > 0.3) return 0;
    if (arm >= GUARD) return 1;
    if (c.inL / tot > 0.45) return 2;
  } else {
    if (B.cnt[FANG] && c.sp && c.sp.life === 0) return 0;
    if (arm >= GUARD) return 1;
    if (B.cnt[LEAF] / n > 0.3) return 2;
  }
  if (B.cnt[FIN] && c.spd > 3.4) return 3;
  return 4;
}

let spId = 1;
let recId = 1;
export const setHistIds = (a, b) => {
  spId = Math.max(spId, a);
  recId = Math.max(recId, b);
};
export const peekHistIds = () => [spId, recId];

export class Species {
  constructor(g, parent, t, gen) {
    this.id = spId++;
    this.parent = parent; // Species
    this.g = g; // 始祖の遺伝子
    this.t0 = t;
    this.t1 = -1; // 絶滅した時刻
    this.gen0 = gen;
    this.gen1 = gen;
    this.pop = 0;
    this.peak = 0;
    this.total = 0;
    this.named = false;
    this.name = '';
    this.life = 4;
    this.cause = [0, 0, 0]; // 餓死・寿命・捕食
    this.share = [0, 0, 0]; // 光・粒・狩り の割合
    this.spd = 0;
    this.size = 0;
    this.hist = []; // [時刻, 数] を交互に
    this.tag = 0;
    this.wild = false;
  }
}

// 1体ごとの記録（生きている子孫がいるあいだだけ残す）
class Rec {
  constructor(id, parent, t, gen, ev) {
    this.id = id;
    this.p = parent;
    this.t = t;
    this.gen = gen;
    this.ev = ev;
    this.g = null; // 遺伝子
    this.nk = 0; // 生きているつながりの数
    this.alive = true;
    this.conn = 0;
    this.sp = null;
  }
}

const EVERY = 2; // 種の数を記録する間隔（秒）
export const SERIES = ['pop', 'size', 'speed', 'fang', 'armor', 'eye', 'leaf', 'conn', 'lr', 'species'];

export class History {
  constructor(world) {
    this.w = world;
    this.species = []; // 生きている種（名前のないものも含む）
    this.all = []; // 名前のついた種（絶滅したものも含む）
    this.names = new Set();
    this.log = []; // 年表
    this.first = {}; // はじめての出来事
    this.best = { size: 6, speed: 0, conn: 0, kills: 0 };
    this.line = []; // 全体のグラフ {t, v:[...], life:[5]}
    this.step = EVERY;
    this.lastT = 0;
    this.era = null;
    this.eraCand = null;
    this.eras = [];
    this.drives = [];
    this.lastHunt = -99;
    this.low = 0;
    this.peakPop = 0;
    this.nRec = 0;
  }

  note(type, o = {}) {
    const e = { t: this.w.t, type, ...o };
    this.log.push(e);
    if (this.log.length > 400) {
      // 小さな出来事から忘れる
      const i = this.log.findIndex((x) => !x.big);
      this.log.splice(i >= 0 ? i : 0, 1);
    }
    this.w.emit('log', { e });
    return e;
  }

  born(c, parent, ev, from = null) {
    const w = this.w;
    // 系譜の記録
    const pr = parent ? parent.rec : from ? from.rec : null;
    const r = new Rec(recId++, pr, w.t, c.gen, ev);
    r.g = c.g;
    if (pr) pr.nk++;
    c.rec = r;
    this.nRec++;
    // 種
    let sp = null;
    if (parent) {
      sp = parent.sp;
      if (ev && distance(c.g, sp.g) > SPLIT) {
        // 近い姉妹の種があれば、そちらに入れる
        let best = null, bd = SPLIT * 0.62;
        for (const o of this.species) {
          if (o.parent !== sp && o !== sp.parent && o.parent !== sp.parent) continue;
          const d = distance(c.g, o.g);
          if (d < bd) {
            bd = d;
            best = o;
          }
        }
        if (best) sp = best;
        else {
          sp = new Species(c.g, parent.sp, w.t, c.gen);
          sp.life = parent.sp.life;
          this.species.push(sp);
        }
      }
    } else if (from) {
      // 休眠卵からかえった: もとの種がよみがえる
      sp = from.sp;
      if (distance(c.g, sp.g) > SPLIT) {
        sp = new Species(c.g, from.sp, w.t, c.gen);
        this.species.push(sp);
      } else if (!this.species.includes(sp)) {
        sp.t1 = -1;
        sp.pop = 0;
        this.species.push(sp);
        if (sp.named) sp.hist.push(w.t, 0);
      }
    } else {
      for (const o of this.species) if ((c.tag || 0) === o.tag && distance(c.g, o.g) < SPLIT * 0.5) sp = o;
      if (!sp) {
        sp = new Species(c.g, null, w.t, c.gen);
        this.species.push(sp);
      }
    }
    if (c.tag) sp.tag = c.tag;
    c.sp = sp;
    r.sp = sp;
    sp.pop++;
    sp.total++;
    if (c.gen > sp.gen1) sp.gen1 = c.gen;
    if (sp.pop > sp.peak) sp.peak = sp.pop;
    if (!sp.named && (sp.pop >= CONFIRM || (sp.tag && !sp.parent))) this.confirm(sp, c);
    if (ev && parent) this.firsts(c);
  }

  confirm(sp, c) {
    sp.named = true;
    // 名前のない祖先の種は飛ばして、名前のある祖先につなぐ
    let p = sp.parent;
    while (p && !p.named) p = p.parent;
    sp.anc = p;
    const tag = sp.tag && !sp.parent ? this.w.tags.get(sp.tag) : null;
    sp.name = tag && !this.names.has(tag.name) ? tag.name : nameFor(sp.g, sp, this.names); // 植えた種の始祖は、つけた名前のまま
    this.names.add(sp.name);
    this.all.push(sp);
    if (p) this.note('species', { sp: sp.id, name: sp.name, from: p.name });
    else if (!sp.tag && this.all.length > 1) this.note('species', { sp: sp.id, name: sp.name, from: '' });
    this.trimAll();
  }
  trimAll() {
    // 覚えておく種は多くても 600（小さく短く絶えた種から忘れる。ただし子孫の種がいるものは残す）
    if (this.all.length <= 600) return;
    const keep = new Set();
    for (const s of this.all) {
      if (s.t1 < 0) {
        let p = s;
        while (p && !keep.has(p)) {
          keep.add(p);
          p = p.anc;
        }
      }
    }
    const cand = this.all.filter((s) => !keep.has(s)).sort((a, b) => a.peak - b.peak);
    const drop = new Set(cand.slice(0, 120));
    for (const s of this.all) while (s.anc && drop.has(s.anc)) s.anc = s.anc.anc;
    this.all = this.all.filter((s) => !drop.has(s));
  }

  // はじめての器官・記録の更新
  firsts(c) {
    const B = c.B, w = this.w;
    const FT = [[FIN, 'fin'], [EYE, 'eye'], [FANG, 'fang'], [SHELL, 'shell'], [LEAF, 'leaf'], [SPINE, 'spine']];
    for (const [t, k] of FT) {
      if (!this.first[k] && B.cnt[t]) {
        this.first[k] = w.t;
        this.note('first', { what: k, id: c.id, sp: c.sp.id, big: true, g: c.g });
      }
    }
    if (c.g.sym !== 0 && !this.first.sym) {
      this.first.sym = w.t;
      this.note('first', { what: 'sym', id: c.id, sp: c.sp.id, big: true, g: c.g });
    }
  }

  hunted(by, o) {
    const w = this.w;
    if (!this.first.kill) {
      this.first.kill = w.t;
      this.note('first', { what: 'kill', id: by.id, sp: by.sp.id, name: by.sp.name, to: o.sp.name, big: true, g: by.g });
    }
    if (by.kills > this.best.kills && by.kills >= 5) {
      this.best.kills = by.kills + 2;
      this.note('record', { what: 'kills', v: by.kills, sp: by.sp.id, name: by.sp.name, g: by.g });
    }
    this.lastHunt = w.t;
  }

  died(c) {
    const sp = c.sp;
    sp.pop--;
    const why = c.dead === 'starve' ? 0 : c.dead === 'age' ? 1 : 2;
    sp.cause[why]++;
    if (sp.pop <= 0) {
      sp.t1 = this.w.t;
      const i = this.species.indexOf(sp);
      if (i >= 0) this.species.splice(i, 1);
      if (sp.named) {
        sp.hist.push(this.w.t, 0);
        if (sp.peak >= 12) this.note('extinct', { sp: sp.id, name: sp.name, why: sp.cause.indexOf(Math.max(...sp.cause)), span: sp.t1 - sp.t0, peak: sp.peak });
      }
    }
    // 子孫のいない記録は消す
    const r = c.rec;
    r.alive = false;
    this.slim(r);
    this.prune(r);
  }
  prune(r) {
    while (r && !r.alive && r.nk === 0) {
      const p = r.p;
      this.nRec--;
      r.p = null;
      if (p) p.nk--;
      r = p;
    }
  }
  release(r) {
    r.nk--;
    this.prune(r);
  }
  // 死んだ祖先の記録は、脳の中身をすてて軽くする（体の形は残す）
  slim(r) {
    if (!r.g) return;
    r.conn = nConn(r.g);
    const g = r.g;
    r.g = { sym: g.sym, q: g.q, r: g.r, t: g.t, s: g.s, body: g.body, w: null };
  }

  // 1秒ごとの観測
  tick() {
    const w = this.w, L = w.list;
    for (const s of this.species) {
      s.acc = 0;
      s.aL = 0;
      s.aE = 0;
      s.aH = 0;
      s.aS = 0;
      s.aN = 0;
      s.lv = [0, 0, 0, 0, 0];
    }
    const life = [0, 0, 0, 0, 0];
    let size = 0, speed = 0, fang = 0, arm = 0, eye = 0, leaf = 0, conn = 0, lr = 0, mass = 0;
    const dr = new Float32Array(7);
    for (const c of L) {
      const k = lifeOf(c);
      c.life5 = k;
      const B = c.B;
      life[k] += c.nc;
      mass += c.nc;
      size += B.n;
      speed += c.spd;
      fang += B.cnt[FANG] / B.n;
      arm += (B.cnt[SHELL] + B.cnt[SPINE]) / B.n;
      eye += B.cnt[EYE];
      leaf += B.cnt[LEAF] / B.n;
      if (c.conn === undefined) c.conn = nConn(c.g);
      conn += c.conn;
      lr += c.lr;
      for (let d = 0; d < 7; d++) dr[d] += c.g.s[S.D + d];
      const s = c.sp;
      s.acc++;
      s.aL += c.inL;
      s.aE += c.inE;
      s.aH += c.inH;
      s.aS += c.spd;
      s.aN += B.n;
      s.lv[k]++;
      if (B.n > this.best.size && c.full) {
        if (B.n >= this.best.size + 4) {
          this.note('record', { what: 'size', v: B.n, id: c.id, sp: s.id, name: s.name, big: B.n >= 24, g: c.g });
          this.best.size = B.n;
        }
      }
      if (c.age > 12 && c.spd > this.best.speed + 0.8 && c.spd > 3.5) {
        this.best.speed = c.spd;
        this.note('record', { what: 'speed', v: c.spd, id: c.id, sp: s.id, name: s.name, g: c.g });
      }
    }
    const n = L.length || 1;
    for (const s of this.species) {
      if (!s.acc) continue;
      const tot = s.aL + s.aE + s.aH || 1;
      const a = 0.15;
      s.share[0] += (s.aL / tot - s.share[0]) * a;
      s.share[1] += (s.aE / tot - s.share[1]) * a;
      s.share[2] += (s.aH / tot - s.share[2]) * a;
      s.spd += (s.aS / s.acc - s.spd) * a;
      s.size += (s.aN / s.acc - s.size) * a;
      let b = 0;
      for (let k = 1; k < 5; k++) if (s.lv[k] > s.lv[b]) b = k;
      s.life = b;
    }
    if (w.t - this.lastT >= this.step) {
      this.lastT = w.t;
      for (const s of this.species) if (s.named) s.hist.push(w.t, s.pop);
      this.line.push({
        t: w.t,
        life,
        v: [L.length, size / n, speed / n, fang / n, arm / n, eye / n, leaf / n, conn / n, lr / n, this.species.reduce((a, s) => a + (s.named ? 1 : 0), 0)],
        d: Array.from(dr, (x) => x / n),
      });
      // 長くなったら間引く
      if (this.line.length > 480) {
        this.line = this.line.filter((_, i) => i % 2 === 0 || i > 440);
        this.step = Math.min(64, this.step * 2);
        for (const s of this.all) {
          if (s.hist.length > 240) {
            const h = [];
            for (let i = 0; i < s.hist.length; i += 2) if (i === 0 || i >= s.hist.length - 2 || (i >> 1) % 2 === 0) h.push(s.hist[i], s.hist[i + 1]);
            s.hist = h;
          }
        }
      }
    }
    this.watchEra(life, mass, n, size / n, arm / n, speed / n);
    // 大量絶滅・大繁栄
    this.peakPop = Math.max(this.peakPop * 0.9985, L.length);
    if (!this.low && this.peakPop > 70 && L.length < this.peakPop * 0.35) {
      this.low = w.t;
      this.note('crash', { big: true, v: L.length, from: Math.round(this.peakPop) });
    }
    if (this.low && L.length > this.peakPop * 0.7) this.low = 0;
    // ユーザーの種
    if (w.tags.size) this.norm = this.habit(L.filter((c) => !c.tag), this.norm);
    for (const [id, tag] of w.tags) {
      if (tag.pop) tag.st = this.habit(L.filter((c) => c.tag === id), tag.st);
      let p = 0, gen = 0;
      for (const c of L)
        if (c.tag === id) {
          p++;
          if (c.gen > gen) gen = c.gen;
        }
      tag.pop = p;
      if (gen > tag.gen) tag.gen = gen;
      if (p > tag.peak) tag.peak = p;
      if (p > 0) tag.t1 = -1;
      if (Math.round(w.tick / 20) % 4 === 0) {
        tag.hist.push(p);
        if (tag.hist.length > 160) tag.hist = tag.hist.filter((_, i) => i % 2 === 0);
      }
      if (p === 0 && tag.t1 < 0 && w.t > tag.t0 + 2) {
        tag.t1 = w.t;
        this.note('seedend', { big: true, name: tag.name, span: w.t - tag.t0, gen: tag.gen, tag: id });
      }
    }
  }

  // 泳ぐ生き物たちの暮らしぶりの平均（ゆっくり追いかける）
  habit(list, old) {
    const a = HABITS.map(() => 0);
    let n = 0;
    for (const c of list) {
      if (c.push <= 0 || c.age < 5) continue;
      n++;
      for (let i = 0; i < a.length; i++) a[i] += HABITS[i].f(c);
    }
    if (!n) return old;
    return a.map((v, i) => (old ? old[i] + (v / n - old[i]) * 0.03 : v / n));
  }

  // 時代: 海の粒をいちばん多く占めているくらし方で決まる
  watchEra(life, mass, n, size, arm, speed) {
    const w = this.w;
    let k = 4;
    for (let i = 0; i < 5; i++) if (life[i] > life[k]) k = i;
    let key = LIFE[k].id;
    if (k === 4 && !this.first.fin) key = 'dawn';
    else if (size > 26) key = 'giant';
    if (!this.era) {
      this.era = { key, t: w.t };
      this.eras.push(this.era);
      return;
    }
    if (key === this.era.key) {
      this.eraCand = null;
      return;
    }
    if (!this.eraCand || this.eraCand.key !== key) {
      this.eraCand = { key, t: w.t };
      return;
    }
    if (w.t - this.eraCand.t > 40) {
      this.era = { key, t: this.eraCand.t };
      this.eras.push(this.era);
      if (this.eras.length > 200) this.eras.shift();
      this.eraCand = null;
      this.note('era', { big: true, era: key });
    }
  }

  // ある個体の祖先をさかのぼる（古い順）
  ancestry(c) {
    const a = [];
    let r = c.rec;
    while (r) {
      a.push(r);
      r = r.p;
    }
    return a.reverse();
  }
}

export const ERA_JA = {
  dawn: '原初の時代',
  hunt: '牙の時代',
  guard: '殻と棘の時代',
  leaf: '葉の時代',
  swift: '泳ぎ手の時代',
  graze: '漂う粒食いの時代',
  giant: '巨獣の時代',
};
export { MUT_JA, CORE, SKIN, NTYPE };
