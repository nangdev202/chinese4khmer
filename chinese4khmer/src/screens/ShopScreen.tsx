import { Emoji, Icon } from '../components/Icon';
import { T } from '../lib/english';
import { FREEZE_COST, MAX_FREEZES, MAX_HEARTS, REFILL_COST, type Progress } from '../lib/progress';

export function ShopScreen({ progress, onRefill, onFreeze }: { progress: Progress; onRefill: () => void; onFreeze: () => void }) {
  const items = [
    { icon: '❤️', name: 'បំពេញបេះដូង', note: `${progress.hearts}/${MAX_HEARTS}`, cost: REFILL_COST, off: progress.hearts >= MAX_HEARTS, buy: onRefill },
    { icon: '🧊', name: 'ការពារថ្ងៃជាប់', note: `${progress.freezes}/${MAX_FREEZES}`, cost: FREEZE_COST, off: progress.freezes >= MAX_FREEZES, buy: onFreeze },
  ];
  return (
    <main>
      <h2><T>ហាង</T></h2>
      <p className="hint"><T>{`អ្នកមាន 💎 ${progress.gems}`}</T></p>
      {items.map((item) => (
        <section key={item.name} className="quest">
          <span className="quest-icon"><Emoji char={item.icon} size={30} /></span>
          <div><b><T>{item.name}</T></b><small>{item.note}</small></div>
          <button disabled={item.off || progress.gems < item.cost} onClick={item.buy}><Icon name="gem" size="1.1em" inline /> {item.cost}</button>
        </section>
      ))}
    </main>
  );
}
