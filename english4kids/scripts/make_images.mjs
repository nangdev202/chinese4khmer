// Copies a 3D picture for every emoji the app shows into public/img.
// Pictures: Microsoft Fluent Emoji (MIT), from the @lobehub/fluent-emoji-3d package.
//   npm run images
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = 'node_modules/@lobehub/fluent-emoji-3d/assets';
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [join(dir, e.name)] : []);

// keycaps, flags, then everything pictographic, including joined sequences
const EMOJI = /[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*)*/gu;

const found = new Set([...files('src'), ...files('shared')].flatMap((f) => readFileSync(f, 'utf8').match(EMOJI) ?? []));
const name = (emoji, keepVariation) => [...emoji].map((c) => c.codePointAt(0).toString(16).padStart(4, '0')).filter((h) => keepVariation || h !== 'fe0f').join('-') + '.webp';

rmSync('public/img', { recursive: true, force: true });
mkdirSync('public/img', { recursive: true });
const manifest = {};
const missing = [];
for (const emoji of [...found].sort()) {
  const bare = emoji.replace(/\uFE0F/g, '');
  const file = [name(emoji, true), name(emoji, false), name(bare + '\uFE0F', true)].find((f) => existsSync(join(SOURCE, f)));
  if (!file) { missing.push(emoji); continue; }
  copyFileSync(join(SOURCE, file), join('public/img', file));
  manifest[emoji] = file;
}
writeFileSync('src/data/images.json', JSON.stringify(manifest));
console.log(Object.keys(manifest).length, 'pictures; no picture for:', missing.join(' ') || 'none');
