import { useEffect, useState } from 'react';
import { Mascot } from '../components/Mascot';
import type { Word } from '../data/course';
import { distinct, shuffle } from '../lib/lesson';
import { play } from '../lib/sound';
import { speak } from '../lib/speech';

const DECK = 10;

interface Props { words: Word[]; onAnswer: (zh: string, known: boolean) => void; onExit: () => void }

export function FlashcardScreen({ words, onAnswer, onExit }: Props) {
  const [deck] = useState(() => distinct(shuffle(words)).slice(0, DECK));
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [known, setKnown] = useState(0);
  const word = deck[index];

  useEffect(() => { if (word) speak(word.zh); }, [word]);

  if (!word) {
    return (
      <div className="center">
        <Mascot size={140} />
        <h1>ចប់ហើយ!</h1>
        <p>ចាំបាន {known}/{deck.length} ពាក្យ</p>
        <p className="hint">ពាក្យដែលមិនទាន់ចាំ ស្ថិតនៅក្នុងការរំលឹកពាក្យខុស។</p>
        <button className="btn primary" onClick={onExit}>បន្ត</button>
      </div>
    );
  }

  const answer = (ok: boolean) => {
    play(index + 1 === deck.length ? 'finish' : ok ? 'match' : 'next');
    onAnswer(word.zh, ok);
    if (ok) setKnown(known + 1);
    setOpen(false);
    setIndex(index + 1);
  };

  return (
    <div className="lesson">
      <header>
        <button className="close" onClick={onExit} aria-label="ចាកចេញ">✕</button>
        <div className="bar"><i style={{ width: `${(index / deck.length) * 100}%` }} /></div>
        <span className="hearts">{index + 1}/{deck.length}</span>
      </header>
      <main>
        <button className="card flash" onClick={() => { if (open) play('flip'); else speak(word.zh); setOpen(!open); }}>
          <span className="hanzi big">{word.zh}</span>
          {open ? (
            <>
              <span className="pinyin">{word.py}</span>
              <span className="meaning">{word.km}</span>
            </>
          ) : <small>ចុចដើម្បីត្រឡប់</small>}
        </button>
      </main>
      <footer>
        <div className="sizes">
          <button className="btn" onClick={() => answer(false)}>🤔 មិនទាន់ចាំ</button>
          <button className="btn primary" onClick={() => answer(true)}>✅ ចាំហើយ</button>
        </div>
      </footer>
    </div>
  );
}
