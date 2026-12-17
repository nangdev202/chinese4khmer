import { useEffect, useRef } from 'react';
import { tg } from '../../lib/telegram';

/** The main thing to press: Telegram's own button inside Telegram, an ordinary one elsewhere. */
export function MainAction({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  const latest = useRef(onClick);
  latest.current = onClick;

  useEffect(() => {
    const button = tg?.MainButton;
    if (!button) return;
    const click = () => latest.current();
    button.setParams({ text: label, is_visible: true, is_active: !disabled, color: '#3f9d6e', text_color: '#ffffff' });
    button.onClick(click);
    return () => {
      button.offClick(click);
      button.setParams({ is_visible: false });
    };
  }, [label, disabled]);

  return tg ? null : <button className="btn" disabled={disabled} onClick={onClick}>{label}</button>;
}
