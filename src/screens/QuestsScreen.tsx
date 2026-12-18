import type { Progress } from '../lib/progress';
import {
  CHECKIN_GEMS, CHEST_GEMS, checkIn, checkinState, chestState, claim, dailyQuests, milestones, openChest, weeklyQuests,
  type Action, type Quest,
} from '../lib/quests';
import { play } from '../lib/sound';

interface Props { progress: Progress; onChange: (p: Progress) => void; onGo: (action: Action) => void }

function timeLeft(until: Date) {
  const minutes = Math.max(0, Math.floor((until.getTime() - Date.now()) / 60_000));
  const days = Math.floor(minutes / 1440);
  return days ? `${days} ថ្ងៃ ${Math.floor((minutes % 1440) / 60)} ម៉ោង` : `${Math.floor(minutes / 60)} ម៉ោង ${minutes % 60} នាទី`;
}

export function QuestsScreen({ progress, onChange, onGo }: Props) {
  const reward = (next: Progress) => {
    if (next === progress) return;
    play('heart');
    onChange(next);
  };
  const checkin = checkinState(progress);
  const chest = chestState(progress);

  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  const monday = new Date(midnight);
  monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7));

  const list = (quests: Quest[]) => quests.map((q) => {
    const value = Math.min(q.goal, q.value);
    const complete = value >= q.goal;
    return (
      <section key={q.id} className="quest">
        <span className="quest-icon">{q.icon}</span>
        <div>
          <b>{q.name}</b>
          <div className="bar"><i style={{ width: `${(value / q.goal) * 100}%` }} /></div>
          <small>{value}/{q.goal} · 💎 {q.gems}</small>
        </div>
        {q.claimed ? <button disabled aria-label="បានទទួល">✓</button>
          : complete ? <button onClick={() => reward(claim(progress, q.id))}>ទទួល</button>
          : <button className="go" onClick={() => onGo(q.action)}>ទៅ</button>}
      </section>
    );
  });

  return (
    <main>
      <h2>ចូលរៀនរាល់ថ្ងៃ</h2>
      <div className="checkin">
        {CHECKIN_GEMS.map((gems, i) => {
          const got = i < checkin.day || (i === checkin.day && checkin.done);
          return (
            <div key={i} className={`${got ? 'got' : ''} ${i === checkin.day ? 'today' : ''}`}>
              <small>ថ្ងៃ {i + 1}</small>
              <span>{got ? '✓' : i === 6 ? '🎁' : '💎'}</span>
              <small>{gems}</small>
            </div>
          );
        })}
      </div>
      <button className="btn primary" disabled={checkin.done} onClick={() => reward(checkIn(progress))}>
        {checkin.done ? 'បានទទួលថ្ងៃនេះហើយ' : `ទទួល 💎 ${CHECKIN_GEMS[checkin.day]}`}
      </button>

      <h2>បេសកកម្មថ្ងៃនេះ</h2>
      <p className="hint">⏳ នៅសល់ {timeLeft(midnight)}</p>
      {list(dailyQuests(progress))}
      <button className="btn" disabled={chest !== 'ready'} onClick={() => reward(openChest(progress))}>
        {chest === 'opened' ? '📭 បានបើកប្រអប់ហើយ' : chest === 'ready' ? `🎁 បើកប្រអប់ 💎 ${CHEST_GEMS}` : '🔒 ទទួលរង្វាន់ទាំង ៣ ដើម្បីបើកប្រអប់'}
      </button>

      <h2>បេសកកម្មប្រចាំសប្ដាហ៍</h2>
      <p className="hint">⏳ នៅសល់ {timeLeft(monday)}</p>
      {list(weeklyQuests(progress))}

      <h2>គោលដៅរយៈពេលវែង</h2>
      {list(milestones(progress))}
    </main>
  );
}
