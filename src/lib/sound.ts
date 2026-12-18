// Sound effects are synthesised with Web Audio, so there are no files to download or license.
const KEY = 'rienchen_muted';
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
let ctx: AudioContext | undefined;

export const isMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* storage blocked */ }
}

/** [frequency in Hz, start offset in s, duration in s] */
type Note = [number, number, number];

const SOUNDS = {
  tap: { wave: 'sine', volume: 0.08, notes: [[520, 0, 0.05]] },
  right: { wave: 'triangle', volume: 0.22, notes: [[660, 0, 0.1], [990, 0.09, 0.2]] },
  wrong: { wave: 'square', volume: 0.08, notes: [[220, 0, 0.14], [165, 0.13, 0.25]] },
  finish: { wave: 'triangle', volume: 0.22, notes: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.45]] },
  start: { wave: 'sine', volume: 0.16, notes: [[392, 0, 0.09], [523, 0.08, 0.09], [659, 0.16, 0.16]] },
  next: { wave: 'sine', volume: 0.1, notes: [[440, 0, 0.05], [660, 0.05, 0.08]] },
  match: { wave: 'sine', volume: 0.18, notes: [[784, 0, 0.07], [1175, 0.06, 0.14]] },
  combo: { wave: 'triangle', volume: 0.2, notes: [[784, 0, 0.08], [988, 0.07, 0.08], [1175, 0.14, 0.08], [1568, 0.21, 0.25]] },
  lose: { wave: 'triangle', volume: 0.18, notes: [[392, 0, 0.18], [330, 0.17, 0.18], [262, 0.34, 0.45]] },
  flip: { wave: 'sine', volume: 0.12, notes: [[300, 0, 0.04], [620, 0.03, 0.07]] },
  heart: { wave: 'sine', volume: 0.2, notes: [[440, 0, 0.1], [587, 0.1, 0.1], [880, 0.2, 0.25]] },
} satisfies Record<string, { wave: OscillatorType; volume: number; notes: Note[] }>;

export function play(name: keyof typeof SOUNDS) {
  if (muted || typeof AudioContext === 'undefined') return;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  const { wave, volume, notes } = SOUNDS[name];
  for (const [freq, at, length] of notes) {
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length);
  }
}
