import { useEffect, useRef, useState } from 'react';
import { chime } from '../../lib/sound';
import { Emoji } from './Emoji';

const SKY = [['☁️', 8, 12, 26], ['⭐', 82, 22, 19], ['🎈', 14, 58, 23], ['🦋', 76, 70, 17], ['☁️', 58, 40, 31], ['✨', 36, 84, 21]] as const;

/** Pale pictures drifting behind every page. */
export function Sky() {
  return (
    <div className="sky-bg" aria-hidden>
      {SKY.map(([e, x, y, seconds], i) => <span key={i} style={{ left: `${x}%`, top: `${y}%`, animationDuration: `${seconds}s` }}><Emoji e={e} /></span>)}
    </div>
  );
}

/** A little burst of sparkles wherever a button is pressed. */
export function TapSparkles() {
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);
  const next = useRef(0);
  useEffect(() => {
    const press = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.('button:not(:disabled)')) return;
      const id = next.current++;
      setBursts((all) => [...all.slice(-4), { id, x: e.clientX, y: e.clientY }]);
      setTimeout(() => setBursts((all) => all.filter((b) => b.id !== id)), 600);
    };
    addEventListener('pointerdown', press);
    return () => removeEventListener('pointerdown', press);
  }, []);
  return <>{bursts.map((b) => <span key={b.id} className="burst" style={{ left: b.x, top: b.y }} aria-hidden>{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</span>)}</>;
}

/** The coin count, which runs up or down to its new value and shows the difference. */
export function Coins({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [change, setChange] = useState<{ by: number; id: number } | null>(null);
  const before = useRef(value);
  useEffect(() => {
    const from = before.current;
    if (from === value) return;
    before.current = value;
    if (value > from && from > 0) chime('coin');
    setChange({ by: value - from, id: Date.now() });
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 700);
      setShown(Math.round(from + (value - from) * t));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <span key={change?.id} className={`score ${change ? 'changed' : ''}`}>
      <Emoji e="🪙" /> {shown}
      {change && <b className={`delta ${change.by < 0 ? 'spent' : ''}`} aria-hidden>{change.by > 0 ? '+' : ''}{change.by}</b>}
    </span>
  );
}
