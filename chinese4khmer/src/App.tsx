import { useEffect, useState } from 'react';
import { Mascot } from './components/Mascot';
import { UNITS } from './data/course';
import { DIALOGUES, type Dialogue } from './data/dialogues';
import { GRAMMAR, type GrammarPoint } from './data/grammar';
import { GrammarScreen } from './screens/GrammarScreen';
import { StudyScreen } from './screens/StudyScreen';
import { DialogueScreen } from './screens/DialogueScreen';
import { FlashcardScreen } from './screens/FlashcardScreen';
import { ICONS, LESSONS, type Lesson } from './lib/lesson';
import {
  DAILY_GOAL, FREEZE_COST, MAX_FREEZES, MAX_HEARTS, REFILL_COST,
  buyFreeze, countCorrect, currentStreak, finishDialogue, finishLesson, finishSpeed, loseHeart, recordAnswer, refill, regenerate, todayXp, type Progress,
} from './lib/progress';
import { isMuted, play, setMuted } from './lib/sound';
import { speak } from './lib/speech';
import { TEXT_SIZES, applyTextSize, loadTextSize } from './lib/textSize';
import { loadProgress, saveProgress, userName } from './lib/telegram';
import { LessonScreen, type Mode } from './screens/LessonScreen';
import { readyCount } from './lib/quests';
import { QuestsScreen } from './screens/QuestsScreen';
import { SpeedScreen } from './screens/SpeedScreen';
import { WriteButton } from './components/Write';
import { plain } from './lib/pinyin';

type Tab = 'learn' | 'practice' | 'quests' | 'words' | 'profile';
const ALL_WORDS = UNITS.flatMap((u) => u.words);

export function App() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tab, setTab] = useState<Tab>('learn');
  const [muted, setMutedState] = useState(isMuted);
  const [speed, setSpeed] = useState(false);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [cards, setCards] = useState(false);
  const [grammar, setGrammar] = useState<GrammarPoint | null>(null);
  const [study, setStudy] = useState<(typeof UNITS)[number] | null>(null);
  const [active, setActive] = useState<{ lesson: Lesson; mode: Mode } | null>(null);

  useEffect(() => { loadProgress().then(setProgress); }, []);

  // hearts come back while the app is open
  useEffect(() => {
    const timer = setInterval(() => setProgress((p) => p && regenerate(p)), 15_000);
    return () => clearInterval(timer);
  }, []);

  if (!progress) return <div className="center"><Mascot /><p>កំពុងផ្ទុក…</p></div>;

  const update = (next: Progress) => {
    const stamped = { ...next, updatedAt: Date.now() };
    setProgress(stamped);
    saveProgress(stamped);
  };
  const view = regenerate(progress);
  const learned = LESSONS.filter((l) => view.done[l.id]);

  const learnedWords = [...new Set(learned.flatMap((l) => l.words))];
  const drillWords = learnedWords.length >= 8 ? learnedWords : [...UNITS[0].words, ...UNITS[1].words];

  if (dialogue) {
    return (
      <DialogueScreen
        dialogue={dialogue}
        alreadyRead={view.read.includes(dialogue.id)}
        onFinish={() => update(finishDialogue(view, dialogue.id))}
        onExit={() => setDialogue(null)}
      />
    );
  }

  if (grammar) {
    return (
      <GrammarScreen
        point={grammar}
        alreadyDone={view.read.includes(grammar.id)}
        onFinish={() => update(finishDialogue(view, grammar.id))}
        onExit={() => setGrammar(null)}
      />
    );
  }

  // the study page stays open underneath a practice round started from it
  if (study && !active) {
    return (
      <StudyScreen
        unit={study}
        onExit={() => setStudy(null)}
        onPractice={() => setActive({ lesson: { id: 'practice', unit: study, title: '', focus: 'words', words: study.words, sentences: study.sentences }, mode: 'practice' })}
      />
    );
  }

  if (cards) {
    return <FlashcardScreen words={drillWords} onAnswer={(zh, known) => update(recordAnswer(view, zh, known))} onExit={() => setCards(false)} />;
  }

  if (speed) {
    return (
      <SpeedScreen
        words={drillWords}
        best={view.speedBest}
        onFinish={(score) => update(finishSpeed(view, score))}
        onExit={() => setSpeed(false)}
      />
    );
  }

  if (active) {
    return (
      <LessonScreen
        lesson={active.lesson}
        mode={active.mode}
        progress={view}
        onAnswer={(ok, zh) => {
          let next = zh ? recordAnswer(view, zh, ok) : view;
          if (ok) next = countCorrect(next);
          else if (active.mode === 'lesson') next = loseHeart(next);
          if (next !== view) update(next);
        }}
        onRefill={() => update(refill(view))}
        onFinish={(mistakes) => {
          const ids = active.mode === 'practice' ? []
            : active.mode === 'test' ? LESSONS.filter((l) => l.unit.id === active.lesson.unit.id).map((l) => l.id)
            : [active.lesson.id];
          const r = finishLesson(view, ids, mistakes);
          update(r.progress);
          return r;
        }}
        onExit={() => setActive(null)}
      />
    );
  }

  const practice = () => {
    const words = learned.length ? [...new Set(learned.flatMap((l) => l.words))] : UNITS[0].words;
    const unit = { ...UNITS[0], id: 'practice', words, sentences: [] };
    setActive({ lesson: { id: 'practice', unit, title: '', focus: 'words', words, sentences: [] }, mode: 'practice' });
  };
  const weakWords = ALL_WORDS.filter((x) => view.weak[x.zh]).sort((a, b) => view.weak[b.zh] - view.weak[a.zh]);
  const reviewMistakes = () => {
    const words = weakWords.slice(0, 6);
    const unit = { ...UNITS[0], id: 'mistakes', words, sentences: [] };
    setActive({ lesson: { id: 'mistakes', unit, title: '', focus: 'words', words, sentences: [] }, mode: 'practice' });
  };
  const testOut = (lesson: Lesson) =>
    setActive({ lesson: { ...lesson, id: `test-${lesson.unit.id}`, focus: 'review', words: lesson.unit.words, sentences: lesson.unit.sentences }, mode: 'test' });

  return (
    <div className="app">
      <header className="top">
        <span title="Streak" className="chip coral">🔥 {currentStreak(view)}</span>
        <span title="ត្បូង" className="chip sky">💎 {view.gems}</span>
        <span title="XP" className="chip gold">⭐ {view.xp}</span>
        <span title="បេះដូង" className="chip rose">❤️ {view.hearts}</span>
        <button
          aria-label={muted ? 'បើកសំឡេង' : 'បិទសំឡេង'}
          onClick={() => { setMuted(!muted); setMutedState(!muted); play('tap'); }}
        >
          {muted ? '🔇' : '🔔'}
        </button>
      </header>

      {tab === 'learn' && <Path progress={view} onStart={(lesson) => setActive({ lesson, mode: 'lesson' })} onTest={testOut} onStudy={setStudy} />}
      {tab === 'quests' && (
        <QuestsScreen
          progress={view}
          onChange={update}
          onGo={(action) => {
            if (action === 'speed') setSpeed(true);
            else if (action === 'practice') practice();
            else setTab('learn');
          }}
        />
      )}
      {tab === 'practice' && (
        <main>
          <h2>ហាត់</h2>
          <div className="menu">
            {[
              { tone: 'coral', icon: '💪', name: 'ហាត់', note: 'ទទួលបានបេះដូង', onClick: practice },
              { tone: 'violet', icon: '🃏', name: 'កាតពាក្យ', note: 'ត្រឡប់ រួចចងចាំ', onClick: () => setCards(true) },
              { tone: 'gold', icon: '⚡', name: 'ប្រកួតល្បឿន', note: `កំណត់ត្រា ${view.speedBest}`, onClick: () => setSpeed(true) },
              { tone: 'mint', icon: '🔁', name: 'រំលឹកពាក្យខុស', note: `${weakWords.length} ពាក្យ`, onClick: reviewMistakes, off: weakWords.length === 0 },
            ].map((m) => (
              <button key={m.tone} className={m.tone} disabled={m.off} onClick={() => { play('tap'); m.onClick(); }}>
                <i>{m.icon}</i>
                <span><b>{m.name}</b><small>{m.note}</small></span>
                <em>›</em>
              </button>
            ))}
          </div>
          <h2>វេយ្យាករណ៍ ({GRAMMAR.filter((g) => view.read.includes(g.id)).length}/{GRAMMAR.length})</h2>
          <div className="menu">
            {GRAMMAR.map((g, i) => (
              <button key={g.id} className={['coral', 'violet', 'gold', 'mint'][i % 4]} onClick={() => { play('tap'); setGrammar(g); }}>
                <i>{view.read.includes(g.id) ? '✅' : i + 1}</i>
                <span><b>{g.title}</b><small>{g.pattern}</small></span>
                <em>›</em>
              </button>
            ))}
          </div>
          <h2>ការសន្ទនា ({DIALOGUES.filter((d) => view.read.includes(d.id)).length}/{DIALOGUES.length})</h2>
          <div className="badges">
            {DIALOGUES.map((d) => (
              <button key={d.id} onClick={() => { play('tap'); setDialogue(d); }}>
                <span>{view.read.includes(d.id) ? '✅' : d.icon}</span>{d.title}
              </button>
            ))}
          </div>
        </main>
      )}
      {tab === 'words' && <Words progress={view} />}
      {tab === 'profile' && (
        <Profile progress={view}
          onFreeze={() => { play('heart'); update(buyFreeze(view)); }}
          onRefill={() => { play('heart'); update(refill(view)); }} />
      )}

      <nav>
        {([['learn', '🏠', 'រៀន'], ['practice', '💪', 'ហាត់'], ['quests', '🎯', 'បេសកកម្ម'], ['words', '📖', 'ពាក្យ'], ['profile', '🐼', 'ខ្ញុំ']] as const).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { play('tap'); setTab(id); }}>
            <span>{icon}</span>{label}
            {id === 'quests' && readyCount(view) > 0 && <em>{readyCount(view)}</em>}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Path({ progress, onStart, onTest, onStudy }: {
  progress: Progress; onStart: (l: Lesson) => void; onTest: (l: Lesson) => void; onStudy: (u: (typeof UNITS)[number]) => void;
}) {
  const nextId = LESSONS.find((l) => !progress.done[l.id])?.id;
  const xp = todayXp(progress);
  const currentUnit = LESSONS.find((l) => l.id === nextId)?.unit.id;
  const [openUnit, setOpenUnit] = useState(currentUnit);
  useEffect(() => {
    if (nextId !== LESSONS[0].id) document.querySelector('.node.current')?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <main className="path">
      <section className="goal">
        <Mascot size={64} />
        <div>
          <b>សួស្តី {userName}!</b>
          <span>គោលដៅថ្ងៃនេះ {Math.min(xp, DAILY_GOAL)}/{DAILY_GOAL} XP</span>
          <div className="bar"><i style={{ width: `${Math.min(100, (xp / DAILY_GOAL) * 100)}%` }} /></div>
        </div>
      </section>

      {UNITS.map((unit, u) => (
        <section key={unit.id} style={{ '--unit': unit.color } as React.CSSProperties}>
          <div className="banner" role="button" aria-expanded={openUnit === unit.id} onClick={() => { play('tap'); setOpenUnit(openUnit === unit.id ? undefined : unit.id); }}>
            <span>{unit.icon}</span>
            <div>
              <small>ជំពូក {u + 1} · {LESSONS.filter((l) => l.unit.id === unit.id && progress.done[l.id]).length}/{LESSONS.filter((l) => l.unit.id === unit.id).length}</small>
              <b>{unit.title}</b>
            </div>
            <button aria-label="មេរៀនពេញ" onClick={(e) => { e.stopPropagation(); play('tap'); onStudy(unit); }}>📘</button>
            {unit.id === currentUnit && (
              <button onClick={(e) => { e.stopPropagation(); onTest(LESSONS.find((l) => l.unit.id === unit.id)!); }}>⏩ ប្រឡងរំលង</button>
            )}
          </div>
          {openUnit === unit.id && <ol>
            {LESSONS.filter((l) => l.unit.id === unit.id).map((lesson, i) => {
              const done = !!progress.done[lesson.id];
              const open = done || lesson.id === nextId;
              return (
                <li key={lesson.id} style={{ transform: `translateX(${Math.sin(i * 1.3) * 62}px)` }}>
                  <button
                    className={`node ${done ? 'done' : open ? 'current' : 'locked'}`}
                    disabled={!open}
                    onClick={() => onStart(lesson)}
                  >
                    {done ? '✓' : !open ? '🔒' : ICONS[lesson.focus]}
                  </button>
                  <small>{lesson.title}</small>
                </li>
              );
            })}
          </ol>}
        </section>
      ))}
    </main>
  );
}

function Words({ progress }: { progress: Progress }) {
  const known = [...new Map(LESSONS.filter((l) => progress.done[l.id]).flatMap((l) => l.words).map((x) => [x.zh, x])).values()];
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? ALL_WORDS.filter((x) => x.zh.includes(q) || x.km.includes(q) || plain(x.py).includes(plain(q))) : known;
  return (
    <main>
      <input className="search" type="search" placeholder="ស្វែងរក៖ ខ្មែរ 中文 ឬ pinyin" value={query} onChange={(e) => setQuery(e.target.value)} />
      <h2>{q ? 'លទ្ធផលស្វែងរក' : 'ពាក្យដែលបានរៀន'} ({shown.length})</h2>
      {known.length === 0 && !q && <p className="hint">បញ្ចប់មេរៀនដំបូង ដើម្បីឃើញពាក្យនៅទីនេះ។</p>}
      <ul className="words">
        {shown.map((x) => (
          <li key={x.zh}>
            <span className="hanzi small">{x.zh}</span>
            <span><b>{x.km}</b><small>{x.py}</small></span>
            <button onClick={() => speak(x.zh)} aria-label="ស្ដាប់">🔊</button>
            <WriteButton word={x} />
          </li>
        ))}
      </ul>
    </main>
  );
}

function Profile({ progress, onRefill, onFreeze }: { progress: Progress; onRefill: () => void; onFreeze: () => void }) {
  const [textSize, setTextSize] = useState(loadTextSize);
  const chapters = UNITS.filter((u) => LESSONS.filter((l) => l.unit.id === u.id).every((l) => progress.done[l.id])).length;
  const lessons = Object.keys(progress.done).length;
  const badges = [
    { icon: '🌱', name: 'ជំហានដំបូង', ok: lessons >= 1 },
    { icon: '🔥', name: 'រៀន ៧ ថ្ងៃជាប់', ok: progress.streak >= 7 },
    { icon: '⭐', name: '១០០ XP', ok: progress.xp >= 100 },
    { icon: '📚', name: 'ចប់ ៥ ជំពូក', ok: chapters >= 5 },
    { icon: '🎓', name: 'ចប់ ១៥ ជំពូក', ok: chapters >= 15 },
    { icon: '🏆', name: 'ចប់គ្រប់មេរៀន', ok: LESSONS.every((l) => progress.done[l.id]) },
  ];
  return (
    <main>
      <div className="center compact"><Mascot size={110} /><h2>{userName}</h2></div>
      <div className="stats">
        <div><b>{currentStreak(progress)}</b><span>ថ្ងៃជាប់</span></div>
        <div><b>{progress.xp}</b><span>XP</span></div>
        <div><b>{lessons}/{LESSONS.length}</b><span>មេរៀន</span></div>
      </div>
      <button className="btn" disabled={progress.gems < REFILL_COST || progress.hearts >= MAX_HEARTS} onClick={onRefill}>
        បំពេញបេះដូង 💎 {REFILL_COST}
      </button>
      <button className="btn" disabled={progress.gems < FREEZE_COST || progress.freezes >= MAX_FREEZES} onClick={onFreeze}>
        🧊 ការពារថ្ងៃជាប់ 💎 {FREEZE_COST} ({progress.freezes}/{MAX_FREEZES})
      </button>
      <h2>ទំហំអក្សរ</h2>
      <div className="sizes">
        {TEXT_SIZES.map((s) => (
          <button
            key={s.px} className={`btn ${textSize === s.px ? 'on' : ''}`} style={{ fontSize: s.px }} aria-pressed={textSize === s.px}
            onClick={() => { play('tap'); applyTextSize(s.px); setTextSize(s.px); }}
          >
            {s.name}
          </button>
        ))}
      </div>
      <h2>មេដាយ</h2>
      <div className="badges">
        {badges.map((b) => <div key={b.name} className={b.ok ? '' : 'off'}><span>{b.icon}</span>{b.name}</div>)}
      </div>
    </main>
  );
}
