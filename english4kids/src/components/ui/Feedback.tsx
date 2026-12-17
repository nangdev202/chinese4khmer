import { useEffect, useState } from 'react';
import { Bobo } from '../../screens/art';
import { MainAction } from './MainAction';

const PRAISE = ['ពូកែណាស់!', 'ល្អណាស់!', 'អស្ចារ្យ!', 'ត្រឹមត្រូវ!', 'Great!', 'Awesome!'];

/** Slides up once a step is solved. */
export function Continue({ onClick, note }: { onClick: () => void; note?: React.ReactNode }) {
  const [praise] = useState(() => PRAISE[Math.floor(Math.random() * PRAISE.length)]);
  return (
    <div className="sheet good" role="status">
      <div className="sheet-row">
        <Bobo size={64} mood="cheer" />
        <span className="grow"><b>{praise}</b>{note && <small>{note}</small>}</span>
      </div>
      <MainAction label="បន្ត ➡️" onClick={onClick} />
    </div>
  );
}

/** Pops up for a moment after each wrong tap; `count` is the number of mistakes so far. */
export function Oops({ count }: { count: number }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!count) return;
    setShown(true);
    const timer = setTimeout(() => setShown(false), 1300);
    return () => clearTimeout(timer);
  }, [count]);
  return shown ? (
    <div key={count} className="sheet bad" role="status">
      <div className="sheet-row"><Bobo size={56} mood="sad" /><b className="grow">មិនអីទេ សាកម្ដងទៀត!</b></div>
    </div>
  ) : null;
}

/** Cheers three or more right answers in a row. */
export function Combo({ count }: { count: number }) {
  return count >= 3 ? <div key={count} className="combo" role="status">🔥 {count} ដងជាប់គ្នា!</div> : null;
}
