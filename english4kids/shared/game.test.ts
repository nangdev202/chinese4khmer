import { describe, expect, it } from 'vitest';
import { applyLesson, chooseScene, claim, feed, finishRound, newGame, openGift, refresh, renamePet, REPLAYS_PAID, ROUNDS_PAID, toggleItem } from './game';
import { grade } from './grade';
import { CONSONANTS, PER_LEVEL, QUIZZES } from './quizzes';

const NOW = new Date('2026-12-17T05:00:00Z');
const profile = { telegramId: '1', name: 'A', username: '', language: 'km', createdAt: '' } as const;
const fresh = () => newGame(profile, NOW);
const lesson = { lessonId: 'math-1-1', subject: 'math', stars: 3, xpReward: 60, coinReward: 15 } as const;

describe('quiz lessons', () => {
  it('have three different options, and every subject has every age', () => {
    expect(CONSONANTS).toHaveLength(33);
    for (const l of QUIZZES) for (const q of l.questions) expect(new Set(q.options).size, `${l.id} ${q.id}`).toBe(3);
    for (const s of ['math', 'khmer', 'logic']) for (const level of [1, 2, 3]) expect(QUIZZES.filter((l) => l.subject === s && l.level === level)).toHaveLength(PER_LEVEL);
    for (const l of QUIZZES) expect(l.questions, l.id).toHaveLength(5);
    expect(new Set(QUIZZES.map((l) => l.id)).size).toBe(QUIZZES.length);
  });

  it('are graded from the answers', () => {
    const right = QUIZZES[0].questions.map((q) => q.correctIndex);
    expect(grade({ lessonId: 'math-1-1', answers: right }).stars).toBe(3);
    expect(grade({ lessonId: 'math-1-1', answers: right.map((i) => (i + 1) % 3), mistakes: 0 }).stars).toBe(1);
    expect(() => grade({ lessonId: 'math-1-1', mistakes: 0 })).toThrow();
    expect(() => grade({ lessonId: 'made-up', mistakes: 0 })).toThrow();
    expect(grade({ lessonId: 'animals-1', mistakes: 0 }).subject).toBe('english');
  });
});

describe('rewards', () => {
  it('pays in full once, then a little, then nothing', () => {
    const first = applyLesson(fresh(), lesson, undefined, 0, NOW);
    expect(first.reward).toEqual({ xp: 60, coins: 15, stars: 3 });
    expect(applyLesson(first.state, lesson, first.completed, 0, NOW).reward.coins).toBe(3);
    expect(applyLesson(first.state, lesson, first.completed, REPLAYS_PAID, NOW).reward.coins).toBe(0);
  });

  it('claims a quest only once and only when finished', () => {
    let state = fresh();
    expect(() => claim(state, 'q_complete_2_lessons')).toThrow('not finished');
    state = applyLesson(applyLesson(state, lesson, undefined, 0, NOW).state, lesson, undefined, 0, NOW).state;
    const claimed = claim(state, 'q_complete_2_lessons');
    expect(claimed.progress.coins).toBe(state.progress.coins + 50);
    expect(() => claim(claimed, 'q_complete_2_lessons')).toThrow('already');
  });

  it('spends coins on food and keeps bought items', () => {
    const fed = feed(fresh(), 'banana', NOW);
    expect([fed.progress.coins, fed.pet.hunger]).toEqual([90, 95]);
    expect(() => toggleItem(fed, 'hat_crown_gold')).toThrow('coins');
    const rich = { ...fed, progress: { ...fed.progress, coins: 60 } };
    const off = toggleItem(toggleItem(rich, 'hat_flower'), 'hat_flower');
    expect([off.progress.coins, off.pet.ownedItems, off.pet.equippedItems]).toEqual([0, ['hat_flower'], []]);
  });
});

describe('gift, games and home', () => {
  it('opens one gift a day', () => {
    const opened = openGift(fresh(), NOW);
    expect(opened.progress.coins).toBe(120);
    expect(() => openGift(opened, NOW)).toThrow('already');
    expect(openGift(opened, new Date('2026-12-18T05:00:00Z')).progress.coins).toBe(140);
  });

  it('pays only the first rounds of a day', () => {
    let state = fresh();
    for (let i = 0; i < ROUNDS_PAID; i++) state = finishRound(state, 8, NOW).state;
    expect(state.progress.coins).toBe(100 + ROUNDS_PAID * 16);
    expect(finishRound(state, 8, NOW).reward.coins).toBe(0);
    expect(finishRound(state, 99, new Date('2026-12-18T05:00:00Z')).reward.coins).toBe(16);
  });

  it('buys a background once and renames the pet', () => {
    const moved = chooseScene(fresh(), 'beach');
    expect([moved.progress.coins, moved.pet.scene]).toEqual([20, 'beach']);
    expect(chooseScene(chooseScene(moved, 'meadow'), 'beach').progress.coins).toBe(20);
    expect(() => chooseScene(moved, 'space')).toThrow('coins');
    expect(renamePet(moved, '  Momo  ').pet.name).toBe('Momo');
    expect(() => renamePet(moved, '   ')).toThrow();
  });
});

describe('time passing', () => {
  it('makes the pet hungry, renews quests and ends the streak', () => {
    const played = applyLesson(fresh(), lesson, undefined, 0, NOW).state;
    const later = refresh(played, new Date('2026-12-21T05:00:00Z'));
    expect(later.pet.hunger).toBe(0);
    expect(later.progress).toMatchObject({ currentStreak: 0 });
    expect(later.dailyQuests.quests.every((q) => q.progress === 0)).toBe(true);
  });

  it('adds up short visits into whole hours', () => {
    let state = fresh();
    for (let i = 1; i <= 4; i++) state = refresh(state, new Date(NOW.getTime() + i * 30 * 60_000));
    expect(state.pet.hunger).toBe(74);
  });
});
