import { Icon } from './Icon';
import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Word } from '../data/course';

// loaded only when first opened, to keep the start-up download small
const WriteSheet = lazy(() => import('./WriteSheet'));

export function WriteButton({ word }: { word: Word }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="សរសេរ"><Icon name="pen" size={22} /></button>
      {open && createPortal(<Suspense fallback={null}><WriteSheet word={word} onClose={() => setOpen(false)} /></Suspense>, document.body)}
    </>
  );
}
