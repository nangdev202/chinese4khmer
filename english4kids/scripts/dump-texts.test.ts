// Writes every text the app speaks. Used by make_audio.py.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ABC, AGE_QUESTION, spoken, UNITS } from '../src/data/course';

it('dumps speakable texts', () => {
  const items: Record<string, string> = {};
  for (const text of UNITS.flatMap(spoken)) items[text] = text;
  for (const a of ABC) items[`abc:${a.km}`] = `${a.km}. ${a.km} is for ${a.en}.`;
  items[AGE_QUESTION] = AGE_QUESTION;
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(items));
});
