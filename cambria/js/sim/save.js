// save.js — 海をまるごと保存・復元する（生き物・粒・種・系譜・年表）
import { World, Creature, setNextId, peekNextId } from './world.js';
import { Species, setHistIds, peekHistIds } from './history.js';
import { encodeGenome, decodeGenome, bytesToStr, strToBytes, buildBody } from './genome.js';
import { RNG } from '../core/rng.js';

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const u8 = (a) => bytesToStr(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));

export function packWorld(w) {
  const gs = [], gi = new Map();
  const G = (g) => {
    if (!g) return -1;
    let k = gi.get(g);
    if (k === undefined) {
      k = gs.length;
      gs.push(bytesToStr(encodeGenome(g, !!g.w)) + (g.w ? '' : '!'));
      gi.set(g, k);
    }
    return k;
  };
  const n = w.nf;
  const f = new Int16Array(n * 3), fe = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    f[i * 3] = Math.round(w.fx[i] * 200);
    f[i * 3 + 1] = Math.round(w.fz[i] * 200);
    f[i * 3 + 2] = Math.round(w.fy[i] * 200);
    fe[i] = Math.min(127, Math.round(w.fe[i] * 100)) | (w.fk[i] ? 128 : 0);
  }
  const H = w.hist;
  // 種（生きている名なしの種と、名前のある種すべて）
  const sps = [...new Set([...H.all, ...H.species])], si = new Map(sps.map((s, i) => [s, i]));
  for (const c of w.list) if (!si.has(c.sp)) (si.set(c.sp, sps.length), sps.push(c.sp));
  for (const e of w.bank) if (!si.has(e.sp)) (si.set(e.sp, sps.length), sps.push(e.sp));
  const near = (p) => {
    while (p && !si.has(p)) p = p.parent || p.anc;
    return p ? si.get(p) : -1;
  };
  // 系譜
  const recs = [], ri = new Map();
  const R = (r) => {
    const st = [];
    while (r && !ri.has(r)) {
      st.push(r);
      r = r.p;
    }
    while (st.length) {
      const q = st.pop();
      ri.set(q, recs.length);
      recs.push([q.id, q.p ? ri.get(q.p) : -1, r2(q.t), q.gen, q.ev, q.conn, q.sp ? near(q.sp) : -1, G(q.g)]);
    }
  };
  for (const c of w.list) R(c.rec);
  for (const e of w.bank) R(e.rec);
  const cr = w.list.map((c) => [
    c.id, G(c.g), ri.get(c.rec), si.get(c.sp), c.gen, c.parent, c.tag,
    r2(c.x), r2(c.z), r2(c.th), r2(c.vx), r2(c.vz), r2(c.E), r2(c.gut), c.res, r2(c.age), r2(c.spd),
    r2(c.inL), r2(c.inE), r2(c.inH), r2(c.dist), c.kills, c.kids, c.torn,
    bytesToStr(Uint8Array.from(c.hp, (v) => Math.min(255, Math.ceil(v * 40)))),
    c.tr ? u8(Int8Array.from(c.w, (v) => Math.max(-127, Math.min(127, Math.round(v * 31))))) : 0,
    r2(c.born || 0),
  ]);
  const S = sps.map((s) => [
    s.id, near(s.parent), s.anc ? near(s.anc) : -1, G(s.g), r2(s.t0), r2(s.t1), s.gen0, s.gen1, s.peak, s.total, s.named ? 1 : 0, s.name, s.life, s.cause,
    s.share.map(r2), r2(s.spd), r2(s.size), s.hist.map((v, i) => (i % 2 ? v : Math.round(v))), s.tag,
  ]);
  const l = Uint8Array.from(w.sea.l, (v) => Math.round(v * 255));
  const log = H.log.map((e) => (e.g ? { ...e, g: G(e.g) } : e));
  return {
    v: 1, seed: w.seed, M: w.M, rate: w.rate, t: r2(w.t), tick: w.tick, rng: w.rng.s, sunSet: w.sunSet ?? 1, calm: w.calm, beds: w.beds.map((b) => ({ ...b })), winter: w.winter, strain: w.strainId, hatchT: r2(w.hatchT),
    ids: [peekNextId(), ...peekHistIds()], maxGen: w.maxGen, births: w.births, deaths: w.deaths, nextTag: w.nextTag,
    sea: { l: bytesToStr(l), rocks: w.sea.rocks.map((k) => [r2(k.x), r2(k.z), r2(k.r), r2(k.h)]), vents: w.sea.vents.map((v) => [r2(v.x), r2(v.z)]) },
    free: [n, u8(f), bytesToStr(fe)],
    gs, recs, sps: S, cr,
    bank: w.bank.map((e) => [G(e.g), r2(e.t), ri.get(e.rec), si.get(e.sp), e.gen]),
    tags: [...w.tags].map(([id, t]) => [id, { ...t, g: t.g ? G(t.g) : -1 }]),
    hist: {
      log, first: H.first, best: H.best, step: H.step, lastT: r2(H.lastT), era: H.era, eras: H.eras, low: H.low, peakPop: r2(H.peakPop),
      line: H.line.map((q) => [Math.round(q.t), q.life, q.v.map(r3), q.d.map(r3)]),
    },
  };
}

export function unpackWorld(o) {
  const w = new World({ seed: o.seed, matter: o.M, rate: o.rate });
  w.t = o.t;
  w.tick = o.tick;
  w.rng = new RNG(1);
  w.rng.s = o.rng;
  w.sunSet = o.sunSet;
  w.calm = !!o.calm;
  w.beds = o.beds || [];
  w.winter = o.winter || 0;
  w.strainId = o.strain;
  w.hatchT = o.hatchT;
  w.maxGen = o.maxGen;
  w.births = o.births;
  w.deaths = o.deaths;
  w.nextTag = o.nextTag;
  setNextId(o.ids[0]);
  setHistIds(o.ids[1], o.ids[2]);
  const l = strToBytes(o.sea.l);
  for (let i = 0; i < w.sea.l.length; i++) w.sea.l[i] = l[i] / 255;
  w.sea.rocks = o.sea.rocks.map(([x, z, r, h]) => ({ x, z, r, h }));
  w.sea.rockGrid = null;
  w.sea.vents = o.sea.vents.map(([x, z]) => ({ x, z }));
  const gs = o.gs.map((s) => {
    const nb = s.endsWith('!');
    const g = decodeGenome(strToBytes(nb ? s.slice(0, -1) : s));
    if (nb) g.w = null;
    buildBody(g);
    return g;
  });
  const g_ = (i) => (i >= 0 ? gs[i] : null);
  // 粒
  const [n, a, b] = o.free;
  const fu = strToBytes(a), f = new Int16Array(fu.buffer.slice(0, n * 6)), fe = strToBytes(b);
  w.nf = n;
  for (let i = 0; i < n; i++) {
    w.fx[i] = f[i * 3] / 200;
    w.fz[i] = f[i * 3 + 1] / 200;
    w.fy[i] = f[i * 3 + 2] / 200;
    w.fe[i] = (fe[i] & 127) / 100;
    w.fk[i] = fe[i] >> 7;
  }
  const H = w.hist;
  const sps = o.sps.map((s) => {
    const q = new Species(g_(s[3]), null, s[4], s[6]);
    q.id = s[0];
    [q.t1, q.gen1, q.peak, q.total, q.named, q.name, q.life, q.cause, q.share, q.spd, q.size, q.hist, q.tag] = [s[5], s[7], s[8], s[9], !!s[10], s[11], s[12], s[13], s[14], s[15], s[16], s[17], s[18]];
    return q;
  });
  setHistIds(o.ids[1], o.ids[2]);
  o.sps.forEach((s, i) => {
    sps[i].parent = s[1] >= 0 ? sps[s[1]] : null;
    sps[i].anc = s[2] >= 0 ? sps[s[2]] : null;
    if (sps[i].named) H.names.add(sps[i].name);
  });
  const recs = [];
  for (const r of o.recs) {
    const q = { id: r[0], p: r[1] >= 0 ? recs[r[1]] : null, t: r[2], gen: r[3], ev: r[4], conn: r[5], sp: r[6] >= 0 ? sps[r[6]] : null, g: g_(r[7]), nk: 0, alive: false };
    if (q.p) q.p.nk++;
    recs.push(q);
  }
  H.nRec = recs.length;
  for (const c of o.cr) {
    const q = new Creature(gs[c[1]], c[7], c[8], c[9]);
    q.id = c[0];
    q.rec = recs[c[2]];
    q.rec.alive = true;
    q.sp = sps[c[3]];
    q.gen = c[4];
    q.parent = q.fam = c[5];
    q.tag = c[6];
    [q.vx, q.vz, q.E, q.gut, q.res, q.age, q.spd, q.inL, q.inE, q.inH, q.dist, q.kills, q.kids, q.torn] = c.slice(10, 24);
    const hp = strToBytes(c[24]);
    for (let i = 0; i < q.hp.length; i++) q.hp[i] = (hp[i] || 0) / 40;
    q.at.fill(-9);
    if (c[25] && q.tr) {
      const u = strToBytes(c[25]), s8 = new Int8Array(u.buffer);
      for (let i = 0; i < q.w.length; i++) q.w[i] = s8[i] / 31;
    }
    q.born = c[26];
    q.sp.pop++;
    w.list.push(q);
    w.byId.set(q.id, q);
    w.refresh(q);
    q.E = c[12];
  }
  setNextId(o.ids[0]);
  H.species = sps.filter((s) => s.pop > 0);
  H.all = sps.filter((s) => s.named);
  for (const e of o.bank) {
    const q = { g: gs[e[0]], t: e[1], rec: recs[e[2]], sp: sps[e[3]], gen: e[4] };
    q.rec.nk++;
    w.bank.push(q);
  }
  for (const [id, t] of o.tags) w.tags.set(id, { ...t, g: g_(t.g) });
  const h = o.hist;
  H.log = h.log.map((e) => (typeof e.g === 'number' ? { ...e, g: g_(e.g) } : e));
  H.first = h.first;
  H.best = h.best;
  H.step = h.step;
  H.lastT = h.lastT;
  H.era = h.era;
  H.eras = h.eras;
  H.low = h.low;
  H.peakPop = h.peakPop;
  H.line = h.line.map(([t, life, v, d]) => ({ t, life, v, d }));
  w.events.length = 0;
  return w;
}
