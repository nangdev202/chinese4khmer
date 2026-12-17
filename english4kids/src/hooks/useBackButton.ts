import { useEffect, useRef } from 'react';
import { tg } from '../lib/telegram';

/** Shows Telegram's back arrow while `active`. */
export function useBackButton(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    const button = tg?.isVersionAtLeast('6.1') ? tg.BackButton : undefined;
    if (!active || !button) return;
    const back = () => latest.current();
    button.onClick(back);
    button.show();
    return () => { button.offClick(back); button.hide(); };
  }, [active]);
}
