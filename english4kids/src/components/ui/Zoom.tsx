import { useEffect } from 'react';
import { useZoom } from '../../store/zoomStore';

/** A magnifying glass. */
export function Icon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
      <circle cx="10.5" cy="10.5" r="6.5" /><path d="m20 20-4.8-4.8M10.5 8v5M8 10.5h5" />
    </svg>
  );
}

/** A photo filling the screen; a tap anywhere, or Escape, closes it. */
export function ZoomView() {
  const { photo, close } = useZoom();
  useEffect(() => {
    if (!photo) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [photo, close]);
  if (!photo) return null;
  return (
    <div className="zoom-view" role="dialog" aria-label={photo.word || 'photo'} onClick={close}>
      <img src={photo.src} alt={photo.word} draggable={false} />
      {photo.word && <b>{photo.word}</b>}
      <span className="zoom-close" aria-hidden>✕</span>
    </div>
  );
}
