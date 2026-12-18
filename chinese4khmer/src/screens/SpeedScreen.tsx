import { Icon } from '../components/Icon';
import { wordEn } from '../data/english';
import { En, T } from '../lib/english';
import { useEffect, useRef, useState } from 'react';
import { Mascot } from '../components/Mascot';
import type { Word } from '../data/course';
import { distinct, optionsFor, shuffle } from '../lib/lesson';
import { play } from '../lib/sound';
import { speak } from '../lib/speech';
import { haptic } from '../lib/telegram';

const SECONDS = 60;

interface Props { words: Word[]; best: number; onFinish: (score: number) => void; onExit: () => void }

export function SpeedScreen({ words, best, onFinish, onExit }: Props) {
  const queue = useRef<Word[]>([]);
  // every word comes up once before any word repeats
  const next = (previous?: Word) => {
    if (!queue.current.length) queue.current = shuffle(distinct(words).filter((w) => w !== previous));
    const word = queue.current.pop()!;
    return { word, options: optionsFor(word, words) };
  };
  const [round, setRound] = useState(() => next());
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [wrong, setWrong] = useState('');
  const [previousBest] = useState(best);

  useEffect(() => { speak(round.word.zh); }, [round]);

  useEffect(() => {
    const end = Date.now() + SECONDS * 1000;
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (left === 0) {
      play('finish');
      onFinish(score);
    }
  }, [left === 0]);

  if (left === 0) {
    return (
      <div className="center">
        <Mascot size={140} />
        <h1><T>អស់ពេល!</T></h1>
        <p><T>{`ត្រូវ ${score} ពាក្យ · +${Math.min(score, 20)} XP`}</T></p>
        <p className="hint"><T>{score > previousBest ? '🎉 កំណត់ត្រាថ្មី!' : `កំណត់ត្រា៖ ${previousBest}`}</T></p>
        <button className="btn primary" onClick={onExit}><T>បន្ត</T></button>
      </div>
    );
  }

  return (
    <div className="lesson">
      <header>
        <button className="close" onClick={onExit} aria-label="ចាកចេញ"><Icon name="close" size={22} /></button>
        <div className="bar"><i style={{ width: `${(left / SECONDS) * 100}%` }} /></div>
        <span className="hearts">⏱ {left}</span>
      </header>
      <main>
        <h2><T>{`ពិន្ទុ៖ ${score}`}</T></h2>
        <div className="prompt"><span className="hanzi">{round.word.zh}</span><span className="pinyin">{round.word.py}</span></div>
        <div className="options">
          {round.options.map((o) => (
            <button
              key={o.zh}
              className={`option ${wrong === o.zh ? 'bad' : ''}`}
              onClick={() => {
                const ok = o.zh === round.word.zh;
                haptic(ok ? 'success' : 'error');
                play(ok ? 'right' : 'wrong');
                // a wrong tap costs a point and stays on the word
                setScore((s) => (ok ? s + 1 : Math.max(0, s - 1)));
                setWrong(ok ? '' : o.zh);
                if (ok) setRound(next(round.word));
              }}
            >
              {o.km}<En text={wordEn(o.zh)} />
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
