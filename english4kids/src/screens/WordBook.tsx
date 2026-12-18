import { useState } from 'react';
import { UNITS, type Word } from '../data/course';
import { Emoji } from '../components/ui/Emoji';
import { say } from '../lib/sound';
import { Pic } from './art';

/** Everything learned so far, to hear again. Searches English and Khmer. */
export function WordBook({ words }: { words: Word[] }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = words.filter((w) => w.en.toLowerCase().includes(q) || w.km.includes(q));

  if (!words.length) return <main><p className="hint">📖 រៀនមេរៀន «ពាក្យថ្មី» ដើម្បីប្រមូលពាក្យនៅទីនេះ។</p></main>;

  return (
    <main>
      <h2>ពាក្យរបស់ខ្ញុំ ({words.length})</h2>
      <input className="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔍 ស្វែងរក" aria-label="ស្វែងរក" autoCapitalize="none" />
      {UNITS.map((u) => {
        const mine = shown.filter((w) => u.words.includes(w));
        if (!mine.length) return null;
        return (
          <section key={u.id}>
            <h3><Emoji e={u.icon} /> {u.name}</h3>
            <ul className="words">
              {mine.map((w) => (
                <li key={w.en}>
                  <button onClick={() => say(w.en)}>
                    <Pic pic={w.pic} word={w.en} zoom />
                    <b>{w.en}</b>
                    <span>{w.km}</span>
                    <i>🔊</i>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!shown.length && <p className="hint">រកមិនឃើញទេ</p>}
    </main>
  );
}
