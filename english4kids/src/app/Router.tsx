import { motion } from 'framer-motion';
import { useState } from 'react';
import { Games } from '../features/games/Games';
import { Learn } from '../features/lessons/Learn';
import { LessonScreen } from '../features/lessons/LessonScreen';
import { PetScreen } from '../features/pet/PetScreen';
import { Quests } from '../features/quests/Quests';
import { Coins } from '../components/ui/Effects';
import { Emoji } from '../components/ui/Emoji';
import { chime, isQuiet, setQuiet } from '../lib/sound';
import { userName } from '../lib/telegram';
import { AgeQuestion } from '../screens/AgeQuestion';
import { Bobo } from '../screens/art';
import { useLessonStore } from '../store/lessonStore';
import { useUserStore } from '../store/userStore';

const TABS = [
  ['learn', '📚', 'រៀន', Learn],
  ['games', '🎮', 'ល្បែង', Games],
  ['pet', '🐲', 'សត្វចិញ្ចឹម', PetScreen],
  ['quests', '🎯', 'បេសកកម្ម', Quests],
] as const;

export function Router() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('learn');
  const [asking, setAsking] = useState(false);
  const { learn, stats, setLearn } = useUserStore();
  const active = useLessonStore((s) => s.active);
  const [quiet, setQuietState] = useState(isQuiet);

  if (!learn.age || asking) {
    return (
      <AgeQuestion
        age={learn.age}
        onClose={learn.age ? () => setAsking(false) : undefined}
        onPick={(age) => {
          chime('right');
          setLearn({ ...learn, age });
          setAsking(false);
          setTab('learn');
          useLessonStore.setState({ unit: null });
        }}
      />
    );
  }
  if (active) return <LessonScreen active={active} />;

  const Screen = TABS.find((t) => t[0] === tab)![3];
  return (
    <div className="app">
      <header className="top">
        <Bobo size={52} />
        <b>{userName ? `Hi, ${userName}!` : 'English4Kids'}</b>
        <button className="age" onClick={() => { setQuiet(!quiet); setQuietState(!quiet); chime('tap'); }} aria-label="សំឡេងបែបផែន" aria-pressed={!quiet}>
          <Emoji e={quiet ? '🔕' : '🔔'} />
        </button>
        <button className="age" onClick={() => { chime('tap'); setAsking(true); }} aria-label="ប្ដូរអាយុ"><Emoji e="🎂" /> {learn.age}</button>
        <Coins value={stats?.coins ?? 0} />
      </header>

      <motion.div key={tab} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
        <Screen />
      </motion.div>

      <nav>
        {TABS.map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { chime('tap'); setTab(id); useLessonStore.setState({ unit: null }); }}>
            {tab === id && <motion.i layoutId="tab-dot" className="tab-dot" />}
            <Emoji e={icon} />{label}
          </button>
        ))}
      </nav>
    </div>
  );
}
