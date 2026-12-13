// audio.js — tiny WebAudio synth: no audio files, every sound is an oscillator.
// Bumps thud, keys chime, relics arpeggiate, wardens sting. Starts on first input
// (browser autoplay rules) and M mutes. All original, all local.

let ctx = null;
let muted = false;

export function unlockAudio() {
  if (ctx || typeof window === 'undefined') return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) ctx = new AC();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, dur, type = 'sine', gain = 0.12, delay = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  step: () => tone(180 + Math.random() * 40, 0.05, 'triangle', 0.03),
  bump: () => tone(90, 0.12, 'square', 0.07, 0, 60),
  shard: () => tone(1320, 0.09, 'sine', 0.08),
  key: () => { tone(880, 0.14, 'triangle', 0.14); tone(1318, 0.22, 'triangle', 0.14, 0.09); },
  relic: () => [659, 880, 1108, 1318].forEach((f, i) => tone(f, 0.2, 'sine', 0.12, i * 0.07)),
  trap: () => tone(320, 0.25, 'sawtooth', 0.1, 0, 110),
  locked: () => { tone(220, 0.12, 'square', 0.08); tone(196, 0.18, 'square', 0.08, 0.11); },
  flash: () => { tone(1568, 0.3, 'sine', 0.16, 0, 2637); tone(784, 0.2, 'triangle', 0.1, 0.03); },
  chalk: () => tone(2400, 0.06, 'sine', 0.04),
  chalkUp: () => tone(1800, 0.06, 'sine', 0.04),
  caught: () => tone(520, 0.4, 'sawtooth', 0.14, 0, 130),
  clear: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.26, 'triangle', 0.14, i * 0.1)),
  won: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.4, 'triangle', 0.15, i * 0.13)),
  lost: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, 'triangle', 0.14, i * 0.18)),
};

export function playSound(event) {
  if (event && SOUNDS[event]) SOUNDS[event]();
}
