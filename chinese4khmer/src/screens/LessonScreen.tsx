import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Mascot } from '../components/Mascot';
import { WriteButton } from '../components/Write';
import type { Word } from '../data/course';
import { buildExercises, drillExercises, shuffle, type Exercise, type Lesson } from '../lib/lesson';
import { REFILL_COST, type Progress } from '../lib/progress';
import { play } from '../lib/sound';
import { samePinyin } from '../lib/pinyin';
import { canSpeak, preload, speak } from '../lib/speech';
import { confirmClose, haptic } from '../lib/telegram';

export type Mode = 'lesson' | 'practice' | 'test';
export const TEST_MAX_MISTAKES = 2;

interface Props {
  lesson: Lesson;
  mode: Mode;
  progress: Progress;
  onAnswer: (ok: boolean, zh?: string) => void;
  onRefill: () => void;
  onFinish: (mistakes: number) => { xp: number; gems: number };
  onExit: () => void;
}

export function LessonScreen({ lesson, mode, progress, onAnswer, onRefill, onFinish, onExit }: Props) {
  const initial = useMemo(() => {
    if (mode === 'lesson') return buildExercises(lesson, canSpeak);
    return drillExercises(lesson.words, lesson.sentences, canSpeak, mode === 'test' ? 12 : 8);
  }, [lesson, mode]);
  const practice = mode === 'practice';
  const test = mode === 'test';

  const [queue, setQueue] = useState<Exercise[]>(initial);
  const [step, setStep] = useState(0);
  const [solved, setSolved] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [tiles, setTiles] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | null>(null);
  const [combo, setCombo] = useState(0);
  const [reward, setReward] = useState<{ xp: number; gems: number } | null>(null);

  const ex = queue[step];

  useEffect(() => {
    preload([...lesson.words.map((w) => w.zh), ...lesson.sentences.flatMap((s) => [s.tiles.join(''), ...s.tiles])]);
  }, [lesson]);

  useEffect(() => play('start'), []);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);
  // once answered, say the word or sentence, just after the right/wrong effect
  useEffect(() => {
    if (!result || !ex) return;
    const text = 'word' in ex ? ex.word.zh : 'sentence' in ex ? ex.sentence.tiles.join('') : '';
    if (!text) return;
    const timer = setTimeout(() => speak(text), 500);
    return () => clearTimeout(timer);
  }, [result]);
  const failed = (test && mistakes > TEST_MAX_MISTAKES && !result) || (mode === 'lesson' && progress.hearts === 0 && !result);
  useEffect(() => { if (failed) play('lose'); }, [failed]);

  useEffect(() => {
    confirmClose(!reward);
    return () => confirmClose(false);
  }, [reward]);

  useEffect(() => {
    if (ex?.kind === 'intro' || (ex?.kind === 'choice' && (ex.mode === 'listen' || ex.mode === 'zh-km'))) speak(ex.word.zh);
  }, [ex]);

  if (reward) {
    return (
      <div className="center">
        <Confetti />
        <div className="bounce"><Mascot size={150} /></div>
        <h1>ល្អណាស់!</h1>
        <div className="stats">
          <div><b>+{reward.xp}</b><span>XP</span></div>
          <div><b>+{reward.gems}</b><span>ត្បូង</span></div>
          <div><b>{mistakes}</b><span>កំហុស</span></div>
        </div>
        <div className="recap">
          {lesson.words.slice(0, 8).map((w) => (
            <button key={w.zh} onClick={() => speak(w.zh)}><span className="hanzi small">{w.zh}</span><small>{w.km}</small></button>
          ))}
        </div>
        {practice && <p>អ្នកទទួលបានបេះដូង ១ ❤️</p>}
        <button className="btn primary" onClick={onExit}>បន្ត</button>
      </div>
    );
  }

  if (test && mistakes > TEST_MAX_MISTAKES && !result) {
    return (
      <div className="center">
        <Mascot size={140} mood="sad" />
        <h2>មិនទាន់ជាប់ទេ</h2>
        <p>អាចខុសបានត្រឹម {TEST_MAX_MISTAKES} ដង។ រៀនមេរៀនបន្តិចទៀត រួចសាកម្ដងទៀត។</p>
        <button className="btn primary" onClick={onExit}>ចាកចេញ</button>
      </div>
    );
  }

  if (mode === 'lesson' && progress.hearts === 0 && !result) {
    return (
      <div className="center">
        <Mascot size={140} mood="sad" />
        <h2>អស់បេះដូងហើយ</h2>
        <p>រង់ចាំ ៣០ នាទី សម្រាប់បេះដូង ១ ឬបំពេញវាឥឡូវនេះ។ ការហាត់ក៏ផ្ដល់បេះដូងដែរ។</p>
        <button className="btn primary" disabled={progress.gems < REFILL_COST} onClick={() => { play('heart'); onRefill(); }}>
          បំពេញបេះដូង 💎 {REFILL_COST}
        </button>
        <button className="btn" onClick={onExit}>ចាកចេញ</button>
      </div>
    );
  }

  const next = () => {
    if (step + 1 < queue.length) play('next');
    setPicked(null);
    setTiles([]);
    setTyped('');
    setResult(null);
    if (step + 1 >= queue.length) {
      play('finish');
      setReward(onFinish(mistakes));
    }
    else setStep(step + 1);
  };

  const grade = (ok: boolean) => {
    setResult(ok ? 'right' : 'wrong');
    haptic(ok ? 'success' : 'error');
    play(!ok ? 'wrong' : combo >= 2 && (combo + 1) % 3 === 0 ? 'combo' : 'right');
    setCombo(ok ? combo + 1 : 0);
    onAnswer(ok, 'word' in ex ? ex.word.zh : undefined);
    if (ok) setSolved((n) => n + 1);
    else {
      setMistakes((n) => n + 1);
      if (!test) setQueue((q) => [...q, ex]); // ask it again at the end
    }
  };

  const check = () => {
    if (ex.kind === 'choice') grade(picked === ex.word.zh);
    if (ex.kind === 'tone') grade(picked === ex.word.py);
    if (ex.kind === 'type') grade(samePinyin(typed, ex.word.py));
    if (ex.kind === 'meaning') grade(picked === ex.sentence.km);
    if (ex.kind === 'build') grade(tiles.map((i) => ex.bank[i]).join('') === ex.sentence.tiles.join(''));
  };

  const total = queue.length;
  const done = ex.kind === 'intro' || ex.kind === 'match' ? step : solved;

  return (
    <div className="lesson">
      <header>
        <button className="close" onClick={onExit} aria-label="ចាកចេញ">✕</button>
        <div className="bar"><i style={{ width: `${Math.min(100, (Math.max(done, step) / total) * 100)}%` }} /></div>
        <span className="hearts">{practice ? '💪' : test ? `🎯 ${Math.max(0, TEST_MAX_MISTAKES - mistakes)}` : `❤️ ${progress.hearts}`}</span>
      </header>

      <main key={step}>
        {ex.kind === 'intro' && (
          <>
            <h2>ពាក្យថ្មី</h2>
            <div className="card">
              <div className="hanzi big">{ex.word.zh}</div>
              <div className="pinyin">{ex.word.py}</div>
              <div className="meaning">{ex.word.km}</div>
              <SpeakButtons text={ex.word.zh}><WriteButton word={ex.word} /></SpeakButtons>
            </div>
          </>
        )}

        {ex.kind === 'choice' && (
          <>
            <h2>
              {{ 'zh-km': 'តើពាក្យនេះមានន័យដូចម្ដេច?', 'km-zh': 'ជ្រើសរើសពាក្យចិន', listen: 'ស្ដាប់ រួចជ្រើសរើស', pinyin: 'ជ្រើសរើស Pinyin ត្រឹមត្រូវ', read: 'អានអក្សរចិននេះ' }[ex.mode]}
            </h2>
            <div className="prompt">
              {ex.mode === 'listen' ? <SpeakButtons text={ex.word.zh} /> : ex.mode === 'km-zh' ? <span className="meaning">{ex.word.km}</span> : (
                <>
                  <span className="hanzi">{ex.word.zh}</span>
                  {ex.mode === 'zh-km' && <span className="pinyin">{ex.word.py}</span>}
                  {ex.mode === 'zh-km' && <SpeakButtons text={ex.word.zh} />}
                </>
              )}
            </div>
            <div className="options">
              {ex.options.map((o) => (
                <button
                  key={o.zh}
                  className={`option ${picked === o.zh ? 'on' : ''}`}
                  disabled={!!result}
                  onClick={() => {
                    haptic('tap');
                    setPicked(o.zh);
                    if (ex.mode === 'km-zh') speak(o.zh);
                    else play('tap');
                  }}
                >
                  {ex.mode === 'km-zh' ? <span className="hanzi small">{o.zh}</span> : ex.mode === 'pinyin' ? o.py : o.km}
                </button>
              ))}
            </div>
          </>
        )}

        {ex.kind === 'tone' && (
          <>
            <h2>ជ្រើសរើសសំឡេងត្រឹមត្រូវ</h2>
            <div className="prompt">
              <span className="hanzi">{ex.word.zh}</span>
              <span className="meaning">{ex.word.km}</span>
              <SpeakButtons text={ex.word.zh} />
            </div>
            <div className="options">
              {ex.options.map((o) => (
                <button key={o} className={`option ${picked === o ? 'on' : ''}`} disabled={!!result} onClick={() => { play('tap'); setPicked(o); }}>{o}</button>
              ))}
            </div>
          </>
        )}

        {ex.kind === 'type' && (
          <>
            <h2>វាយ Pinyin (មិនបាច់ដាក់សំឡេង)</h2>
            <div className="prompt">
              <span className="hanzi">{ex.word.zh}</span>
              <span className="meaning">{ex.word.km}</span>
              <SpeakButtons text={ex.word.zh} />
            </div>
            <input
              className="search" value={typed} disabled={!!result} autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false}
              placeholder="ឧ. ni hao" aria-label="Pinyin"
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && typed.trim() && !result && check()}
            />
          </>
        )}

        {ex.kind === 'meaning' && (
          <>
            <h2>ប្រយោគនេះមានន័យដូចម្ដេច?</h2>
            <div className="prompt">
              <span className="hanzi small">{ex.sentence.tiles.join('')}</span>
              <span className="pinyin">{ex.sentence.py}</span>
              <SpeakButtons text={ex.sentence.tiles.join('')} />
            </div>
            <div className="options">
              {ex.options.map((o) => (
                <button key={o.km} className={`option ${picked === o.km ? 'on' : ''}`} disabled={!!result} onClick={() => { play('tap'); setPicked(o.km); }}>{o.km}</button>
              ))}
            </div>
          </>
        )}

        {ex.kind === 'match' && <Match pairs={ex.pairs} onDone={() => grade(true)} />}

        {ex.kind === 'build' && (
          <>
            <h2>តម្រៀបជាភាសាចិន</h2>
            <div className="prompt"><span className="meaning">{ex.sentence.km}</span></div>
            <div className="answer">
              {tiles.map((i) => (
                <button key={i} className="tile" disabled={!!result} onClick={() => { play('tap'); setTiles(tiles.filter((t) => t !== i)); }}>{ex.bank[i]}</button>
              ))}
            </div>
            <div className="bank">
              {ex.bank.map((t, i) => (
                <button key={i} className="tile" disabled={!!result || tiles.includes(i)} onClick={() => { haptic('tap'); speak(t); setTiles([...tiles, i]); }}>{t}</button>
              ))}
            </div>
          </>
        )}
      </main>

      <footer className={result ?? ''}>
        {result && (
          <div className="feedback">
            <b>{result === 'right' ? 'ត្រឹមត្រូវ! 🎉' : 'មិនទាន់ត្រូវទេ'}</b>
            {('word' in ex || 'sentence' in ex) && (
              <button className="replay" aria-label="ស្ដាប់ម្ដងទៀត" onClick={() => speak('word' in ex ? ex.word.zh : ex.sentence.tiles.join(''))}>🔊</button>
            )}
            {result === 'right' && combo >= 3 && <span className="combo">🔥 ត្រូវ {combo} ដងជាប់គ្នា!</span>}
            {result === 'wrong' && 'word' in ex && <span>ចម្លើយ៖ {ex.word.zh} · {ex.word.py} · {ex.word.km}</span>}
            {result === 'wrong' && ex.kind === 'meaning' && <span>ចម្លើយ៖ {ex.sentence.km}</span>}
            {ex.kind === 'build' && <span>{ex.sentence.tiles.join('')} · {ex.sentence.py}</span>}
          </div>
        )}
        {result || ex.kind === 'intro' ? (
          <button className="btn primary" onClick={next}>បន្ត</button>
        ) : ex.kind !== 'match' ? (
          <button className="btn primary" disabled={ex.kind === 'build' ? tiles.length === 0 : ex.kind === 'type' ? !typed.trim() : !picked} onClick={check}>ពិនិត្យ</button>
        ) : null}
      </footer>
    </div>
  );
}

function Confetti() {
  const colors = ['#ee9a7c', '#edb660', '#7fc4a8', '#8cb8dc', '#c39ac4'];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 36 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 9) * 0.12}s` }} />
      ))}
    </div>
  );
}

function SpeakButtons({ text, children }: { text: string; children?: ReactNode }) {
  if (!canSpeak) return null;
  return (
    <div className="speak">
      <button onClick={() => speak(text)} aria-label="ស្ដាប់">🔊</button>
      <button onClick={() => speak(text, 0.45)} aria-label="ស្ដាប់យឺតៗ">🐢</button>
      {children}
    </div>
  );
}

function Match({ pairs, onDone }: { pairs: Word[]; onDone: () => void }) {
  const [left] = useState(() => shuffle(pairs));
  const [right] = useState(() => shuffle(pairs));
  const [sel, setSel] = useState<{ side: 'l' | 'r'; zh: string } | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [bad, setBad] = useState(false);

  const tap = (side: 'l' | 'r', zh: string) => {
    haptic('tap');
    if (side === 'l') speak(zh);
    else play('tap');
    setBad(false);
    if (!sel || sel.side === side) return setSel({ side, zh });
    setSel(null);
    if (sel.zh !== zh) {
      haptic('error');
      play('wrong');
      return setBad(true);
    }
    const all = [...matched, zh];
    setMatched(all);
    if (all.length < pairs.length) play('match');
    if (all.length === pairs.length) onDone();
  };

  const column = (side: 'l' | 'r', words: Word[]) => (
    <div>
      {words.map((x) => (
        <button
          key={x.zh}
          className={`option ${sel?.side === side && sel.zh === x.zh ? 'on' : ''}`}
          disabled={matched.includes(x.zh)}
          onClick={() => tap(side, x.zh)}
        >
          {side === 'l' ? <span className="hanzi small">{x.zh}</span> : x.km}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <h2>ផ្គូផ្គងពាក្យ</h2>
      <div className="match">{column('l', left)}{column('r', right)}</div>
      {bad && <p className="hint">មិនត្រូវគ្នាទេ សាកម្ដងទៀត</p>}
    </>
  );
}
