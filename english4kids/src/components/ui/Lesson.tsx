import { useEffect, useState, type ReactNode } from 'react';
import { Bobo } from '../../screens/art';
import { Continue } from './Feedback';
import { MainAction } from './MainAction';

export type Result = 'good' | 'bad' | null;

/** Close button and progress bar, asking before a half-done lesson is thrown away. */
export function LessonTop({ done, total, onExit }: { done: number; total: number; onExit: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <header>
      <button className="quit" onClick={() => (done ? setAsking(true) : onExit())} aria-label="ចាកចេញ">✕</button>
      <div className="bar" role="progressbar" aria-valuenow={done} aria-valuemax={total}><i style={{ width: `${(done / total) * 100}%` }} /></div>
      {asking && (
        <div className="shade">
          <div className="sheet ask-quit" role="alertdialog" aria-label="ចាកចេញ?">
            <Bobo size={90} mood="sad" />
            <b>ចាកចេញមែនទេ?</b>
            <small>ការរៀនក្នុងមេរៀននេះនឹងបាត់។</small>
            <button className="btn" onClick={() => setAsking(false)}>រៀនបន្ត</button>
            <button className="link danger" onClick={onExit}>ចាកចេញ</button>
          </div>
        </div>
      )}
    </header>
  );
}

/** A heading with Bobo saying the question. */
export function Ask({ title, mood = 'idle', children }: { title: string; mood?: 'idle' | 'cheer' | 'sad'; children: ReactNode }) {
  return (
    <>
      <h2 className="ask-title">{title}</h2>
      <div className="speaker">
        <Bobo size={104} mood={mood} />
        <div className="speech">{children}</div>
      </div>
    </>
  );
}

/** A large answer with its number; the same number on a keyboard picks it. */
export function Option({ n, state, disabled, onClick, label, children }: {
  n: number; state: 'idle' | 'picked' | 'good' | 'bad'; disabled: boolean; onClick: () => void; label?: string; children: ReactNode;
}) {
  useEffect(() => {
    if (disabled) return;
    const key = (e: KeyboardEvent) => { if (e.key === String(n)) onClick(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  return (
    <button className={`option ${state}`} aria-label={label} aria-pressed={state === 'picked'} disabled={disabled} onClick={onClick}>
      <kbd>{n}</kbd>
      {children}
    </button>
  );
}

/** Skip and Check, then the green or red panel with Continue. */
export function CheckBar({ ready, result, answer, note, onCheck, onSkip, onContinue }: {
  ready: boolean; result: Result; answer: ReactNode; note?: ReactNode; onCheck: () => void; onSkip: () => void; onContinue: () => void;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // a focused button already answers Enter by itself
      if (e.key !== 'Enter' || (e.target as Element).tagName === 'BUTTON') return;
      if (result) onContinue();
      else if (ready) onCheck();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (result === 'good') return <Continue onClick={onContinue} note={note} />;
  if (result === 'bad') {
    return (
      <div className="sheet bad stay" role="status">
        <div className="sheet-row">
          <Bobo size={64} mood="sad" />
          <span className="grow"><b>ចម្លើយត្រឹមត្រូវ៖</b><span className="answer">{answer}</span>{note && <small>{note}</small>}</span>
        </div>
        <MainAction label="យល់ហើយ" onClick={onContinue} />
      </div>
    );
  }
  return (
    <div className="check">
      <button className="skip" onClick={onSkip}>រំលង</button>
      <MainAction label="✔️ ពិនិត្យ" disabled={!ready} onClick={onCheck} />
    </div>
  );
}
