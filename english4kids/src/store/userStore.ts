import { create } from 'zustand';
import type { Submission } from '../../shared/grade';
import type { Reward } from '../../shared/game';
import type { GameState, ProgressStats } from '../../shared/model';
import { fresh, type Progress } from '../lib/progress';
import { loadProgress, saveProgress } from '../lib/telegram';
import { openGame, type Game } from '../services/game';
import { usePetStore } from './petStore';
import { useQuestStore } from './questStore';

interface UserStore {
  status: 'loading' | 'ready' | 'error';
  game?: Game;
  stats?: ProgressStats;
  giftDay?: string;
  openGift(): void;
  finishRound(right: number): Reward;
  /** stars, age and practice words, saved on the device and in Telegram */
  learn: Progress;
  init(): Promise<void>;
  setLearn(next: Progress): void;
  submitLesson(s: Submission): Reward;
}

/** Shares a game returned by the backend between the stores. */
export function apply(game: GameState) {
  useUserStore.setState({ stats: game.progress, giftDay: game.giftDay });
  usePetStore.setState({ pet: game.pet });
  useQuestStore.setState({ daily: game.dailyQuests });
}

export const useUserStore = create<UserStore>((set, get) => ({
  status: 'loading',
  learn: fresh(),
  async init() {
    set({ status: 'loading' });
    try {
      const [learn, game] = await Promise.all([loadProgress(), openGame()]);
      apply(game.load());
      set({ learn, game, status: 'ready' });
    } catch (error) {
      console.error(error);
      set({ status: 'error' });
    }
  },
  setLearn(next) {
    const learn = { ...next, updatedAt: Date.now() };
    set({ learn });
    saveProgress(learn);
  },
  openGift() {
    apply(get().game!.openGift());
  },
  finishRound(right) {
    const { state, reward } = get().game!.finishRound(right);
    apply(state);
    return reward;
  },
  submitLesson(submission) {
    const { state, reward } = get().game!.submitLesson(submission);
    apply(state);
    return reward;
  },
}));
