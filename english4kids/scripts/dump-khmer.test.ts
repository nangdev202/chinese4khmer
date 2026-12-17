// Writes every Khmer text the app speaks. Used by make_khmer_audio.py.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { CONSONANTS, EXAMPLES } from '../shared/quizzes';

it('dumps speakable Khmer', () => {
  const items: Record<string, string> = {};
  for (const letter of CONSONANTS) items[`km:${letter}`] = letter;
  for (const [letter, word] of EXAMPLES) items[`kmw:${letter}`] = `${letter} ${word}`;
  if (process.env.KM_OUT) writeFileSync(process.env.KM_OUT, JSON.stringify(items));
});
