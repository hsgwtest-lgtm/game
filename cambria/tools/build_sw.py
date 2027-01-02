#!/usr/bin/env python3
# ファイルを変えたら実行する: sw.js の版と、オフライン用に保存するファイルの一覧を作りなおす
import hashlib, json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
skip = {'tools', '.git'}
files = []
h = hashlib.sha256()
for p in sorted(root.rglob('*')):
    r = p.relative_to(root)
    if p.is_dir() or r.parts[0] in skip or p.name in ('sw.js', 'README.md', '.gitignore', 'og.png') or p.name.startswith('LICENSE'):
        continue
    files.append('./' + r.as_posix())
    h.update(r.as_posix().encode() + p.read_bytes())
ver = h.hexdigest()[:10]
js = f"""// sw.js — オフラインでも遊べるように、全ファイルを保存しておく（tools/build_sw.py で作る。直接なおさない）
const CACHE = 'tsubu-cambria-{ver}';
const FILES = {json.dumps(['./'] + files, ensure_ascii=False, indent=2)};
self.addEventListener('install', (e) => {{
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, {{ cache: 'reload' }})))).then(() => self.skipWaiting()));
}});
// はじめのころの版は、自分では入れかわれない。こちらから読み直させる
const FIRST = ['412b36f935', '27d206e747', '78cf17452c'].map((v) => 'tsubu-cambria-' + v);
self.addEventListener('activate', (e) => {{
  e.waitUntil(caches.keys().then(async (ks) => {{
    // 同じ github.io のほかのアプリの保存は消さない
    const old = ks.filter((k) => k.startsWith('tsubu-cambria-') && k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    if (old.some((k) => FIRST.includes(k))) for (const c of await self.clients.matchAll({{ type: 'window' }})) c.navigate?.(c.url)?.catch(() => {{}});
  }}));
}});
self.addEventListener('fetch', (e) => {{
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', self.location).pathname)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, {{ ignoreSearch: true }})).then((r) => r || fetch(e.request).catch(() => (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
}});
"""
(root / 'sw.js').write_text(js, 'utf-8')
print(ver, len(files), 'files', sum((root / f).stat().st_size for f in files) // 1024, 'KB')
