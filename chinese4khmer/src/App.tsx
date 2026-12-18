import { tr } from './data/english-ui';
import { Emoji, Icon, unitIcon, type IconName } from './components/Icon';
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
  DAILY_GOAL, 
  buyFreeze, countCorrect, currentStreak, weekStats, finishDialogue, finishLesson, finishSpeed, loseHeart, recordAnswer, refill, regenerate, todayXp, type Progress,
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
import { wordEn } from './data/english';
import { En, EnglishContext, loadEnglish, saveEnglish, T } from './lib/english';
import { SoundsScreen } from './screens/SoundsScreen';
import { LeagueScreen } from './screens/LeagueScreen';
import { ShopScreen } from './screens/ShopScreen';

type Tab = 'learn' | 'sounds' | 'practice' | 'league' | 'quests' | 'shop' | 'words' | 'profile';
const TABS: [Tab, IconName, string][] = [['learn', 'learn', 'រៀន'], ['sounds', 'sounds', 'សំឡេង'], ['practice', 'practice', 'ហាត់'], ['league', 'league', 'តារាង'], ['quests', 'quests', 'បេសកកម្ម'], ['shop', 'shop', 'ហាង'], ['words', 'words', 'ពាក្យ'], ['profile', 'profile', 'ខ្ញុំ']];
const ALL_WORDS = UNITS.flatMap((u) => u.words);

export function App() {
  const [english, setEnglish] = useState(loadEnglish);
  return (
    <EnglishContext.Provider value={english}>
      <Screens english={english} onEnglish={() => { saveEnglish(!english); setEnglish(!english); }} />
    </EnglishContext.Provider>
  );
}

function Screens({ english, onEnglish }: { english: boolean; onEnglish: () => void }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tab, setTab] = useState<Tab>('learn');
  const [moreOpen, setMoreOpen] = useState(false);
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

  if (!progress) return <div className="center"><Mascot /><p><T>កំពុងផ្ទុក…</T></p></div>;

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
      <div className="brand"><Mascot size={40} /><b><T>រៀនចិន</T></b></div>
      <header className="top">
        <span title="Streak" className="chip coral"><Icon name="streak" size={18} /> {currentStreak(view)}</span>
        <span title="ត្បូង" className="chip sky"><Icon name="gem" size={18} /> {view.gems}</span>
        <span title="XP" className="chip gold"><Icon name="star" size={18} /> {view.xp}</span>
        <span title="បេះដូង" className="chip rose"><Icon name="heart" size={18} /> {view.hearts}</span>
        <button className={`lang ${english ? 'on' : ''}`} aria-pressed={english} aria-label="English" onClick={() => { play('tap'); onEnglish(); }}>EN</button>
        <button
          aria-label={muted ? 'បើកសំឡេង' : 'បិទសំឡេង'}
          onClick={() => { setMuted(!muted); setMutedState(!muted); play('tap'); }}
        >
          <Icon name={muted ? 'mute' : 'bell'} size={22} />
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
          <h2><T>ហាត់</T></h2>
          <div className="menu">
            {[
              { tone: 'coral', icon: 'practice', name: 'ហាត់', note: 'ទទួលបានបេះដូង', onClick: practice },
              { tone: 'violet', icon: 'cards', name: 'កាតពាក្យ', note: 'ត្រឡប់ រួចចងចាំ', onClick: () => setCards(true) },
              { tone: 'gold', icon: 'bolt', name: 'ប្រកួតល្បឿន', note: `កំណត់ត្រា ${view.speedBest}`, onClick: () => setSpeed(true) },
              { tone: 'mint', icon: 'repeat', name: 'រំលឹកពាក្យខុស', note: `${weakWords.length} ពាក្យ`, onClick: reviewMistakes, off: weakWords.length === 0 },
            ].map((m) => (
              <button key={m.tone} className={m.tone} disabled={m.off} onClick={() => { play('tap'); m.onClick(); }}>
                <i><Icon name={m.icon as IconName} size={26} /></i>
                <span><b><T>{m.name}</T></b><small><T>{m.note}</T></small></span>
                <em>›</em>
              </button>
            ))}
          </div>
          <h2><T>{`វេយ្យាករណ៍ (${GRAMMAR.filter((g) => view.read.includes(g.id)).length}/${GRAMMAR.length})`}</T></h2>
          <div className="menu">
            {GRAMMAR.map((g, i) => (
              <button key={g.id} className={['coral', 'violet', 'gold', 'mint'][i % 4]} onClick={() => { play('tap'); setGrammar(g); }}>
                <i>{view.read.includes(g.id) ? <Icon name="check" size={26} /> : i + 1}</i>
                <span><b><T>{g.title}</T></b><small>{g.pattern}</small></span>
                <em>›</em>
              </button>
            ))}
          </div>
          <h2><T>{`ការសន្ទនា (${DIALOGUES.filter((d) => view.read.includes(d.id)).length}/${DIALOGUES.length})`}</T></h2>
          <div className="badges">
            {DIALOGUES.map((d) => (
              <button key={d.id} onClick={() => { play('tap'); setDialogue(d); }}>
                <span><Icon name={view.read.includes(d.id) ? 'check' : 'sentence'} size={30} /></span><T>{d.title}</T>
              </button>
            ))}
          </div>
        </main>
      )}
      {tab === 'words' && <Words progress={view} />}
      {tab === 'sounds' && <SoundsScreen />}
      {tab === 'league' && <LeagueScreen progress={view} />}
      {tab === 'shop' && (
        <ShopScreen progress={view}
          onFreeze={() => { play('heart'); update(buyFreeze(view)); }}
          onRefill={() => { play('heart'); update(refill(view)); }} />
      )}
      {tab === 'profile' && <Profile progress={view} />}
      <aside className="side">
        <section className="panel">
          <b><T>🎯 គោលដៅថ្ងៃនេះ</T></b>
          <div className="bar"><i style={{ width: `${Math.min(100, (todayXp(view) / DAILY_GOAL) * 100)}%` }} /></div>
          <small>{Math.min(todayXp(view), DAILY_GOAL)}/{DAILY_GOAL} XP</small>
        </section>
        <section className="panel">
          <b><T>🏆 សប្ដាហ៍នេះ</T></b>
          <small><T>{`${weekStats(view).xp} XP · ${weekStats(view).lessons} មេរៀន`}</T></small>
          <button className="btn" onClick={() => setTab('league')}><T>មើលតារាង</T></button>
        </section>
      </aside>

      <nav>
        {TABS.slice(0, 3).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { play('tap'); setTab(id); }}>
            <span><Icon name={icon} /></span><T>{label}</T>
            {id === 'quests' && readyCount(view) > 0 && <em>{readyCount(view)}</em>}
          </button>
        ))}
        <button className={`more-trigger ${moreOpen || TABS.slice(3).some(([id]) => id === tab) ? 'on' : ''}`} onClick={() => { play('tap'); setMoreOpen((open) => !open); }} aria-expanded={moreOpen}>
          <span><Icon name="more" /></span><T>ផ្សេងទៀត</T>
        </button>
        {moreOpen && (
          <div className="more-menu">
            {TABS.slice(3).map(([id, icon, label]) => (
              <button key={id} className={tab === id ? 'on' : ''} onClick={() => { play('tap'); setTab(id); setMoreOpen(false); }}>
                <span><Icon name={icon} /></span><T>{label}</T>
                {id === 'quests' && readyCount(view) > 0 && <em>{readyCount(view)}</em>}
              </button>
            ))}
          </div>
        )}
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
          <b>សួស្តី {userName}!<En text={`Hi, ${tr(userName) || userName}!`} /></b>
          <span><T>{`គោលដៅថ្ងៃនេះ ${Math.min(xp, DAILY_GOAL)}/${DAILY_GOAL} XP`}</T></span>
          <div className="bar"><i style={{ width: `${Math.min(100, (xp / DAILY_GOAL) * 100)}%` }} /></div>
        </div>
      </section>

      <SectionsOverview progress={progress} nextId={nextId} onJump={(unitId) => {
        setOpenUnit(unitId);
        setTimeout(() => document.getElementById(`unit-${unitId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      }} />

      {UNITS.map((unit, u) => (
        <section key={unit.id} id={`unit-${unit.id}`} style={{ '--unit': unit.color } as React.CSSProperties}>
          <div className="banner" role="button" aria-expanded={openUnit === unit.id} onClick={() => { play('tap'); setOpenUnit(openUnit === unit.id ? undefined : unit.id); }}>
            <span><Icon name={unitIcon(unit.id)} size={24} /></span>
            <div>
              <small><T>{`ជំពូក ${u + 1} · ${LESSONS.filter((l) => l.unit.id === unit.id && progress.done[l.id]).length}/${LESSONS.filter((l) => l.unit.id === unit.id).length}`}</T></small>
              <b><T>{unit.title}</T></b>
              <div className="unit-progress"><i style={{ width: `${(LESSONS.filter((l) => l.unit.id === unit.id && progress.done[l.id]).length / LESSONS.filter((l) => l.unit.id === unit.id).length) * 100}%` }} /></div>
            </div>
            <button aria-label="មេរៀនពេញ" onClick={(e) => { e.stopPropagation(); play('tap'); onStudy(unit); }}><Icon name="words" size={20} /></button>
            {unit.id === currentUnit && (
              <button onClick={(e) => { e.stopPropagation(); onTest(LESSONS.find((l) => l.unit.id === unit.id)!); }}><T>⏩ ប្រឡងរំលង</T></button>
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
                    {done ? <Icon name="check" size={28} /> : !open ? <Icon name="lock" size={26} /> : <Icon name={ICONS[lesson.focus]} size={28} />}
                  </button>
                  <small><T>{lesson.title}</T></small>
                </li>
              );
            })}
          </ol>}
        </section>
      ))}
    </main>
  );
}

const SECTION_SIZE = 5;
const SECTION_INFO = [
  ['ចាប់ផ្តើម', 'Getting started', 'A1'], ['ជីវិតប្រចាំថ្ងៃ', 'Daily life', 'A1'], ['ទីក្រុង និងដំណើរ', 'Town and travel', 'A2'],
  ['ការងារ និងសង្គម', 'Work and society', 'A2'], ['និយាយឱ្យស្ទាត់', 'Speaking fluently', 'B1'], ['ពិភពលោក', 'The wider world', 'B1'],
  ['អាជីព', 'Career', 'B1'], ['ជំនាញខ្ពស់', 'Advanced skills', 'B2'],
];

/** Duolingo-style list of sections: level, progress and a button to jump or continue. */
function SectionsOverview({ progress, nextId, onJump }: { progress: Progress; nextId?: string; onJump: (unitId: string) => void }) {
  const [open, setOpen] = useState(false);
  const sections = Array.from({ length: Math.ceil(UNITS.length / SECTION_SIZE) }, (_, i) => {
    const units = UNITS.slice(i * SECTION_SIZE, (i + 1) * SECTION_SIZE);
    const lessons = LESSONS.filter((l) => units.some((u) => u.id === l.unit.id));
    const done = lessons.filter((l) => progress.done[l.id]).length;
    const current = lessons.some((l) => l.id === nextId);
    const target = (current ? LESSONS.find((l) => l.id === nextId)!.unit : units[0]).id;
    return { i, info: SECTION_INFO[i] ?? [`ផ្នែក ${i + 1}`, `Section ${i + 1}`, ''], units, total: lessons.length, done, current, target, state: done === lessons.length ? 'done' : current ? 'current' : done ? 'current' : 'locked' };
  });
  const now = sections.find((x) => x.current) ?? sections[sections.length - 1];
  return (
    <section className="sections">
      <button className="sections-head" aria-expanded={open} onClick={() => { play('tap'); setOpen(!open); }}>
        <span>
          <small><T>{`ផ្នែក ${now.i + 1} · ${now.info[2]}`}</T></small>
          <b>{now.info[0]}<En text={now.info[1]} /></b>
        </span>
        <em>{open ? '▴' : '▾'}</em>
      </button>
      {open && <ul>
        {sections.map((x) => (
          <li key={x.i} className={x.state}>
            <div className="sec-num">{x.state === 'done' ? <Icon name="check" size={22} /> : x.i + 1}</div>
            <div className="sec-body">
              <b>{x.info[0]}<En text={x.info[1]} /></b>
              <small>{x.info[2] && <span className="level">{x.info[2]}</span>} {x.done}/{x.total}</small>
              <div className="bar"><i style={{ width: `${x.total ? (x.done / x.total) * 100 : 0}%` }} /></div>
            </div>
            <button className={x.current ? 'go' : ''} onClick={() => { play('tap'); setOpen(false); onJump(x.target); }}>
              {x.state === 'done' ? <T>ពិនិត្យឡើងវិញ</T> : x.current ? <T>បន្ត</T> : <T>មើល</T>}
            </button>
          </li>
        ))}
      </ul>}
    </section>
  );
}

function Words({ progress }: { progress: Progress }) {
  const known = [...new Map(LESSONS.filter((l) => progress.done[l.id]).flatMap((l) => l.words).map((x) => [x.zh, x])).values()];
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? ALL_WORDS.filter((x) => x.zh.includes(q) || x.km.includes(q) || wordEn(x.zh).toLowerCase().includes(q) || plain(x.py).includes(plain(q))) : known;
  return (
    <main>
      <input className="search" type="search" placeholder="ស្វែងរក៖ ខ្មែរ English 中文 pinyin" value={query} onChange={(e) => setQuery(e.target.value)} />
      <h2><T>{`${q ? 'លទ្ធផលស្វែងរក' : 'ពាក្យដែលបានរៀន'} (${shown.length})`}</T></h2>
      {known.length === 0 && !q && <p className="hint"><T>បញ្ចប់មេរៀនដំបូង ដើម្បីឃើញពាក្យនៅទីនេះ។</T></p>}
      <ul className="words">
        {shown.map((x) => (
          <li key={x.zh}>
            <span className="hanzi small">{x.zh}</span>
            <span><b>{x.km}</b><small>{x.py}</small><En text={wordEn(x.zh)} /></span>
            <button onClick={() => speak(x.zh)} aria-label="ស្ដាប់"><Icon name="sounds" size={22} /></button>
            <WriteButton word={x} />
          </li>
        ))}
      </ul>
    </main>
  );
}

function Profile({ progress }: { progress: Progress }) {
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
        <div><b>{currentStreak(progress)}</b><span><T>ថ្ងៃជាប់</T></span></div>
        <div><b>{progress.xp}</b><span>XP</span></div>
        <div><b>{lessons}/{LESSONS.length}</b><span><T>មេរៀន</T></span></div>
      </div>
      <h2><T>ទំហំអក្សរ</T></h2>
      <div className="sizes">
        {TEXT_SIZES.map((s) => (
          <button
            key={s.px} className={`btn ${textSize === s.px ? 'on' : ''}`} style={{ fontSize: s.px }} aria-pressed={textSize === s.px}
            onClick={() => { play('tap'); applyTextSize(s.px); setTextSize(s.px); }}
          >
            <T>{s.name}</T>
          </button>
        ))}
      </div>
      <h2><T>មេដាយ</T></h2>
      <div className="badges">
        {badges.map((b) => <div key={b.name} className={b.ok ? '' : 'off'}><span><Emoji char={b.icon} size={32} /></span><T>{b.name}</T></div>)}
      </div>
    </main>
  );
}
