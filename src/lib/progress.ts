export const MAX_HEARTS = 5;
export const HEART_MS = 30 * 60 * 1000;
export const REFILL_COST = 100;
export const DAILY_GOAL = 30;
export const FREEZE_COST = 200;
export const MAX_FREEZES = 2;

export interface Progress {
  xp: number;
  gems: number;
  hearts: number;
  heartsAt: number; // when the current regeneration period started
  streak: number;
  lastDay: string; // local YYYY-MM-DD of the last finished lesson
  todayXp: number;
  done: Record<string, number>; // lesson id -> times completed
  updatedAt: number;
  weak: Record<string, number>; // Chinese word -> mistakes still to clear
  freezes: number; // each one covers a missed day
  speedBest: number;
  read: string[]; // finished conversations
  daily: { day: string; lessons: number; perfect: number; practice: number; correct: number; speed: number; claimed: string[] };
  week: { start: string; xp: number; lessons: number; days: string[]; claimed: string[] };
  checkin: { day: string; count: number };
  claimed: string[]; // milestone rewards already collected
  totalCorrect: number;
}

const emptyDay = (day: string): Progress['daily'] => ({ day, lessons: 0, perfect: 0, practice: 0, correct: 0, speed: 0, claimed: [] });
const emptyWeek = (start: string): Progress['week'] => ({ start, xp: 0, lessons: 0, days: [], claimed: [] });

export const fresh = (now = Date.now()): Progress => ({
  xp: 0, gems: 50, hearts: MAX_HEARTS, heartsAt: now, streak: 0, lastDay: '', todayXp: 0, done: {}, updatedAt: 0,
  weak: {}, freezes: 0, speedBest: 0, read: [], daily: emptyDay(''), week: emptyWeek(''), checkin: { day: '', count: 0 }, claimed: [], totalCorrect: 0,
});

export function dayKey(time: number): string {
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function regenerate(p: Progress, now = Date.now()): Progress {
  if (p.hearts >= MAX_HEARTS) return p;
  const gained = Math.floor((now - p.heartsAt) / HEART_MS);
  if (gained <= 0) return p;
  return { ...p, hearts: Math.min(MAX_HEARTS, p.hearts + gained), heartsAt: p.heartsAt + gained * HEART_MS };
}

export function loseHeart(p: Progress, now = Date.now()): Progress {
  const r = regenerate(p, now);
  return { ...r, hearts: Math.max(0, r.hearts - 1), heartsAt: r.hearts >= MAX_HEARTS ? now : r.heartsAt };
}

export function refill(p: Progress, now = Date.now()): Progress {
  if (p.gems < REFILL_COST || p.hearts >= MAX_HEARTS) return p;
  return { ...p, gems: p.gems - REFILL_COST, hearts: MAX_HEARTS, heartsAt: now };
}

/** Whole days missed between the last lesson and `now`. */
function missedDays(p: Progress, now: number): number {
  const utc = (key: string) => Date.parse(`${key}T00:00:00Z`);
  return Math.max(0, Math.round((utc(dayKey(now)) - utc(p.lastDay)) / 86_400_000) - 1);
}

/** Streak that is still alive today. Missed days are fine while freezes cover them. */
export function currentStreak(p: Progress, now = Date.now()): number {
  return p.lastDay && missedDays(p, now) <= p.freezes ? p.streak : 0;
}

export const todayXp = (p: Progress, now = Date.now()) => (p.lastDay === dayKey(now) ? p.todayXp : 0);

export function dailyStats(p: Progress, now = Date.now()): Progress['daily'] {
  const day = dayKey(now);
  // the spread fills counters that older saves do not have
  return p.daily.day === day ? { ...emptyDay(day), ...p.daily } : emptyDay(day);
}

export function weekStats(p: Progress, now = Date.now()): Progress['week'] {
  const monday = new Date(now);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const start = dayKey(monday.getTime());
  return p.week.start === start ? p.week : emptyWeek(start);
}

export function countCorrect(p: Progress, now = Date.now()): Progress {
  const daily = dailyStats(p, now);
  return { ...p, totalCorrect: p.totalCorrect + 1, daily: { ...daily, correct: daily.correct + 1 } };
}

export function buyFreeze(p: Progress): Progress {
  if (p.gems < FREEZE_COST || p.freezes >= MAX_FREEZES) return p;
  return { ...p, gems: p.gems - FREEZE_COST, freezes: p.freezes + 1 };
}

export function recordAnswer(p: Progress, zh: string, ok: boolean): Progress {
  const count = (p.weak[zh] ?? 0) + (ok ? -1 : 1);
  const weak = { ...p.weak, [zh]: Math.min(3, count) };
  if (count <= 0) delete weak[zh];
  return { ...p, weak };
}

/** Adds XP and keeps the streak going. */
function earn(p: Progress, xp: number, now: number): Progress {
  const today = dayKey(now);
  const alive = currentStreak(p, now) > 0;
  const week = weekStats(p, now);
  return {
    ...p,
    xp: p.xp + xp,
    streak: p.lastDay === today ? p.streak : (alive ? p.streak : 0) + 1,
    freezes: p.freezes - (alive && p.lastDay !== today ? missedDays(p, now) : 0),
    lastDay: today,
    todayXp: todayXp(p, now) + xp,
    week: { ...week, xp: week.xp + xp, days: week.days.includes(today) ? week.days : [...week.days, today] },
  };
}

export function finishSpeed(p: Progress, score: number, now = Date.now()): Progress {
  if (score <= 0) return p;
  const next = earn(regenerate(p, now), Math.min(score, 20), now);
  const daily = dailyStats(next, now);
  return {
    ...next,
    speedBest: Math.max(p.speedBest, score),
    totalCorrect: p.totalCorrect + score,
    daily: { ...daily, speed: Math.max(daily.speed, score), correct: daily.correct + score },
  };
}

export function finishDialogue(p: Progress, id: string, now = Date.now()): Progress {
  if (p.read.includes(id)) return p;
  const next = earn(regenerate(p, now), 10, now);
  return { ...next, gems: next.gems + 5, read: [...p.read, id] };
}

/**
 * `lessonIds` lists what was completed: one for a lesson, several for a passed chapter test,
 * none for practice (which restores one heart).
 */
export function finishLesson(p: Progress, lessonIds: string[], mistakes: number, now = Date.now()) {
  const r = regenerate(p, now);
  const practice = lessonIds.length === 0;
  const xp = 10 + (mistakes === 0 ? 5 : 0);
  const gems = practice ? 0 : 10;
  const daily = dailyStats(r, now);
  const done = { ...r.done };
  for (const id of lessonIds) done[id] = (done[id] ?? 0) + 1;
  const earned = earn(r, xp, now);
  const next: Progress = {
    ...earned,
    week: { ...earned.week, lessons: earned.week.lessons + (practice ? 0 : 1) },
    gems: r.gems + gems,
    hearts: practice ? Math.min(MAX_HEARTS, r.hearts + 1) : r.hearts,
    done,
    daily: {
      ...daily,
      lessons: daily.lessons + (practice ? 0 : 1),
      practice: daily.practice + (practice ? 1 : 0),
      perfect: daily.perfect + (!practice && mistakes === 0 ? 1 : 0),
    },
  };
  return { progress: next, xp, gems };
}
