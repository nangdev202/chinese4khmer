import { Icon } from '../components/Icon';
import { T } from '../lib/english';
import { useEffect, useState } from 'react';
import { Mascot } from '../components/Mascot';
import type { GrammarPoint } from '../data/grammar';
import { shuffle } from '../lib/lesson';
import { play } from '../lib/sound';
import { speak } from '../lib/speech';

interface Props { point: GrammarPoint; alreadyDone: boolean; onFinish: () => void; onExit: () => void }

export function GrammarScreen({ point, alreadyDone, onFinish, onExit }: Props) {
  const [question, setQuestion] = useState(-1); // -1 while reading
  const [options] = useState(() => point.quiz.map((q) => shuffle(q.options)));
  const [picked, setPicked] = useState<string | null>(null);
  const [wasDone] = useState(alreadyDone);
  const current = point.quiz[question];
  const right = picked === current?.options[0];

  useEffect(() => play('start'), []);

  if (question >= point.quiz.length) {
    return (
      <div className="center">
        <Mascot size={140} />
        <h1><T>យល់ហើយ!</T></h1>
        <p><T>{wasDone ? 'អ្នកបានរំលឹកមេរៀននេះ' : '+10 XP · +5 💎'}</T></p>
        <button className="btn primary" onClick={onExit}><T>បន្ត</T></button>
      </div>
    );
  }

  return (
    <div className="lesson">
      <header>
        <button className="close" onClick={onExit} aria-label="ចាកចេញ"><Icon name="close" size={22} /></button>
        <b><T>{point.title}</T></b>
      </header>
      <main>
        {question < 0 ? (
          <>
            <div className="card pattern">{point.pattern}</div>
            <p><T>{point.explain}</T></p>
            <h2><T>ឧទាហរណ៍</T></h2>
            {point.examples.map((e) => (
              <button key={e.zh} className="bubble who0" onClick={() => speak(e.zh)}>
                <span className="hanzi line">{e.zh}</span>
                <small>{e.py}</small>
                <span><T>{e.km}</T></span>
              </button>
            ))}
          </>
        ) : (
          <>
            <h2><T>បំពេញចន្លោះ</T></h2>
            <div className="prompt">
              <span className="hanzi small">{right ? current.q.replace('___', current.options[0]) : current.q}</span>
              <span><T>{current.km}</T></span>
            </div>
            <div className="options">
              {options[question].map((o) => (
                <button
                  key={o}
                  className={`option ${picked === o ? (right ? 'good' : 'bad') : right ? 'dim' : ''}`}
                  disabled={right}
                  onClick={() => {
                    setPicked(o);
                    const ok = o === current.options[0];
                    play(ok ? 'right' : 'wrong');
                    // hear the whole sentence once it is complete
                    if (ok) setTimeout(() => speak(current.q.replace('___', o)), 500);
                  }}
                >
                  {o}
                </button>
              ))}
            </div>
          </>
        )}
      </main>
      <footer>
        <button
          className="btn primary"
          disabled={question >= 0 && !right}
          onClick={() => {
            const last = question + 1 === point.quiz.length;
            play(last ? 'finish' : 'next');
            if (last) onFinish();
            setPicked(null);
            setQuestion(question + 1);
          }}
        >
          <T>{question < 0 ? 'ហាត់សំណួរ' : 'បន្ត'}</T>
        </button>
      </footer>
    </div>
  );
}
