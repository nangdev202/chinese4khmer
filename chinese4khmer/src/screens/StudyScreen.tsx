import { sentenceEn, wordEn } from '../data/english';
import { Icon, unitIcon } from '../components/Icon';
import { En, T } from '../lib/english';
import { WriteButton } from '../components/Write';
import type { Unit } from '../data/course';
import { speak } from '../lib/speech';

/** The whole chapter on one page, with a practice round that can be repeated. */
export function StudyScreen({ unit, onPractice, onExit }: { unit: Unit; onPractice: () => void; onExit: () => void }) {
  return (
    <div className="lesson">
      <header>
        <button className="close" onClick={onExit} aria-label="ចាកចេញ"><Icon name="close" size={22} /></button>
        <b><Icon name={unitIcon(unit.id)} size={22} /> <T>{unit.title}</T></b>
      </header>
      <main>
        <h2><T>{`ពាក្យទាំងអស់ (${unit.words.length})`}</T></h2>
        <ul className="words">
          {unit.words.map((w) => (
            <li key={w.zh}>
              <span className="hanzi small">{w.zh}</span>
              <span><b>{w.km}</b><small>{w.py}</small><En text={wordEn(w.zh)} /></span>
              <button onClick={() => speak(w.zh)} aria-label="ស្ដាប់"><Icon name="sounds" size={22} /></button>
              <WriteButton word={w} />
            </li>
          ))}
        </ul>
        <h2><T>ប្រយោគ</T></h2>
        {unit.sentences.map((s) => (
          <button key={s.km} className="bubble who0" onClick={() => speak(s.tiles.join(''))}>
            <span className="hanzi line">{s.tiles.join('')}</span>
            <small>{s.py}</small>
            <span>{s.km}</span>
            <En text={sentenceEn(s.tiles)} />
          </button>
        ))}
      </main>
      <footer>
        <button className="btn primary" onClick={onPractice}><T>💪 ហាត់ជំពូកនេះ</T></button>
      </footer>
    </div>
  );
}
