import type { IconName } from '../components/Icon';
import { UNITS, type Sentence, type Unit, type Word } from '../data/course';
import { toneVariants } from './pinyin';

export type ChoiceMode = 'zh-km' | 'km-zh' | 'listen' | 'pinyin' | 'read';

export type Exercise =
  | { kind: 'intro'; word: Word }
  | { kind: 'choice'; mode: ChoiceMode; word: Word; options: Word[] }
  | { kind: 'tone'; word: Word; options: string[] }
  | { kind: 'type'; word: Word }
  | { kind: 'match'; pairs: Word[] }
  | { kind: 'build'; sentence: Sentence; bank: string[] }
  | { kind: 'meaning'; sentence: Sentence; options: Sentence[] };

export type Focus = 'words' | 'match' | 'listen' | 'read' | 'recall' | 'tone' | 'type' | 'sentence' | 'review';

export interface Lesson { id: string; unit: Unit; title: string; focus: Focus; words: Word[]; sentences: Sentence[] }

export const ICONS: Record<Focus, IconName> = {
  words: 'star', match: 'match', listen: 'listen', read: 'words', recall: 'recall', tone: 'tone', type: 'type', sentence: 'sentence', review: 'league',
};

const WORDS_PER_LESSON = 4;

function lessonsOf(unit: Unit): Lesson[] {
  const groups: Word[][] = [];
  for (let i = 0; i < unit.words.length; i += WORDS_PER_LESSON) groups.push(unit.words.slice(i, i + WORDS_PER_LESSON));
  // a tiny last group is merged into the previous one
  if (groups.length > 1 && groups[groups.length - 1].length < 3) {
    const tail = groups.pop()!;
    groups[groups.length - 1] = [...groups[groups.length - 1], ...tail];
  }
  const make = (key: string, focus: Focus, title: string, words: Word[] = unit.words): Lesson => ({
    id: `${unit.id}-${key}`, unit, focus, title, words, sentences: focus === 'sentence' || focus === 'review' ? unit.sentences : [],
  });
  const learn = groups.map((words, i) => make(String(i + 1), 'words', `ពាក្យថ្មី ${i + 1}`, words));
  const half = Math.ceil(learn.length / 2);
  const firstHalf = groups.slice(0, half).flat();
  const base = [
    ...learn.slice(0, half),
    make('match', 'match', 'ផ្គូផ្គង', firstHalf),
    ...learn.slice(half),
    make('listen', 'listen', 'ស្ដាប់'),
    make('read', 'read', 'អានអក្សរ'),
    make('tone', 'tone', 'សំឡេង'),
    make('recall', 'recall', 'ចងចាំ'),
    make('type', 'type', 'វាយ Pinyin'),
    make('sentence', 'sentence', 'ប្រយោគ'),
    make('review', 'review', 'រំលឹក'),
  ];

  // Keep every chapter substantial and predictable, like a long-form
  // Duolingo path. The extra nodes are short mastery checkpoints that reuse
  // the chapter vocabulary with a different exercise mode.
  const mastery: Focus[] = ['match', 'listen', 'read', 'tone', 'recall', 'type', 'sentence', 'review'];
  const extra = Array.from({ length: Math.max(0, 30 - base.length) }, (_, i) => {
    const focus = mastery[i % mastery.length];
    return make(`mastery-${i + 1}`, focus, 'រំលឹក');
  });
  return [...base, ...extra];
}

export const LESSONS: Lesson[] = UNITS.flatMap(lessonsOf);

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ALL_WORDS = UNITS.flatMap((u) => u.words);
const ALL_SENTENCES = UNITS.flatMap((u) => u.sentences);

/** The word plus three distractors, preferring words from `pool`. */
export function optionsFor(word: Word, pool: Word[], random: () => number = Math.random): Word[] {
  const near = shuffle(pool.filter((x) => x.zh !== word.zh), random);
  const far = shuffle(ALL_WORDS.filter((x) => x.zh !== word.zh && !near.includes(x)), random);
  const picked: Word[] = [word];
  for (const x of [...near, ...far]) {
    if (picked.length === 4) break;
    if (picked.every((y) => y.km !== x.km && y.py !== x.py)) picked.push(x);
  }
  return shuffle(picked, random);
}

/** Drops words that would look the same as an earlier one (same characters or meaning). */
export function distinct(words: Word[]): Word[] {
  const seen = new Set<string>();
  return words.filter((w) => {
    if (seen.has(w.zh) || seen.has(w.km)) return false;
    seen.add(w.zh).add(w.km);
    return true;
  });
}

/**
 * A practice or test round: every word appears once only, either in the matching
 * board or in one question, so no answer comes up twice.
 */
export function drillExercises(words: Word[], sentences: Sentence[], canListen: boolean, size = 8, random: () => number = Math.random): Exercise[] {
  const pool = shuffle(distinct(words), random);
  const board = pool.length >= size + 4 ? pool.slice(size, size + 4) : [];
  const modes: ChoiceMode[] = ['zh-km', 'km-zh', canListen ? 'listen' : 'read', 'pinyin'];
  const out: Exercise[] = pool.slice(0, size).map((word, i) => ({
    kind: 'choice', word, mode: modes[i % modes.length], options: optionsFor(word, pool, random),
  }));
  if (board.length) out.splice(Math.floor(out.length / 2), 0, { kind: 'match', pairs: board });
  for (const sentence of shuffle(sentences, random).slice(0, 2)) {
    const extra = shuffle(pool.filter((w) => !sentence.tiles.includes(w.zh)), random).slice(0, 2).map((w) => w.zh);
    out.push({ kind: 'build', sentence, bank: shuffle([...sentence.tiles, ...extra], random) });
  }
  return out;
}

export function buildExercises(lesson: Lesson, canListen: boolean, random: () => number = Math.random): Exercise[] {
  const pool = lesson.unit.words;
  const pick = (n: number, from: Word[] = lesson.words) => shuffle(from, random).slice(0, n);
  const choice = (word: Word, mode: ChoiceMode): Exercise => ({
    kind: 'choice', word, mode: mode === 'listen' && !canListen ? 'zh-km' : mode, options: optionsFor(word, pool, random),
  });
  const match = (words: Word[]): Exercise => ({ kind: 'match', pairs: words });
  const build = (sentence: Sentence): Exercise => {
    const extra = pick(2, pool.filter((x) => !sentence.tiles.includes(x.zh))).map((x) => x.zh);
    return { kind: 'build', sentence, bank: shuffle([...sentence.tiles, ...extra], random) };
  };
  const meaning = (sentence: Sentence): Exercise => {
    const others = shuffle(ALL_SENTENCES.filter((x) => x.km !== sentence.km), random).slice(0, 3);
    return { kind: 'meaning', sentence, options: shuffle([sentence, ...others], random) };
  };

  switch (lesson.focus) {
    case 'words': {
      const modes = ['km-zh', 'listen', 'pinyin'] as const;
      return [
        ...lesson.words.flatMap((word): Exercise[] => [{ kind: 'intro', word }, choice(word, 'zh-km')]),
        match(pick(4)),
        ...pick(lesson.words.length).map((word, i) => choice(word, modes[i % modes.length])),
      ];
    }
    case 'match': {
      const words = pick(lesson.words.length);
      const rounds = [words.slice(0, 4), words.slice(4, 8), words.slice(8, 12)].filter((r) => r.length > 1);
      const rest = words.length >= 16 ? words.slice(12, 16) : pick(4);
      return [...rounds.map(match), ...rest.map((w) => choice(w, 'zh-km'))];
    }
    case 'listen': return pick(8).map((w) => choice(w, 'listen'));
    case 'read': return pick(8).map((w) => choice(w, 'read'));
    case 'recall': return pick(8).map((w) => choice(w, 'km-zh'));
    case 'tone':
      return pick(8, lesson.words.filter((w) => toneVariants(w.py).length >= 3))
        .map((word) => ({ kind: 'tone', word, options: shuffle([word.py, ...shuffle(toneVariants(word.py), random).slice(0, 3)], random) }));
    case 'type': return pick(6).map((word) => ({ kind: 'type', word }));
    case 'sentence': return [...lesson.sentences.map(meaning), ...lesson.sentences.map(build)];
    case 'review': {
      const words = pick(10);
      const modes = ['km-zh', 'listen', 'pinyin'] as const;
      return [match(words.slice(0, 4)), ...words.slice(4).map((w, i) => choice(w, modes[i % 3])), ...lesson.sentences.map(build)];
    }
  }
}
