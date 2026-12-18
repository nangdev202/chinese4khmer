import { createContext, useContext } from 'react';
import { tr } from '../data/english-ui';
import { Emojis } from '../components/Icon';

const KEY = 'rienchen_english';

export function loadEnglish(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function saveEnglish(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked */ }
}

export const EnglishContext = createContext(false);

// the Khmer line above already shows any leading icon
const ICON = /^(?:[\p{Extended_Pictographic}\u23E9\u23F3\u23F9\u25B6]\uFE0F?\s*)+/u;

/** The English line under a Khmer meaning, unless the learner turned it off. */
export function En({ text }: { text: string }) {
  return useContext(EnglishContext) && text ? <small className="en" lang="en"><Emojis text={text.replace(ICON, '')} /></small> : null;
}

/** Khmer text with its English underneath. */
export function T({ children }: { children: string }) {
  return <><Emojis text={children} /><En text={tr(children)} /></>;
}
