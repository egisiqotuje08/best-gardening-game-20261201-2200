// audio.js — procedural WebAudio: every sound is a small oscillator gesture,
// no files. The context is created on the first user gesture (browser
// policy) and stays silent in screenshot staging, where nobody clicks.
// A prime harvest gets its own bright arpeggio so quality is audible too.

let ctx = null;

export function ensureAudio() {
  if (typeof window === 'undefined') return null;
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type = 'sine', gainPeak = 0.12, when = 0, slideTo = null) {
  const ac = ensureAudio();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function sfxPlant() {
  tone(520, 0.12, 'triangle', 0.1);
  tone(780, 0.1, 'triangle', 0.07, 0.05);
}

export function sfxWater() {
  tone(900, 0.28, 'sine', 0.07, 0, 320);
  tone(1200, 0.18, 'sine', 0.04, 0.06, 500);
}

export function sfxHarvest() {
  tone(880, 0.1, 'triangle', 0.1);
  tone(1174, 0.12, 'triangle', 0.1, 0.07);
  tone(1568, 0.16, 'triangle', 0.08, 0.14);
}

export function sfxPrime() {
  // the prime arpeggio climbs one note higher than an ordinary harvest
  tone(880, 0.1, 'triangle', 0.1);
  tone(1174, 0.1, 'triangle', 0.1, 0.06);
  tone(1568, 0.12, 'triangle', 0.1, 0.12);
  tone(2093, 0.22, 'triangle', 0.09, 0.18);
}

export function sfxCoin() {
  tone(988, 0.09, 'square', 0.05);
  tone(1319, 0.2, 'square', 0.05, 0.07);
}

export function sfxOrder() {
  tone(659, 0.1, 'triangle', 0.1);
  tone(880, 0.1, 'triangle', 0.1, 0.08);
  tone(1047, 0.1, 'triangle', 0.1, 0.16);
  tone(1319, 0.24, 'triangle', 0.1, 0.24);
}

export function sfxError() {
  tone(196, 0.16, 'sawtooth', 0.06);
}

export function sfxDay() {
  tone(523, 0.16, 'triangle', 0.09);
  tone(659, 0.16, 'triangle', 0.09, 0.12);
  tone(784, 0.26, 'triangle', 0.09, 0.24);
}

export function sfxSeason() {
  // the season-turn jingle: four rising notes, one per season of the year
  tone(523, 0.12, 'triangle', 0.1);
  tone(659, 0.12, 'triangle', 0.1, 0.09);
  tone(784, 0.12, 'triangle', 0.1, 0.18);
  tone(1047, 0.28, 'triangle', 0.1, 0.27);
}

export function sfxClick() {
  tone(700, 0.05, 'triangle', 0.05);
}

export function sfxRefill() {
  // a longer pour than a single watering: the can filling at the tap
  tone(500, 0.34, 'sine', 0.06, 0, 900);
  tone(750, 0.22, 'sine', 0.04, 0.1, 1150);
}
