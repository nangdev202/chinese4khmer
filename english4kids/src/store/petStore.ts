import { create } from 'zustand';
import type { Pet } from '../../shared/model';
import type { PetAction } from '../services/game';
import { apply, useUserStore } from './userStore';

interface PetStore { pet?: Pet; act(a: PetAction): boolean }

export const usePetStore = create<PetStore>(() => ({
  act(action) {
    try {
      apply(useUserStore.getState().game!.pet(action));
      return true;
    } catch {
      return false;
    }
  },
}));
