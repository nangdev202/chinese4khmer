// The rules of rewards, the pet, daily quests and streaks.
import type { CompletedLesson, DailyQuests, GameState, Pet, Profile, Quest, QuestType, Stage, Subject } from './model';

export class GameError extends Error {}

export const FOODS = [
  { id: 'banana', name: 'ចេក', icon: '🍌', cost: 10, hunger: 15, happiness: 5 },
  { id: 'rice', name: 'បាយ', icon: '🍚', cost: 20, hunger: 25, happiness: 15 },
  { id: 'cake', name: 'នំខេក', icon: '🍰', cost: 35, hunger: 45, happiness: 25 },
] as const;
export const ITEMS = [
  { id: 'hat_flower', name: 'ផ្កា', icon: '🌸', cost: 60 },
  { id: 'glasses_cool', name: 'វ៉ែនតា', icon: '🕶️', cost: 120 },
  { id: 'hat_crown_gold', name: 'មកុដមាស', icon: '👑', cost: 250 },
] as const;

export const SCENES = [
  { id: 'meadow', name: 'វាលស្មៅ', icon: '🌳', cost: 0 },
  { id: 'beach', name: 'ឆ្នេរ', icon: '🏖️', cost: 80 },
  { id: 'night', name: 'ពេលយប់', icon: '🌙', cost: 100 },
  { id: 'space', name: 'អវកាស', icon: '🚀', cost: 200 },
] as const;

/** Game rounds that earn coins each day; after that they are just for fun. */
export const ROUNDS_PAID = 3;
export const PLAY_ENERGY = 20;
/** A lesson already finished pays a little, and only this many times a day. */
export const REPLAYS_PAID = 5;

/** The calendar day in Cambodia (UTC+7). */
export const dayKey = (now = new Date()) => new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
export const stageFor = (level: number): Stage => (level >= 10 ? 'MASTER' : level >= 5 ? 'TEEN' : 'BABY');
export const xpFor = (level: number) => 100 * level;
export const playerLevel = (score: number) => Math.floor(score / 300) + 1;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

const QUEST_POOL: Record<QuestType, Omit<Quest, 'progress' | 'claimed'>> = {
  LESSON_COMPLETE: { id: 'q_complete_2_lessons', title: 'បញ្ចប់មេរៀន ២', type: 'LESSON_COMPLETE', target: 2, rewardCoins: 50, rewardXp: 100 },
  PET_FEED: { id: 'q_feed_pet', title: 'ឲ្យចំណីសត្វចិញ្ចឹម', type: 'PET_FEED', target: 1, rewardCoins: 30, rewardXp: 50 },
  PERFECT_LESSON: { id: 'q_perfect', title: 'យកផ្កាយ ៣ ក្នុងមេរៀន ១', type: 'PERFECT_LESSON', target: 1, rewardCoins: 40, rewardXp: 80 },
};

export const questsFor = (date: string): DailyQuests => ({
  date,
  quests: (['LESSON_COMPLETE', 'PET_FEED', 'PERFECT_LESSON'] as const).map((type) => ({ ...QUEST_POOL[type], progress: 0, claimed: false })),
});

export function newGame(profile: Profile, now = new Date()): GameState {
  return {
    profile,
    progress: { score: 0, coins: 100, level: 1, currentStreak: 0, highestStreak: 0, lastActiveDate: '' },
    pet: {
      petId: 'baby_dragon_01', name: 'Koko', species: 'Khmer Dragon', stage: 'BABY', level: 1, xp: 0, xpToNextLevel: xpFor(1),
      hunger: 80, happiness: 85, energy: 100, lastFedAt: now.toISOString(), updatedAt: now.toISOString(), ownedItems: [], equippedItems: [],
    },
    dailyQuests: questsFor(dayKey(now)),
  };
}

/** Brings a saved game up to the present: hungry pet, rested pet, new quests, new week. */
export function refresh(state: GameState, now = new Date()): GameState {
  const { pet, progress } = state;
  // only whole hours count, and the part of an hour left over is kept for next time
  const hours = Math.max(0, Math.floor((now.getTime() - Date.parse(pet.updatedAt)) / 3600_000));
  const today = dayKey(now);
  const alive = progress.lastActiveDate === today || progress.lastActiveDate === addDays(today, -1);
  return {
    ...state,
    pet: hours ? {
      ...pet,
      hunger: clamp(pet.hunger - hours * 3),
      happiness: clamp(pet.happiness - hours * 2),
      energy: clamp(pet.energy + hours * 10),
      updatedAt: new Date(Date.parse(pet.updatedAt) + hours * 3600_000).toISOString(),
    } : pet,
    progress: {
      ...progress,
      currentStreak: alive ? progress.currentStreak : 0,
    },
    dailyQuests: state.dailyQuests.date === today ? state.dailyQuests : questsFor(today),
  };
}

function growPet(pet: Pet, xp: number): Pet {
  let { level } = pet;
  let rest = pet.xp + xp;
  while (rest >= xpFor(level)) rest -= xpFor(level++);
  return { ...pet, level, xp: rest, xpToNextLevel: xpFor(level), stage: stageFor(level) };
}

const advance = (daily: DailyQuests, type: QuestType): DailyQuests => ({
  ...daily,
  quests: daily.quests.map((q) => (q.type === type ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q)),
});

export interface LessonResult { lessonId: string; subject: Subject; stars: number; xpReward: number; coinReward: number }
export interface Reward { xp: number; coins: number; stars: number }

export function applyLesson(state: GameState, result: LessonResult, done: CompletedLesson | undefined, replaysToday: number, now = new Date()) {
  const { progress, pet } = state;
  const today = dayKey(now);
  const stars = Math.max(1, Math.min(3, result.stars));
  const share = !done ? (stars + 1) / 4 : replaysToday < REPLAYS_PAID ? 0.2 : 0;
  const reward: Reward = { xp: Math.round(result.xpReward * share), coins: Math.round(result.coinReward * share), stars };
  const streak = progress.lastActiveDate === today ? progress.currentStreak
    : progress.lastActiveDate === addDays(today, -1) ? progress.currentStreak + 1 : 1;
  const score = progress.score + reward.xp;

  let dailyQuests = advance(state.dailyQuests, 'LESSON_COMPLETE');
  if (stars === 3) dailyQuests = advance(dailyQuests, 'PERFECT_LESSON');

  const completed: CompletedLesson = {
    lessonId: result.lessonId, subject: result.subject, completedAt: now.toISOString(),
    scoreEarned: Math.max(done?.scoreEarned ?? 0, reward.xp), stars: Math.max(done?.stars ?? 0, stars), attempts: (done?.attempts ?? 0) + 1,
  };
  const next: GameState = {
    ...state,
    progress: {
      ...progress, score, coins: progress.coins + reward.coins, level: playerLevel(score),
      currentStreak: streak, highestStreak: Math.max(progress.highestStreak, streak), lastActiveDate: today,
    },
    pet: growPet({ ...pet, happiness: clamp(pet.happiness + 5) }, Math.round(reward.xp / 2)),
    dailyQuests,
  };
  return { state: next, completed, reward };
}

export function feed(state: GameState, foodId: string, now = new Date()): GameState {
  const food = FOODS.find((f) => f.id === foodId);
  if (!food) throw new GameError('unknown food');
  if (state.progress.coins < food.cost) throw new GameError('not enough coins');
  if (state.pet.hunger >= 100) throw new GameError('pet is full');
  const pet = growPet({
    ...state.pet, hunger: clamp(state.pet.hunger + food.hunger), happiness: clamp(state.pet.happiness + food.happiness), lastFedAt: now.toISOString(),
  }, food.cost);
  return { ...state, pet, progress: { ...state.progress, coins: state.progress.coins - food.cost }, dailyQuests: advance(state.dailyQuests, 'PET_FEED') };
}

export function play(state: GameState): GameState {
  if (state.pet.energy < PLAY_ENERGY) throw new GameError('pet is tired');
  return { ...state, pet: growPet({ ...state.pet, energy: state.pet.energy - PLAY_ENERGY, happiness: clamp(state.pet.happiness + 15) }, 5) };
}

/** Buys the item the first time; after that puts it on or takes it off. */
export function toggleItem(state: GameState, itemId: string): GameState {
  const item = ITEMS.find((i) => i.id === itemId);
  if (!item) throw new GameError('unknown item');
  const { ownedItems, equippedItems } = state.pet;
  const owned = ownedItems.includes(itemId);
  if (!owned && state.progress.coins < item.cost) throw new GameError('not enough coins');
  return {
    ...state,
    progress: owned ? state.progress : { ...state.progress, coins: state.progress.coins - item.cost },
    pet: {
      ...state.pet,
      ownedItems: owned ? ownedItems : [...ownedItems, itemId],
      equippedItems: equippedItems.includes(itemId) ? equippedItems.filter((i) => i !== itemId) : [...equippedItems, itemId],
    },
  };
}

export function claim(state: GameState, questId: string): GameState {
  const quest = state.dailyQuests.quests.find((q) => q.id === questId);
  if (!quest) throw new GameError('unknown quest');
  if (quest.claimed) throw new GameError('already claimed');
  if (quest.progress < quest.target) throw new GameError('quest not finished');
  const score = state.progress.score + quest.rewardXp;
  return {
    ...state,
    progress: {
      ...state.progress, score, level: playerLevel(score), coins: state.progress.coins + quest.rewardCoins,
    },
    pet: growPet(state.pet, Math.round(quest.rewardXp / 2)),
    dailyQuests: { ...state.dailyQuests, quests: state.dailyQuests.quests.map((q) => (q.id === questId ? { ...q, claimed: true } : q)) },
  };
}

export const giftCoins = (state: GameState) => 20 + Math.min(5, state.progress.currentStreak) * 2;

export function openGift(state: GameState, now = new Date()): GameState {
  const today = dayKey(now);
  if (state.giftDay === today) throw new GameError('gift already opened');
  return { ...state, giftDay: today, progress: { ...state.progress, coins: state.progress.coins + giftCoins(state) } };
}

/** A finished game round with `right` answers found first time, out of 8. */
export function finishRound(state: GameState, right: number, now = new Date()) {
  const today = dayKey(now);
  const paid = state.rounds?.date === today ? state.rounds.paid : 0;
  const score = Math.max(0, Math.min(8, Math.floor(right)));
  const share = paid < ROUNDS_PAID ? score : 0;
  const reward: Reward = { xp: share * 4, coins: share * 2, stars: score >= 7 ? 3 : score >= 4 ? 2 : 1 };
  const total = state.progress.score + reward.xp;
  const next: GameState = {
    ...state,
    rounds: { date: today, paid: paid + 1 },
    progress: { ...state.progress, score: total, level: playerLevel(total), coins: state.progress.coins + reward.coins },
    pet: growPet(state.pet, reward.xp / 2),
  };
  return { state: next, reward };
}

export function renamePet(state: GameState, name: string): GameState {
  const clean = name.trim().slice(0, 12);
  if (!clean) throw new GameError('empty name');
  return { ...state, pet: { ...state.pet, name: clean } };
}

/** Buys a background the first time, then moves the pet there. */
export function chooseScene(state: GameState, sceneId: string): GameState {
  const scene = SCENES.find((s) => s.id === sceneId);
  if (!scene) throw new GameError('unknown scene');
  const owned = scene.cost === 0 || state.pet.ownedItems.includes(sceneId);
  if (!owned && state.progress.coins < scene.cost) throw new GameError('not enough coins');
  return {
    ...state,
    progress: owned ? state.progress : { ...state.progress, coins: state.progress.coins - scene.cost },
    pet: { ...state.pet, scene: sceneId, ownedItems: owned ? state.pet.ownedItems : [...state.pet.ownedItems, sceneId] },
  };
}
