/** `pic` is an emoji, or a CSS colour written as `#rrggbb`. */
export interface Word { en: string; pic: string; km: string }
export interface Sentence { en: string; km: string }
export interface Fill { q: string; options: string[]; km: string } // options[0] is right
export interface Question { q: string; options: string[] } // options[0] is right
export interface Story { title: string; lines: Sentence[]; questions: Question[] }
export type Level = 1 | 2 | 3;
export interface Unit { id: string; name: string; km: string; icon: string; color: string; words: Word[]; sentences: Sentence[]; level: Level; fill: Fill[]; story?: Story }
interface Extra { level: Level; fill: string[]; story: [string, string[], string[]] }

const sentence = (row: string): Sentence => {
  const [en, km] = row.trim().split(':');
  return { en, km };
};

export const unit = (id: string, name: string, km: string, icon: string, color: string, words: string, sentences: string, extra?: Extra): Unit => ({
  id, name, km, icon, color,
  level: extra?.level ?? 1,
  fill: (extra?.fill ?? []).map((row) => {
    const parts = row.split('|');
    return { q: parts[0], options: parts.slice(1, 4), km: parts[4] };
  }),
  story: extra && {
    title: extra.story[0],
    lines: extra.story[1].map(sentence),
    questions: extra.story[2].map((row) => {
      const [q, ...options] = row.split('|');
      return { q, options };
    }),
  },
  words: words.split(',').map((row) => {
    const [en, pic, meaning] = row.trim().split(':');
    return { en, pic, km: meaning };
  }),
  sentences: sentences.split(';').map(sentence),
});

/** Every English text a unit can read aloud. */
export const spoken = (u: Unit): string[] => [
  ...[...u.words, ...u.sentences, ...(u.story?.lines ?? [])].map((x) => x.en),
  ...u.fill.map((f) => f.q.replace('___', f.options[0])),
  ...(u.story?.questions.map((q) => q.q) ?? []),
];
