import { motion } from 'framer-motion';
import { lazy, Suspense, type ReactNode } from 'react';
import { Bobo } from '../../screens/art';
import { Confetti } from './Confetti';
import { Emoji } from './Emoji';
import { MainAction } from './MainAction';
import { Stats } from './Stats';

// a live 3D Bobo that can be turned around, loaded only when a lesson ends
const Pet3D = lazy(() => import('../../features/pet/Pet3D'));

interface Props { stars: number; onExit: () => void; children?: ReactNode; accuracy?: number; seconds?: number }

export function Done({ stars, onExit, children, accuracy, seconds }: Props) {
  return (
    <div className="center">
      <Confetti />
      <div className="rays" aria-hidden />
      <div className="cheer-stage"><Suspense fallback={<Bobo size={150} mood="cheer" />}><Pet3D petId="bobo_elephant" stage="MASTER" items={[]} mood="cheer" size={210} /></Suspense></div>
      <div className="star-row" aria-label={`${stars} / 3 ⭐`}>
        {[1, 2, 3].map((n) => (
          <motion.span key={n} className={n <= stars ? '' : 'off'} initial={{ scale: 0 }} animate={{ scale: n === 2 ? 1.25 : 1 }} transition={{ delay: n * 0.2, type: 'spring' }}>
            <Emoji e="⭐" />
          </motion.span>
        ))}
      </div>
      <h1>Great job!</h1>
      <p>ពូកែណាស់!</p>
      {children}
      {accuracy !== undefined && (
        <Stats items={[
          { label: 'ត្រឹមត្រូវ', icon: '🎯', value: accuracy, color: '#5cbf8a', format: (v) => `${v}%` },
          { label: 'ពេលវេលា', icon: '⏰', value: seconds!, color: '#a68ad8', format: (v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` },
        ]} />
      )}
      <MainAction label="👍 បន្ត" onClick={onExit} />
    </div>
  );
}
