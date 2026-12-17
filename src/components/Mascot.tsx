/** Koko the red panda — original artwork for this app. */
export function Mascot({ size = 96, mood = 'happy' }: { size?: number; mood?: 'happy' | 'sad' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Koko">
      <path d="M14 52 10 14l34 16z" fill="#b4432a" />
      <path d="M106 52l4-38-34 16z" fill="#b4432a" />
      <path d="M18 40 17 23l15 8zM102 40l1-17-15 8z" fill="#fff3e0" />
      <ellipse cx="60" cy="66" rx="50" ry="44" fill="#d9603b" />
      <ellipse cx="33" cy="80" rx="18" ry="15" fill="#fff3e0" />
      <ellipse cx="87" cy="80" rx="18" ry="15" fill="#fff3e0" />
      <ellipse cx="60" cy="86" rx="21" ry="18" fill="#fff3e0" />
      <ellipse cx="41" cy="49" rx="9" ry="6" fill="#fff3e0" />
      <ellipse cx="79" cy="49" rx="9" ry="6" fill="#fff3e0" />
      <circle cx="42" cy="64" r="6" fill="#33201c" />
      <circle cx="78" cy="64" r="6" fill="#33201c" />
      <circle cx="44" cy="62" r="2" fill="#fff" />
      <circle cx="80" cy="62" r="2" fill="#fff" />
      <ellipse cx="60" cy="78" rx="7" ry="5" fill="#33201c" />
      <path d={mood === 'happy' ? 'M50 89q10 10 20 0' : 'M50 96q10-10 20 0'} stroke="#33201c" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}
