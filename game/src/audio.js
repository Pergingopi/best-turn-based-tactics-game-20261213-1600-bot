// CINDER BANNER — WebAudio synth sound effects. No audio files: every sound is a few
// oscillators and filtered noise, created lazily on the first user gesture.

let ctx = null;
let muted = false;
let unlocked = false;

// Browsers refuse to start audio before a user gesture; main.js calls this on the
// first click or keypress, and until then every effect is a silent no-op.
export function unlockAudio() {
  unlocked = true;
  ensureContext();
}

export function setMuted(value) {
  muted = value;
  return muted;
}
export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// One enveloped oscillator note: frequency glide from f0 to f1 over `dur` seconds.
function tone(f0, f1, dur, type = 'sine', gain = 0.12, delay = 0) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// Short burst of filtered noise for impacts, fire and footsteps on ash.
function noiseBurst(dur, filterFreq, gain = 0.1, delay = 0) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

// Named effects the game logic asks for; each is a tiny composition of the two primitives.
export const sfx = {
  select() { tone(660, 880, 0.07, 'triangle', 0.06); },
  move() { noiseBurst(0.12, 900, 0.05); tone(220, 180, 0.1, 'sine', 0.03); },
  swing() { noiseBurst(0.14, 2600, 0.07); },
  hit() { noiseBurst(0.16, 700, 0.16); tone(160, 60, 0.18, 'square', 0.08); },
  crit() { tone(1180, 1760, 0.16, 'sawtooth', 0.08); noiseBurst(0.2, 1200, 0.14); },
  miss() { noiseBurst(0.18, 3400, 0.05); },
  arrow() { tone(1400, 500, 0.16, 'sine', 0.05); },
  fireball() { noiseBurst(0.5, 500, 0.2); tone(120, 40, 0.5, 'sawtooth', 0.1); },
  heal() { tone(523, 784, 0.22, 'sine', 0.08); tone(784, 1046, 0.26, 'sine', 0.06, 0.1); },
  stun() { tone(300, 90, 0.25, 'square', 0.09); },
  death() { tone(320, 50, 0.45, 'triangle', 0.12); noiseBurst(0.3, 400, 0.08); },
  levelup() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.09, i * 0.09)); },
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.1, i * 0.13)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.97, 0.34, 'triangle', 0.1, i * 0.16)); },
  turn() { tone(440, 440, 0.09, 'triangle', 0.05); tone(587, 587, 0.12, 'triangle', 0.05, 0.09); },
};
