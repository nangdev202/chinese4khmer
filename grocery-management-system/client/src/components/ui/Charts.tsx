import { useState } from "react";

type Point = { label: string; value: number; secondary?: number };

/** Lightweight responsive bar chart (SVG). Optional secondary series renders as a thinner overlay bar. */
export function BarChart({
  data,
  format,
  height = 200,
  secondaryLabel,
  primaryLabel = "Value",
}: {
  data: Point[];
  format: (value: number) => string;
  height?: number;
  primaryLabel?: string;
  secondaryLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.secondary ?? 0)));
  const ticks = [1, 0.5, 0].map((t) => max * t);
  const barWidth = 100 / Math.max(1, data.length);
  const labelEvery = Math.ceil(data.length / 10);

  if (data.length === 0) return <div className="chart-empty">No data for this period.</div>;

  return (
    <div className="bar-chart" style={{ height }}>
      <div className="chart-y-labels">
        {ticks.map((t, i) => (
          <span key={i}>{format(t)}</span>
        ))}
      </div>
      <div className="bar-chart-area" onMouseLeave={() => setHover(null)}>
        <div className="chart-grid-lines">
          <i />
          <i />
          <i />
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`${primaryLabel} chart`}>
          {data.map((d, i) => {
            const h = (d.value / max) * 100;
            const h2 = d.secondary !== undefined ? (d.secondary / max) * 100 : 0;
            return (
              <g key={d.label} onMouseEnter={() => setHover(i)}>
                <rect x={i * barWidth} y={0} width={barWidth} height={100} fill="transparent" />
                <rect className={`bar${hover === i ? " bar-hover" : ""}`} x={i * barWidth + barWidth * 0.15} y={100 - h} width={barWidth * 0.7} height={h} rx={0.6} />
                {d.secondary !== undefined && <rect className="bar-secondary" x={i * barWidth + barWidth * 0.35} y={100 - h2} width={barWidth * 0.3} height={h2} rx={0.4} />}
              </g>
            );
          })}
        </svg>
        <div className="chart-x-labels">
          {data.map((d, i) => (
            <span key={d.label} style={{ visibility: i % labelEvery === 0 ? "visible" : "hidden" }}>
              {d.label}
            </span>
          ))}
        </div>
        {hover !== null && data[hover] && (
          <div className="chart-tooltip" style={{ left: `${Math.min(85, Math.max(5, (hover + 0.5) * barWidth))}%` }}>
            <strong>{data[hover]!.label}</strong>
            <span>
              {primaryLabel}: {format(data[hover]!.value)}
            </span>
            {secondaryLabel && data[hover]!.secondary !== undefined && (
              <span>
                {secondaryLabel}: {format(data[hover]!.secondary!)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Horizontal bars for ranked lists (top products, categories). */
export function RankBars({ items, format }: { items: { label: string; value: number; sub?: string }[]; format: (value: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <div className="chart-empty">No data for this period.</div>;
  return (
    <ul className="rank-bars">
      {items.map((item) => (
        <li key={item.label}>
          <div className="rank-label">
            <span>{item.label}</span>
            <strong>{format(item.value)}</strong>
          </div>
          <div className="rank-track">
            <span style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
          {item.sub && <small>{item.sub}</small>}
        </li>
      ))}
    </ul>
  );
}
