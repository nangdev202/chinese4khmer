import { useEffect } from 'react';
import { AGE_QUESTION } from '../data/course';
import { AGES } from '../lib/progress';
import { say } from '../lib/sound';
import { Bobo } from './art';

/** Asked before the first lesson, and again from the age button in the header. */
export function AgeQuestion({ age, onPick, onClose }: { age?: number; onPick: (age: number) => void; onClose?: () => void }) {
  // browsers may refuse sound before the first touch; the speaker button covers that
  useEffect(() => { say(AGE_QUESTION); }, []);
  return (
    <div className="center ask">
      {onClose && <button className="round close" onClick={onClose} aria-label="បិទ">✕</button>}
      <Bobo size={120} />
      <h1>{AGE_QUESTION}</h1>
      <p>តើអ្នកអាយុប៉ុន្មានឆ្នាំ?</p>
      <button className="listen" onClick={() => say(AGE_QUESTION)} aria-label="ស្ដាប់">🔊</button>
      <div className="ages">
        {AGES.map((a) => (
          <button key={a} className={a === age ? 'on' : ''} onClick={() => onPick(a)}>{a}</button>
        ))}
      </div>
    </div>
  );
}
