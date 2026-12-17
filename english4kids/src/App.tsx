import { useEffect, useState } from 'react';
import { ABC, UNITS, type Unit } from './data/course';
import { LESSONS, reviewLesson, type Lesson } from './lib/game';
import { countDay, DAILY_GOAL, finish, lessonsToday, levelFor, remember, streakNow, totalStars, type Progress } from './lib/progress';
import { chime, say } from './lib/sound';
import { loadProgress, saveProgress, userName } from './lib/telegram';
import { Bobo, Pic } from './screens/art';
import { Play } from './screens/Play';
import { WordBook } from './screens/WordBook';
import { badges, learnedWords } from './lib/awards';
import { AgeQuestion } from './screens/AgeQuestion';

type Tab = 'learn' | 'abc' | 'words' | 'stickers';
const unitDone = (p: Progress, unit: Unit) => LESSONS.filter((l) => l.unit === unit).every((l) => p.stars[l.id]);

export function App() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tab, setTab] = useState<Tab>('learn');
  const [unit, setUnit] = useState<Unit | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => { loadProgress().then(setProgress); }, []);
  if (!progress) return <div className="center"><Bobo /></div>;

  const update = (next: Progress) => {
    const saved = { ...next, updatedAt: Date.now() };
    setProgress(saved);
    saveProgress(saved);
  };

  if (!progress.age || asking) {
    return (
      <AgeQuestion
        age={progress.age}
        onClose={progress.age ? () => setAsking(false) : undefined}
        onPick={(age) => {
          chime('right');
          update({ ...progress, age });
          setAsking(false);
          setUnit(null);
          setTab('learn');
        }}
      />
    );
  }

  if (lesson) {
    return (
      <Play
        key={lesson.id}
        lesson={lesson}
        onExit={() => setLesson(null)}
        onFinish={(mistakes, seen, missed) => {
          // a practice round counts for the day but earns no stars of its own
          const done = lesson.kind === 'review' ? progress : finish(progress, lesson.id, mistakes);
          update(countDay(remember(done, seen, missed)));
        }}
      />
    );
  }

  const level = levelFor(progress.age);
  const units = UNITS.filter((u) => u.level === level);
  const lessonsIn = (u: Unit) => LESSONS.filter((l) => l.unit === u);
  const nextLesson = LESSONS.find((l) => l.unit.level === level && !progress.stars[l.id]);
  const review = reviewLesson(level, progress.missed, progress.stars);
  const today = lessonsToday(progress);
  return (
    <div className="app">
      <header className="top">
        <Bobo size={52} />
        <b>{userName ? `Hi, ${userName}!` : 'English4Kids'}</b>
        <button className="age" onClick={() => { chime('tap'); setAsking(true); }} aria-label="ប្ដូរអាយុ">🎂 {progress.age}</button>
        <span className="score">⭐ {totalStars(progress)}</span>
      </header>

      {tab === 'learn' && !unit && (
        <main>
          <div className="today">
            <span>🔥 <b>{streakNow(progress)}</b> ថ្ងៃ</span>
            <span className="goal" aria-label={`ថ្ងៃនេះ ${today} ក្នុង ${DAILY_GOAL}`}>
              {Array.from({ length: DAILY_GOAL }, (_, i) => <i key={i} className={i < today ? 'on' : ''}>★</i>)}
            </span>
            <small>{today >= DAILY_GOAL ? 'ពូកែណាស់! 🎉' : 'គោលដៅថ្ងៃនេះ'}</small>
          </div>
          {nextLesson && (
            <button className="continue" onClick={() => { chime('tap'); setLesson(nextLesson); }}>
              <span className="emoji">{nextLesson.unit.icon}</span>
              <span><b>▶️ រៀនបន្ត</b><small>{nextLesson.unit.name} · {nextLesson.title}</small></span>
            </button>
          )}
          {review && (
            <button className="continue review" onClick={() => { chime('tap'); setLesson(review); }}>
              <span className="emoji">🔁</span>
              <span><b>រំលឹកពាក្យ</b><small>{progress.missed.length ? `${progress.missed.length} ពាក្យត្រូវហាត់ទៀត` : 'ពាក្យដែលបានរៀន'}</small></span>
            </button>
          )}
          <div className="grid">
          {units.map((u) => (
            <button key={u.id} className="tilecard" style={{ '--c': u.color } as React.CSSProperties} onClick={() => { chime('tap'); setUnit(u); }}>
              <span className="emoji">{u.icon}</span>
              <b>{u.name}</b>
              <small>{u.km}</small>
              <small>{lessonsIn(u).filter((l) => progress.stars[l.id]).length}/{lessonsIn(u).length} {unitDone(progress, u) && '🏅'}</small>
            </button>
          ))}
          </div>
        </main>
      )}

      {tab === 'learn' && unit && (
        <main>
          <button className="round" onClick={() => setUnit(null)} aria-label="ត្រឡប់ក្រោយ">⬅️</button>
          <h1>{unit.icon} {unit.name} <small>{unit.km}</small></h1>
          <div className="grid">
            {lessonsIn(unit).map((l) => (
              <button key={l.id} className="tilecard" style={{ '--c': unit.color } as React.CSSProperties} onClick={() => { chime('tap'); setLesson(l); }}>
                <span className="emoji">{l.icon}</span>
                <b>{l.title}</b>
                <small className="stars">{'⭐'.repeat(progress.stars[l.id] ?? 0) || '☆☆☆'}</small>
              </button>
            ))}
          </div>
        </main>
      )}

      {tab === 'abc' && (
        <main className="grid three">
          {ABC.map((a) => (
            <button key={a.km} className="letter" onClick={() => say(`abc:${a.km}`)}>
              <b>{a.km}{a.km.toLowerCase()}</b>
              <Pic pic={a.pic} />
              <small>{a.en}</small>
            </button>
          ))}
        </main>
      )}

      {tab === 'words' && <WordBook words={learnedWords(progress)} />}

      {tab === 'stickers' && (

        <main>
          <h2>មេដាយរបស់ខ្ញុំ</h2>
          <div className="grid three">
            {badges(progress, streakNow(progress)).map((b) => (
              <div key={b.name} className={`letter ${b.have >= b.goal ? '' : 'off'}`}>
                <span className="emoji">{b.icon}</span>
                <small>{b.name}</small>
                <small>{Math.min(b.have, b.goal)}/{b.goal}</small>
              </div>
            ))}
          </div>
          <h2 className="gap">ស្ទីគ័ររបស់ខ្ញុំ</h2>
          <p>បញ្ចប់មេរៀនទាំងអស់ក្នុងប្រធានបទមួយ ដើម្បីទទួលបានស្ទីគ័រ។</p>
          <div className="grid three">
            {UNITS.map((u) => {
              const got = unitDone(progress, u);
              return (
                <button key={u.id} className={`letter ${got ? '' : 'off'}`} disabled={!got} onClick={() => say(u.words[u.words.length - 1].en)}>
                  <span className="emoji">{got ? u.words[u.words.length - 1].pic.replace(/^#.*/, u.icon) : '❓'}</span>
                  <small>{u.name}</small>
                </button>
              );
            })}
          </div>
        </main>
      )}

      <nav>
        {([['learn', '🏠', 'រៀន'], ['abc', '🔤', 'ABC'], ['words', '📖', 'ពាក្យ'], ['stickers', '🏅', 'ស្ទីគ័រ']] as const).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { chime('tap'); setTab(id); setUnit(null); }}>
            <span>{icon}</span>{label}
          </button>
        ))}
      </nav>
    </div>
  );
}
