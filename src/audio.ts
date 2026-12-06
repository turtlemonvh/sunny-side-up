// Sound effects made in code, so there are no audio files to download.

let ac: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) { muted = m; }

/** Browsers only allow sound after a tap, so call this from one. */
export function unlockAudio() {
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') void ac.resume();
  } catch {
    ac = null;
  }
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType, gain: number, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, f0: number, f1: number, gain: number, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 6;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  hop: () => tone(300, 620, 0.16, 'square', 0.07),
  land: () => tone(140, 70, 0.09, 'sine', 0.2),
  trip: () => { tone(220, 90, 0.18, 'sawtooth', 0.1); noise(0.12, 1800, 500, 0.15); },
  toast: () => { tone(880, 880, 0.08, 'triangle', 0.12); tone(1320, 1320, 0.14, 'triangle', 0.12, 0.07); },
  fall: () => tone(520, 160, 0.4, 'triangle', 0.08),
  splat: () => {
    // A wet smack, a low thud, then a couple of drips.
    noise(0.38, 3200, 180, 0.5);
    tone(190, 45, 0.28, 'sine', 0.35);
    tone(420, 900, 0.07, 'sine', 0.12, 0.3);
    tone(360, 760, 0.07, 'sine', 0.1, 0.44);
    tone(300, 640, 0.08, 'sine', 0.08, 0.62);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.11)),
  click: () => tone(660, 660, 0.05, 'triangle', 0.06),
};
