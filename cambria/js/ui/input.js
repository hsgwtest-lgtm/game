// input.js — 指とマウスの操作（動かす・寄る・回す・選ぶ・道具を使う）
import { app } from '../app.js';

export function bindInput(cv, on) {
  const P = new Map();
  let moved = 0, t0 = 0, pinch = null, lastTap = 0, lx = 0, ly = 0;
  const uv = (e) => ({ u: e.clientX / innerWidth, v: e.clientY / innerHeight });
  const two = () => {
    const [a, b] = [...P.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture?.(e.pointerId);
    P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    on.first?.();
    if (P.size === 1) {
      moved = 0;
      t0 = performance.now();
      on.down?.(uv(e));
    } else if (P.size === 2) {
      pinch = two();
      moved = 99;
      on.cancel?.();
    }
    e.preventDefault();
  });
  cv.addEventListener('pointermove', (e) => {
    const p = P.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (P.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 7) on.drag?.(dx / innerWidth, dy / innerHeight, uv(e), e.buttons === 2 || e.shiftKey);
    } else if (P.size === 2 && pinch) {
      const q = two();
      let da = q.a - pinch.a;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      on.pinch?.(pinch.d / Math.max(20, q.d), da, (q.x - pinch.x) / innerWidth, (q.y - pinch.y) / innerHeight);
      pinch = q;
    }
  });
  const up = (e) => {
    if (!P.has(e.pointerId)) return;
    P.delete(e.pointerId);
    if (P.size === 1) {
      pinch = null;
      moved = 99;
      return;
    }
    if (P.size) return;
    on.up?.(uv(e));
    if (e.type === 'pointerup' && moved <= 7 && performance.now() - t0 < 600) {
      const now = performance.now();
      const dbl = now - lastTap < 320 && Math.hypot(e.clientX - lx, e.clientY - ly) < 30;
      lastTap = dbl ? 0 : now;
      lx = e.clientX;
      ly = e.clientY;
      on.tap?.(uv(e), dbl);
    }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    on.pinch?.(Math.exp(e.deltaY * 0.0012), 0, 0, 0);
  }, { passive: false });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('input')) return;
    on.key?.(e.key);
  });
  // iOS のダブルタップ拡大などを止める
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
}
export { app };
