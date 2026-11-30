// Tiny synthesised sounds, all WebAudio, no files: a chop thock, a pickup blip, a wolf
// growl, a fire crackle and a dawn chime. The context is created on the first user gesture,
// so the game stays silent (and error-free) in screenshot mode.

let ctx = null;
let master = null;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
  } catch {
    return null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

function tone(freq, dur, type, slideTo, when = 0) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(1, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, filterFreq) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, len, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq || 900;
  const gain = c.createGain();
  gain.gain.value = 0.7;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

export const sfx = {
  chop() { noiseBurst(0.07, 700); tone(150, 0.08, 'triangle', 70); },
  pickup() { tone(660, 0.09, 'sine', 990); },
  eat() { tone(420, 0.08, 'sine', 300); tone(540, 0.1, 'sine', 380, 0.09); },
  build() { tone(220, 0.12, 'triangle', 330); noiseBurst(0.1, 500); },
  swing() { noiseBurst(0.09, 2400); },
  hit() { tone(120, 0.18, 'sawtooth', 55); noiseBurst(0.12, 500); },
  wolfDie() { tone(300, 0.35, 'sawtooth', 60); },
  growl() { tone(85, 0.5, 'sawtooth', 60); },
  dawn() { tone(523, 0.25, 'sine'); tone(659, 0.25, 'sine', null, 0.14); tone(784, 0.4, 'sine', null, 0.28); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', null, i * 0.16)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', null, i * 0.18)); },
};
