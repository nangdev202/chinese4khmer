export type Subject = 'english' | 'math' | 'khmer' | 'logic';
export type Stage = 'EGG' | 'BABY' | 'TEEN' | 'MASTER';
export type QuestType = 'LESSON_COMPLETE' | 'PET_FEED' | 'PERFECT_LESSON';

export interface Profile { telegramId: string; name: string; username: string; language: 'km'; createdAt: string }
export interface ProgressStats {
  score: number; coins: number; level: number;
  currentStreak: number; highestStreak: number; lastActiveDate: string;
}
export interface Pet {
  petId: string; name: string; species: string; stage: Stage; level: number; xp: number; xpToNextLevel: number;
  hunger: number; happiness: number; energy: number; lastFedAt: string; updatedAt: string;
  ownedItems: string[]; equippedItems: string[]; scene?: string;
}
export interface Quest {
  id: string; title: string; type: QuestType; target: number; progress: number;
  rewardCoins: number; rewardXp: number; claimed: boolean;
}
export interface DailyQuests { date: string; quests: Quest[] }
export interface CompletedLesson {
  lessonId: string; subject: Subject; completedAt: string; scoreEarned: number; stars: number; attempts: number;
}
export interface GameState {
  profile: Profile; progress: ProgressStats; pet: Pet; dailyQuests: DailyQuests;
  /** the day the daily gift was last opened, and the game rounds already paid that day */
  giftDay?: string;
  rounds?: { date: string; paid: number };
}

export interface QuizQuestion { id: string; prompt: string; options: string[]; correctIndex: number; explanation: string }
export interface QuizLesson {
  id: string; subject: Exclude<Subject, 'english'>; order: number; title: string; icon: string;
  level: 1 | 2 | 3; ageGroup: string; xpReward: number; coinReward: number; questions: QuizQuestion[];
}
