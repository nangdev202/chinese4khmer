import type { Word } from '../data/course';
import { LESSONS } from './game';
import { totalStars, type Progress } from './progress';

/** Words from every "new words" lesson the child has finished. */
export const learnedWords = (p: Progress): Word[] =>
  LESSONS.filter((l) => l.kind === 'learn' && p.stars[l.id]).flatMap((l) => l.words);

export interface Badge { icon: string; name: string; goal: number; have: number }

export function badges(p: Progress, streak: number): Badge[] {
  const words = learnedWords(p).length;
  const stars = totalStars(p);
  return [
    { icon: '🌟', name: 'ផ្កាយ ១០', goal: 10, have: stars },
    { icon: '💫', name: 'ផ្កាយ ៥០', goal: 50, have: stars },
    { icon: '🏆', name: 'ផ្កាយ ២០០', goal: 200, have: stars },
    { icon: '📗', name: 'ពាក្យ ២៤', goal: 24, have: words },
    { icon: '📚', name: 'ពាក្យ ១០០', goal: 100, have: words },
    { icon: '🔥', name: '៣ ថ្ងៃជាប់គ្នា', goal: 3, have: streak },
  ];
}
