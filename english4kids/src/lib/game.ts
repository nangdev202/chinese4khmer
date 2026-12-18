import { drills, type Drill, type DrillKind } from './drills';
import { UNITS, type Fill, type Question, type Sentence, type Story, type Unit, type Word } from '../data/course';

export type Kind = 'learn' | 'listen' | 'match' | 'spell' | 'write' | 'sentence' | 'memory' | 'fill' | 'story' | 'review' | DrillKind;
export interface Lesson { id: string; unit: Unit; kind: Kind; title: string; icon: string; words: Word[] }

export type Step =
  | Drill
  | { type: 'show'; word: Word }
  | { type: 'pick'; ask: 'sound' | 'picture' | 'word'; word: Word; options: Word[] }
  | { type: 'match'; words: Word[] }
  | { type: 'spell'; word: Word; letters: string[] }
  | { type: 'sentence'; sentence: Sentence; bank: string[] }
  | { type: 'write'; word: Word }
  | { type: 'memory'; words: Word[]; cards: Card[] }
  | { type: 'fill'; fill: Fill; options: string[] }
  | { type: 'read'; story: Story }
  | { type: 'question'; story: Story; question: Question; options: string[] };

/** Words that can be spelled: one word, and short enough for the age. */
const spellable = (unit: Unit) => unit.words.filter((w) => /^[a-z]+$/i.test(w.en) && w.en.length <= [6, 9, 14][unit.level - 1]);

/** One of the two faces of a word in the memory game. */
export interface Card { word: Word; face: 'pic' | 'en' }

export const LESSONS: Lesson[] = UNITS.flatMap((unit) => {
  const make = (key: string, kind: Kind, title: string, icon: string, words = unit.words): Lesson =>
    ({ id: `${unit.id}-${key}`, unit, kind, title, icon, words });
  // in the order they appear on the path: first the words, then practice, then the harder ones
  const lessons = [
    make('1', 'learn', 'ពាក្យថ្មី ១', '🌱', unit.words.slice(0, 4)),
    make('2', 'learn', 'ពាក្យថ្មី ២', '🌿', unit.words.slice(4)),
    make('listen', 'listen', 'ស្ដាប់', '🎧'),
    make('read', 'read', 'អានរូប', '👀'),
    make('match', 'match', 'ផ្គូផ្គង', '🧩'),
    make('name', 'name', 'ដាក់ឈ្មោះ', '🏷️'),
    make('memory', 'memory', 'ចងចាំ', '🧠'),
    make('km2en', 'km2en', 'ខ្មែរ → អង់គ្លេស', '🔁'),
    make('en2km', 'en2km', 'អង់គ្លេស → ខ្មែរ', '🔄'),
    make('truefalse', 'truefalse', 'ត្រូវ ឬ ខុស', '⚖️'),
    make('first', 'first', 'អក្សរដំបូង', '🔠'),
    make('missing', 'missing', 'អក្សរបាត់', '🕳️'),
    make('odd', 'odd', 'មួយណាខុសគេ', '🤔'),
    make('spell', 'spell', 'ប្រកប', '🔤'),
    make('hear', 'hear', 'ស្ដាប់ប្រយោគ', '👂'),
    make('sentence', 'sentence', 'ប្រយោគ', '💬'),
    make('write', 'write', 'សរសេរ', '✏️'),
    make('fill', 'fill', 'បំពេញចន្លោះ', '📝'),
    make('story', 'story', 'រឿងខ្លី', '📖'),
    make('test', 'test', 'ប្រឡងចុងមេរៀន', '🏆'),
  ];
  const available = lessons.filter((l) => {
    if (l.kind === 'spell') return spellable(unit).length >= 2;
    if (l.kind === 'write') return unit.level === 3 && spellable(unit).length >= 2;
    if (l.kind === 'fill') return unit.fill.length > 0;
    if (l.kind === 'story') return !!unit.story;
    return true;
  });
  // Give every topic a complete 100-node path. These are varied practice nodes,
  // not copies: each has its own progress ID and reuses that topic's vocabulary.
  if (available.length < 100) {
    const extraKinds: Kind[] = ['learn', 'listen', 'read', 'match', 'name', 'memory', 'km2en', 'en2km', 'truefalse', 'first', 'missing', 'odd', 'hear', 'sentence', 'test'];
    const extraTitles: Record<string, string> = {
      learn: 'ពាក្យថ្មី', listen: 'ហាត់ស្ដាប់', read: 'ស្គាល់តាមរូប', match: 'ផ្គូផ្គងពាក្យ', name: 'ដាក់ឈ្មោះ', memory: 'ល្បែងចងចាំ',
      km2en: 'ខ្មែរ → អង់គ្លេស', en2km: 'អង់គ្លេស → ខ្មែរ', truefalse: 'ត្រូវ ឬ ខុស', first: 'អក្សរដំបូង', missing: 'បំពេញអក្សរ', odd: 'រកពាក្យខុស', hear: 'ស្ដាប់ប្រយោគ', sentence: 'រៀបប្រយោគ', test: 'ប្រឡងខ្លី',
    };
    const extra = Array.from({ length: Math.max(0, 100 - available.length) }, (_, index) => {
      const number = available.length + index + 1;
      const kind = extraKinds[index % extraKinds.length];
      const round = Math.floor(index / extraKinds.length) + 1;
      const words = Array.from({ length: Math.min(unit.words.length, 6) }, (_, offset) => unit.words[(index + offset) % unit.words.length]);
      return make(`extra-${number}`, kind, `វគ្គ ${round} · ${extraTitles[kind]} · ${unit.km} ${number}`, unit.icon, words);
    });
    return [...available, ...extra];
  }
  return available;
});

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The lessons that earn a topic's sticker; the others are extra practice. */
export const CORE: Kind[] = ['learn', 'listen', 'match', 'memory', 'spell', 'write', 'sentence', 'fill', 'story'];

export const REVIEW_SIZE = 8;
const unitOf = (word: Word) => UNITS.find((u) => u.words.includes(word))!;

/** A practice round: words the child got wrong first, then others already learned. */
export function reviewLesson(level: number, missed: string[], done: Record<string, number>, random: () => number = Math.random): Lesson | null {
  const all = UNITS.flatMap((u) => u.words);
  const wrong = missed.map((en) => all.find((w) => w.en === en)).filter((w): w is Word => !!w);
  const learned = LESSONS.filter((l) => l.unit.level === level && l.kind === 'learn' && done[l.id]).flatMap((l) => l.words);
  const words = [...new Set([...wrong, ...shuffle(learned, random)])].slice(0, REVIEW_SIZE);
  if (words.length < 3) return null;
  return { id: 'review', unit: unitOf(words[0]), kind: 'review', title: 'រំលឹក', icon: '🔁', words };
}

export function buildSteps(lesson: Lesson, random: () => number = Math.random): Step[] {
  const mix = <T>(x: readonly T[]) => shuffle(x, random);
  // three choices are enough for small children
  const pick = (word: Word, ask: 'sound' | 'picture' | 'word'): Step =>
    ({ type: 'pick', ask, word, options: mix([word, ...mix(unitOf(word).words.filter((w) => w !== word)).slice(0, 2)]) });

  switch (lesson.kind) {
    case 'read': case 'name': case 'km2en': case 'en2km': case 'truefalse': case 'odd': case 'first': case 'missing': case 'hear': case 'test':
      return drills(lesson.kind, lesson.unit, random, mix);
    case 'learn':
      return [
        ...lesson.words.flatMap((word): Step[] => [{ type: 'show', word }, pick(word, 'sound')]),
        ...mix(lesson.words).map((word) => pick(word, 'picture')),
      ];
    case 'listen': return mix(lesson.words).map((w, i) => pick(w, i % 2 ? 'word' : 'sound'));
    case 'match': {
      const words = mix(lesson.words);
      return [{ type: 'match', words: words.slice(0, 4) }, { type: 'match', words: words.slice(4, 8) }];
    }
    case 'spell':
      return mix(spellable(lesson.unit)).slice(0, 4)
        .map((word) => {
          let letters = mix([...word.en]);
          if (letters.join('') === word.en) letters = [...letters.slice(1), letters[0]];
          return { type: 'spell', word, letters };
        });
    case 'memory': {
      // fewer cards for the youngest
      const words = mix(lesson.words).slice(0, lesson.unit.level === 1 ? 4 : 6);
      return [{ type: 'memory', words, cards: mix(words.flatMap((word): Card[] => [{ word, face: 'pic' }, { word, face: 'en' }])) }];
    }
    case 'review':
      return mix(lesson.words).map((w, i) => pick(w, (['sound', 'picture', 'word'] as const)[i % 3]));
    case 'write':
      return mix(spellable(lesson.unit)).slice(0, 5).map((word) => ({ type: 'write', word }));
    case 'fill':
      return lesson.unit.fill.map((fill) => ({ type: 'fill', fill, options: mix(fill.options) }));
    case 'story': {
      const story = lesson.unit.story!;
      return [
        { type: 'read', story },
        ...story.questions.map((question): Step => ({ type: 'question', story, question, options: mix(question.options) })),
      ];
    }
    case 'sentence':
      return lesson.unit.sentences.map((sentence) => ({ type: 'sentence', sentence, bank: mix(sentence.en.split(' ')) }));
  }
}
