const P: Record<string, string> = {
  learn: 'M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10M10 19.5v-5h4v5',
  sounds: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  practice: 'M6 8v8M18 8v8M3.5 10.5v3M20.5 10.5v3M6 12h12',
  league: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H4.5v1.5A3 3 0 0 0 8 10.5M16 6h3.5v1.5a3 3 0 0 1-3.5 3M12 13v4M8.5 20h7M10 17h4',
  quests: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  shop: 'M5 8h14l-1 12H6L5 8ZM8.5 8V7a3.5 3.5 0 0 1 7 0v1',
  words: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5ZM12 6.5v13',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0',
  match: 'M4 4h6v2.5a1.5 1.5 0 1 1 3 0V4h7v6h-2.5a1.5 1.5 0 1 0 0 3H20v7H4V4Z',
  listen: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H5a1 1 0 0 1-1-1v-4ZM20 15h-3v5h2a1 1 0 0 0 1-1v-4Z',
  recall: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z',
  tone: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  type: 'M3 6.5h18v11H3v-11ZM7 10.5h.01M11 10.5h.01M15 10.5h.01M7 14h10',
  sentence: 'M4 5h16v11H9l-4 4v-4H4V5Z',
  play: 'M7 4.5v15l12-7.5-12-7.5Z',
  pen: 'M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1ZM14.5 6.5l3 3',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  lock: 'M6 11h12v9H6v-9ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  slow: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z',
  hash: 'M9 4 7 20M17 4l-2 16M4 9h16M3.5 15h16',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5',
  calendar: 'M4 6h16v14H4V6ZM4 10.5h16M8 3.5v4M16 3.5v4',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  food: 'M3 11h18a9 8 0 0 1-18 0ZM8 4c-1 1.5 1 2.5 0 4M12 3c-1 1.5 1 2.5 0 5M16 4c-1 1.5 1 2.5 0 4',
  building: 'M5 21V4h9v17M14 9h5v12M3 21h18M8 8h2M8 12h2M8 16h2',
  palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.5-1.2.2-2.5 1.5-2.5H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3ZM7.5 11h.01M10 7.5h.01M15 7.5h.01',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z',
  cloud: 'M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17 18H7Z',
  leaf: 'M5 19C5 10 10 5 20 4c0 10-5 15-13 15M5 19l7-7',
  plus: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5V4Z',
  plane: 'M21 4 3 11l7 2.5L12.5 21 15 14.5 21 4ZM10 13.5 21 4',
  shirt: 'M8 4 3 7.5 5.5 11 8 10v10h8V10l2.5 1L21 7.5 16 4a4 4 0 0 1-8 0Z',
  briefcase: 'M4 8h16v11H4V8ZM9 8V5h6v3M4 13h16',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM15.5 8.5l-2 5-5 2 2-5 5-2Z',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  phone: 'M8 3h8v18H8V3ZM11 18h2',
  cards: 'M5 6h10v14H5V6ZM9 3.5h10v14',
  repeat: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5',
  gift: 'M4 10h16v10H4V10ZM3 7h18v3H3V7ZM12 7v13M12 7c-1-3-5-3.5-5-1.5S10 7 12 7ZM12 7c1-3 5-3.5 5-1.5S14 7 12 7Z',
  inbox: 'M4 13l2-8h12l2 8v6H4v-6ZM4 13h5l1 2h4l1-2h5',
  hourglass: 'M7 3h10M7 21h10M8 3v3.5L12 12l-4 5.5V21M16 3v3.5L12 12l4 5.5V21',
  think: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 9.5h.01M15 9.5h.01M9 15h6',
  snow: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  cap: 'M2 9.5 12 5l10 4.5-10 4.5L2 9.5ZM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5',
  rocket: 'M12 3c4 2 6 6 5 11l-2.5 2.5h-5L7 14c-1-5 1-9 5-11ZM9.5 16.5 7 21l4-1.5M14.5 16.5 17 21l-4-1.5M12 10h.01',
  mountain: 'M2 20 9 7l4 7 3-4 6 10H2Z',
  skip: 'M5 5l8 7-8 7V5ZM13 5l8 7-8 7V5Z',
  stop: 'M6 6h12v12H6V6Z',
  paw: 'M12 20c-3 0-5-1.5-5-3.5 0-2 2-4.5 5-4.5s5 2.5 5 4.5c0 2-2 3.5-5 3.5ZM5.5 10.5h.01M9.5 6.5h.01M14.5 6.5h.01M18.5 10.5h.01',
  medal: 'M12 15a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8.5 14 7 21l5-3 5 3-1.5-7',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  streak: 'M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2.2 1.8 2.5C10.5 8.5 11 5.5 12 3Z',
  gem: 'M7 4h10l4 5-9 11L3 9l4-5ZM3 9h18M9.5 4 8 9l4 11 4-11-1.5-5',
  star: 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5Z',
  heart: 'M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.300 12 20 12 20Z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.500 1.500h-15L6 16.500ZM10 20.500h4',
  mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM16 9.500l5 5M21 9.500l-5 5',
};

export type IconName = keyof typeof P;

/** Simple line icon; colour follows the surrounding text. */
export function Icon({ name, size = 24, inline }: { name: IconName; size?: number | string; inline?: boolean }) {
  return (
    <svg className={inline ? 'icon in' : 'icon'} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

const UNIT_ICONS: Record<string, IconName> = {
  greet: 'sentence', phrases: 'sentence', questions: 'recall', interview: 'sentence',
  numbers: 'hash', bignumbers: 'coin', dates: 'calendar', time: 'slow',
  people: 'people', feelings: 'smile', personality: 'star',
  food: 'food', restaurant: 'food', cooking: 'food', taste: 'food', fruit: 'leaf',
  town: 'shop', city: 'building', hotel: 'building', home: 'learn', school: 'words',
  colors: 'palette', actions: 'bolt', hobbies: 'bolt',
  weather: 'cloud', nature: 'leaf', farm: 'leaf', animals: 'leaf',
  health: 'plus', emergency: 'plus', travel: 'plane', airport: 'plane',
  clothes: 'shirt', work: 'briefcase', business: 'briefcase', directions: 'compass',
  countries: 'globe', adjectives: 'tone', festivals: 'sparkle', phone: 'phone',
};

/** The line icon that stands for a chapter. */
export const unitIcon = (id: string): IconName => UNIT_ICONS[id] ?? 'words';

const EMOJI: Record<string, IconName> = {
  '❤': 'heart', '💎': 'gem', '🔥': 'streak', '⭐': 'star', '🌟': 'star', '💯': 'star', '🔊': 'sounds', '🐢': 'slow',
  '💪': 'practice', '🎯': 'quests', '🏆': 'league', '⚡': 'bolt', '✅': 'check', '✓': 'check', '🎉': 'sparkle', '✍': 'pen',
  '▶': 'play', '⏩': 'skip', '⏹': 'stop', '⏳': 'hourglass', '🔒': 'lock', '🎁': 'gift', '📭': 'inbox', '🤔': 'think',
  '🧊': 'snow', '🌱': 'leaf', '📘': 'words', '📚': 'words', '📖': 'words', '🎓': 'cap', '🚀': 'rocket', '🏔': 'mountain',
  '📅': 'calendar', '🐓': 'paw', '🐘': 'paw', '🐒': 'paw', '🐇': 'paw', '🥇': 'medal', '🥈': 'medal', '🥉': 'medal',
};
const PICTO = /(\p{Extended_Pictographic}\uFE0F?)/u;

/** An emoji drawn as a line icon. Anything unknown is left out. */
export function Emoji({ char, size = '1.15em' }: { char: string; size?: number | string }) {
  const name = EMOJI[char.replace(/\uFE0F/g, '')];
  return name ? <Icon name={name} size={size} inline /> : null;
}

/** Text with every emoji in it drawn as a line icon. */
export function Emojis({ text }: { text: string }) {
  return <>{text.split(PICTO).map((part, i) => (i % 2 ? <Emoji key={i} char={part} /> : part))}</>;
}
