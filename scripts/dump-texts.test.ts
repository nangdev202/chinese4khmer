// Writes every text the app can speak, with its pinyin. Used by make_audio.py.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { UNITS } from '../src/data/course';
import { DIALOGUES } from '../src/data/dialogues';
import { GRAMMAR, QUIZ_PINYIN } from '../src/data/grammar';

it('dumps speakable texts', () => {
  const items = [
    ...UNITS.flatMap((u) => u.words.map((w) => ({ zh: w.zh, py: w.py }))),
    ...UNITS.flatMap((u) => u.sentences.map((s) => ({ zh: s.tiles.join(''), py: s.py, tiles: s.tiles }))),
    ...DIALOGUES.flatMap((d) => d.lines.map((l) => ({ zh: l.zh, py: l.py }))),
    ...GRAMMAR.flatMap((g) => g.examples.map((e) => ({ zh: e.zh, py: e.py }))),
    ...Object.entries(QUIZ_PINYIN).map(([zh, py]) => ({ zh, py })),
  ];
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(items));
});
