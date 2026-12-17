import { useEffect, useState } from 'react';
import type { Story, Word } from '../data/course';
import { buildSteps, shuffle, type Card, type Lesson, type Step } from '../lib/game';
import { starsFor } from '../lib/progress';
import { chime, say } from '../lib/sound';
import { haptic } from '../lib/telegram';
import { Bobo, Pic } from './art';

interface Props { lesson: Lesson; onFinish: (mistakes: number, seen: string[], missed: string[]) => void; onExit: () => void }

export function Play({ lesson, onFinish, onExit }: Props) {
  const [steps] = useState(() => buildSteps(lesson));
  const [index, setIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [done, setDone] = useState(false);
  const [missed, setMissed] = useState<string[]>([]);
  const step = steps[index];

  const next = () => {
    if (index + 1 < steps.length) return setIndex(index + 1);
    chime('win');
    // every word this lesson asked about, so that right answers leave the practice list
    const seen = steps.flatMap((s) => (s.type === 'match' || s.type === 'memory' ? s.words : s.type === 'pick' || s.type === 'spell' || s.type === 'write' ? [s.word] : [])).map((w) => w.en);
    onFinish(mistakes, seen, missed);
    setDone(true);
  };
  const wrong = (word?: string) => {
    if (word) setMissed((m) => [...m, word]);
    chime('wrong');
    haptic('error');
    setMistakes((n) => n + 1);
  };

  if (done) {
    return (
      <div className="center">
        <div className="bounce"><Bobo size={160} /></div>
        <div className="stars big">{'⭐'.repeat(starsFor(mistakes))}</div>
        <h1>Great job!</h1>
        <p>ពូកែណាស់!</p>
        <button className="btn" onClick={onExit}>👍 បន្ត</button>
      </div>
    );
  }

  return (
    <div className="play">
      <header>
        <button className="round" onClick={onExit} aria-label="ចាកចេញ">✕</button>
        <div className="bar"><i style={{ width: `${(index / steps.length) * 100}%` }} /></div>
      </header>
      {/* the key starts every step with a clean state */}
      <StepView key={index} step={step} level={lesson.unit.level} onDone={next} onWrong={wrong} />
    </div>
  );
}

function StepView({ step, level, onDone, onWrong }: { step: Step; level: number; onDone: () => void; onWrong: (word?: string) => void }) {
  const [solved, setSolved] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const [used, setUsed] = useState<number[]>([]);

  useEffect(() => {
    if (step.type === 'show' || (step.type === 'pick' && step.ask !== 'picture')) say(step.word.en);
    if (step.type === 'spell') say(step.word.en);
    if (step.type === 'sentence') say(step.sentence.en);
    if (step.type === 'question') say(step.question.q);
  }, []);

  const win = (text?: string) => {
    setSolved(true);
    chime('right');
    haptic('success');
    if (text) setTimeout(() => say(text), 450);
  };
  const next = <button className="btn" onClick={onDone}>បន្ត ➡️</button>;

  if (step.type === 'show') {
    return (
      <>
        <main>
          <h2>ពាក្យថ្មី</h2>
          <button className="card" onClick={() => say(step.word.en)}>
            <Pic pic={step.word.pic} big />
            <span className="word">{step.word.en}</span>
            <span>{step.word.km}</span>
            <span className="ear">🔊</span>
          </button>
        </main>
        <footer>{next}</footer>
      </>
    );
  }

  if (step.type === 'pick') {
    const { ask, word, options } = step;
    return (
      <>
        <main>
          <h2>{{ sound: 'ស្ដាប់ រួចចុចរូប', picture: 'តើនេះជាអ្វី?', word: 'អាន រួចចុចរូប' }[ask]}</h2>
          <div className="prompt">
            {ask === 'picture' ? <Pic pic={word.pic} big /> : ask === 'word' ? <span className="word">{word.en}</span> : null}
            {/* older units have ideas that a picture alone does not settle */}
            {ask === 'picture' && level > 1 && <span className="meaning">{word.km}</span>}
            {ask !== 'picture' && <button className="listen" onClick={() => say(word.en)} aria-label="ស្ដាប់">🔊</button>}
          </div>
          <div className={`choices ${ask === 'picture' ? 'words' : ''}`}>
            {options.map((o) => (
              <button
                key={o.en}
                aria-label={o.en}
                className={`choice ${solved && o === word ? 'good' : ''} ${bad === o.en ? 'bad' : ''}`}
                disabled={solved}
                onClick={() => {
                  if (o === word) return win(word.en);
                  setBad(o.en);
                  onWrong(word.en);
                }}
              >
                {ask === 'picture' ? <span className="word small">{o.en}</span> : <Pic pic={o.pic} />}
              </button>
            ))}
          </div>
        </main>
        <footer>{solved && next}</footer>
      </>
    );
  }

  if (step.type === 'match') return <Match words={step.words} onDone={onDone} onWrong={onWrong} />;

  if (step.type === 'memory') return <Memory words={step.words} cards={step.cards} onDone={onDone} />;

  if (step.type === 'write') return <Type word={step.word} onDone={onDone} onWrong={() => onWrong(step.word.en)} />;

  if (step.type === 'fill') {
    const { fill, options } = step;
    const full = fill.q.replace('___', fill.options[0]);
    return (
      <>
        <main>
          <h2>បំពេញចន្លោះ</h2>
          <div className="prompt">
            <span className="line">{solved ? full : fill.q}</span>
            <span>{fill.km}</span>
            {solved && <button className="listen" onClick={() => say(full)} aria-label="ស្ដាប់">🔊</button>}
          </div>
          <div className="choices words">
            {options.map((o) => (
              <button
                key={o}
                className={`choice ${solved && o === fill.options[0] ? 'good' : ''} ${bad === o ? 'bad' : ''}`}
                disabled={solved}
                onClick={() => {
                  if (o === fill.options[0]) return win(full);
                  setBad(o);
                  onWrong();
                }}
              >
                <span className="word small">{o}</span>
              </button>
            ))}
          </div>
        </main>
        <footer>{solved && next}</footer>
      </>
    );
  }

  if (step.type === 'read') {
    return (
      <>
        <main>
          <StoryText story={step.story} />
          <p className="hint">ចុចលើប្រយោគ ដើម្បីស្ដាប់</p>
        </main>
        <footer>{next}</footer>
      </>
    );
  }

  if (step.type === 'question') {
    const { story, question, options } = step;
    return (
      <>
        <main>
          {/* the story stays on screen: this practises reading, not memory */}
          <StoryText story={story} />
          <button className="question" onClick={() => say(question.q)}>❓ {question.q} 🔊</button>
          <div className="choices words">
            {options.map((o) => (
              <button
                key={o}
                className={`choice short ${solved && o === question.options[0] ? 'good' : ''} ${bad === o ? 'bad' : ''}`}
                disabled={solved}
                onClick={() => {
                  if (o === question.options[0]) return win();
                  setBad(o);
                  onWrong();
                }}
              >
                {o}
              </button>
            ))}
          </div>
        </main>
        <footer>{solved && next}</footer>
      </>
    );
  }

  // spelling and sentences work the same way: tap the pieces in order
  const pieces = step.type === 'spell' ? step.letters : step.bank;
  const answer = step.type === 'spell' ? [...step.word.en] : step.sentence.en.split(' ');
  const spoken = step.type === 'spell' ? step.word.en : step.sentence.en;
  return (
    <>
      <main>
        <h2>{step.type === 'spell' ? 'ប្រកបពាក្យ' : 'តម្រៀបប្រយោគ'}</h2>
        <div className="prompt">
          {step.type === 'spell' ? <Pic pic={step.word.pic} big /> : <span className="meaning">{step.sentence.km}</span>}
          <button className="listen" onClick={() => say(spoken)} aria-label="ស្ដាប់">🔊</button>
        </div>
        <div className="slots">
          {answer.map((piece, i) => <span key={i} className={i < used.length ? 'full' : ''}>{i < used.length ? piece : ''}</span>)}
        </div>
        <div className="bank">
          {pieces.map((piece, i) => (
            <button
              key={i}
              className={`tile ${bad === String(i) ? 'bad' : ''}`}
              disabled={used.includes(i)}
              onClick={() => {
                if (piece !== answer[used.length]) { setBad(String(i)); return onWrong(step.type === 'spell' ? step.word.en : undefined); }
                setBad(null);
                setUsed([...used, i]);
                if (used.length + 1 === answer.length) win(spoken);
                else chime('tap');
              }}
            >
              {piece}
            </button>
          ))}
        </div>
      </main>
      <footer>{solved && next}</footer>
    </>
  );
}

/** Turn over two cards to find a picture and its word. Guessing is part of the game, so no mistakes are counted. */
function Memory({ words, cards, onDone }: { words: Word[]; cards: Card[]; onDone: () => void }) {
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<string[]>([]);

  const turn = (i: number) => {
    if (open.length === 2 || open.includes(i)) return;
    const { word } = cards[i];
    if (cards[i].face === 'en') say(word.en);
    else chime('tap');
    if (!open.length) return setOpen([i]);
    setOpen([open[0], i]);
    const pair = cards[open[0]].word === word;
    setTimeout(() => {
      if (pair) {
        chime('right');
        haptic('success');
        setFound((f) => [...f, word.en]);
      }
      setOpen([]);
    }, pair ? 500 : 1100);
  };

  return (
    <>
      <main>
        <h2>រកគូរូប និងពាក្យ</h2>
        <div className="memory">
          {cards.map((card, i) => {
            const done = found.includes(card.word.en);
            const up = done || open.includes(i);
            return (
              <button key={i} className={`flip ${up ? 'up' : ''} ${done ? 'done' : ''}`} disabled={done} onClick={() => turn(i)} aria-label={up ? card.word.en : `កាត ${i + 1}`}>
                {!up ? '❓' : card.face === 'pic' ? <Pic pic={card.word.pic} /> : <span>{card.word.en}</span>}
              </button>
            );
          })}
        </div>
      </main>
      <footer>{found.length === words.length && <button className="btn" onClick={onDone}>បន្ត ➡️</button>}</footer>
    </>
  );
}

function StoryText({ story }: { story: Story }) {
  const [khmer, setKhmer] = useState(false);
  return (
    <div className="story">
      <h2>{story.title}</h2>
      {story.lines.map((l) => (
        <button key={l.en} onClick={() => say(l.en)}>
          {l.en}
          {khmer && <small>{l.km}</small>}
        </button>
      ))}
      <button className="toggle" aria-pressed={khmer} onClick={() => setKhmer(!khmer)}>ខ្មែរ</button>
    </div>
  );
}

/** Type the word from memory. After two misses the answer is shown so nobody gets stuck. */
function Type({ word, onDone, onWrong }: { word: Word; onDone: () => void; onWrong: () => void }) {
  const [text, setText] = useState('');
  const [misses, setMisses] = useState(0);
  const [solved, setSolved] = useState(false);
  const check = () => {
    if (solved || !text.trim()) return;
    if (text.trim().toLowerCase() === word.en.toLowerCase()) {
      setSolved(true);
      chime('right');
      haptic('success');
      setTimeout(() => say(word.en), 450);
    } else {
      setMisses((n) => n + 1);
      onWrong();
    }
  };

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); check(); }}>
        <main>
          <h2>សរសេរពាក្យជាភាសាអង់គ្លេស</h2>
          <div className="prompt">
            <Pic pic={word.pic} big />
            <span className="meaning">{word.km}</span>
            <button type="button" className="listen" onClick={() => say(word.en)} aria-label="ស្ដាប់">🔊</button>
          </div>
          <input
            className={`type ${solved ? 'good' : misses ? 'bad' : ''}`} value={text} readOnly={solved} aria-label="ពាក្យ"
            autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
            onChange={(e) => setText(e.target.value)}
          />
          {misses >= 2 && !solved && <p className="hint">ចម្លើយ៖ <b>{word.en}</b></p>}
        </main>
      </form>
      <footer>
        {solved
          ? <button className="btn" onClick={onDone}>បន្ត ➡️</button>
          : <button className="btn" disabled={!text.trim()} onClick={check}>✔️ ពិនិត្យ</button>}
      </footer>
    </>
  );
}

function Match({ words, onDone, onWrong }: { words: Word[]; onDone: () => void; onWrong: (word?: string) => void }) {
  const [right] = useState(() => shuffle(words));
  const [picked, setPicked] = useState<Word | null>(null);
  const [matched, setMatched] = useState<string[]>([]);

  return (
    <>
      <main>
        <h2>ផ្គូផ្គងពាក្យ និងរូប</h2>
        <div className="match">
          <div>
            {words.map((w) => (
              <button
                key={w.en} disabled={matched.includes(w.en)} className={`choice ${picked === w ? 'on' : ''}`}
                onClick={() => { say(w.en); setPicked(w); }}
              >
                <span className="word small">{w.en}</span>
              </button>
            ))}
          </div>
          <div>
            {right.map((w) => (
              <button
                key={w.en} aria-label={w.km} disabled={matched.includes(w.en)} className="choice"
                onClick={() => {
                  if (!picked) return;
                  if (picked !== w) return onWrong(picked.en);
                  chime('right');
                  setMatched([...matched, w.en]);
                  setPicked(null);
                }}
              >
                <Pic pic={w.pic} />
              </button>
            ))}
          </div>
        </div>
      </main>
      <footer>{matched.length === words.length && <button className="btn" onClick={onDone}>បន្ត ➡️</button>}</footer>
    </>
  );
}
