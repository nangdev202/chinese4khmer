import { En, T } from '../lib/english';
import { UNITS } from '../data/course';
import { wordEn } from '../data/english';
import { speak } from '../lib/speech';

const WORDS = UNITS.flatMap((u) => u.words);
const MARKS = ['āēīōūǖ', 'áéíóúǘ', 'ǎěǐǒǔǚ', 'àèìòùǜ'];
const TONES = ['សំឡេងទី ១ · ខ្ពស់ស្មើ', 'សំឡេងទី ២ · ឡើង', 'សំឡេងទី ៣ · ចុះរួចឡើង', 'សំឡេងទី ៤ · ចុះខ្លាំង'];

/** One-syllable words, grouped by tone, each with its recording. */
const BY_TONE = MARKS.map((marks) => WORDS.filter((w) => w.zh.length === 1 && [...w.py].some((c) => marks.includes(c))).slice(0, 12));

export function SoundsScreen() {
  return (
    <main>
      <h2><T>សំឡេងភាសាចិន</T></h2>
      <p className="hint"><T>ចុចលើកាត ដើម្បីស្ដាប់ និងនិយាយតាម។</T></p>
      {BY_TONE.map((words, i) => (
        <section key={i}>
          <h2><T>{TONES[i]}</T></h2>
          <div className="sound-grid">
            {words.map((w) => (
              <button key={w.zh} onClick={() => speak(w.zh)}>
                <span className="hanzi small">{w.zh}</span>
                <b className="pinyin">{w.py}</b>
                <small>{w.km}</small>
                <En text={wordEn(w.zh)} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
