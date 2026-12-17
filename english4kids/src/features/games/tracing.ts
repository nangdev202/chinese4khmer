/**
 * Compares two RGBA canvases of the same size: how much of the letter was covered,
 * and how much of the drawing stayed near it (so that scribbling everywhere does not count).
 */
export function score(guide: Uint8ClampedArray, ink: Uint8ClampedArray, size: number, near = 14) {
  const STEP = 4;
  const on = (data: Uint8ClampedArray, x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && data[(y * size + x) * 4 + 3] > 80;
  let letter = 0, covered = 0, drawn = 0, inside = 0;
  for (let y = 0; y < size; y += STEP) {
    for (let x = 0; x < size; x += STEP) {
      const isLetter = on(guide, x, y);
      const isInk = on(ink, x, y);
      if (isLetter) { letter++; if (isInk) covered++; }
      if (isInk) {
        drawn++;
        if (isLetter || [[near, 0], [-near, 0], [0, near], [0, -near]].some(([dx, dy]) => on(guide, x + dx, y + dy))) inside++;
      }
    }
  }
  const coverage = letter ? covered / letter : 0;
  const tidy = drawn ? inside / drawn : 0;
  return { coverage, tidy, good: coverage >= 0.75 && tidy >= 0.6 };
}
