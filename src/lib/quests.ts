import { LESSONS } from './lesson';
import { DAILY_GOAL, currentStreak, dailyStats, dayKey, todayXp, weekStats, type Progress } from './progress';

export type Action = 'learn' | 'practice' | 'speed';
export interface Quest { id: string; icon: string; name: string; goal: number; gems: number; value: number; action: Action; claimed: boolean }

type Def = Omit<Quest, 'value' | 'claimed'> & { value: (p: Progress, now: number) => number };

const def = (id: string, icon: string, name: string, goal: number, gems: number, action: Action, value: Def['value']): Def =>
  ({ id, icon, name, goal, gems, action, value });

const XP_QUEST = def('xp', '⭐', `រកបាន ${DAILY_GOAL} XP`, DAILY_GOAL, 10, 'learn', todayXp);
/** Two of these are chosen each day. */
const ROTATING = [
  def('lessons', '📘', 'បញ្ចប់ ២ មេរៀន', 2, 15, 'learn', (p, now) => dailyStats(p, now).lessons),
  def('perfect', '💯', 'មេរៀន ១ គ្មានកំហុស', 1, 20, 'learn', (p, now) => dailyStats(p, now).perfect),
  def('correct', '✅', 'ឆ្លើយត្រូវ ៣០ ដង', 30, 15, 'learn', (p, now) => dailyStats(p, now).correct),
  def('practice', '💪', 'ហាត់ ១ ដង', 1, 10, 'practice', (p, now) => dailyStats(p, now).practice),
  def('speed', '⚡', 'បាន ១០ ពិន្ទុ ក្នុងប្រកួតល្បឿន', 10, 20, 'speed', (p, now) => dailyStats(p, now).speed),
];

const WEEKLY = [
  def('w-xp', '🌟', 'រកបាន ២០០ XP', 200, 50, 'learn', (p, now) => weekStats(p, now).xp),
  def('w-lessons', '📚', 'បញ្ចប់ ១៥ មេរៀន', 15, 60, 'learn', (p, now) => weekStats(p, now).lessons),
  def('w-days', '📅', 'រៀន ៥ ថ្ងៃ', 5, 80, 'learn', (p, now) => weekStats(p, now).days.length),
];

/** Long-term goals, shown one tier at a time. */
const MILESTONES: { id: string; icon: string; name: (n: number) => string; tiers: number[]; action: Action; value: (p: Progress) => number }[] = [
  { id: 'm-lessons', icon: '🏔️', name: (n) => `បញ្ចប់ ${n} មេរៀន`, tiers: [5, 20, 50, 100, 200, LESSONS.length], action: 'learn', value: (p) => Object.keys(p.done).length },
  { id: 'm-correct', icon: '🎯', name: (n) => `ឆ្លើយត្រូវ ${n} ដង`, tiers: [100, 500, 1000, 5000], action: 'practice', value: (p) => p.totalCorrect },
  { id: 'm-streak', icon: '🔥', name: (n) => `រៀន ${n} ថ្ងៃជាប់គ្នា`, tiers: [3, 7, 30, 100], action: 'learn', value: (p) => currentStreak(p) },
  { id: 'm-speed', icon: '🚀', name: (n) => `${n} ពិន្ទុ ក្នុងប្រកួតល្បឿន`, tiers: [10, 20, 30, 40], action: 'speed', value: (p) => p.speedBest },
];

export const CHECKIN_GEMS = [5, 10, 10, 15, 15, 20, 50];
export const CHEST_GEMS = 25;

export function dailyQuests(p: Progress, now = Date.now()): Quest[] {
  const dayNumber = Math.round(Date.parse(`${dayKey(now)}T00:00:00Z`) / 86_400_000);
  const picks = [ROTATING[dayNumber % ROTATING.length], ROTATING[(dayNumber + 2) % ROTATING.length]];
  const { claimed } = dailyStats(p, now);
  return [XP_QUEST, ...picks].map((q) => ({ ...q, value: q.value(p, now), claimed: claimed.includes(q.id) }));
}

export function weeklyQuests(p: Progress, now = Date.now()): Quest[] {
  const { claimed } = weekStats(p, now);
  return WEEKLY.map((q) => ({ ...q, value: q.value(p, now), claimed: claimed.includes(q.id) }));
}

export function milestones(p: Progress): Quest[] {
  return MILESTONES.map((m) => {
    const open = m.tiers.findIndex((t) => !p.claimed.includes(`${m.id}-${t}`));
    const tier = open < 0 ? m.tiers.length - 1 : open;
    const goal = m.tiers[tier];
    return { id: `${m.id}-${goal}`, icon: m.icon, name: m.name(goal), goal, gems: 20 * (tier + 1), action: m.action, value: m.value(p), claimed: open < 0 };
  });
}

const ready = (q: Quest) => !q.claimed && q.value >= q.goal;

export function claim(p: Progress, id: string, now = Date.now()): Progress {
  const daily = dailyQuests(p, now).find((q) => q.id === id);
  if (daily && ready(daily)) {
    const stats = dailyStats(p, now);
    return { ...p, gems: p.gems + daily.gems, daily: { ...stats, claimed: [...stats.claimed, id] } };
  }
  const weekly = weeklyQuests(p, now).find((q) => q.id === id);
  if (weekly && ready(weekly)) {
    const stats = weekStats(p, now);
    return { ...p, gems: p.gems + weekly.gems, week: { ...stats, claimed: [...stats.claimed, id] } };
  }
  const milestone = milestones(p).find((q) => q.id === id);
  if (milestone && ready(milestone)) return { ...p, gems: p.gems + milestone.gems, claimed: [...p.claimed, id] };
  return p;
}

export type Chest = 'locked' | 'ready' | 'opened';

export function chestState(p: Progress, now = Date.now()): Chest {
  if (dailyStats(p, now).claimed.includes('chest')) return 'opened';
  return dailyQuests(p, now).every((q) => q.claimed) ? 'ready' : 'locked';
}

export function openChest(p: Progress, now = Date.now()): Progress {
  if (chestState(p, now) !== 'ready') return p;
  const stats = dailyStats(p, now);
  return { ...p, gems: p.gems + CHEST_GEMS, daily: { ...stats, claimed: [...stats.claimed, 'chest'] } };
}

/** `day` is today's position (0-6) in the seven-day reward cycle. */
export function checkinState(p: Progress, now = Date.now()) {
  const today = dayKey(now);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const done = p.checkin.day === today;
  const count = done || p.checkin.day === dayKey(y.getTime()) ? p.checkin.count : 0;
  return { done, day: (done ? count - 1 : count) % 7, count };
}

export function checkIn(p: Progress, now = Date.now()): Progress {
  const state = checkinState(p, now);
  if (state.done) return p;
  return { ...p, gems: p.gems + CHECKIN_GEMS[state.day], checkin: { day: dayKey(now), count: state.count + 1 } };
}

export function readyCount(p: Progress, now = Date.now()): number {
  return [...dailyQuests(p, now), ...weeklyQuests(p, now), ...milestones(p)].filter(ready).length
    + (checkinState(p, now).done ? 0 : 1) + (chestState(p, now) === 'ready' ? 1 : 0);
}
