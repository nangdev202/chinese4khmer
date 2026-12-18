import { useEffect, useRef, useState } from 'react';
import { A_SERIES, CONSONANTS, EXAMPLES } from '../../../shared/quizzes';
import { Emoji } from '../../components/ui/Emoji';
import { say } from '../../lib/sound';

/** All 33 consonants: tap one to hear it, or listen to them in order. */
export function KhmerLetters({ onBack }: { onBack: () => void }) {
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => { clearTimeout(timer.current); setPlaying(false); };
  useEffect(() => () => clearTimeout(timer.current), []);

  const hear = (letter: string) => {
    setCurrent(letter);
    say(`km:${letter}`);
  };
  const playFrom = (i: number) => {
    if (i >= CONSONANTS.length) return stop();
    hear(CONSONANTS[i]);
    timer.current = setTimeout(() => playFrom(i + 1), 1100);
  };
  const example = EXAMPLES.find(([letter]) => letter === current);

  return (
    <main className="page">
      <button className="round arrow-btn" onClick={onBack} aria-label="ត្រឡប់ក្រោយ">←</button>
      <h2>ព្យញ្ជនៈខ្មែរ ៣៣ តួ</h2>
      <button className="btn" onClick={() => { if (playing) return stop(); setPlaying(true); playFrom(0); }}>
        {playing ? '⏹ ឈប់' : '▶ ស្ដាប់តាមលំដាប់'}
      </button>
      <div className="consonants">
        {CONSONANTS.map((c) => (
          <button key={c} className={`${A_SERIES.has(c) ? 'a' : 'o'} ${current === c ? 'on' : ''}`} onClick={() => { stop(); hear(c); }}>{c}</button>
        ))}
      </div>
      <p className="hint"><i className="key a" /> ពួក អ <i className="key o" /> ពួក អ៊</p>
      {example && !playing && (
        <button key={current} className="example" onClick={() => say(`kmw:${current}`)}>
          <Emoji e={example[2]} />
          <span className="grow"><b>{example[0]} — {example[1]}</b></span>
          <span>🔊</span>
        </button>
      )}
    </main>
  );
}
