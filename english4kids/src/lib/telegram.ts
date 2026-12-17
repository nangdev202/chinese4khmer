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
  HapticFeedback: { notificationOccurred(t: 'success' | 'error'): void };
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

function parse(raw?: string | null): Progress | null {
  try { return raw ? { ...fresh(), ...JSON.parse(raw) } : null; } catch { return null; }
}

export async function loadProgress(): Promise<Progress> {
  let local: Progress | null = null;
  try { local = parse(localStorage.getItem(KEY)); } catch { /* storage blocked */ }
  const storage = cloud();
  const get = (key: string) => new Promise<string>((resolve) => {
    const timer = setTimeout(() => resolve(''), 3000);
    storage!.getItem(key, (err, value) => { clearTimeout(timer); resolve(err ? '' : value ?? ''); });
  });
  const remote = storage ? parse(await join(KEY, get)) : null;
  return [local, remote].filter((p): p is Progress => !!p).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? fresh();
}

export function saveProgress(p: Progress) {
  const raw = JSON.stringify(p);
  try { localStorage.setItem(KEY, raw); } catch { /* storage blocked */ }
  const storage = cloud();
  if (storage) for (const [key, value] of Object.entries(split(KEY, raw))) storage.setItem(key, value);
}
