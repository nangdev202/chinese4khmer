import { Icon } from '../components/Icon';
import { T } from '../lib/english';
import { useEffect, useRef, useState } from 'react';
import { Mascot } from '../components/Mascot';
import type { Dialogue } from '../data/dialogues';
import { shuffle } from '../lib/lesson';
import { play } from '../lib/sound';
import { canSpeak, speak } from '../lib/speech';

interface Props { dialogue: Dialogue; alreadyRead: boolean; onFinish: () => void; onExit: () => void }

export function DialogueScreen({ dialogue, alreadyRead, onFinish, onExit }: Props) {
  const [showPinyin, setShowPinyin] = useState(true);
  const [showKhmer, setShowKhmer] = useState(false);
  const [question, setQuestion] = useState(-1); // -1 while reading
  const [options] = useState(() => dialogue.questions.map((q) => shuffle(q.options)));
  const [picked, setPicked] = useState<string | null>(null);
  const [wasRead] = useState(alreadyRead);
  const done = question >= dialogue.questions.length;
  const current = dialogue.questions[question];
  const right = picked === current?.options[0];

  useEffect(() => play('start'), []);

  // "play all" reads the lines in turn; any change of screen stops it
  const [playing, setPlaying] = useState(-1);
  const timer = useRef<number>(undefined);
  const stop = () => { clearTimeout(timer.current); setPlaying(-1); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const playFrom = (i: number) => {
    if (i >= dialogue.lines.length) return setPlaying(-1);
    setPlaying(i);
    speak(dialogue.lines[i].zh, 1, () => { timer.current = window.setTimeout(() => playFrom(i + 1), 350); });
  };

  if (done) {
    return (
      <div className="center">
        <Mascot size={140} />
        <h1><T>អានចប់ហើយ!</T></h1>
        <p><T>{wasRead ? 'អ្នកបានរំលឹកការសន្ទនានេះ' : '+10 XP · +5 💎'}</T></p>
        <button className="btn primary" onClick={onExit}><T>បន្ត</T></button>
      </div>
    );
  }

  return (
    <div className="lesson">
      <header>
        <button className="close" onClick={onExit} aria-label="ចាកចេញ"><Icon name="close" size={22} /></button>
        <b><Icon name="sentence" size={22} /> <T>{dialogue.title}</T></b>
      </header>
      <main>
        {question < 0 ? (
          <>
            <div className="toggles">
              <button className={showPinyin ? 'on' : ''} onClick={() => { play('tap'); setShowPinyin(!showPinyin); }}>Pinyin</button>
              <button className={playing >= 0 ? 'on' : ''} onClick={() => (playing >= 0 ? stop() : playFrom(0))}><T>{playing >= 0 ? '⏹ បញ្ឈប់' : '▶️ ស្ដាប់ទាំងអស់'}</T></button>
              <button className={showKhmer ? 'on' : ''} onClick={() => { play('tap'); setShowKhmer(!showKhmer); }}><T>ខ្មែរ</T></button>
            </div>
            {dialogue.lines.map((line, i) => (
              <button key={i} className={`bubble who${line.who} ${playing === i ? 'now' : ''}`} onClick={() => { stop(); speak(line.zh); }}>
                <span className="hanzi line">{line.zh}</span>
                {showPinyin && <small>{line.py}</small>}
                {showKhmer && <span><T>{line.km}</T></span>}
              </button>
            ))}
            {canSpeak && <p className="hint"><T>ចុចលើប្រយោគ ដើម្បីស្ដាប់</T></p>}
          </>
        ) : (
          <>
            <h2><T>{current.q}</T></h2>
            <div className="options">
              {options[question].map((o) => (
                <button
                  key={o}
                  className={`option ${picked === o ? (right ? 'good' : 'bad') : right ? 'dim' : ''}`}
                  disabled={right}
                  onClick={() => { setPicked(o); play(o === current.options[0] ? 'right' : 'wrong'); }}
                >
                  <T>{o}</T>
                </button>
              ))}
            </div>
          </>
        )}
      </main>
      <footer>
        {question < 0 ? (
          <button className="btn primary" onClick={() => { stop(); play('next'); setQuestion(0); }}><T>ឆ្លើយសំណួរ</T></button>
        ) : (
          <button
            className="btn primary"
            disabled={!right}
            onClick={() => {
              if (question + 1 === dialogue.questions.length) { play('finish'); onFinish(); }
              setPicked(null);
              setQuestion(question + 1);
            }}
          >
            <T>បន្ត</T>
          </button>
        )}
      </footer>
    </div>
  );
}
