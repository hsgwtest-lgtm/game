// update.js — オフライン用の保存と、新しい版への入れかえ
// 版がとどいたとき、はじめの画面ならその場で読み直す。海を見ている最中は読み直さず、知らせるだけ（つぎにひらくと新しい版になる）
const KEY = 'tsubu-cambria:swap';
// where() は、いまの画面: 'title'（はじめの画面） / 'sea'（海を見ている） / ''（説明や確認をひらいている）
export function watchUpdate(where, say) {
  const sw = navigator.serviceWorker;
  if (!sw || !(location.protocol === 'https:' || /[?&]sw\b/.test(location.search))) return;
  let had = !!sw.controller, reg = null, asked = 0;
  // 公開されている版を見に行く（ひらいたときと、1時間以上たって戻ってきたとき）
  const ask = () => {
    if (!reg || document.hidden || Date.now() - asked < 3.6e6) return;
    asked = Date.now();
    reg.update().catch(() => {});
  };
  const swap = () => {
    const at = where();
    if (at === 'sea') return say('つぎにひらくと、新しい版になる');
    if (at !== 'title') return setTimeout(swap, 1000);
    try {
      // 続けて何度も読み直さない
      if (Date.now() - (+sessionStorage.getItem(KEY) || 0) < 60000) return;
      sessionStorage.setItem(KEY, Date.now());
    } catch {}
    say('新しい版に入れかえる');
    setTimeout(() => (where() === 'title' ? location.reload() : swap()), 1100);
  };
  sw.addEventListener('controllerchange', () => {
    if (had) swap();
    had = true; // はじめて保存したときは、入れかえではない
  });
  sw.register('sw.js').then((r) => { reg = r; ask(); }).catch(() => {});
  document.addEventListener('visibilitychange', ask);
}
