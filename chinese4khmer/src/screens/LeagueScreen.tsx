import { Icon } from '../components/Icon';
import { T } from '../lib/english';
import { Mascot } from '../components/Mascot';
import { weekStats, type Progress } from '../lib/progress';
import { userName } from '../lib/telegram';

// Computer rivals with fixed weekly targets. They are not real people, and the screen says so.
const BOTS = [
  { name: 'មាន់ឧស្សាហ៍', icon: '🐓', xp: 320 },
  { name: 'ដំរីចងចាំ', icon: '🐘', xp: 220 },
  { name: 'ស្វាឆ្លាត', icon: '🐒', xp: 150 },
  { name: 'ទន្សាយលឿន', icon: '🐇', xp: 90 },
  { name: 'អណ្ដើកព្យាយាម', icon: '🐢', xp: 40 },
];

export function LeagueScreen({ progress }: { progress: Progress }) {
  const rows = [...BOTS, { name: userName, icon: '', xp: weekStats(progress).xp }].sort((a, b) => b.xp - a.xp);
  return (
    <main>
      <div className="center compact"><Mascot size={90} /><h2><T>តារាងប្រចាំសប្ដាហ៍</T></h2></div>
      <p className="hint"><T>ប្រកួតជាមួយគូប្រជែងកុំព្យូទ័រ (មិនមែនមនុស្សពិតទេ)។ ចាប់ផ្ដើមថ្មីរាល់ថ្ងៃច័ន្ទ។</T></p>
      <ol className="league">
        {rows.map((r, i) => (
          <li key={r.name} className={r.icon ? '' : 'me'} style={{ animationDelay: `${i * 60}ms` }}>
            <em>{i < 3 ? <span className={`medal m${i}`}><Icon name="medal" size={24} /></span> : i + 1}</em>
            <span className="avatar">{r.icon ? <Icon name="paw" size={22} /> : <Mascot size={34} />}</span>
            <b><T>{r.name}</T></b>
            <small>{r.xp} XP</small>
          </li>
        ))}
      </ol>
    </main>
  );
}
