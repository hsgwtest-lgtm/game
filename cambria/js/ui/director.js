// director.js — おまかせ観察。見どころを自分で探して、字幕をつけながら海をめぐるカメラ
import { app, lifeNow } from '../app.js';
import { h } from './dom.js';
import { sprite } from './sprite.js';
import { LIFE } from '../sim/history.js';
import { SYM_JA, nConn, FIN, EYE, FANG, SHELL, LEAF, SPINE } from '../sim/genome.js';
import { reflexes } from '../sim/seeds.js';

const U = app.ui;
const pick = (a) => a[(Math.random() * a.length) | 0];

// この個体について、いま言えることを集める
export function facts(c) {
  const B = c.B, k = lifeNow(c), sp = c.sp, out = [], n = B.cnt;
  const tot = c.inL + c.inE + c.inH || 1;
  if (k === 0) out.push(c.kills ? `これまでに${c.kills}匹をしとめた` : '牙で相手の粒を食いちぎって育つ', `活力の${Math.round((c.inH / tot) * 100)}%を狩りで得ている`);
  if (k === 1) out.push(n[SPINE] > n[SHELL] ? `棘${n[SPINE]}本。ぶつかってきた相手に刺さる` : `殻${n[SHELL]}枚で身をかためている`);
  if (k === 2) out.push(`葉${n[LEAF]}枚をひろげ、光だけで活力の${Math.round((c.inL / tot) * 100)}%をつくる`);
  if (k === 3) out.push(`ヒレ${n[FIN]}枚。すばやく泳いで粒を集める`);
  if (k === 4) out.push('ただよう粒を膜で取りこんで生きている');
  if (n[EYE]) out.push(`目は${n[EYE]}つ。見えている向きに限りがある`);
  if (n[FANG] && k !== 0) out.push(`牙が${n[FANG]}本あるが、まだ狩りは得意でない`);
  if (c.g.sym) out.push(`体は${SYM_JA[c.g.sym]}`);
  const cn = c.conn ?? nConn(c.g);
  if (n[FIN]) {
    const r = reflexes(c.w, 1)[0];
    if (r) out.push(`身についたくせ:「${r}」`);
    else out.push('脳はまだ白紙。まっすぐ泳ぐだけ');
    if (cn > 20) out.push(`脳のつながりは${cn}本まで増えた`);
  }
  out.push(`最初の祖先から${c.gen}世代め`);
  if (sp.pop <= 3) out.push('この種はもう数匹しかいない');
  else out.push(`いま${sp.pop}匹がくらす種`);
  if (c.sick > 0) out.unshift('流行り病にかかっている');
  if (c.kids > 2) out.push(`${c.kids}匹の子を残した`);
  return out;
}

export class Director {
  constructor() {
    this.c = null;
    this.t = 0;
    this.seen = [];
    this.want = null;
    this.lineT = 0;
  }
  reset() {
    this.t = 0;
    this.c = null;
  }
  // 見どころの点数
  choose(w) {
    let best = null, bs = -1;
    const L = w.list;
    for (let q = 0; q < 46 && L.length; q++) {
      const c = L[(Math.random() * L.length) | 0];
      if (!c || c.dead) continue;
      let s = Math.random() * 1.2;
      const k = lifeNow(c);
      if (w.t - c.biteT < 1.5) s += 2.2;
      s += [1.5, 1.1, 0.25, 0.9, 0.3][k];
      if (c.B.cnt[EYE]) s += 1.1;
      if (c.full) s += 0.8;
      s += Math.min(1, c.B.n / 30);
      if (c.tag) s += 1.4;
      if (this.seen.includes(c.sp.id)) s -= 1.6;
      if (c.age > c.life * 1.1) s -= 1;
      if (s > bs) {
        bs = s;
        best = c;
      }
    }
    return best;
  }
  look(c, v) {
    this.c = c;
    this.t = 11 + Math.random() * 5;
    this.seen.push(c.sp.id);
    if (this.seen.length > 7) this.seen.shift();
    v.td = Math.max(36, Math.min(96, 24 + c.rad * 9)) * (0.9 + Math.random() * 0.55);
    v.tpitch = 0.62 + Math.random() * 0.42;
    v.tyaw = v.yaw + (Math.random() - 0.5) * 1.6;
    this.spin = (Math.random() - 0.5) * 0.09;
    this.lines = facts(c);
    this.li = 0;
    this.lineT = 0;
    this.show(c);
  }
  show(c) {
    if (!U.cap || app.mode !== 'sea') return;
    U.cap.hidden = false;
    U.capTile.replaceChildren(sprite(c.g, 36));
    const l = LIFE[lifeNow(c)];
    this.line = h('p', null, this.lines[0] || '');
    U.capT.replaceChildren(h('b', null, c.sp.name || '名前のない系統'), ' ', h('span.chip', { style: { '--c': l.color } }, l.ja), this.line);
  }
  update(dt, w, v) {
    if (!U.tip) this.t -= dt; // 案内を読んでいるあいだは、同じ生き物を見せておく
    const c = this.c;
    if (!c || this.t <= 0 || (c.dead && this.t > 2.2)) {
      if (c && c.dead && !this.ended) {
        this.ended = true;
        this.t = 2.2;
        if (this.line) this.line.textContent = { starve: '飢えて、粒に還った', age: '寿命をまっとうし、粒に還った', eaten: '食べられて、粒に還った', hand: '粒に還った' }[c.dead];
        return;
      }
      if (this.t > 0 && c && c.dead) return;
      const n = this.choose(w);
      this.ended = false;
      if (n) this.look(n, v);
      return;
    }
    this.lineT += dt;
    if (this.lineT > 4.4 && this.lines.length > 1) {
      this.lineT = 0;
      this.li = (this.li + 1) % this.lines.length;
      if (this.line && !c.dead) this.line.textContent = this.lines[this.li];
    }
    const f = app.R.flyOf.get(c);
    if (f && f.x !== undefined) {
      v.tx = f.x;
      v.tz = f.z;
      v.ty = f.y;
    }
    v.tyaw += this.spin * dt;
    v.ease = 3.2;
  }
}
export { pick };
