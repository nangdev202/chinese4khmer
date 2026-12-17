import { join, split } from './chunks';
import { fresh, type Progress } from './progress';

interface WebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name: string } };
  isVersionAtLeast(v: string): boolean;
  ready(): void;
  expand(): void;
  disableVerticalSwipes?(): void;
  CloudStorage: {
    getItem(key: string, cb: (err: unknown, value?: string) => void): void;
    setItem(key: string, value: string): void;
  };
  HapticFeedback: { notificationOccurred(t: 'success' | 'error'): void; impactOccurred(s: 'light' | 'medium'): void };
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  MainButton: {
    setParams(p: { text?: string; is_visible?: boolean; is_active?: boolean; color?: string; text_color?: string }): void;
    onClick(cb: () => void): void; offClick(cb: () => void): void;
  };
}
declare global { interface Window { Telegram?: { WebApp: WebApp } } }

const app = window.Telegram?.WebApp;
export const tg = app?.initData ? app : undefined;
export const userName = tg?.initDataUnsafe.user?.first_name ?? '';
const KEY = `english4kids_${tg?.initDataUnsafe.user?.id ?? 'local'}`;
const cloud = () => (tg?.isVersionAtLeast('6.9') ? tg.CloudStorage : undefined);

export function initTelegram() {
  tg?.ready();
  tg?.expand();
  if (tg?.isVersionAtLeast('7.7')) tg.disableVerticalSwipes?.();
}

export function haptic(type: 'success' | 'error') {
  if (tg?.isVersionAtLeast('6.1')) tg.HapticFeedback.notificationOccurred(type);
}

export function impact() {
  if (tg?.isVersionAtLeast('6.1')) tg.HapticFeedback.impactOccurred('medium');
}

/** Saves a string on the device and, inside Telegram, in the user's cloud storage. */
export function saveText(name: string, raw: string) {
  const key = `${KEY}${name}`;
  try { localStorage.setItem(key, raw); } catch { /* storage blocked */ }
  const storage = cloud();
  if (storage) for (const [k, v] of Object.entries(split(key, raw))) storage.setItem(k, v);
}

/** Both copies of a saved string: the device's and Telegram's. */
export async function loadTexts(name: string): Promise<string[]> {
  const key = `${KEY}${name}`;
  let local = '';
  try { local = localStorage.getItem(key) ?? ''; } catch { /* storage blocked */ }
  const storage = cloud();
  const get = (k: string) => new Promise<string>((resolve) => {
    const timer = setTimeout(() => resolve(''), 3000);
    storage!.getItem(k, (err, value) => { clearTimeout(timer); resolve(err ? '' : value ?? ''); });
  });
  return [local, storage ? await join(key, get) : ''].filter(Boolean);
}

function parse(raw?: string | null): Progress | null {
  try { return raw ? { ...fresh(), ...JSON.parse(raw) } : null; } catch { return null; }
}

export async function loadProgress(): Promise<Progress> {
  const saved = (await loadTexts('')).map(parse).filter((p): p is Progress => !!p);
  return saved.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? fresh();
}

export const saveProgress = (p: Progress) => saveText('', JSON.stringify(p));
