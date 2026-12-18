// Downloads every photo in src/data/photos.json again at a larger size, from the same Wikimedia Commons file,
// so the pictures stay sharp on high-resolution phones.   node scripts/upgrade_photos.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const WIDTH = 720;
const HEADERS = { 'user-agent': 'kids-learning-app-image-fetcher/1.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res;
    await sleep(3000 * (i + 1));
  }
  throw new Error(`failed: ${url}`);
}
const manifest = JSON.parse(readFileSync('src/data/photos.json', 'utf8'));
const nameOf = (source) => decodeURIComponent(source.split('/wiki/File:')[1] ?? '').replace(/_/g, ' ');
const entries = Object.entries(manifest).filter(([, p]) => p.source?.includes('/wiki/File:'));
const failed = [];
for (let i = 0; i < entries.length; i += 30) {
  const group = entries.slice(i, i + 30);
  const params = new URLSearchParams({ format: 'json', formatversion: 2, action: 'query', prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: WIDTH, titles: group.map(([, p]) => `File:${nameOf(p.source)}`).join('|') });
  const data = await (await get(`https://commons.wikimedia.org/w/api.php?${params}`)).json();
  const norm = new Map((data.query.normalized ?? []).map((n) => [n.from, n.to]));
  const byTitle = new Map(data.query.pages.map((pg) => [pg.title, pg.imageinfo?.[0]]));
  for (const [word, p] of group) {
    const title = `File:${nameOf(p.source)}`;
    const info = byTitle.get(norm.get(title) ?? title);
    const url = info && (info.thumbwidth < info.width ? info.thumburl : info.url);
    if (!url) { failed.push(word); continue; }
    const ext = /\.png$/i.test(url) ? 'png' : 'jpg';
    const file = `${word.replace(/[^a-z]+/gi, '-')}.${ext}`;
    try {
      writeFileSync(`public/photo/${file}`, Buffer.from(await (await get(url)).arrayBuffer()));
      manifest[word].file = file;
    } catch { failed.push(word); }
    await sleep(600);
  }
  console.log(Math.min(i + 30, entries.length), '/', entries.length);
}
writeFileSync('src/data/photos.json', JSON.stringify(manifest));
console.log('could not upgrade:', failed.join(', ') || 'none');
