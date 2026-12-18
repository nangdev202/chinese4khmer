import { useEffect, useState } from 'react';
import { Emoji } from '../../components/ui/Emoji';

/** The picture on a pet card: its emoji at first, then a 3D picture once that is ready. */
export function PetCardArt({ id, icon, color }: { id: string; icon: string; color: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    import('./previews').then((m) => m.preview(id)).then((url) => { if (alive && url) setSrc(url); }, () => {});
    return () => { alive = false; };
  }, [id]);
  return (
    <span className={`pet-card-art ${src ? 'has-3d' : ''}`} style={{ background: `linear-gradient(145deg, ${color}, #fff)` }}>
      {src ? <img className="pet-preview" src={src} alt="" draggable={false} /> : <Emoji e={icon} />}
    </span>
  );
}
