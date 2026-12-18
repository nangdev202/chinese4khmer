import { applyLesson, choosePet, chooseScene, claim, dayKey, feed, finishRound, newGame, openGift, play, refresh, renamePet, toggleItem, type Reward } from '../../shared/game';
import { grade, type Submission } from '../../shared/grade';
import type { CompletedLesson, GameState } from '../../shared/model';
import { loadTexts, saveText, tg, userName } from '../lib/telegram';

export type PetAction = { action: 'feed' | 'item' | 'scene' | 'rename' | 'pet'; id: string } | { action: 'play' };
const PET_RULES = { feed, item: toggleItem, scene: chooseScene, rename: renamePet, pet: choosePet };

export interface Game {
  load(): GameState;
  submitLesson(s: Submission): { state: GameState; reward: Reward };
  pet(a: PetAction): GameState;
  claimQuest(questId: string): GameState;
  openGift(): GameState;
  finishRound(right: number): { state: GameState; reward: Reward };
}

interface Save { state: GameState; done: Record<string, CompletedLesson>; replayDay: string; replays: number; savedAt: number }

const NAME = '_game';

const parse = (raw: string): Save | null => {
  try { return JSON.parse(raw) as Save; } catch { return null; }
};

/** The saved game, on the device and in Telegram's cloud storage. */
export async function openGame(): Promise<Game> {
  const saved = (await loadTexts(NAME)).map(parse).filter((s): s is Save => !!s).sort((a, b) => b.savedAt - a.savedAt)[0];
  const id = String(tg?.initDataUnsafe.user?.id ?? 'local');
  const save: Save = saved ?? {
    state: newGame({ telegramId: id, name: userName || 'ខ្ញុំ', username: '', language: 'km', createdAt: new Date().toISOString() }),
    done: {}, replayDay: '', replays: 0, savedAt: 0,
  };

  const commit = (state: GameState) => {
    save.state = state;
    save.savedAt = Date.now();
    saveText(NAME, JSON.stringify(save));
    return state;
  };
  const current = () => refresh(save.state);

  return {
    load: () => commit(current()),
    submitLesson(submission) {
      const lesson = grade(submission);
      const today = dayKey();
      const replays = save.replayDay === today ? save.replays : 0;
      const before = save.done[lesson.lessonId];
      const { state, completed, reward } = applyLesson(current(), lesson, before, replays);
      save.done[lesson.lessonId] = completed;
      if (before) Object.assign(save, { replayDay: today, replays: replays + 1 });
      return { state: commit(state), reward };
    },
    pet: (a) => commit(a.action === 'play' ? play(current()) : PET_RULES[a.action](current(), a.id)),
    claimQuest: (questId) => commit(claim(current(), questId)),
    openGift: () => commit(openGift(current())),
    finishRound(right) {
      const { state, reward } = finishRound(current(), right);
      return { state: commit(state), reward };
    },
  };
}
