import { create } from 'zustand';

/** The photo shown full screen, if any. */
export const useZoom = create<{ photo: { src: string; word: string } | null; open(src: string, word: string): void; close(): void }>((set) => ({
  photo: null,
  open: (src, word) => set({ photo: { src, word } }),
  close: () => set({ photo: null }),
}));
