import { motion } from 'framer-motion';
import { useState } from 'react';
import { dayKey } from '../../../shared/game';
import { Confetti } from '../../components/ui/Confetti';
import { Emoji } from '../../components/ui/Emoji';
import { chime } from '../../lib/sound';
import { haptic } from '../../lib/telegram';
import { useUserStore } from '../../store/userStore';

/** A few coins for coming back, once a day. */
export function DailyGift() {
  const { giftDay, stats, openGift } = useUserStore();
  const [got, setGot] = useState(0);
  if (got) return <div className="gift opened" role="status"><Confetti /><Emoji e="🎉" /> +{got} <Emoji e="🪙" /></div>;
  if (giftDay === dayKey()) return null;
  return (
    <button
      className="gift"
      onClick={() => {
        const before = stats?.coins ?? 0;
        openGift();
        setGot(useUserStore.getState().stats!.coins - before);
        chime('win');
        haptic('success');
      }}
    >
      <motion.span animate={{ rotate: [0, -12, 12, -8, 8, 0] }} transition={{ repeat: Infinity, repeatDelay: 1.4, duration: 0.7 }}><Emoji e="🎁" /></motion.span>
      <b>បើកកាដូប្រចាំថ្ងៃ</b>
    </button>
  );
}
