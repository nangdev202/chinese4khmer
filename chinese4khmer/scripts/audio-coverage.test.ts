import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import manifest from '../src/data/audio.json';
import { UNITS } from '../src/data/course';
import { DIALOGUES } from '../src/data/dialogues';
import { GRAMMAR } from '../src/data/grammar';
import { LESSONS } from '../src/lib/lesson';

const CLIPS = manifest as Record<string, string>;
// Every text a learner can tap to hear (lessons, tiles, dialogues, grammar) must have a recording.
it('every spoken text has a recording', () => {
  const src = new Map<string, string>();
  const add = (t: string, where: string) => { if (!src.has(t)) src.set(t, where); };
  UNITS.forEach((u) => { u.words.forEach((w) => add(w.zh, `${u.id} word`)); u.sentences.forEach((s) => { add(s.tiles.join(''), `${u.id} sentence`); s.tiles.forEach((t) => add(t, `${u.id} tile`)); }); });
  LESSONS.forEach((l) => { l.words.forEach((w) => add(w.zh, `${l.id} word`)); l.sentences.forEach((s) => { add(s.tiles.join(''), `${l.id} sentence`); s.tiles.forEach((t) => add(t, `${l.id} tile`)); }); });
  DIALOGUES.forEach((d) => d.lines.forEach((l) => add(l.zh, `dialogue ${d.id}`)));
  GRAMMAR.forEach((g) => { g.examples.forEach((e) => add(e.zh, `grammar ${g.id} example`)); g.quiz.forEach((q) => add(q.q.replace('___', q.options[0]), `grammar ${g.id} quiz`)); });
  const noClip: string[] = [], noFile: string[] = [];
  for (const [t, where] of src) {
    const f = CLIPS[t];
    if (!f) noClip.push(`${t}  (${where})`);
    else if (!existsSync(`public/audio/${f.split('?')[0]}`)) noFile.push(`${t} -> ${f}`);
  }
  expect(noClip, 'texts without a recording').toEqual([]);
  expect(noFile, 'recordings missing from public/audio').toEqual([]);
});
