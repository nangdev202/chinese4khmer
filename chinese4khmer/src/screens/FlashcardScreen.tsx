import { Icon } from '../components/Icon';
import { useEffect, useState } from 'react';
import { Mascot } from '../components/Mascot';
import { wordEn } from '../data/english';
import { En, T } from '../lib/english';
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
        <h1><T>ចប់ហើយ!</T></h1>
        <p><T>{`ចាំបាន ${known}/${deck.length} ពាក្យ`}</T></p>
        <p className="hint"><T>ពាក្យដែលមិនទាន់ចាំ ស្ថិតនៅក្នុងការរំលឹកពាក្យខុស។</T></p>
        <button className="btn primary" onClick={onExit}><T>បន្ត</T></button>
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
        <button className="close" onClick={onExit} aria-label="ចាកចេញ"><Icon name="close" size={22} /></button>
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
              <En text={wordEn(word.zh)} />
            </>
          ) : <small><T>ចុចដើម្បីត្រឡប់</T></small>}
        </button>
      </main>
      <footer>
        <div className="sizes">
          <button className="btn" onClick={() => answer(false)}><T>🤔 មិនទាន់ចាំ</T></button>
          <button className="btn primary" onClick={() => answer(true)}><T>✅ ចាំហើយ</T></button>
        </div>
      </footer>
    </div>
  );
}
