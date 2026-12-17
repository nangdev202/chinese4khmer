import images from '../../data/images.json';

const IMAGES: Record<string, string> = images;
// longest first, so that a joined emoji is not cut into its parts
const PATTERN = new RegExp(`(${Object.keys(IMAGES).sort((a, b) => b.length - a.length).map((e) => e.replace(/[*+?^$()|[\]\\]/g, '\\$&')).join('|')})`);

/** An emoji drawn as a 3D picture, the same on every phone. Falls back to the character itself. */
export function Emoji({ e, className = '' }: { e: string; className?: string }) {
  const file = IMAGES[e];
  return file
    ? <img className={`em ${className}`} src={`./img/${file}`} alt={e} draggable={false} decoding="async" />
    : <span className={`em-text ${className}`}>{e}</span>;
}

/** Text with its emoji swapped for pictures. */
export function RichText({ text }: { text: string }) {
  return <>{text.split(PATTERN).map((part, i) => (i % 2 ? <Emoji key={i} e={part} /> : part))}</>;
}
