/** A word's picture: an emoji, or a colour swatch. */
export function Pic({ pic, big }: { pic: string; big?: boolean }) {
  const size = big ? 'big' : '';
  return pic.startsWith('#') ? <i className={`swatch ${size}`} style={{ background: pic }} /> : <i className={`emoji ${size}`}>{pic}</i>;
}

/** Bobo the baby elephant — original artwork for this app. */
export function Bobo({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Bobo">
      <ellipse cx="24" cy="52" rx="22" ry="28" fill="#8fc3e8" />
      <ellipse cx="96" cy="52" rx="22" ry="28" fill="#8fc3e8" />
      <ellipse cx="24" cy="54" rx="12" ry="17" fill="#f7b9c8" />
      <ellipse cx="96" cy="54" rx="12" ry="17" fill="#f7b9c8" />
      <circle cx="60" cy="56" r="36" fill="#a9d4f0" />
      <path d="M52 68q-2 30 14 34 12 2 13-9-8 3-11-2-4-8-4-23z" fill="#a9d4f0" />
      <circle cx="46" cy="52" r="5.5" fill="#2f4858" />
      <circle cx="74" cy="52" r="5.5" fill="#2f4858" />
      <circle cx="48" cy="50" r="1.8" fill="#fff" />
      <circle cx="76" cy="50" r="1.8" fill="#fff" />
      <circle cx="38" cy="66" r="5" fill="#f7b9c8" />
      <circle cx="82" cy="66" r="5" fill="#f7b9c8" />
      <path d="M52 22q8-14 16 0" stroke="#8fc3e8" strokeWidth="5" fill="none" strokeLinecap="round" />
    </svg>
  );
}
