// Plays the recording for a text (see scripts/make_audio.py); the device voice is only a fallback.
import manifest from '../data/audio.json';

const CLIPS: Record<string, string> = manifest;
const player = typeof Audio === 'undefined' ? undefined : new Audio();

export const canSpeak = !!player;

// iPhones only allow sound from a player that has been started by a touch at least once
if (player && typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => {
    if (player.src) return;
    player.muted = true;
    player.src = `./audio/${Object.values(CLIPS)[0]}`;
    player.play().then(() => player.pause()).catch(() => {});
  }, { once: true, capture: true });
}

/** Downloads clips ahead of time, so they play without a pause when needed. */
export function preload(texts: string[]) {
  for (const text of new Set(texts)) {
    if (CLIPS[text]) fetch(`./audio/${CLIPS[text]}`).catch(() => {});
  }
}

export function speak(text: string, rate = 1, onEnd?: () => void) {
  if (!player) return;
  player.onended = onEnd ?? null;
  const file = CLIPS[text];
  if (!file) return deviceVoice(text, rate);
  player.pause();
  player.muted = false;
  player.src = `./audio/${file}`;
  player.defaultPlaybackRate = rate < 0.6 ? 0.7 : 1;
  player.playbackRate = player.defaultPlaybackRate;
  player.play().catch((e: Error) => {
    // AbortError only means a newer clip replaced this one
    if (e.name === 'NotSupportedError') deviceVoice(text, rate);
  });
}

function deviceVoice(text: string, rate: number) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = rate * 0.8;
  const chinese = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase() === 'zh-cn');
  // skip the novelty voices some Apple devices list first (Eddy, Grandma, Rocko...)
  u.voice = chinese.find((v) => /tingting|婷婷|google|xiaoxiao|huihui/i.test(v.name))
    ?? chinese.find((v) => !/eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i.test(v.name))
    ?? null;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
