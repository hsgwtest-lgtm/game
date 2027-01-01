// 海を指定の時間だけ進めて、保存データを書き出す（開発用・はじめから見られる海づくり）
//   node tools/make_world.mjs seed=4 min=40 out=/tmp/w.json
import fs from 'node:fs';
import { World, HZ } from '../js/sim/world.js';
import { packWorld, unpackWorld } from '../js/sim/save.js';
const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const w = new World({ seed: +(A.seed || 1), matter: 5000 });
w.begin();
const N = (+(A.min || 10)) * 60 * HZ;
for (let i = 0; i < N; i++) { w.step(); w.events.length = 0; }
const o = packWorld(w);
const s = JSON.stringify(o);
fs.writeFileSync(A.out || '/tmp/w.json', s);
const w2 = unpackWorld(JSON.parse(s));
console.log(`pop=${w.list.length}→${w2.list.length} 粒=${w.countMatter()}→${w2.countMatter()} 種=${w.hist.all.length}→${w2.hist.all.length} 記録=${w.hist.nRec}→${w2.hist.nRec} 大きさ=${(s.length / 1024).toFixed(0)}KB`);
for (let i = 0; i < 600; i++) { w2.step(); w2.events.length = 0; }
console.log('復元後30秒 pop=', w2.list.length, '粒=', w2.countMatter());
