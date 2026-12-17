import { useState } from 'react';
import { ROUNDS_PAID } from '../../../shared/game';
import { Emoji } from '../../components/ui/Emoji';
import { useBackButton } from '../../hooks/useBackButton';
import { chime } from '../../lib/sound';
import { Balloons } from './Balloons';
import { Trace } from './Trace';

const GAMES = [
  ['balloons', '🎈', 'បំបែកប៉េងប៉ោង', 'ស្ដាប់ពាក្យ រួចចុចប៉េងប៉ោង', '#e97b8a'],
  ['english', '✍️', 'សរសេរ ABC', 'គូសអក្សរអង់គ្លេស', '#6fa8dc'],
  ['khmer', '🖌️', 'សរសេរ កខគ', 'គូសព្យញ្ជនៈខ្មែរ', '#f29e6d'],
] as const;

export function Games() {
  const [open, setOpen] = useState<(typeof GAMES)[number][0] | null>(null);
  const exit = () => setOpen(null);
  useBackButton(!!open, exit);

  if (open) {
    // covers the tabs, like a lesson does
    return <div className="overlay">{open === 'balloons' ? <Balloons onExit={exit} /> : <Trace set={open} onExit={exit} />}</div>;
  }
  return (
    <main className="flex flex-col gap-3">
      <h2>ល្បែងកម្សាន្ត</h2>
      {GAMES.map(([id, icon, title, about, color]) => (
        <button key={id} className="game-card" style={{ '--c': color } as React.CSSProperties} onClick={() => { chime('tap'); setOpen(id); }}>
          <Emoji e={icon} />
          <span className="grow"><b>{title}</b><small>{about}</small></span>
          <span className="go">▶</span>
        </button>
      ))}
      <p className="hint">ប៉េងប៉ោង {ROUNDS_PAID} ជុំដំបូងក្នុងមួយថ្ងៃ បាន <Emoji e="🪙" /></p>
    </main>
  );
}
