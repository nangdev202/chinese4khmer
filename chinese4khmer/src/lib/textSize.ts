/** Root font size in px; every text size in styles.css is in rem, so it all scales together. */
export const TEXT_SIZES = [
  { px: 14, name: 'តូច' },
  { px: 15, name: 'មធ្យម' },
  { px: 16, name: 'ធំ' },
] as const;

const KEY = 'rienchen_text';

export function loadTextSize(): number {
  try {
    const saved = Number(localStorage.getItem(KEY));
    if (TEXT_SIZES.some((s) => s.px === saved)) return saved;
  } catch { /* storage blocked */ }
  return TEXT_SIZES[1].px;
}

export function applyTextSize(px: number) {
  document.documentElement.style.fontSize = `${px}px`;
  try { localStorage.setItem(KEY, String(px)); } catch { /* storage blocked */ }
}
