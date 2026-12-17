import { motion } from 'framer-motion';
import { useState } from 'react';
import { Emoji } from './Emoji';

const PIECES = ['⭐', '🎉', '🎊', '🎈', '✨'];

/** A short shower of party pictures. */
export function Confetti() {
  const [pieces] = useState(() => Array.from({ length: 22 }, (_, i) => ({
    e: PIECES[i % PIECES.length], x: Math.random() * 96, delay: Math.random() * 0.6, time: 1.6 + Math.random(), turn: (Math.random() - 0.5) * 360,
  })));
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <motion.span key={i} style={{ left: `${p.x}%` }} initial={{ y: -40, opacity: 1 }} animate={{ y: '105vh', rotate: p.turn, opacity: 0 }} transition={{ duration: p.time, delay: p.delay, ease: 'easeIn' }}>
          <Emoji e={p.e} />
        </motion.span>
      ))}
    </div>
  );
}
