import { Emoji, Icon } from '../components/Icon';
import { T } from '../lib/english';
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
        <span className="quest-icon"><Emoji char={q.icon} size={30} /></span>
        <div>
          <b><T>{q.name}</T></b>
          <div className="bar"><i style={{ width: `${(value / q.goal) * 100}%` }} /></div>
          <small>{value}/{q.goal} · <Icon name="gem" size="1.1em" inline /> {q.gems}</small>
        </div>
        {q.claimed ? <button disabled aria-label="បានទទួល"><Icon name="check" size={20} /></button>
          : complete ? <button onClick={() => reward(claim(progress, q.id))}><T>ទទួល</T></button>
          : <button className="go" onClick={() => onGo(q.action)}><T>ទៅ</T></button>}
      </section>
    );
  });

  return (
    <main>
      <h2><T>ចូលរៀនរាល់ថ្ងៃ</T></h2>
      <div className="checkin">
        {CHECKIN_GEMS.map((gems, i) => {
          const got = i < checkin.day || (i === checkin.day && checkin.done);
          return (
            <div key={i} className={`${got ? 'got' : ''} ${i === checkin.day ? 'today' : ''}`}>
              <small><T>{`ថ្ងៃ ${i + 1}`}</T></small>
              <span><Icon name={got ? 'check' : i === 6 ? 'gift' : 'gem'} size={22} /></span>
              <small>{gems}</small>
            </div>
          );
        })}
      </div>
      <button className="btn primary" disabled={checkin.done} onClick={() => reward(checkIn(progress))}>
        <T>{checkin.done ? 'បានទទួលថ្ងៃនេះហើយ' : `ទទួល 💎 ${CHECKIN_GEMS[checkin.day]}`}</T>
      </button>

      <h2><T>បេសកកម្មថ្ងៃនេះ</T></h2>
      <p className="hint"><T>{`⏳ នៅសល់ ${timeLeft(midnight)}`}</T></p>
      {list(dailyQuests(progress))}
      <button className="btn" disabled={chest !== 'ready'} onClick={() => reward(openChest(progress))}>
        <T>{chest === 'opened' ? '📭 បានបើកប្រអប់ហើយ' : chest === 'ready' ? `🎁 បើកប្រអប់ 💎 ${CHEST_GEMS}` : '🔒 ទទួលរង្វាន់ទាំង ៣ ដើម្បីបើកប្រអប់'}</T>
      </button>

      <h2><T>បេសកកម្មប្រចាំសប្ដាហ៍</T></h2>
      <p className="hint"><T>{`⏳ នៅសល់ ${timeLeft(monday)}`}</T></p>
      {list(weeklyQuests(progress))}

      <h2><T>គោលដៅរយៈពេលវែង</T></h2>
      {list(milestones(progress))}
    </main>
  );
}
