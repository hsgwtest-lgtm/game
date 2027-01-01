// flow.js — 時間の進め方（止める・1倍・4倍・16倍・最速）
import { app } from '../app.js';
export function setSpeed(v) {
  if (v === 0) app.paused = !app.paused;
  else {
    app.paused = false;
    app.speed = v;
  }
  app.ui.refresh?.();
}
