import { useState } from 'react';
import type { Subject } from '../../../shared/model';
import { ABC, UNITS, type Unit } from '../../data/course';
import { useBackButton } from '../../hooks/useBackButton';
import { Emoji } from '../../components/ui/Emoji';
import { Path } from '../../components/ui/Path';
import { badges, learnedWords } from '../../lib/awards';
import { CORE, LESSONS, reviewLesson, type Lesson } from '../../lib/game';
import { DAILY_GOAL, lessonsToday, levelFor, streakNow } from '../../lib/progress';
import { chime, say } from '../../lib/sound';
import { Pic } from '../../screens/art';
import { WordBook } from '../../screens/WordBook';
import { DailyGift } from '../games/DailyGift';
import { KhmerLetters } from './KhmerLetters';
import { useLessonStore } from '../../store/lessonStore';
import { useUserStore } from '../../store/userStore';

type Tab = 'learn' | 'abc' | 'words' | 'stickers';
type Progress = ReturnType<typeof useUserStore.getState>['learn'];
const unitDone = (p: Progress, unit: Unit) => LESSONS.filter((l) => l.unit === unit && CORE.includes(l.kind)).every((l) => p.stars[l.id]);
const SUBJECTS: [Subject, string, string, string][] = [
  ['english', '🔤', 'អង់គ្លេស', '#6fa8dc'], ['math', '🔢', 'គណិត', '#f29e6d'], ['khmer', '🇰🇭', 'ខ្មែរ', '#e97b8a'], ['logic', '🧠', 'តក្ក', '#a68ad8'],
];
const tint = (color: string) => ({ '--c': color }) as React.CSSProperties;

export function Learn() {
  const progress = useUserStore((s) => s.learn);
  const { subject, unit, quizzes } = useLessonStore();
  const [tab, setTab] = useState<Tab>('learn');
  const [letters, setLetters] = useState(false);
  const setUnit = (next: Unit | null) => useLessonStore.setState({ unit: next });
  const start = (lesson: Lesson) => useLessonStore.setState({ active: { kind: 'english', lesson } });
  useBackButton(!!unit || tab !== 'learn' || letters, () => { setUnit(null); setTab('learn'); setLetters(false); });

  const level = levelFor(progress.age!);
  const units = UNITS.filter((u) => u.level === level);
  const lessonsIn = (u: Unit) => LESSONS.filter((l) => l.unit === u);
  const nextLesson = LESSONS.find((l) => l.unit.level === level && !progress.stars[l.id]);
  const review = reviewLesson(level, progress.missed, progress.stars);
  const today = lessonsToday(progress);
  const open = (next: () => void, sound: 'tap' | 'whoosh' = 'tap') => () => { chime(sound); next(); window.scrollTo(0, 0); };
  const subjects = (
    <div className="subjects">
      {SUBJECTS.map(([id, icon, label, color]) => (
        <button key={id} className={subject === id ? 'on' : ''} style={tint(color)} onClick={open(() => useLessonStore.setState({ subject: id }))}>
          <Emoji e={icon} /><span>{label}</span>
        </button>
      ))}
    </div>
  );

  if (subject === 'khmer' && letters) return <KhmerLetters onBack={() => setLetters(false)} />;

  if (subject !== 'english') {
    const [, , , color] = SUBJECTS.find((s) => s[0] === subject)!;
    return (
      <main className="page" key={subject}>
        {subjects}
        {subject === 'khmer' && (
          <button className="continue" onClick={open(() => setLetters(true))}>
            <Emoji e="🔊" />
            <span className="grow"><small>កខគ… ចុចដើម្បីស្ដាប់</small><b>ស្ដាប់ព្យញ្ជនៈ</b></span>
            <span className="go">▶</span>
          </button>
        )}
        <Path
          color={color}
          nodes={quizzes.filter((q) => q.subject === subject && q.level === level).sort((a, b) => a.order - b.order)
            .map((q) => ({ id: q.id, icon: q.icon, title: q.title, stars: progress.stars[q.id] ?? 0, onClick: open(() => useLessonStore.setState({ active: { kind: 'quiz', lesson: q } })) }))}
        />
      </main>
    );
  }

  return (
    <div className="page" key={`${tab}-${unit?.id ?? ''}`}>
      {tab !== 'learn' && <button className="round ml-4" onClick={() => setTab('learn')} aria-label="ត្រឡប់ក្រោយ">⬅️</button>}

      {tab === 'learn' && !unit && (
        <main>
          {subjects}
          <DailyGift />
          <div className="today">
            <span className="streak"><Emoji e="🔥" /><b>{streakNow(progress)}</b><small>ថ្ងៃ</small></span>
            <span className="goal" aria-label={`ថ្ងៃនេះ ${today} ក្នុង ${DAILY_GOAL}`}>
              {Array.from({ length: DAILY_GOAL }, (_, i) => <Emoji key={i} e="⭐" className={i < today ? '' : 'off'} />)}
            </span>
            <small>{today >= DAILY_GOAL ? 'ពូកែណាស់!' : 'គោលដៅថ្ងៃនេះ'}</small>
          </div>
          {nextLesson && (
            <button className="continue" onClick={open(() => start(nextLesson), 'whoosh')}>
              <Emoji e={nextLesson.unit.icon} />
              <span className="grow"><small>{nextLesson.unit.name} · {nextLesson.title}</small><b>រៀនបន្ត</b></span>
              <span className="go">▶</span>
            </button>
          )}
          {review && (
            <button className="continue review" onClick={open(() => start(review), 'whoosh')}>
              <Emoji e="🔁" />
              <span className="grow"><small>{progress.missed.length ? `${progress.missed.length} ពាក្យត្រូវហាត់ទៀត` : 'ពាក្យដែលបានរៀន'}</small><b>រំលឹកពាក្យ</b></span>
              <span className="go">▶</span>
            </button>
          )}
          <div className="chips">
            {([['abc', '🔤', 'ABC'], ['words', '📖', 'ពាក្យ'], ['stickers', '🏅', 'ស្ទីគ័រ']] as const).map(([id, icon, label]) => (
              <button key={id} onClick={open(() => setTab(id))}><Emoji e={icon} /> {label}</button>
            ))}
          </div>
          <div className="grid">
            {units.map((u) => {
              const all = lessonsIn(u);
              const done = all.filter((l) => progress.stars[l.id]).length;
              return (
                <button key={u.id} className="tilecard" style={tint(u.color)} onClick={open(() => setUnit(u))}>
                  {unitDone(progress, u) && <Emoji e="🏅" className="medal" />}
                  <span className="art"><Emoji e={u.icon} /></span>
                  <b>{u.name}</b>
                  <small>{u.km}</small>
                  <span className="meter" aria-label={`${done}/${all.length}`}><i style={{ width: `${(done / all.length) * 100}%` }} /></span>
                </button>
              );
            })}
          </div>
          <p className="hint"><a className="credits" href="./credits.html">រូបថត៖ Wikimedia Commons</a></p>
        </main>
      )}

      {tab === 'learn' && unit && (
        <main>
          <div className="banner" style={tint(unit.color)}>
            <button className="round" onClick={() => setUnit(null)} aria-label="ត្រឡប់ក្រោយ">⬅️</button>
            <Emoji e={unit.icon} />
            <h1>{unit.name}<small>{unit.km}</small></h1>
          </div>
          <div className="peek">{unit.words.map((w) => <button key={w.en} onClick={() => say(w.en)} aria-label={w.en}><Pic pic={w.pic} word={w.en} zoom /></button>)}</div>
          <p className="hint">{lessonsIn(unit).filter((l) => progress.stars[l.id]).length}/{lessonsIn(unit).length} មេរៀន</p>
          <Path
            color={unit.color}
            nodes={lessonsIn(unit).map((l) => ({ id: l.id, icon: l.icon, title: l.title, stars: progress.stars[l.id] ?? 0, onClick: open(() => start(l), 'whoosh') }))}
          />
        </main>
      )}

      {tab === 'abc' && (
        <main className="grid three">
          {ABC.map((a) => (
            <button key={a.km} className="letter" onClick={() => say(`abc:${a.km}`)}>
              <b>{a.km}{a.km.toLowerCase()}</b>
              <Pic pic={a.pic} word={a.en} />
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
                <Emoji e={b.icon} className="emoji" />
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
                  <Emoji e={got ? u.words[u.words.length - 1].pic.replace(/^#.*/, u.icon) : '❓'} className="emoji" />
                  <small>{u.name}</small>
                </button>
              );
            })}
          </div>
        </main>
      )}

    </div>
  );
}
