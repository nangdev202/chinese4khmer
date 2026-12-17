import { useState } from 'react';
import { Confetti } from '../../components/ui/Confetti';
import { Emoji } from '../../components/ui/Emoji';
import { chime } from '../../lib/sound';
import { haptic } from '../../lib/telegram';
import { useQuestStore } from '../../store/questStore';
import { useUserStore } from '../../store/userStore';

export function Quests() {
  const { daily, claim } = useQuestStore();
  const [party, setParty] = useState(0);
  const stats = useUserStore((s) => s.stats);

  return (
    <main className="flex flex-col gap-3">
      <div className="panel flex items-center justify-between">
        <span className="flex items-center gap-2"><Emoji e="🔥" /><b>{stats?.currentStreak ?? 0} ថ្ងៃ</b></span>
        <small>ខ្ពស់បំផុត {stats?.highestStreak ?? 0} · កម្រិត {stats?.level ?? 1} · {stats?.score ?? 0} XP</small>
      </div>
      {party > 0 && <Confetti key={party} />}
      <h2>បេសកកម្មថ្ងៃនេះ</h2>
      {daily?.quests.map((q) => (
        <div key={q.id} className={`panel quest flex items-center gap-3 ${q.progress >= q.target && !q.claimed ? 'ready' : ''}`}>
          <Emoji e={{ LESSON_COMPLETE: '📚', PET_FEED: '🍚', PERFECT_LESSON: '🏆' }[q.type]} className="quest-icon" />
          <div className="flex-1">
            <b>{q.title}</b>
            <div className="bar my-1"><i style={{ width: `${(q.progress / q.target) * 100}%` }} /></div>
            <small>{q.progress}/{q.target} · +{q.rewardCoins} <Emoji e="🪙" /> · +{q.rewardXp} XP</small>
          </div>
          <button
            className="pill" disabled={q.claimed || q.progress < q.target}
            onClick={() => { if (claim(q.id)) { setParty((n) => n + 1); chime('win'); haptic('success'); } else haptic('error'); }}
          >
            {q.claimed ? '✅' : 'យក'}
          </button>
        </div>
      ))}
    </main>
  );
}
