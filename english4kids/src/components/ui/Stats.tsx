import { animate } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Emoji } from './Emoji';

function CountUp({ to, format = String }: { to: number; format?: (v: number) => string }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const run = animate(0, to, { duration: 1, delay: 0.6, onUpdate: (v) => setValue(Math.round(v)) });
    return () => run.stop();
  }, [to]);
  return <>{format(value)}</>;
}

/** What a lesson or game earned, as cards that count up. */
export function Stats({ items }: { items: { label: string; icon: string; value: number; color: string; format?: (v: number) => string }[] }) {
  return (
    <div className="stats">
      {items.map((s) => (
        <div key={s.label} className="stat" style={{ '--c': s.color } as React.CSSProperties}>
          <small>{s.label}</small>
          <span><Emoji e={s.icon} /> <CountUp to={s.value} format={s.format} /></span>
        </div>
      ))}
    </div>
  );
}
