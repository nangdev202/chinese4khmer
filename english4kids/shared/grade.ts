// Turns what the app sent about a lesson into a result, refusing anything that does not add up.
import { LESSONS } from '../src/lib/game';
import { GameError, type LessonResult } from './game';
import { QUIZZES, starsFor } from './quizzes';

export interface Submission {
  lessonId: string;
  /** quizzes: the first answer given to each question */
  answers?: number[];
  /** English games: how many wrong taps there were */
  mistakes?: number;
}

export function grade({ lessonId, answers, mistakes }: Submission): LessonResult {
  const quiz = QUIZZES.find((q) => q.id === lessonId);
  if (quiz) {
    if (!Array.isArray(answers) || answers.length !== quiz.questions.length) throw new GameError('answers missing');
    const wrong = quiz.questions.filter((q, i) => q.correctIndex !== answers[i]).length;
    return { lessonId, subject: quiz.subject, stars: starsFor(wrong), xpReward: quiz.xpReward, coinReward: quiz.coinReward };
  }
  // the English games count their own mistakes
  const english = LESSONS.find((l) => l.id === lessonId);
  if (!english || !Number.isInteger(mistakes) || mistakes! < 0) throw new GameError('unknown lesson');
  return { lessonId, subject: 'english', stars: starsFor(mistakes!), xpReward: 60, coinReward: 15 };
}
