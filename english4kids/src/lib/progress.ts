export interface Progress {
  stars: Record<string, number>; // lesson id -> best number of stars (1-3)
  updatedAt: number;
  age?: number; // asked once before the first lesson, 4 to 12
  missed: string[]; // words answered wrong and not yet practised, newest first
  day: string; // last day a lesson was finished, as YYYY-MM-DD
  today: number; // lessons finished on that day
  streak: number; // days in a row, ending on that day
}

export const fresh = (): Progress => ({ stars: {}, updatedAt: 0, missed: [], day: '', today: 0, streak: 0 });

export const DAILY_GOAL = 3;
export const AGES = [4, 5, 6, 7, 8, 9, 10, 11, 12];
export const levelFor = (age: number): 1 | 2 | 3 => (age <= 6 ? 1 : age <= 9 ? 2 : 3);

/** The calendar day where the child is, not in UTC. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayBefore = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
};

export const lessonsToday = (p: Progress, today = dayKey()) => (p.day === today ? p.today : 0);
/** A streak is still alive on the day after the last lesson. */
export const streakNow = (p: Progress, today = dayKey()) => (p.day === today || p.day === dayBefore(today) ? p.streak : 0);

/** Counts a finished lesson or practice round for the daily goal and the streak. */
export function countDay(p: Progress, today = dayKey()): Progress {
  if (p.day === today) return { ...p, today: p.today + 1 };
  return { ...p, day: today, today: 1, streak: streakNow(p, today) + 1 };
}

/** Words missed this time join the practice list; words answered right leave it. */
export function remember(p: Progress, seen: string[], missed: string[]): Progress {
  const rest = p.missed.filter((w) => !seen.includes(w));
  return { ...p, missed: [...new Set([...missed, ...rest])].slice(0, 40) };
}

export const starsFor = (mistakes: number) => (mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1);

export function finish(p: Progress, lessonId: string, mistakes: number): Progress {
  const stars = Math.max(p.stars[lessonId] ?? 0, starsFor(mistakes));
  return { ...p, stars: { ...p.stars, [lessonId]: stars } };
}

export const totalStars = (p: Progress) => Object.values(p.stars).reduce((a, b) => a + b, 0);
