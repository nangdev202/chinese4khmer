import { describe, expect, it } from 'vitest';
import { UNITS } from '../data/course';
import { DIALOGUES } from '../data/dialogues';
import { tr } from '../data/english-ui';
import { GRAMMAR } from '../data/grammar';
import { LESSONS } from './lesson';
import { EN_PARTS } from '../data/english';

describe('English meanings', () => {
  it('cover every word and sentence', () => {
    for (const u of UNITS) {
      expect(EN_PARTS[u.id]?.words.length, u.id).toBe(u.words.length);
      expect(EN_PARTS[u.id]?.sentences.length, u.id).toBe(u.sentences.length);
    }
  });

  it('cover chapter titles, lessons, grammar and conversations', () => {
    const texts = [
      ...UNITS.map((u) => u.title),
      ...LESSONS.map((l) => l.title),
      ...GRAMMAR.flatMap((g) => [g.title, g.explain, ...g.examples.map((e) => e.km), ...g.quiz.map((q) => q.km)]),
      ...DIALOGUES.flatMap((d) => [d.title, ...d.lines.map((l) => l.km), ...d.questions.flatMap((q) => [q.q, ...q.options])]),
    ];
    expect(texts.filter((t) => !tr(t))).toEqual([]);
  });

  it('fills numbers into interface text', () => {
    expect(tr('រកបាន 30 XP')).toBe('Earn 30 XP');
    expect(tr('ជំពូក 2 · 0/12')).toBe('Chapter 2 · 0/12');
  });
});
