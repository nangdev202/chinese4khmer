import { Icon } from './Icon';
import { wordEn } from '../data/english';
import { En, T } from '../lib/english';
import HanziWriter from 'hanzi-writer';
import { useEffect, useRef, useState } from 'react';
import type { Word } from '../data/course';
import { speak } from '../lib/speech';

/** Stroke-order animation and tracing practice. Stroke data is downloaded per character. */
export default function WriteSheet({ word, onClose }: { word: Word; onClose: () => void }) {
  const chars = [...word.zh].filter((c) => /\p{Script=Han}/u.test(c));
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const writer = useRef<HanziWriter | null>(null);

  useEffect(() => {
    const el = box.current!;
    el.replaceChildren();
    setStatus('');
    writer.current = HanziWriter.create(el, chars[index], {
      width: 240, height: 240, padding: 12, strokeColor: '#d9685f', drawingColor: '#5b93c2', drawingWidth: 24,
      onLoadCharDataError: () => setStatus('មិនអាចទាញយកអក្សរបានទេ។ សូមពិនិត្យអ៊ីនធឺណិត។'),
    });
    writer.current.animateCharacter();
    return () => writer.current?.cancelQuiz();
  }, [word.zh, index]);

  return (
    <div className="sheet" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span><b>{word.km}</b> <span className="pinyin">{word.py}</span><En text={wordEn(word.zh)} /></span>
          <button className="close" onClick={onClose} aria-label="បិទ"><Icon name="close" size={22} /></button>
        </div>
        <div className="chars">
          {chars.map((c, i) => <button key={i} className={`tile ${i === index ? 'on' : ''}`} onClick={() => setIndex(i)}>{c}</button>)}
          <button className="tile" onClick={() => speak(word.zh)} aria-label="ស្ដាប់"><Icon name="sounds" size={22} /></button>
        </div>
        <div className="grid" ref={box} />
        <p className="hint"><T>{status}</T></p>
        <button className="btn" onClick={() => writer.current?.animateCharacter()}><Icon name="play" size={18} /> <T>មើលលំដាប់គូស</T></button>
        <button
          className="btn primary"
          onClick={() => {
            setStatus('គូសតាមលំដាប់ លើប្រអប់');
            writer.current?.quiz({ onComplete: (s) => setStatus(`ចប់ហើយ! កំហុស ${s.totalMistakes} ដង`) });
          }}
        >
          <Icon name="pen" size={18} /> <T>ហាត់សរសេរ</T>
        </button>
      </div>
    </div>
  );
}
