import { WriteButton } from '../components/Write';
import type { Unit } from '../data/course';
import { speak } from '../lib/speech';

/** The whole chapter on one page, with a practice round that can be repeated. */
export function StudyScreen({ unit, onPractice, onExit }: { unit: Unit; onPractice: () => void; onExit: () => void }) {
  return (
    <div className="lesson">
      <header>
        <button className="close" onClick={onExit} aria-label="ចាកចេញ">✕</button>
        <b>{unit.icon} {unit.title}</b>
      </header>
      <main>
        <h2>ពាក្យទាំងអស់ ({unit.words.length})</h2>
        <ul className="words">
          {unit.words.map((w) => (
            <li key={w.zh}>
              <span className="hanzi small">{w.zh}</span>
              <span><b>{w.km}</b><small>{w.py}</small></span>
              <button onClick={() => speak(w.zh)} aria-label="ស្ដាប់">🔊</button>
              <WriteButton word={w} />
            </li>
          ))}
        </ul>
        <h2>ប្រយោគ</h2>
        {unit.sentences.map((s) => (
          <button key={s.km} className="bubble who0" onClick={() => speak(s.tiles.join(''))}>
            <span className="hanzi line">{s.tiles.join('')}</span>
            <small>{s.py}</small>
            <span>{s.km}</span>
          </button>
        ))}
      </main>
      <footer>
        <button className="btn primary" onClick={onPractice}>💪 ហាត់ជំពូកនេះ</button>
      </footer>
    </div>
  );
}
