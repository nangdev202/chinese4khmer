import { fresh, type Progress } from './progress';

interface CloudStorage {
  getItem(key: string, cb: (err: unknown, value?: string) => void): void;
  setItem(key: string, value: string, cb?: (err: unknown) => void): void;
}
interface WebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name: string } };
  isVersionAtLeast(v: string): boolean;
  ready(): void;
  expand(): void;
  disableVerticalSwipes?(): void;
  enableClosingConfirmation(): void;
  disableClosingConfirmation(): void;
  CloudStorage: CloudStorage;
  HapticFeedback: { notificationOccurred(t: 'success' | 'error'): void; selectionChanged(): void };
}

declare global { interface Window { Telegram?: { WebApp: WebApp } } }

const app = window.Telegram?.WebApp;
// the SDK script also loads in a normal browser, where initData is empty
export const tg = app?.initData ? app : undefined;

export const userName = tg?.initDataUnsafe.user?.first_name ?? 'មិត្ត';
const KEY = `rienchen_${tg?.initDataUnsafe.user?.id ?? 'local'}`;

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  if (tg.isVersionAtLeast('7.7')) tg.disableVerticalSwipes?.();
}

export function confirmClose(on: boolean) {
  if (!tg?.isVersionAtLeast('6.2')) return;
  if (on) tg.enableClosingConfirmation();
  else tg.disableClosingConfirmation();
}

export function haptic(type: 'success' | 'error' | 'tap') {
  if (!tg?.isVersionAtLeast('6.1')) return;
  if (type === 'tap') tg.HapticFeedback.selectionChanged();
  else tg.HapticFeedback.notificationOccurred(type);
}

function parse(raw: string | null | undefined): Progress | null {
  if (!raw) return null;
  try {
    return { ...fresh(), ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

const cloud = () => (tg?.isVersionAtLeast('6.9') ? tg.CloudStorage : undefined);

export async function loadProgress(): Promise<Progress> {
  let local: Progress | null = null;
  try { local = parse(localStorage.getItem(KEY)); } catch { /* storage blocked */ }
  const storage = cloud();
  const remote = storage
    ? await new Promise<Progress | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), 3000);
        storage.getItem(KEY, (err, value) => { clearTimeout(timer); resolve(err ? null : parse(value)); });
      })
    : null;
  // keep whichever copy was saved last, so another device's progress wins when newer
  const best = [local, remote].filter((p): p is Progress => !!p).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return best ?? fresh();
}

export function saveProgress(p: Progress) {
  const raw = JSON.stringify(p);
  try { localStorage.setItem(KEY, raw); } catch { /* storage blocked */ }
  cloud()?.setItem(KEY, raw);
}
