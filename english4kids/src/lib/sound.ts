import clips from '../data/audio.json';

const CLIPS: Record<string, string> = clips;
const player = typeof Audio === 'undefined' ? undefined : new Audio();
let ctx: AudioContext | undefined;

/** Plays the recording of a word or sentence. */
export function say(text: string) {
  const file = CLIPS[text];
  if (!player || !file) return;
  player.src = `./audio/${file}`;
  player.play().catch(() => {});
}

const EFFECTS = {
  tap: [[520, 0, 0.06]],
  right: [[660, 0, 0.1], [880, 0.09, 0.1], [1320, 0.18, 0.22]],
  wrong: [[330, 0, 0.12], [262, 0.12, 0.2]],
  win: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.5]],
} as const;

/** Short synthesised effects: [frequency, start, length]. */
export function chime(name: keyof typeof EFFECTS) {
  if (typeof AudioContext === 'undefined') return;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  for (const [freq, at, length] of EFFECTS[name]) {
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(name === 'tap' ? 0.06 : 0.18, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length);
  }
}
