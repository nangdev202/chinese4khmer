import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import clips from '../data/audio.json';
import { UNITS } from '../data/course';
import { DIALOGUES } from '../data/dialogues';
import { GRAMMAR } from '../data/grammar';
import { LESSONS, buildExercises, drillExercises } from './lesson';
import { samePinyin, toneVariants } from './pinyin';
import { checkIn, checkinState, chestState, claim, dailyQuests, milestones, openChest, weeklyQuests } from './quests';
import { HEART_MS, buyFreeze, finishSpeed, finishDialogue, currentStreak, recordAnswer, finishLesson, fresh, loseHeart, refill, regenerate } from './progress';

const DAY = 24 * 60 * 60 * 1000;
const noon = new Date(2026, 0, 10, 12).getTime();

describe('course', () => {
  it('has 40 chapters', () => expect(UNITS).toHaveLength(40));

  it('has a recording for every text it can speak', () => {
    const texts = [
      ...UNITS.flatMap((u) => u.words.map((w) => w.zh)),
      ...UNITS.flatMap((u) => u.sentences.flatMap((s) => [s.tiles.join(''), ...s.tiles])),
      ...DIALOGUES.flatMap((d) => d.lines.map((l) => l.zh)),
      ...GRAMMAR.flatMap((g) => g.examples.map((e) => e.zh)),
      ...GRAMMAR.flatMap((g) => g.quiz.map((q) => q.q.replace('___', q.options[0]))),
    ];
    const missing = texts.filter((t) => !existsSync(`public/audio/${(clips as Record<string, string>)[t]?.split('?')[0]}`));
    expect(missing, 'run scripts/make_audio.py').toEqual([]);
  });

  it('has well-formed grammar lessons', () => {
    expect(new Set(GRAMMAR.map((g) => g.id)).size).toBe(GRAMMAR.length);
    for (const g of GRAMMAR) {
      expect(g.examples.every((e) => e.zh && e.py && e.km), g.id).toBe(true);
      for (const q of g.quiz) {
        expect(q.q.split('___').length, q.q).toBe(2);
        expect(new Set(q.options).size, q.q).toBe(3);
      }
    }
  });

  it('has well-formed conversations', () => {
    expect(new Set(DIALOGUES.map((d) => d.id)).size).toBe(DIALOGUES.length);
    for (const d of DIALOGUES) {
      expect(d.lines.every((l) => l.zh && l.py && l.km), d.id).toBe(true);
      for (const q of d.questions) expect(new Set(q.options).size, d.id).toBe(3);
    }
  });


  it('has unique words and lesson ids', () => {
    const zh = UNITS.flatMap((u) => u.words.map((w) => w.zh));
    expect(new Set(zh).size).toBe(zh.length);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  });

  it('has no ambiguous answers inside a chapter', () => {
    for (const u of UNITS) {
      for (const key of ['km', 'py'] as const) {
        const values = u.words.map((w) => w[key]);
        expect(values.filter((v, i) => values.indexOf(v) !== i), u.id).toEqual([]);
      }
      expect(u.words.every((w) => w.zh && w.py && w.km), u.id).toBe(true);
    }
  });

  it('has more than 10 lessons in every chapter, none empty', () => {
    for (const u of UNITS) expect(LESSONS.filter((l) => l.unit.id === u.id).length, u.id).toBeGreaterThan(10);
    for (const l of LESSONS) expect(buildExercises(l, true).length, l.id).toBeGreaterThanOrEqual(4);
  });

  it('checks typed pinyin and builds tone choices', () => {
    expect(samePinyin('Ni hao', 'nǐ hǎo')).toBe(true);
    expect(samePinyin('nv er', 'nǚ’ér')).toBe(true);
    expect(samePinyin('nu er', 'nǚ’ér')).toBe(true);
    expect(samePinyin('ni ha', 'nǐ hǎo')).toBe(false);
    expect(toneVariants('mā')).toEqual(['má', 'mǎ', 'mà']);
    expect(toneVariants('ma')).toEqual([]);
  });

  it('gives every Chinese word its own meaning', () => {
    const km = UNITS.flatMap((u) => u.words.map((w) => w.km));
    expect(km.filter((x, i) => km.indexOf(x) !== i)).toEqual([]);
  });

  it('never asks the same answer twice in a practice or test round', () => {
    for (const unit of UNITS) {
      for (const size of [8, 12]) {
        const round = drillExercises([...unit.words, ...unit.words], unit.sentences, true, size);
        const answers = round.flatMap((e) => (e.kind === 'choice' ? [e.word.zh] : e.kind === 'match' ? e.pairs.map((w) => w.zh) : []));
        expect(new Set(answers).size, unit.id).toBe(answers.length);
        for (const e of round) if (e.kind === 'choice') expect(new Set(e.options.map((o) => o.km)).size).toBe(4);
      }
    }
  });

  it('builds solvable exercises for every lesson', () => {
    for (const lesson of LESSONS) {
      for (const ex of buildExercises(lesson, false)) {
        if (ex.kind === 'choice') {
          expect(ex.mode).not.toBe('listen');
          expect(ex.options).toContain(ex.word);
          expect(new Set(ex.options.map((o) => o.zh)).size).toBe(4);
          expect(new Set(ex.options.map((o) => o.km)).size).toBe(4);
        }
        if (ex.kind === 'tone') expect(new Set(ex.options).size).toBe(4);
        if (ex.kind === 'meaning') expect(new Set(ex.options.map((o) => o.km)).size).toBe(4);
        if (ex.kind === 'build') for (const t of ex.sentence.tiles) expect(ex.bank).toContain(t);
      }
    }
  });
});

describe('progress', () => {
  it('rewards a conversation only once', () => {
    const p = finishDialogue(fresh(noon), 'hello', noon);
    expect(p).toMatchObject({ xp: 10, gems: 55, read: ['hello'] });
    expect(finishDialogue(p, 'hello', noon)).toBe(p);
  });

  it('records a speed round', () => {
    const p = finishSpeed(fresh(noon), 30, noon);
    expect(p).toMatchObject({ xp: 20, speedBest: 30, streak: 1 });
    expect(finishSpeed(p, 0, noon)).toBe(p);
  });

  it('loses and regenerates hearts', () => {
    const p = loseHeart(loseHeart(fresh(noon), noon), noon);
    expect(p.hearts).toBe(3);
    expect(regenerate(p, noon + HEART_MS).hearts).toBe(4);
    expect(regenerate(p, noon + 10 * HEART_MS).hearts).toBe(5);
  });

  it('refills only with enough gems', () => {
    const p = loseHeart(fresh(noon), noon);
    expect(refill(p, noon)).toBe(p);
    expect(refill({ ...p, gems: 120 }, noon)).toMatchObject({ hearts: 5, gems: 20 });
  });

  it('counts the streak by day and resets after a gap', () => {
    let p = finishLesson(fresh(noon), ['a'], 0, noon).progress;
    p = finishLesson(p, ['b'], 1, noon).progress;
    expect(p).toMatchObject({ streak: 1, xp: 25, todayXp: 25 });
    p = finishLesson(p, ['c'], 0, noon + DAY).progress;
    expect(p).toMatchObject({ streak: 2, todayXp: 15 });
    expect(currentStreak(p, noon + 3 * DAY)).toBe(0);
    expect(finishLesson(p, ['d'], 0, noon + 3 * DAY).progress.streak).toBe(1);
  });

  it('practice gives a heart back and no gems', () => {
    const p = loseHeart(fresh(noon), noon);
    const r = finishLesson(p, [], 0, noon);
    expect(r.progress.hearts).toBe(5);
    expect(r.gems).toBe(0);
  });

  it('keeps the streak across a missed day with a freeze', () => {
    let p = finishLesson(fresh(noon), ['a'], 0, noon).progress;
    p = buyFreeze({ ...p, gems: 200 });
    expect(currentStreak(p, noon + 2 * DAY)).toBe(1);
    p = finishLesson(p, ['b'], 0, noon + 2 * DAY).progress;
    expect(p).toMatchObject({ streak: 2, freezes: 0 });
  });

  it('pays each mission once, then the chest', () => {
    // make every counter high enough for whichever missions today picks
    let p = finishLesson(fresh(noon), ['a'], 0, noon).progress;
    p = { ...p, todayXp: 30, daily: { ...p.daily, lessons: 2, perfect: 1, practice: 1, correct: 30, speed: 10 } };
    expect(chestState(p, noon)).toBe('locked');
    for (const q of dailyQuests(p, noon)) p = claim(p, q.id, noon);
    expect(claim(p, 'xp', noon)).toBe(p);
    const opened = openChest(p, noon);
    expect(opened.gems).toBe(p.gems + 25);
    expect(openChest(opened, noon)).toBe(opened);
    expect(dailyQuests(opened, noon + DAY).every((q) => !q.claimed)).toBe(true);
  });

  it('counts the week from Monday and pays milestones by tier', () => {
    let p = fresh(noon);
    for (let i = 0; i < 5; i++) p = finishLesson(p, [`l${i}`], 0, noon).progress;
    expect(weeklyQuests(p, noon).find((q) => q.id === 'w-lessons')!.value).toBe(5);
    expect(weeklyQuests(p, noon + 7 * DAY).find((q) => q.id === 'w-lessons')!.value).toBe(0);
    const paid = claim(p, 'm-lessons-5', noon);
    expect(paid.gems).toBe(p.gems + 20);
    expect(milestones(paid)[0].id).toBe('m-lessons-20');
  });

  it('gives rising check-in rewards and restarts after a gap', () => {
    const first = checkIn(fresh(noon), noon);
    expect(first.gems).toBe(55);
    expect(checkIn(first, noon)).toBe(first);
    expect(checkIn(first, noon + DAY).gems).toBe(65);
    expect(checkinState(first, noon + 3 * DAY)).toMatchObject({ day: 0, done: false });
  });

  it('tracks weak words until they are answered correctly', () => {
    const missed = recordAnswer(fresh(noon), '茶', false);
    expect(missed.weak).toEqual({ 茶: 1 });
    expect(recordAnswer(missed, '茶', true).weak).toEqual({});
  });
});
