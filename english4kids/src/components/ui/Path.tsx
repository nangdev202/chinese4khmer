import { Emoji } from './Emoji';

export interface Node { id: string; icon: string; title: string; stars: number; onClick: () => void }

/** How far each step of the path sits from the middle. */
const SWAY = [0, 48, 76, 48, 0, -48, -76, -48];

/** Lessons as round stepping stones along a winding path. They open in order; finished ones stay open. */
export function Path({ nodes, color }: { nodes: Node[]; color: string }) {
  const next = nodes.find((n) => !n.stars)?.id;
  return (
    <ol className="path" style={{ '--c': color } as React.CSSProperties}>
      {nodes.map((n, i) => {
        const locked = !n.stars && n.id !== next;
        return (
        <li key={n.id} style={{ '--x': `${SWAY[i % SWAY.length]}px` } as React.CSSProperties}>
          {n.id === next && <span className="start" aria-hidden>ចាប់ផ្ដើម</span>}
          <button className={`node ${n.stars ? 'done' : ''} ${n.id === next ? 'now' : ''}`} disabled={locked} onClick={n.onClick} aria-label={locked ? `${n.title} (ចាក់សោ)` : n.title}>
            <Emoji e={locked ? '🔒' : n.icon} />
          </button>
          <b>{n.title}</b>
          <span className="mini-stars" aria-label={`${n.stars} / 3`}>
            {[1, 2, 3].map((s) => <Emoji key={s} e="⭐" className={s <= n.stars ? '' : 'off'} />)}
          </span>
        </li>
        );
      })}
    </ol>
  );
}
