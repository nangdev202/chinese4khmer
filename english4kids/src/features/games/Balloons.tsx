import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { Reward } from '../../../shared/game';
import { Done } from '../../components/ui/Done';
import { Emoji } from '../../components/ui/Emoji';
import { UNITS, type Word } from '../../data/course';
import { shuffle } from '../../lib/game';
import { levelFor } from '../../lib/progress';
import { chime, say } from '../../lib/sound';
import { haptic } from '../../lib/telegram';
import { Pic } from '../../screens/art';
import { useUserStore } from '../../store/userStore';

const ROUNDS = 8;
const COLORS = ['#ff8a80', '#6ec6ff', '#ffd54f', '#81d68b'];

/** Eight words, and four different-looking balloons for each. */
function deal(level: number) {
  const words = shuffle(UNITS.filter((u) => u.level === level).flatMap((u) => u.words));
  return words.slice(0, ROUNDS).map((word) => {
    const others: Word[] = [];
    for (const w of shuffle(words)) if (w.pic !== word.pic && !others.some((o) => o.pic === w.pic)) { others.push(w); if (others.length === 3) break; }
    return { word, options: shuffle([word, ...others]) };
  });
}

/** Hear a word, pop the balloon that shows it. No clock: take as long as you like. */
export function Balloons({ onExit }: { onExit: () => void }) {
  const [rounds] = useState(() => deal(levelFor(useUserStore.getState().learn.age!)));
  const [index, setIndex] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [popped, setPopped] = useState(false);
  const [right, setRight] = useState(0);
  const [reward, setReward] = useState<Reward | null>(null);
  const { word, options } = rounds[index];

  useEffect(() => { say(word.en); }, [word]);

  if (reward) {
    return (
      <Done stars={reward.stars} onExit={onExit}>
        <p className="text-xl font-bold">{right}/{ROUNDS} · +{reward.coins} <Emoji e="🪙" /></p>
        {!reward.coins && <p className="hint">ថ្ងៃនេះបានរង្វាន់គ្រប់ហើយ។ លេងដើម្បីសប្បាយ!</p>}
      </Done>
    );
  }

  const pop = (option: Word) => {
    if (popped) return;
    if (option !== word) {
      setWrong([...wrong, option.en]);
      chime('wrong');
      haptic('error');
      return;
    }
    setPopped(true);
    chime('pop');
    setTimeout(() => chime('right'), 120);
    haptic('success');
    const total = right + (wrong.length ? 0 : 1);
    setRight(total);
    setTimeout(() => {
      if (index + 1 < ROUNDS) {
        setIndex(index + 1);
        setWrong([]);
        setPopped(false);
      } else setReward(useUserStore.getState().finishRound(total));
    }, 900);
  };

  return (
    <div className="play">
      <header>
        <button className="round" onClick={onExit} aria-label="ចាកចេញ">✕</button>
        <div className="bar"><i style={{ width: `${(index / ROUNDS) * 100}%` }} /></div>
        <small>{index + 1}/{ROUNDS}</small>
      </header>
      <main className="sky">
        <div className="prompt">
          <span className="word">{word.en}</span>
          <button className="listen" onClick={() => say(word.en)} aria-label="ស្ដាប់">🔊</button>
        </div>
        <div className="balloons">
          {options.map((o, i) => {
            const burst = popped && o === word;
            return (
              <motion.button
                key={`${index}-${o.en}`} className="balloon" style={{ '--c': COLORS[i] } as React.CSSProperties} aria-label={o.en}
                disabled={popped || wrong.includes(o.en)}
                initial={{ y: 260, opacity: 0 }}
                animate={burst ? { scale: 1.7, opacity: 0 } : { y: [0, -14, 0], opacity: wrong.includes(o.en) ? 0.3 : 1 }}
                transition={burst ? { duration: 0.3 } : { y: { repeat: Infinity, duration: 2.2 + i * 0.35, ease: 'easeInOut' }, opacity: { duration: 0.3 } }}
                onClick={() => pop(o)}
              >
                <Pic pic={o.pic} word={o.en} lazy={false} zoom="quiz" />
              </motion.button>
            );
          })}
        </div>
        {popped && <motion.div className="pop-burst" initial={{ scale: 0 }} animate={{ scale: 1 }}><Emoji e="🎉" /></motion.div>}
      </main>
    </div>
  );
}
