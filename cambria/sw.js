// sw.js — オフラインでも遊べるように、全ファイルを保存しておく（tools/build_sw.py で作る。直接なおさない）
const CACHE = 'tsubu-cambria-f3919effec';
const FILES = [
  "./",
  "./css/app.css",
  "./data/sea.json",
  "./fonts/pm10.woff2",
  "./fonts/pm12.woff2",
  "./fonts/pm12b.woff2",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./js/app.js",
  "./js/core/audio.js",
  "./js/core/rng.js",
  "./js/core/store.js",
  "./js/core/update.js",
  "./js/gfx/camera.js",
  "./js/gfx/cloud.js",
  "./js/gfx/palette.js",
  "./js/gfx/renderer.js",
  "./js/gfx/seabed.js",
  "./js/gfx/shaders.js",
  "./js/gfx/specimen.js",
  "./js/guide/howto.js",
  "./js/guide/ink.js",
  "./js/guide/kin.js",
  "./js/guide/particon.js",
  "./js/guide/parts.js",
  "./js/guide/stage.js",
  "./js/main.js",
  "./js/sim/brain.js",
  "./js/sim/genome.js",
  "./js/sim/history.js",
  "./js/sim/names.js",
  "./js/sim/powers.js",
  "./js/sim/save.js",
  "./js/sim/sea.js",
  "./js/sim/seeds.js",
  "./js/sim/tank.js",
  "./js/sim/world.js",
  "./js/ui/brainview.js",
  "./js/ui/card.js",
  "./js/ui/director.js",
  "./js/ui/dom.js",
  "./js/ui/flow.js",
  "./js/ui/guide.js",
  "./js/ui/hud.js",
  "./js/ui/icons.js",
  "./js/ui/input.js",
  "./js/ui/lineage.js",
  "./js/ui/misc.js",
  "./js/ui/powersheet.js",
  "./js/ui/records.js",
  "./js/ui/seedsheet.js",
  "./js/ui/sprite.js",
  "./js/ui/title.js",
  "./js/ui/tree.js",
  "./lib/three.module.min.js",
  "./manifest.json"
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
// はじめのころの版は、自分では入れかわれない。こちらから読み直させる
const FIRST = ['412b36f935', '27d206e747', '78cf17452c'].map((v) => 'tsubu-cambria-' + v);
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(async (ks) => {
    // 同じ github.io のほかのアプリの保存は消さない
    const old = ks.filter((k) => k.startsWith('tsubu-cambria-') && k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    if (old.some((k) => FIRST.includes(k))) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate?.(c.url)?.catch(() => {});
  }));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', self.location).pathname)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request).catch(() => (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
