// audio.js — every sound is synthesised: suit plucks, bell tolls, thuds.
// No files, no network. Starts on the first click (browser autoplay rules).

let ctx = null;
let muted = false;

export function audioReady() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return !!ctx;
}
export function toggleMute() { muted = !muted; return muted; }
export const isMuted = () => muted;

function tone(freq, { type = 'sine', dur = 0.35, gain = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function noiseBurst(dur = 0.12, gain = 0.12, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
  const amp = ctx.createGain(); amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t);
}

// A struck bell: fundamental plus two inharmonic partials, long decay.
export function bell(freq = 392, gain = 0.2, delay = 0) {
  tone(freq, { dur: 1.6, gain, delay });
  tone(freq * 2.74, { dur: 0.9, gain: gain * 0.35, delay });
  tone(freq * 5.43, { dur: 0.45, gain: gain * 0.14, delay });
}

export const sfx = {
  draw() { noiseBurst(0.07, 0.05); tone(880, { type: 'triangle', dur: 0.08, gain: 0.04 }); },
  play(suitNote) { tone(suitNote, { type: 'triangle', dur: 0.4, gain: 0.14 }); bell(suitNote * 2, 0.05); },
  harmony() { tone(1046.5, { type: 'triangle', dur: 0.3, gain: 0.1 }); tone(1568, { type: 'triangle', dur: 0.4, gain: 0.08, delay: 0.07 }); },
  attack() { noiseBurst(0.16, 0.16); tone(140, { type: 'sawtooth', dur: 0.18, gain: 0.08, slide: -70 }); },
  hurt() { tone(220, { type: 'square', dur: 0.12, gain: 0.05, slide: -90 }); },
  death() { bell(196, 0.14); noiseBurst(0.25, 0.08, 0.02); },
  ward() { tone(1568, { dur: 0.5, gain: 0.09 }); tone(2093, { dur: 0.6, gain: 0.05, delay: 0.05 }); },
  heal() { [523.25, 659.25, 783.99].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.4, gain: 0.08, delay: i * 0.09 })); },
  face() { bell(261.63, 0.22); noiseBurst(0.2, 0.14); },
  turn() { bell(523.25, 0.1); },
  select() { tone(1174.7, { type: 'triangle', dur: 0.09, gain: 0.05 }); },
  deny() { tone(174.61, { type: 'square', dur: 0.14, gain: 0.05 }); },
  win() { [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(f, 0.16, i * 0.16)); },
  lose() { [392, 329.63, 261.63, 196].forEach((f, i) => bell(f, 0.18, i * 0.34)); },
};
