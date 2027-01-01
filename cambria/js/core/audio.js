// audio.js — ピコピコ音。海のようすで和音と音の数が変わる、静かな自動演奏つき
let ac = null, master = null, bus = null, delay = null;
export const snd = { on: true, music: true, mood: { life: [0, 0, 1, 0, 0], pop: 0 } };

export function unlock() {
  if (ac) {
    if (ac.state !== 'running') ac.resume().catch(() => {});
    return;
  }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  try {
    ac = new C();
    master = ac.createGain();
    master.gain.value = snd.on ? 0.5 : 0;
    master.connect(ac.destination);
    bus = ac.createGain();
    bus.gain.value = 0.9;
    bus.connect(master);
    delay = ac.createDelay(1);
    delay.delayTime.value = 0.36;
    const fb = ac.createGain();
    fb.gain.value = 0.42;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1700;
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    lp.connect(master);
    ac.resume().catch(() => {});
    setInterval(tick, 120);
  } catch {
    ac = null;
  }
}
export function setSound(on) {
  snd.on = on;
  if (master) master.gain.setTargetAtTime(on ? 0.5 : 0, ac.currentTime, 0.05);
}
export function suspend(v) {
  if (!ac) return;
  if (v) ac.suspend().catch(() => {});
  else ac.resume().catch(() => {});
}

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
function tone(n, t, dur, vol, type = 'square', wet = 0, slide = 0) {
  if (!ac || ac.state !== 'running') return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(NOTE(n), t);
  if (slide) o.frequency.exponentialRampToValueAtTime(NOTE(n + slide), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g);
  g.connect(bus);
  if (wet) {
    const w = ac.createGain();
    w.gain.value = wet;
    g.connect(w);
    w.connect(delay);
  }
  o.start(t);
  o.stop(t + dur + 0.02);
}
let nb = null;
function noise(t, dur, vol, freq) {
  if (!ac || ac.state !== 'running') return;
  if (!nb) {
    nb = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  s.buffer = nb;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(bus);
  s.start(t);
  s.stop(t + dur);
}

const last = {};
export function sfx(k, v = 1) {
  if (!ac || !snd.on || ac.state !== 'running') return;
  const t = ac.currentTime;
  const gap = { bite: 0.09, birth: 0.14, death: 0.2, tap: 0.02 }[k] ?? 0.05;
  if (last[k] && t - last[k] < gap) return;
  last[k] = t;
  if (k === 'tap') tone(84, t, 0.05, 0.05);
  else if (k === 'open') { tone(72, t, 0.06, 0.05); tone(79, t + 0.05, 0.08, 0.05); }
  else if (k === 'close') { tone(79, t, 0.05, 0.04); tone(72, t + 0.045, 0.07, 0.04); }
  else if (k === 'pick') { tone(76, t, 0.07, 0.06, 'triangle', 0.3); tone(83, t + 0.06, 0.12, 0.06, 'triangle', 0.3); }
  else if (k === 'bite') noise(t, 0.05, 0.1 * v, 1500);
  else if (k === 'birth') tone(88, t, 0.09, 0.022 * v, 'triangle', 0.4, 5);
  else if (k === 'death') tone(52, t, 0.22, 0.03 * v, 'triangle', 0.2, -8);
  else if (k === 'species') [76, 79, 83, 88].forEach((n, i) => tone(n, t + i * 0.07, 0.16, 0.045, 'square', 0.4));
  else if (k === 'first') [64, 71, 76, 80, 83, 88].forEach((n, i) => tone(n, t + i * 0.09, 0.3, 0.06, 'square', 0.5));
  else if (k === 'extinct') [67, 64, 60, 55].forEach((n, i) => tone(n, t + i * 0.13, 0.28, 0.05, 'triangle', 0.4));
  else if (k === 'plant') [60, 67, 72, 76, 79].forEach((n, i) => tone(n, t + i * 0.06, 0.2, 0.06, 'triangle', 0.4));
  else if (k === 'food') [91, 95, 98].forEach((n, i) => tone(n, t + i * 0.04, 0.08, 0.03, 'triangle', 0.3));
  else if (k === 'meteor') { noise(t, 0.5, 0.5, 180); tone(36, t, 0.7, 0.25, 'triangle', 0, -18); }
  else if (k === 'morph') tone(64 + (v | 0), t, 0.07, 0.035, 'triangle', 0.3);
  else if (k === 'no') { tone(50, t, 0.09, 0.05); tone(47, t + 0.08, 0.1, 0.05); }
}

// 自動演奏: くらし方の割合で和音の明るさが、数で音の多さが変わる
const CH = { leaf: [48, 55, 59, 62, 64, 67], hunt: [45, 52, 55, 59, 60, 64], guard: [41, 48, 52, 55, 57, 60], swift: [50, 57, 60, 62, 65, 69], graze: [43, 50, 53, 57, 59, 62] };
let beat = 0, next = 0, chord = CH.leaf;
function tick() {
  if (!ac || ac.state !== 'running' || !snd.on || !snd.music) return;
  const step = 0.3;
  if (next < ac.currentTime) next = ac.currentTime + 0.05;
  while (next < ac.currentTime + 0.3) {
    if (beat % 16 === 0) {
      const l = snd.mood.life, n = ['hunt', 'guard', 'leaf', 'swift', 'graze'];
      let s = 0;
      for (const v of l) s += v;
      let r = Math.random() * (s || 1), k = 2;
      for (let i = 0; i < 5; i++) {
        r -= l[i];
        if (r <= 0) {
          k = i;
          break;
        }
      }
      chord = CH[n[k]];
      tone(chord[0] - 12, next, 4.2, 0.07, 'triangle');
      tone(chord[1] - 12, next + 0.02, 3.6, 0.035, 'triangle');
    }
    const p = 0.16 + Math.min(0.34, snd.mood.pop / 700);
    if (Math.random() < p) {
      const n = chord[2 + ((Math.random() * 4) | 0)] + (Math.random() < 0.35 ? 24 : 12);
      tone(n, next, 0.5, 0.02, 'square', 0.6);
    }
    beat++;
    next += step;
  }
}
