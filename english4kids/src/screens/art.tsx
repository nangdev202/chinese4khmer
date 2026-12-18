import photos from '../data/photos.json';
import { useEffect, useState } from 'react';
import { Emoji } from '../components/ui/Emoji';
import { Icon } from '../components/ui/Zoom';
import { useZoom } from '../store/zoomStore';

const PHOTOS: Record<string, { file: string }> = photos;

/** A word's picture: a 3D emoji, or a colour swatch. */
export function Pic({ pic, big, word, lazy, zoom }: { pic: string; big?: boolean; word?: string; lazy?: boolean; zoom?: boolean | 'quiz' }) {
  const size = big ? 'big' : '';
  const photo = word ? PHOTOS[word] : undefined;
  if (photo) {
    const src = `./photo/${photo.file}`;
    const img = <img className={`photo emoji ${size}`} src={src} alt={word} draggable={false} loading={big || lazy === false ? 'eager' : 'lazy'} decoding="async" />;
    if (!big && !zoom) return img;
    // a span, not a button: the picture often sits inside a button that already does something
    return (
      <span className="zoomable">
        {img}
        <span className={`zoom-btn ${big ? '' : 'small'}`} role="button" tabIndex={0} aria-label="ពង្រីករូប" onClick={(e) => { e.stopPropagation(); useZoom.getState().open(src, zoom === 'quiz' ? '' : word!); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); useZoom.getState().open(src, zoom === 'quiz' ? '' : word!); } }}><Icon /></span>
      </span>
    );
  }
  return pic.startsWith('#') ? <i className={`swatch ${size}`} style={{ background: pic }} /> : <Emoji e={pic} className={`emoji ${size}`} />;
}

/** Bobo the baby elephant — original artwork for this app, in 3D once it is ready. */
type BoboMood = 'idle' | 'cheer' | 'sad';
const STORE = 'english4kids_bobo3d_v1_';
const seen = new Map<string, string>();
const read = (mood: BoboMood) => {
  if (seen.has(mood)) return seen.get(mood)!;
  try {
    const saved = localStorage.getItem(STORE + mood);
    if (saved) seen.set(mood, saved);
    return saved;
  } catch { return null; }
};

export function Bobo({ size = 96, mood = 'idle' }: { size?: number; mood?: BoboMood }) {
  const [src, setSrc] = useState<string | null>(() => read(mood));
  useEffect(() => {
    const kept = read(mood);
    if (kept) return setSrc(kept);
    setSrc(null);
    let alive = true;
    // wait until the screen is up, then draw Bobo once and keep the picture on the device
    const timer = setTimeout(() => {
      import('../features/pet/previews').then((m) => m.preview('bobo_elephant', mood === 'idle' ? 'happy' : mood)).then((url) => {
        if (!url) return;
        seen.set(mood, url);
        try { localStorage.setItem(STORE + mood, url); } catch { /* storage full or blocked */ }
        if (alive) setSrc(url);
      }, () => {});
    }, 600);
    return () => { alive = false; clearTimeout(timer); };
  }, [mood]);
  if (!src) return <BoboFlat size={size} mood={mood} />;
  return <img className={`bobo bobo3d ${mood}`} src={src} width={size} height={size} alt="Bobo" draggable={false} />;
}

/** The flat drawing of Bobo: shown while the 3D one is made, and when the phone cannot draw 3D. */
function BoboFlat({ size = 96, mood = 'idle' }: { size?: number; mood?: 'idle' | 'cheer' | 'sad' }) {
  return (
    <svg className={`bobo ${mood}`} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Bobo">
      <g className="ear left">
        <ellipse cx="24" cy="52" rx="22" ry="28" fill="#8fc3e8" />
        <ellipse cx="24" cy="54" rx="12" ry="17" fill="#f7b9c8" />
      </g>
      <g className="ear right">
        <ellipse cx="96" cy="52" rx="22" ry="28" fill="#8fc3e8" />
        <ellipse cx="96" cy="54" rx="12" ry="17" fill="#f7b9c8" />
      </g>
      <circle cx="60" cy="56" r="36" fill="#a9d4f0" />
      <path className="trunk" d="M52 68q-2 30 14 34 12 2 13-9-8 3-11-2-4-8-4-23z" fill="#a9d4f0" />
      {mood === 'cheer' ? (
        <path d="M40 54q6-9 12 0M68 54q6-9 12 0" stroke="#2f4858" strokeWidth="4" fill="none" strokeLinecap="round" />
      ) : (
        <g className="eyes">
          <circle cx="46" cy="52" r="5.5" fill="#2f4858" />
          <circle cx="74" cy="52" r="5.5" fill="#2f4858" />
          <circle cx="48" cy="50" r="1.8" fill="#fff" />
          <circle cx="76" cy="50" r="1.8" fill="#fff" />
        </g>
      )}
      {mood === 'sad' && <path d="M38 44l13-5M82 44l-13-5" stroke="#2f4858" strokeWidth="3" strokeLinecap="round" />}
      <circle cx="38" cy="66" r="5" fill="#f7b9c8" />
      <circle cx="82" cy="66" r="5" fill="#f7b9c8" />
      <path d="M52 22q8-14 16 0" stroke="#8fc3e8" strokeWidth="5" fill="none" strokeLinecap="round" />
    </svg>
  );
}
