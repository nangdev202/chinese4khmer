import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import clips from '../data/audio.json';
import images from '../data/images.json';
import photos from '../data/photos.json';
import khmer from '../data/khmer-audio.json';
import { CONSONANTS, EXAMPLES } from '../../shared/quizzes';
import { ABC, AGE_QUESTION, LEVELS, spoken, UNITS } from '../data/course';
import { badges, learnedWords } from './awards';
import { LESSONS, buildSteps, reviewLesson } from './game';
import { join, split } from './chunks';
import { countDay, finish, fresh, lessonsToday, levelFor, remember, streakNow, totalStars } from './progress';

describe('course', () => {
  it('has no two words that look the same', () => {
    for (const key of ['en', 'km'] as const) {
      const all = UNITS.flatMap((u) => u.words.map((w) => w[key]));
      expect(all.filter((x, i) => all.indexOf(x) !== i), key).toEqual([]);
    }
    expect(ABC).toHaveLength(26);
  });

  it('has complete units for every age group', () => {
    for (const { id } of LEVELS) expect(UNITS.filter((u) => u.level === id).length).toBeGreaterThanOrEqual(12);
    for (const u of UNITS) {
      expect(u.words, u.id).toHaveLength(8);
      expect(u.words.every((w) => w.en && w.pic && w.km), u.id).toBe(true);
      expect(new Set(u.words.map((w) => w.pic)).size, u.id).toBe(8);
      expect(u.sentences.every((s) => s.en && s.km), u.id).toBe(true);
      if (u.level === 1) continue;
      expect(u.sentences, u.id).toHaveLength(4);
      for (const f of u.fill) {
        expect(f.q.split('___'), f.q).toHaveLength(2);
        expect(new Set(f.options).size, f.q).toBe(3);
        expect(f.km, f.q).toBeTruthy();
      }
      expect(u.story!.lines.every((l) => l.en && l.km), u.id).toBe(true);
      for (const q of u.story!.questions) expect(new Set(q.options).size, q.q).toBe(3);
    }
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  });

  it('gives every topic more than 15 lessons', () => {
    for (const u of UNITS) expect(LESSONS.filter((l) => l.unit === u).length, u.id).toBeGreaterThan(15);
  });

  it('builds solvable lessons', () => {
    for (const lesson of LESSONS) {
      const steps = buildSteps(lesson);
      expect(steps.length, lesson.id).toBeGreaterThanOrEqual(lesson.kind === 'memory' ? 1 : 2);
      expect(lesson.kind === 'write' && lesson.unit.level < 3).toBe(false);
      for (const s of steps) {
        if (s.type === 'pick') expect(new Set(s.options.map((o) => o.pic)).size).toBe(3);
        if (s.type === 'choose') {
          const labels = s.options.map((o) => o.label);
          expect(new Set(labels).size, `${lesson.id} ${labels}`).toBe(labels.length);
          expect(labels, lesson.id).toContain(s.answer);
        }
        if (s.type === 'spell') expect([...s.letters].sort()).toEqual([...s.word.en].sort());
      }
    }
  });

  it('has a picture for every word and topic', () => {
    const pics = [...UNITS.flatMap((u) => [u.icon, ...u.words.map((w) => w.pic)]), ...ABC.map((a) => a.pic)];
    const missing = pics.filter((e) => !e.startsWith('#') && !/^\d+$/.test(e) && !existsSync(`public/img/${(images as Record<string, string>)[e]}`));
    expect(missing, 'run npm run images').toEqual([]);
  });

  it('has the file and the credit of every photograph', () => {
    for (const [word, p] of Object.entries(photos)) {
      expect(existsSync(`public/photo/${p.file}`), word).toBe(true);
      expect(p.by && p.license && p.source, word).toBeTruthy();
    }
  });

  it('has a recording of every Khmer letter and example word', () => {
    const keys = [...CONSONANTS.map((c) => `km:${c}`), ...EXAMPLES.map(([c]) => `kmw:${c}`)];
    const missing = keys.filter((k) => !existsSync(`public/audio/${(khmer as Record<string, string>)[k]?.split('?')[0]}`));
    expect(missing, 'run scripts/make_khmer_audio.py').toEqual([]);
  });

  it('has a recording for everything it says', () => {
    const texts = [AGE_QUESTION, ...UNITS.flatMap(spoken), ...ABC.map((a) => `abc:${a.km}`)];
    const missing = texts.filter((t) => !existsSync(`public/audio/${(clips as Record<string, string>)[t]?.split('?')[0]}`));
    expect(missing, 'run scripts/make_audio.py').toEqual([]);
  });
});

describe('stars', () => {
  it('keeps the best result of each lesson', () => {
    let p = finish(fresh(), 'a', 5);
    expect(totalStars(p)).toBe(1);
    p = finish(p, 'a', 0);
    p = finish(p, 'a', 4);
    expect(totalStars(p)).toBe(3);
  });
});

describe('memory game and awards', () => {
  it('deals two cards for each word, fewer for the youngest', () => {
    for (const lesson of LESSONS.filter((l) => l.kind === 'memory')) {
      const [step] = buildSteps(lesson);
      if (step.type !== 'memory') throw new Error(lesson.id);
      expect(step.words).toHaveLength(lesson.unit.level === 1 ? 4 : 6);
      for (const w of step.words) expect(step.cards.filter((c) => c.word === w).map((c) => c.face).sort()).toEqual(['en', 'pic']);
    }
  });

  it('counts learned words and earned badges', () => {
    const p = finish(fresh(), 'animals-1', 0);
    expect(learnedWords(p).map((w) => w.en)).toEqual(['dog', 'cat', 'bird', 'fish']);
    expect(badges(p, 3).filter((b) => b.have >= b.goal).map((b) => b.icon)).toEqual(['🔥']);
  });
});

describe('age', () => {
  it('chooses the level', () => {
    expect([4, 6, 7, 9, 10, 12].map(levelFor)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});

describe('daily goal and streak', () => {
  it('counts days in a row and starts over after a gap', () => {
    let p = countDay(countDay(fresh(), '2026-02-28'), '2026-02-28');
    expect([p.today, p.streak]).toEqual([2, 1]);
    p = countDay(p, '2026-03-01');
    expect([p.today, p.streak]).toEqual([1, 2]);
    expect(streakNow(p, '2026-03-02')).toBe(2);
    expect(lessonsToday(p, '2026-03-02')).toBe(0);
    expect(streakNow(p, '2026-03-03')).toBe(0);
    expect(countDay(p, '2026-03-03').streak).toBe(1);
  });
});

describe('word practice', () => {
  it('keeps missed words until they are answered right', () => {
    let p = remember(fresh(), ['dog', 'cat'], ['dog']);
    expect(p.missed).toEqual(['dog']);
    p = remember(p, ['dog'], []);
    expect(p.missed).toEqual([]);
  });

  it('puts missed words first and needs at least three', () => {
    expect(reviewLesson(1, [], {})).toBeNull();
    const lesson = reviewLesson(1, ['doctor'], { 'animals-1': 3 })!;
    expect(lesson.words[0].en).toBe('doctor');
    for (const s of buildSteps(lesson)) if (s.type === 'pick') expect(new Set(s.options.map((o) => o.pic)).size).toBe(3);
  });
});

describe('saving', () => {
  it('splits long progress to fit Telegram and puts it back together', async () => {
    const raw = 'x'.repeat(9000);
    const saved = split('k', raw);
    expect(Object.values(saved).every((v) => v.length <= 4096)).toBe(true);
    expect(await join('k', async (key) => saved[key] ?? '')).toBe(raw);
    expect(await join('k', async () => '{"stars":{}}')).toBe('{"stars":{}}');
  });
});
