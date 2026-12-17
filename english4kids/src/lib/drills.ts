// Extra exercises built from a topic's own words and sentences. All are "look or listen, then choose".
import { UNITS, type Unit, type Word } from '../data/course';

export interface Choice { label: string; word?: Word }
export interface Drill {
  type: 'choose';
  title: string;
  /** what Bobo shows: any of a picture, a text, and something to hear */
  show: { word?: Word; text?: string; say?: string };
  options: Choice[];
  answer: string;
  /** the word practised, for the review list */
  word?: Word;
}
export type DrillKind = 'read' | 'name' | 'km2en' | 'en2km' | 'truefalse' | 'odd' | 'first' | 'missing' | 'hear' | 'test';

type Random = () => number;
type Mix = <T>(x: readonly T[]) => T[];

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const YES = 'ត្រូវ ✅';
const NO = 'មិនត្រូវ ❌';

/** Topics whose words could be taken for one another's group, so none of them supplies the odd one out. */
export const ALIKE = [
  ['animals', 'bugs', 'zoo', 'farm', 'wild', 'ocean', 'environment'],
  ['fruit', 'berries', 'vegetables', 'food', 'treats', 'meals', 'kitchen'],
  ['clothes', 'wear'],
  ['school', 'stationery', 'subjects', 'technology', 'science', 'media'],
  ['home', 'kitchen', 'bathroom', 'tools', 'technology'],
  ['places', 'buildings', 'world', 'travel', 'home'],
  ['weather', 'nature', 'world', 'space', 'environment', 'vegetables'],
  ['jobs', 'family', 'character'],
  ['actions', 'routine', 'hobbies', 'sports'],
  ['feelings', 'character', 'health', 'body'],
  ['numbers', 'bignumbers', 'money', 'time'],
  ['toys', 'party', 'hobbies', 'sports'],
  ['transport', 'travel', 'safety'],
  ['colors', 'opposites'],
];
const alike = (a: string, b: string) => ALIKE.some((g) => g.includes(a) && g.includes(b));

/** `n` other words of the unit that do not look or read like this one. */
const others = (unit: Unit, word: Word, mix: Mix, n = 2) =>
  mix(unit.words.filter((w) => w !== word && w.pic !== word.pic && w.km !== word.km)).slice(0, n);

function drill(kind: Exclude<DrillKind, 'test'>, unit: Unit, word: Word, i: number, mix: Mix, random: Random): Drill {
  const rest = () => others(unit, word, mix);
  const make = (title: string, show: Drill['show'], options: Choice[], answer: string): Drill =>
    ({ type: 'choose', title, show, options, answer, word });
  switch (kind) {
    case 'read':
      return make('អានពាក្យ រួចជ្រើសរូប', { text: word.en }, mix([word, ...rest()]).map((w) => ({ label: w.en, word: w })), word.en);
    case 'name':
      return make('តើនេះហៅថាអ្វី?', { word }, mix([word, ...rest()]).map((w) => ({ label: w.en })), word.en);
    case 'km2en':
      return make('ពាក្យអង់គ្លេសមួយណា?', { text: word.km }, mix([word, ...rest()]).map((w) => ({ label: w.en })), word.en);
    case 'en2km':
      return make('មានន័យថាអ្វី?', { text: word.en, say: word.en }, mix([word, ...rest()]).map((w) => ({ label: w.km })), word.km);
    case 'truefalse': {
      const right = i % 2 === 0;
      const shown = right ? word : rest()[0];
      return make('រូប និងពាក្យ ត្រូវគ្នាទេ?', { word: shown, text: word.en, say: word.en }, [{ label: YES }, { label: NO }], right ? YES : NO);
    }
    case 'first':
    case 'missing': {
      const places = [...word.en].flatMap((c, at) => (/[a-z]/i.test(c) ? [at] : []));
      const at = kind === 'first' ? places[0] : places[1 + Math.floor(random() * (places.length - 1))] ?? places[0];
      const letter = word.en[at].toLowerCase();
      const wrong = mix([...LETTERS].filter((l) => l !== letter)).slice(0, 2);
      return make(kind === 'first' ? 'ផ្ដើមដោយអក្សរអ្វី?' : 'បាត់អក្សរអ្វី?',
        { word, text: `${word.en.slice(0, at)}_${word.en.slice(at + 1)}`, say: word.en }, mix([letter, ...wrong]).map((l) => ({ label: l })), letter);
    }
    case 'odd': {
      // three words from this topic and one stranger from another topic of the same age
      const strangers = UNITS.filter((u) => u.level === unit.level && u !== unit && !alike(u.id, unit.id)).flatMap((u) => u.words)
        .filter((w) => !unit.words.some((own) => own.pic === w.pic || own.en === w.en));
      const stranger = mix(strangers)[0];
      return {
        type: 'choose', title: 'មួយណាមិនមែនក្រុមនេះ?', show: { text: unit.name },
        options: mix([...mix(unit.words).slice(0, 3), stranger]).map((w) => ({ label: w.en, word: w })), answer: stranger.en,
      };
    }
    case 'hear': {
      const sentence = unit.sentences[i % unit.sentences.length];
      const all = UNITS.filter((u) => u.level === unit.level).flatMap((u) => u.sentences);
      const wrong = mix(all.filter((s) => s.en !== sentence.en)).slice(0, 2);
      return { type: 'choose', title: 'អ្នកឮប្រយោគណា?', show: { say: sentence.en }, options: mix([sentence, ...wrong]).map((s) => ({ label: s.en })), answer: sentence.en };
    }
  }
}

export function drills(kind: DrillKind, unit: Unit, random: Random, mix: Mix): Drill[] {
  const words = mix(unit.words);
  if (kind === 'test') {
    const kinds = ['read', 'name', 'km2en', 'en2km', 'truefalse', 'first', 'missing', 'name'] as const;
    return words.map((w, i) => drill(kinds[i], unit, w, i, mix, random));
  }
  const count = kind === 'hear' ? Math.max(3, unit.sentences.length) : 6;
  return words.concat(words).slice(0, count).map((w, i) => drill(kind, unit, w, i, mix, random));
}
