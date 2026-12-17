// Downloads a free-licence photograph for each word in photo_titles.json, from the lead picture of its
// Wikipedia article. Look at every picture before shipping it, then delete bad ones and run this again
// with their words in SKIP.   node scripts/fetch_photos.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const titles = JSON.parse(readFileSync('scripts/photo_titles.json', 'utf8'));
const skip = new Set(existsSync('scripts/photo_skip.json') ? JSON.parse(readFileSync('scripts/photo_skip.json', 'utf8')) : []);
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
const api = async (params) => (await get(`https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&${new URLSearchParams(params)}`)).json();
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const plain = (html = '') => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 120);

const wanted = Object.entries(titles).filter(([word]) => !skip.has(word));
const fileOf = {};
for (const group of chunks(wanted, 40)) {
  const data = await api({ titles: group.map((g) => g[1]).join('|'), redirects: 1, prop: 'pageimages', piprop: 'name', pilicense: 'free', pilimit: 'max' });
  const moved = new Map([...(data.query.normalized ?? []), ...(data.query.redirects ?? [])].map((r) => [r.from, r.to]));
  for (const [word, title] of group) {
    let t = title;
    while (moved.has(t)) t = moved.get(t);
    const file = data.query.pages.find((p) => p.title === t)?.pageimage;
    if (file) fileOf[word] = file;
  }
  await sleep(500);
}

const info = {};
for (const group of chunks([...new Set(Object.values(fileOf))], 40)) {
  const data = await api({ titles: group.map((f) => `File:${f}`).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: 330 });
  const back = new Map((data.query.normalized ?? []).map((r) => [r.to, r.from]));
  for (const page of data.query.pages) {
    const name = (back.get(page.title) ?? page.title).replace(/^File:/, '');
    if (page.imageinfo) info[name] = page.imageinfo[0];
  }
  await sleep(500);
}

mkdirSync('public/photo', { recursive: true });
const manifest = existsSync('src/data/photos.json') ? JSON.parse(readFileSync('src/data/photos.json', 'utf8')) : {};
for (const word of skip) delete manifest[word];
for (const [word, name] of Object.entries(fileOf)) {
  const i = info[name];
  if (!i?.thumburl) continue;
  const ext = /\.(png)$/i.test(i.thumburl) ? 'png' : 'jpg';
  const file = `${word.replace(/[^a-z]+/gi, '-')}.${ext}`;
  if (!existsSync(`public/photo/${file}`)) {
    writeFileSync(`public/photo/${file}`, Buffer.from(await (await get(i.thumburl)).arrayBuffer()));
    await sleep(700);
  }
  const meta = i.extmetadata ?? {};
  manifest[word] = { file, by: plain(meta.Artist?.value) || 'Unknown', license: plain(meta.LicenseShortName?.value), source: i.descriptionurl };
}
writeFileSync('src/data/photos.json', JSON.stringify(manifest));

// the licences ask for the author and licence of each picture to be shown
const esc = (t = '') => t.replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
writeFileSync('public/credits.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Photo credits</title><link rel="icon" href="data:,">
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:640px;margin:0 auto;padding:16px}li{margin-bottom:8px}</style>
<p><a href="./">← ត្រឡប់ក្រោយ</a></p><h1>Photo credits</h1><p>Photos from Wikimedia Commons, resized. Each keeps its own licence.</p><ul>
${Object.entries(manifest).sort().map(([word, p]) => `<li><b>${esc(word)}</b>: ${esc(p.by)}, ${esc(p.license)}, <a href="${esc(p.source)}">source</a></li>`).join('\n')}
</ul>`);
console.log(Object.keys(manifest).length, 'photos; none for:', wanted.map((w) => w[0]).filter((w) => !manifest[w]).join(', ') || 'none');
