import { create } from 'zustand';
import type { DailyQuests } from '../../shared/model';
import { apply, useUserStore } from './userStore';

interface QuestStore { daily?: DailyQuests; claim(id: string): boolean }

export const useQuestStore = create<QuestStore>(() => ({
  claim(id) {
    try {
      apply(useUserStore.getState().game!.claimQuest(id));
      return true;
    } catch {
      return false;
    }
  },
}));
