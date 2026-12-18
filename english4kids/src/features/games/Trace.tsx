import { useEffect, useRef, useState } from 'react';
import { CONSONANTS } from '../../../shared/quizzes';
import { Confetti } from '../../components/ui/Confetti';
import { Emoji } from '../../components/ui/Emoji';
import { chime, say } from '../../lib/sound';
import { haptic } from '../../lib/telegram';
import { score } from './tracing';

const SIZE = 300;
const SETS = { english: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], khmer: CONSONANTS };

/** Draw over the pale letter with a finger. */
export function Trace({ set, onExit }: { set: keyof typeof SETS; onExit: () => void }) {
  const letters = SETS[set];
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const guide = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);
  const letter = letters[index];

  const draw = async () => {
    const font = `700 210px ${set === 'khmer' ? "'Kantumruy Pro'" : "'Fredoka'"}, sans-serif`;
    // the web font has to arrive before the letter is measured
    await document.fonts?.load(font, letter).catch(() => {});
    const ctx = guide.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    Object.assign(ctx, { font, textAlign: 'center', textBaseline: 'middle', fillStyle: '#9fb8cc' });
    ctx.fillText(letter, SIZE / 2, SIZE / 2 + 10);
  };
  const clear = () => {
    ink.current?.getContext('2d')?.clearRect(0, 0, SIZE, SIZE);
    setDone(false);
  };
  const go = (step: number) => {
    clear();
    setIndex((index + step + letters.length) % letters.length);
  };

  useEffect(() => { void draw(); say(set === 'english' ? `abc:${letter}` : `km:${letter}`); }, [letter]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * SIZE, ((e.clientY - box.top) / box.height) * SIZE];
  };
  const stroke = (to: [number, number]) => {
    const ctx = ink.current!.getContext('2d')!;
    Object.assign(ctx, { strokeStyle: '#ff8a3d', lineWidth: 24, lineCap: 'round', lineJoin: 'round' });
    ctx.beginPath();
    ctx.moveTo(...last.current!);
    ctx.lineTo(...to);
    ctx.stroke();
    last.current = to;
  };
  const lift = () => {
    if (!last.current) return;
    last.current = null;
    const alpha = (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data;
    if (!done && score(alpha(guide.current!), alpha(ink.current!), SIZE).good) {
      setDone(true);
      chime('win');
      setTimeout(() => chime('sparkle'), 600);
      haptic('success');
    }
  };

  return (
    <div className="play">
      <header>
        <button className="round" onClick={onExit} aria-label="ចាកចេញ">✕</button>
        <div className="bar"><i style={{ width: `${((index + 1) / letters.length) * 100}%` }} /></div>
        <small>{index + 1}/{letters.length}</small>
      </header>
      <main className="flex flex-col items-center gap-3">
        <h2>គូសតាមអក្សរ <button className="hear" onClick={() => say(set === 'english' ? `abc:${letter}` : `km:${letter}`)} aria-label="ស្ដាប់">🔊</button></h2>
        {done && <Confetti />}
        <div className={`pad ${done ? 'good' : ''}`}>
          <canvas ref={guide} width={SIZE} height={SIZE} />
          <canvas
            ref={ink} width={SIZE} height={SIZE} aria-label={`គូស ${letter}`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = point(e); stroke(point(e)); }}
            onPointerMove={(e) => { if (last.current) stroke(point(e)); }}
            onPointerUp={lift} onPointerCancel={lift}
          />
        </div>
        <p className="hint">{done ? <><Emoji e="🌟" /> ពូកែណាស់!</> : 'ប្រើម្រាមដៃគូសពីលើអក្សរ'}</p>
        <div className="flex w-full justify-center gap-3">
          <button className="round arrow-btn" onClick={() => go(-1)} aria-label="អក្សរមុន">←</button>
          <button className="pill" onClick={clear}>លុប</button>
          <button className="round arrow-btn" onClick={() => go(1)} aria-label="អក្សរបន្ទាប់">→</button>
        </div>
      </main>
    </div>
  );
}
