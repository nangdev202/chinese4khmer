import { useState } from 'react';
import { useTimelineStore } from '../store/useTimelineStore';
import { Button } from './ui/Button';
import { SpeedCurveEditor } from './inspector/SpeedCurveEditor';
import { KeyframeInspector } from './inspector/KeyframeInspector';
import { ChromaKeySection } from './inspector/ChromaKeySection';
import { MaskingSection } from './inspector/MaskingSection';
import { ProxyPanel } from './ProxyPanel';
import { AudioPanel } from './AudioPanel';
import { TextPanel } from './TextPanel';
import { AdjustmentPanel } from './AdjustmentPanel';

type Tab = 'Video' | 'Text' | 'Audio' | 'Speed';
type TransformKey = 'x' | 'y' | 'scale' | 'rotation' | 'opacity';
const fields: [TransformKey, string, number, string][] = [['scale', 'Scale', 100, '%'], ['x', 'Position X', 1, 'px'], ['y', 'Position Y', 1, 'px'], ['rotation', 'Rotation', 1, '°'], ['opacity', 'Opacity', 100, '%']];

export function Inspector() {
  const clip = useTimelineStore(s => s.clips.find(c => c.id === s.selectedClipId));
  const update = useTimelineStore(s => s.updateTransform);
  const addClip = useTimelineStore(s => s.addClip);
  const [chosen, setTab] = useState<Tab>('Video');
  const [captionError, setCaptionError] = useState('');
  if (!clip) return <aside className="inspector"><div className="inspector-head">Properties</div><div className="empty-inspector">Select a clip to edit its properties.</div></aside>;

  const tabs: Tab[] = clip.type === 'audio' ? ['Audio', 'Speed'] : clip.type === 'text' ? ['Text', 'Video'] : ['Video', 'Audio', 'Speed'];
  const tab = tabs.includes(chosen) ? chosen : tabs[0];
  const visual = clip.type === 'video' || clip.type === 'overlay';

  const captions = async () => {
    if (!window.kdmv) return setCaptionError('Captions work only in the desktop app.');
    try {
      const result = await window.kdmv.generateCaptions({ src: clip.src });
      for (const segment of result.segments) {
        const duration = Math.max(0.1, segment.end - segment.start);
        addClip({ trackId: 'text-1', type: 'text', src: '', startTime: clip.startTime + segment.start, duration, inPoint: 0, outPoint: duration,
          transform: { x: 0, y: 140, scale: 1, rotation: 0, opacity: 1 }, name: segment.text, color: '#345e7d' });
      }
      setCaptionError('');
    } catch (error) { setCaptionError(`Could not generate captions. ${error instanceof Error ? error.message : error}`); }
  };

  return <aside className="inspector">
    <div className="inspector-head"><span>Properties</span><span className="clip-badge">{clip.type}</span></div>
    <div className="inspector-tabs">{tabs.map(t => <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'Video' && <>
      <section className="inspector-section"><label>Transform</label>{fields.map(([key, label, factor, suffix]) =>
        <div className="field" key={key}><span>{label}</span>
          <input type="number" value={Math.round(clip.transform[key] * factor * 100) / 100} onChange={e => update(clip.id, { [key]: Number(e.target.value) / factor })} />
          <small>{suffix}</small></div>)}</section>
      {visual && <><AdjustmentPanel clipId={clip.id} /><ChromaKeySection clipId={clip.id} /><MaskingSection clipId={clip.id} /><ProxyPanel /></>}
      <KeyframeInspector clipId={clip.id} />
    </>}
    {tab === 'Text' && <TextPanel clipId={clip.id} />}
    {tab === 'Audio' && <><AudioPanel clipId={clip.id} />
      <section className="inspector-section"><Button onClick={() => void captions()}>Generate captions</Button>{captionError && <p className="proxy-error">{captionError}</p>}</section></>}
    {tab === 'Speed' && <SpeedCurveEditor clipId={clip.id} />}
  </aside>;
}
