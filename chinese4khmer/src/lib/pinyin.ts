/** Lower-case pinyin without tones, spaces or punctuation; ü is kept as `v`. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/u\u0308/gi, 'v')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]/gu, '')
    .toLowerCase();

/** Accepts `v` or `u` where the answer has ü. */
export const samePinyin = (typed: string, py: string) => {
  const a = plain(typed);
  const b = plain(py);
  return a === b || a === b.replace(/v/g, 'u');
};

const TONES = ['āáǎà', 'ēéěè', 'īíǐì', 'ōóǒò', 'ūúǔù', 'ǖǘǚǜ'];

/** Spellings that differ from `py` in the tone of one syllable. Empty if it has only neutral tones. */
export function toneVariants(py: string): string[] {
  const chars = [...py.normalize('NFC')];
  const out: string[] = [];
  chars.forEach((c, i) => {
    const set = TONES.find((t) => t.includes(c.toLowerCase()));
    if (!set) return;
    for (const other of set) {
      if (other === c.toLowerCase()) continue;
      const copy = [...chars];
      copy[i] = c === c.toLowerCase() ? other : other.toUpperCase();
      out.push(copy.join(''));
    }
  });
  return out;
}
