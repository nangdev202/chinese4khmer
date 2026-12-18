import type { Stage } from '../../../shared/model';

export type Mood = 'happy' | 'sad' | 'eating' | 'playing' | 'sleeping' | 'loved';

/** Koko the baby dragon — original artwork for this app. The movements are in styles.css. */
export function Dragon({ petId = 'baby_dragon_01', stage, items, mood }: { petId?: string; stage: Stage; items: string[]; mood: Mood }) {
  const colors: Record<string, [string, string]> = { forest_fox_01: ['#e9874d', '#f6c28b'], moon_cat_01: ['#9b8bd4', '#ddd4ff'], happy_dog_01: ['#c98b5b', '#f2d0a7'], sky_bunny_01: ['#f2b7ce', '#fff0f6'], pocket_hamster_01: ['#e6ad7b', '#ffe0b2'], ocean_otter_01: ['#9b7355', '#e8c49e'], tiny_turtle_01: ['#70b978', '#d6ed9b'], sun_parrot_01: ['#f3c94f', '#ef6b5b'], snow_penguin_01: ['#7da6c9', '#f5f9ff'], tiny_panda_01: ['#64748b', '#f5f5f4'], garden_hedgehog_01: ['#aa8065', '#efd0a4'], star_unicorn_01: ['#c58cf0', '#f5d0fe'], grey_wolf_01: ['#8a94a3', '#e8ecf1'], spot_cow_01: ['#f4f4f4', '#ffffff'], pink_pig_01: ['#f6b5c0', '#fbd5db'], cheeky_monkey_01: ['#9a6b43', '#f0d3ae'], sleepy_koala_01: ['#aab1b9', '#eef1f4'], lion_cub_01: ['#e8b04a', '#f7dfa8'], tiger_cub_01: ['#f0932b', '#fff1dc'], tall_giraffe_01: ['#f0c75a', '#fbeab4'], striped_zebra_01: ['#f4f4f4', '#ffffff'], brown_bear_01: ['#8b5a3c', '#d9b38c'], forest_deer_01: ['#c48a52', '#fff1dc'], wild_horse_01: ['#7a4a2b', '#d9b38c'] };
  const [bodyColor, bellyColor] = colors[petId] ?? ['#6cc28a', '#f7e7a6'];
  const scale = { EGG: 1, BABY: 0.8, TEEN: 0.9, MASTER: 1 }[stage];
  const shut = mood === 'sleeping' || mood === 'loved';
  return (
    <svg className={`koko ${mood}`} viewBox="0 0 120 130" width="190" height="206" role="img" aria-label="Koko">
      <ellipse className="koko-shadow" cx="60" cy="126" rx="34" ry="4" fill="rgb(0 0 0 / .18)" />
      <g className="koko-all">
        {stage === 'EGG' ? (
          <>
            <path d="M60 18C36 18 22 56 22 80a38 38 0 0 0 76 0C98 56 84 18 60 18z" fill="#c9ecd3" />
            <circle cx="44" cy="62" r="8" fill="#8fd3a4" /><circle cx="76" cy="86" r="11" fill="#8fd3a4" />
            <path d="M28 74l12-8 10 10 11-10 11 10 10-10 11 9" stroke="#5aa874" strokeWidth="2.5" fill="none" />
          </>
        ) : (
          <g transform={`translate(60 125) scale(${scale}) translate(-60 -125)`}>
            <path className="koko-wing left" d={stage === 'BABY' ? 'M34 82Q14 70 16 94q9-6 19 2z' : 'M32 78Q2 52 6 92q14-8 26 6z'} fill="#f5b86a" />
            <path className="koko-wing right" d={stage === 'BABY' ? 'M86 82q20-12 18 12-9-6-19 2z' : 'M88 78q30-26 26 14-14-8-26 6z'} fill="#f5b86a" />
            <path className="koko-tail" d="M84 110q28 8 26-18-8 14-24 4z" fill="#6cc28a" />
            <g className="koko-body">
              <ellipse cx="60" cy="96" rx="30" ry="28" fill={bodyColor} />
              <ellipse cx="60" cy="102" rx="18" ry="19" fill={bellyColor} />
              <path d="M48 96h24M46 104h28M49 112h22" stroke="#ecd27a" strokeWidth="1.5" />
            </g>
            <g className="koko-head">
              <circle cx="60" cy="52" r="32" fill={bodyColor} />
              <path d="M38 28l-6-18 18 10zM82 28l6-18-18 10z" fill="#f5b86a" />
              {stage === 'MASTER' && <path d="M52 20l8-18 8 18z" fill="#f08a7e" />}
              {shut ? (
                <path d="M42 49q6 6 12 0M66 49q6 6 12 0" stroke="#24453a" strokeWidth="3" fill="none" strokeLinecap="round" />
              ) : (
                <g className="koko-eyes">
                  <circle cx="48" cy="48" r="5.5" fill="#24453a" /><circle cx="72" cy="48" r="5.5" fill="#24453a" />
                  <circle cx="50" cy="46" r="1.8" fill="#fff" /><circle cx="74" cy="46" r="1.8" fill="#fff" />
                </g>
              )}
              <circle cx="40" cy="62" r="5" fill="#f7a9a0" /><circle cx="80" cy="62" r="5" fill="#f7a9a0" />
              {mood === 'eating' ? <ellipse className="koko-mouth" cx="60" cy="68" rx="8" ry="7" fill="#24453a" />
                : mood === 'sleeping' ? <circle cx="60" cy="69" r="3.5" fill="#24453a" />
                : <path d={mood === 'sad' ? 'M50 72q10-8 20 0' : 'M48 66q12 12 24 0'} stroke="#24453a" strokeWidth="3" fill="none" strokeLinecap="round" />}
              {items.includes('glasses_cool') && <text x="60" y="59" fontSize="30" textAnchor="middle">🕶️</text>}
              {items.includes('hat_flower') && <text x="86" y="36" fontSize="24" textAnchor="middle">🌸</text>}
              {items.includes('hat_crown_gold') && <text x="60" y="26" fontSize="30" textAnchor="middle">👑</text>}
            </g>
            <ellipse cx="46" cy="122" rx="12" ry="7" fill={bodyColor} /><ellipse cx="74" cy="122" rx="12" ry="7" fill={bodyColor} />
          </g>
        )}
      </g>
    </svg>
  );
}
