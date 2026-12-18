import { AnimatePresence, motion } from 'framer-motion';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { FOODS, ITEMS, PETS, PLAY_ENERGY, SCENES } from '../../../shared/game';
import { Emoji, RichText } from '../../components/ui/Emoji';
import { chime } from '../../lib/sound';
import { haptic, impact } from '../../lib/telegram';
import type { PetAction } from '../../services/game';
import { usePetStore } from '../../store/petStore';
import { useUserStore } from '../../store/userStore';
import { Dragon, type Mood } from './Dragon';

// three.js is large, so it loads on its own the first time Koko's home opens
const Pet3D = lazy(() => import('./Pet3D'));

const STAGES = { EGG: 'ពង', BABY: 'កូនតូច', TEEN: 'វ័យជំទង់', MASTER: 'មេនាគ' };
const SAYS: Record<Mood, string> = {
  happy: 'សួស្ដី! ចុចលើខ្ញុំ 😊', sad: 'ខ្ញុំឃ្លាន… 🥺', eating: 'ញ៉ាំៗ ឆ្ងាញ់ណាស់!', playing: 'សប្បាយណាស់! 🎉', sleeping: 'Zzz… 😴', loved: 'ខ្ញុំស្រលាញ់អ្នក! 💕',
};

function Meter({ label, value, max = 100, color }: { label: string; value: number; max?: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24"><RichText text={label} /></span>
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemax={max}>
        <motion.div className="h-full" style={{ background: color }} initial={false} animate={{ width: `${(value / max) * 100}%` }} />
      </div>
      <small className="w-16 text-right">{value}/{max}</small>
    </div>
  );
}

export function PetScreen() {
  const { pet, act } = usePetStore();
  const coins = useUserStore((s) => s.stats?.coins ?? 0);
  /** what Koko is doing right now, for a moment */
  const [doing, setDoing] = useState<{ mood: Mood; prop: string; id: number } | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const home = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!pet) return null;

  const mood: Mood = doing?.mood ?? (pet.energy < PLAY_ENERGY ? 'sleeping' : pet.hunger < 30 || pet.happiness < 30 ? 'sad' : 'happy');
  const petSound = pet.petId.includes('cat') ? 'purr' : pet.petId.includes('parrot') ? 'chirp' : pet.petId.includes('fox') ? 'bark' : 'boing';
  const show = (next: Mood, prop: string) => {
    clearTimeout(timer.current);
    setDoing({ mood: next, prop, id: Date.now() });
    // the buttons are further down the page than Koko is
    home.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    timer.current = setTimeout(() => setDoing(null), 1800);
  };
  const run = (action: PetAction, then?: () => void, sound: Parameters<typeof chime>[0] = 'coin') => {
    impact();
    if (!act(action)) return haptic('error');
    chime(sound);
    haptic('success');
    then?.();
  };

  return (
    <main className="flex flex-col items-center gap-3">
      {naming === null ? (
        <h2 className="m-0">
          {pet.name} <button className="edit" onClick={() => setNaming(pet.name)} aria-label="ប្ដូរឈ្មោះ"><Emoji e="✏️" /></button> · {STAGES[pet.stage]} · Lv {pet.level}
        </h2>
      ) : (
        <form className="flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); if (naming.trim()) run({ action: 'rename', id: naming }); setNaming(null); }}>
          <input className="search" value={naming} maxLength={12} autoFocus onChange={(e) => setNaming(e.target.value)} aria-label="ឈ្មោះ" />
          <button className="pill">រក្សាទុក</button>
        </form>
      )}

      <div ref={home} className={`pet-stage ${pet.scene ?? 'meadow'}`}>
        <span className="scenery one" aria-hidden><Emoji e={{ beach: '☀️', night: '🌙', space: '🪐' }[pet.scene!] ?? '☁️'} /></span>
        <span className="scenery two" aria-hidden><Emoji e={{ beach: '🌴', night: '⭐', space: '🚀' }[pet.scene!] ?? '🦋'} /></span>
        <motion.div key={pet.scene} className="bubble-say" initial={{ scale: 0.6 }} animate={{ scale: 1 }}><RichText text={SAYS[mood]} /></motion.div>
        <button className="pet-touch" aria-label={`អង្អែល ${pet.name}`} onClick={() => { chime(petSound); impact(); show('loved', '💖'); }}>
          <Suspense fallback={<Dragon petId={pet.petId} stage={pet.stage} items={pet.equippedItems} mood={mood} />}><Pet3D petId={pet.petId} stage={pet.stage} items={pet.equippedItems} mood={mood} /></Suspense>
        </button>
        <AnimatePresence>
          {doing?.mood === 'eating' && (
            <motion.span key={doing.id} className="prop" initial={{ x: -130, y: 30, scale: 1.2 }} animate={{ x: 0, y: -10, scale: 0.2 }} exit={{ opacity: 0 }} transition={{ duration: 1.1 }}><Emoji e={doing.prop} /></motion.span>
          )}
          {doing?.mood === 'playing' && (
            <motion.span key={doing.id} className="prop" initial={{ x: -110, y: 60 }} animate={{ x: [-110, -40, 40, 110], y: [60, -60, 50, -30], rotate: 540 }} exit={{ opacity: 0 }} transition={{ duration: 1.6 }}><Emoji e={doing.prop} /></motion.span>
          )}
          {doing?.mood === 'loved' && [-60, 0, 60].map((x, i) => (
            <motion.span key={`${doing.id}-${i}`} className="prop" initial={{ x: x / 2, y: 0, opacity: 0, scale: 0.4 }} animate={{ x, y: -110, opacity: [0, 1, 0], scale: 0.9 }} transition={{ duration: 1.4, delay: i * 0.18 }}><Emoji e={doing.prop} /></motion.span>
          ))}
        </AnimatePresence>
        {mood === 'sleeping' && <span className="zzz" aria-hidden><Emoji e="💤" /></span>}
      </div>

      <div className="panel flex w-full flex-col gap-1">
        <Meter label="🍽️ ឆ្អែត" value={pet.hunger} color="#f5a54a" />
        <Meter label="😊 សប្បាយ" value={pet.happiness} color="#f08bb4" />
        <Meter label="⚡ កម្លាំង" value={pet.energy} color="#6fa8dc" />
        <Meter label="✨ XP" value={pet.xp} max={pet.xpToNextLevel} color="#5cbf8a" />
      </div>

      <section className="pet-collection w-full">
        <div className="flex items-center justify-between"><h3 className="m-0">🐾 មិត្តភក្តិរបស់ខ្ញុំ</h3><small>{PETS.length} សត្វ</small></div>
        <div className="grid three w-full">{PETS.map((p) => { const owned = p.cost === 0 || pet.ownedItems.includes(`pet:${p.id}`); const active = pet.petId === p.id; return <button key={p.id} className={`pet-card ${active ? 'chosen' : ''}`} disabled={!owned && coins < p.cost} onClick={() => run({ action: 'pet', id: p.id }, () => show('loved', '✨'), 'sparkle')}><span className="pet-card-art" style={{ background: `linear-gradient(145deg, ${p.color}, #fff)` }}><Emoji e={p.icon} /></span><b>{p.name}</b><small>{active ? '✅ កំពុងនៅជាមួយ' : owned ? 'ជ្រើសរើស' : <>{p.cost} 🪙</>}</small></button>; })}</div>
      </section>

      <h3 className="self-start"><Emoji e="🍽️" /> ចំណី</h3>
      <div className="grid three w-full">
        {FOODS.map((f) => (
          <button key={f.id} className="letter" disabled={coins < f.cost || pet.hunger >= 100} onClick={() => run({ action: 'feed', id: f.id }, () => show('eating', f.icon), 'munch')}>
            <Emoji e={f.icon} className="emoji" /><small>{f.name}</small><small>{f.cost} <Emoji e="🪙" /></small>
          </button>
        ))}
      </div>
      <button className="btn" disabled={pet.energy < PLAY_ENERGY} onClick={() => run({ action: 'play' }, () => show('playing', '🎾'), 'play')}>🎾 លេងជាមួយ {pet.name}</button>

      <h3 className="self-start"><Emoji e="👑" /> គ្រឿងតុបតែង</h3>
      <div className="grid three w-full">
        {ITEMS.map((i) => {
          const owned = pet.ownedItems.includes(i.id);
          const worn = pet.equippedItems.includes(i.id);
          return (
            <button key={i.id} className={`letter ${worn ? 'chosen' : ''}`} aria-pressed={worn} disabled={!owned && coins < i.cost} onClick={() => run({ action: 'item', id: i.id }, () => show('loved', '✨'))}>
              <Emoji e={i.icon} className="emoji" /><small>{i.name}</small>
              <small>{worn ? '✅ កំពុងពាក់' : owned ? 'ពាក់' : <>{i.cost} <Emoji e="🪙" /></>}</small>
            </button>
          );
        })}
      </div>

      <h3 className="self-start"><Emoji e="🏖️" /> ផ្ទៃខាងក្រោយ</h3>
      <div className="grid w-full">
        {SCENES.map((s) => {
          const owned = !s.cost || pet.ownedItems.includes(s.id);
          const here = (pet.scene ?? 'meadow') === s.id;
          return (
            <button key={s.id} className={`letter ${here ? 'chosen' : ''}`} aria-pressed={here} disabled={!owned && coins < s.cost} onClick={() => run({ action: 'scene', id: s.id }, () => show('loved', '✨'))}>
              <Emoji e={s.icon} className="emoji" /><small>{s.name}</small>
              <small>{here ? '✅' : owned ? 'ប្រើ' : <>{s.cost} <Emoji e="🪙" /></>}</small>
            </button>
          );
        })}
      </div>
      <p className="hint">រៀនមេរៀន ដើម្បីរក <Emoji e="🪙" /> បន្ថែម។</p>
    </main>
  );
}
