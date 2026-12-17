import { create } from 'zustand';
import { QUIZZES } from '../../shared/quizzes';
import type { QuizLesson, Subject } from '../../shared/model';
import type { Unit } from '../data/course';
import type { Lesson } from '../lib/game';

export type Active = { kind: 'english'; lesson: Lesson } | { kind: 'quiz'; lesson: QuizLesson };

interface LessonStore {
  subject: Subject;
  unit: Unit | null;
  active: Active | null;
  quizzes: QuizLesson[];
}

export const useLessonStore = create<LessonStore>(() => ({
  subject: 'english',
  unit: null,
  active: null,
  quizzes: QUIZZES,
}));
