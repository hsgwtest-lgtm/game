// store.js — この端末の中への保存（IndexedDB。使えないときは何もしない）
const DB = 'tsubu-cambria', ST = 'kv';
let db = null;
function open() {
  if (db) return Promise.resolve(db);
  return new Promise((ok, ng) => {
    if (!self.indexedDB) return ng(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok((db = r.result));
    r.onerror = () => ng(r.error);
    r.onblocked = () => ng(new Error('blocked'));
  });
}
async function tx(mode, f) {
  const d = await open();
  return new Promise((ok, ng) => {
    const t = d.transaction(ST, mode), q = f(t.objectStore(ST));
    t.oncomplete = () => ok(q?.result);
    t.onerror = t.onabort = () => ng(t.error);
  });
}
export const store = {
  get: (k) => tx('readonly', (s) => s.get(k)).catch(() => undefined),
  set: (k, v) => tx('readwrite', (s) => s.put(v, k)).then(() => true, () => false),
  del: (k) => tx('readwrite', (s) => s.delete(k)).then(() => true, () => false),
};
// 小さな設定は localStorage に
const P = 'tsubu-cambria:prefs';
export function loadPrefs(def) {
  try {
    return { ...def, ...JSON.parse(localStorage.getItem(P) || '{}') };
  } catch {
    return { ...def };
  }
}
export function savePrefs(p) {
  try {
    localStorage.setItem(P, JSON.stringify(p));
  } catch {}
}
