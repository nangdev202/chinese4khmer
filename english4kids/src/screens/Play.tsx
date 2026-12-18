import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Story, Word } from '../data/course';
import { Done } from '../components/ui/Done';
import { Emoji } from '../components/ui/Emoji';
import { Combo, Continue, Oops } from '../components/ui/Feedback';
import { Ask, CheckBar, LessonTop, Option, type Result } from '../components/ui/Lesson';
import { buildSteps, shuffle, type Card, type Lesson, type Step } from '../lib/game';
import { starsFor } from '../lib/progress';
import { chime, say } from '../lib/sound';
import { haptic } from '../lib/telegram';
import { Pic } from './art';

interface Props {
  lesson: Lesson; onFinish: (mistakes: number, seen: string[], missed: string[]) => void; onExit: () => void;
  /** what the finished lesson earned */
  footer?: ReactNode;
}

export function Play({ lesson, onFinish, onExit, footer }: Props) {
  const [steps] = useState(() => buildSteps(lesson));
  /** a step answered wrong is added again at the end */
  const [queue, setQueue] = useState<Step[]>(steps);
  const [index, setIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [toasts, setToasts] = useState(0);
  const [done, setDone] = useState<{ seconds: number; accuracy: number } | null>(null);
  const [missed, setMissed] = useState<string[]>([]);
  /** right answers in a row, and whether this step has had a wrong one */
  const [combo, setCombo] = useState(0);
  const slipped = useRef(false);
  const slips = useRef(new Set<Step>());
  const began = useRef(Date.now());
  const step = queue[index];

  const next = (missedIt = false) => {
    // two more goes at most, so that nobody gets stuck on one question
    const again = missedIt && queue.filter((s) => s === step).length < 3;
    if (step.type !== 'show' && step.type !== 'read') setCombo(slipped.current ? 0 : combo + 1);
    slipped.current = false;
    if (again) setQueue([...queue, step]);
    if (again || index + 1 < queue.length) return setIndex(index + 1);
    chime('win');
    setTimeout(() => chime('sparkle'), 700);
    // every word this lesson asked about, so that right answers leave the practice list
    const seen = steps.flatMap((s) => (s.type === 'match' || s.type === 'memory' ? s.words : (s.type === 'pick' || s.type === 'spell' || s.type === 'write' || s.type === 'choose') && s.word ? [s.word] : [])).map((w) => w.en);
    onFinish(mistakes, seen, missed);
    const asked = steps.filter((s) => s.type !== 'show' && s.type !== 'read').length;
    setDone({ seconds: Math.round((Date.now() - began.current) / 1000), accuracy: asked ? Math.round((1 - slips.current.size / asked) * 100) : 100 });
  };
  /** `toast` is for the games that mark a wrong tap at once, without the Check button */
  const wrong = (word?: string, toast = true) => {
    if (word) setMissed((m) => [...m, word]);
    slipped.current = true;
    slips.current.add(step);
    chime('wrong');
    haptic('error');
    setMistakes((n) => n + 1);
    if (toast) setToasts((n) => n + 1);
  };

  if (done) return <Done stars={starsFor(mistakes)} onExit={onExit} {...done}>{footer}</Done>;

  return (
    <div className="play">
      <LessonTop done={index - (queue.length - steps.length)} total={steps.length} onExit={onExit} />
      <Combo count={combo} />
      <Oops count={toasts} />
      {/* the key starts every step with a clean state */}
      <StepView key={index} step={step} level={lesson.unit.level} combo={combo} onDone={next} onWrong={wrong} />
    </div>
  );
}

function StepView({ step, level, combo, onDone, onWrong }: { step: Step; level: number; combo: number; onDone: (again?: boolean) => void; onWrong: (word?: string, toast?: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [used, setUsed] = useState<number[]>([]);
  const [result, setResult] = useState<Result>(null);

  useEffect(() => {
    if (step.type === 'show' || (step.type === 'pick' && step.ask !== 'picture')) say(step.word.en);
    if (step.type === 'spell') say(step.word.en);
    if (step.type === 'sentence') say(step.sentence.en);
    if (step.type === 'question') say(step.question.q);
    if (step.type === 'choose' && step.show.say) say(step.show.say);
  }, []);

  /** Marks the answer; `spoken` is read out when it is right. */
  const judge = (right: boolean, word?: string, spoken?: string) => {
    setResult(right ? 'good' : 'bad');
    if (!right) return onWrong(word, false);
    chime('right', combo);
    haptic('success');
    if (spoken) setTimeout(() => say(spoken), 450);
  };
  const bar = (ready: boolean, answer: ReactNode, check: () => void) => (
    <footer>
      <CheckBar
        ready={ready} result={result} answer={answer} onCheck={check}
        onContinue={() => onDone(result === 'bad')}
      />
    </footer>
  );
  const state = (option: string, right: string) => (result && option === right ? 'good' : option === picked ? (result === 'bad' ? 'bad' : 'picked') : 'idle');
  const mood = result === 'good' ? 'cheer' : result === 'bad' ? 'sad' : 'idle';
  const choose = (value: string) => { chime('tap'); setPicked(value); };

  if (step.type === 'show') {
    return (
      <>
        <main>
          <h2 className="ask-title">ពាក្យថ្មី</h2>
          <button className="card" onClick={() => say(step.word.en)}>
            <Pic pic={step.word.pic} word={step.word.en} big lazy={false} />
            <span className="word">{step.word.en}</span>
            <span>{step.word.km}</span>
            <span className="ear">🔊</span>
          </button>
        </main>
        <footer><button className="btn" onClick={() => onDone()}>បន្ត ➡️</button></footer>
      </>
    );
  }

  if (step.type === 'pick') {
    const { ask, word, options } = step;
    return (
      <>
        <main>
          <Ask title={{ sound: 'ស្ដាប់ រួចជ្រើសរូប', picture: 'តើនេះជាអ្វី?', word: 'អាន រួចជ្រើសរូប' }[ask]} mood={mood}>
            {ask === 'picture' ? <Pic pic={word.pic} word={word.en} big lazy={false} /> : (
              <>
                <button className="hear" onClick={() => say(word.en)} aria-label="ស្ដាប់">🔊</button>
                {ask === 'word' && <span className="line">{word.en}</span>}
              </>
            )}
            {/* older units have ideas that a picture alone does not settle */}
            {ask === 'picture' && level > 1 && <span>{word.km}</span>}
          </Ask>
          <div className={`options ${ask === 'picture' ? 'rows' : ''}`}>
            {options.map((o, i) => (
              <Option key={o.en} n={i + 1} label={o.en} state={state(o.en, word.en)} disabled={!!result} onClick={() => { say(o.en); setPicked(o.en); }}>
                {ask === 'picture' ? <span className="word small">{o.en}</span> : <Pic pic={o.pic} word={o.en} lazy={false} />}
              </Option>
            ))}
          </div>
        </main>
        {bar(picked !== null, ask === 'picture' ? word.en : <>{word.en} <Pic pic={word.pic} word={word.en} lazy={false} /></>, () => judge(picked === word.en, word.en, word.en))}
      </>
    );
  }

  if (step.type === 'choose') {
    const { show, options, answer, title } = step;
    const pictures = options.every((o) => o.word);
    return (
      <>
        <main>
          <Ask title={title} mood={mood}>
            {show.word && <Pic pic={show.word.pic} word={show.word.en} big lazy={false} />}
            {show.say && <button className="hear" onClick={() => say(show.say!)} aria-label="ស្ដាប់">🔊</button>}
            {show.text && <span className="line">{show.text}</span>}
          </Ask>
          <div className={`options ${pictures && options.length === 3 ? '' : pictures ? 'two' : 'rows'}`}>
            {options.map((o, i) => (
              <Option key={o.label} n={i + 1} label={o.label} state={state(o.label, answer)} disabled={!!result} onClick={() => choose(o.label)}>
                {o.word ? <Pic pic={o.word.pic} word={o.word.en} lazy={false} /> : <span className="word small">{o.label}</span>}
              </Option>
            ))}
          </div>
        </main>
        {bar(picked !== null, answer, () => judge(picked === answer, step.word?.en, step.word && answer === step.word.en ? answer : undefined))}
      </>
    );
  }

  if (step.type === 'match') return <Match words={step.words} onDone={() => onDone()} onWrong={onWrong} />;

  if (step.type === 'memory') return <Memory words={step.words} cards={step.cards} onDone={() => onDone()} />;

  if (step.type === 'write') return <Type word={step.word} onDone={() => onDone()} onWrong={() => onWrong(step.word.en)} />;

  if (step.type === 'fill') {
    const { fill, options } = step;
    const right = fill.options[0];
    const full = fill.q.replace('___', right);
    return (
      <>
        <main>
          <Ask title="បំពេញចន្លោះ" mood={mood}>
            <span className="line">{result ? full : fill.q.replace('___', picked ?? '___')}</span>
            <small>{fill.km}</small>
          </Ask>
          <div className="options rows">
            {options.map((o, i) => (
              <Option key={o} n={i + 1} state={state(o, right)} disabled={!!result} onClick={() => choose(o)}>
                <span className="word small">{o}</span>
              </Option>
            ))}
          </div>
        </main>
        {bar(picked !== null, full, () => judge(picked === right, undefined, full))}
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
        <footer><button className="btn" onClick={() => onDone()}>បន្ត ➡️</button></footer>
      </>
    );
  }

  if (step.type === 'question') {
    const { story, question, options } = step;
    const right = question.options[0];
    return (
      <>
        <main>
          {/* the story stays on screen: this practises reading, not memory */}
          <StoryText story={story} />
          <button className="question" onClick={() => say(question.q)}>❓ {question.q} 🔊</button>
          <div className="options rows">
            {options.map((o, i) => (
              <Option key={o} n={i + 1} state={state(o, right)} disabled={!!result} onClick={() => choose(o)}>
                <span>{o}</span>
              </Option>
            ))}
          </div>
        </main>
        {bar(picked !== null, right, () => judge(picked === right))}
      </>
    );
  }

  // spelling and sentences work the same way: build the answer from pieces, then check it
  const spelling = step.type === 'spell';
  const pieces = spelling ? step.letters : step.bank;
  const spoken = spelling ? step.word.en : step.sentence.en;
  const gap = spelling ? '' : ' ';
  const word = spelling ? step.word.en : undefined;
  return (
    <>
      <main>
        <Ask title={spelling ? 'ប្រកបពាក្យ' : 'តម្រៀបប្រយោគ'} mood={mood}>
          {step.type === 'spell' ? <Pic pic={step.word.pic} word={step.word.en} big lazy={false} /> : <span>{step.sentence.km}</span>}
          <button className="hear" onClick={() => say(spoken)} aria-label="ស្ដាប់">🔊</button>
        </Ask>
        <div className={`built ${result ?? ''}`} aria-label="ចម្លើយ">
          {used.map((i) => (
            <button key={i} className="tile" disabled={!!result} onClick={() => { chime('tap'); setUsed(used.filter((u) => u !== i)); }}>{pieces[i]}</button>
          ))}
        </div>
        <div className="bank">
          {pieces.map((piece, i) => (
            <button key={i} className={`tile ${used.includes(i) ? 'gone' : ''}`} disabled={!!result || used.includes(i)} onClick={() => { chime('tap'); setUsed([...used, i]); }}>
              {piece}
            </button>
          ))}
        </div>
      </main>
      {bar(used.length === pieces.length, spoken, () => judge(used.map((i) => pieces[i]).join(gap) === spoken, word, spoken))}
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
                {!up ? <Emoji e="❓" className="emoji" /> : card.face === 'pic' ? <Pic pic={card.word.pic} word={card.word.en} lazy={false} /> : <span>{card.word.en}</span>}
              </button>
            );
          })}
        </div>
      </main>
      <footer>{found.length === words.length && <Continue onClick={onDone} />}</footer>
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
            <Pic pic={word.pic} word={word.en} big lazy={false} />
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
          ? <Continue onClick={onDone} />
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
                <Pic pic={w.pic} word={w.en} lazy={false} />
              </button>
            ))}
          </div>
        </div>
      </main>
      <footer>{matched.length === words.length && <Continue onClick={onDone} />}</footer>
    </>
  );
}
