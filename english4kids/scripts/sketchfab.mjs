// Downloads Sketchfab models for pets.
//   SKETCHFAB_TOKEN=xxxx npm run sketchfab -- wolf=https://sketchfab.com/3d-models/name-<uid> [pet=url ...]
//   pet = a pet id from shared/game.ts (e.g. grey_wolf_01). "list" shows the mapping, "remove <pet>" drops one.
// Only downloadable models under a licence that allows commercial use are taken (CC0, CC-BY, CC-BY-SA)
// unless you pass --allow-nc. Every model is credited in public/credits.html.
// Get a free token at https://sketchfab.com/settings#password (API token). Never commit it.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const CONFIG = 'src/data/sketchfab.json';
const CREDITS = 'public/credits.html';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const allowNc = process.argv.includes('--allow-nc');
const token = process.env.SKETCHFAB_TOKEN;
const config = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {};
const petIds = [...readFileSync('shared/game.ts', 'utf8').matchAll(/id: '([a-z0-9_]+_\d+)'/g)].map((m) => m[1]);
const OK = ['cc0', 'by', 'by-sa'];

function save() {
  writeFileSync(CONFIG, JSON.stringify(config, null, 2) + '\n');
  const rows = Object.entries(config).map(([pet, m]) => `<li><b>${pet}</b>: <a href="${m.url}">${esc(m.name)}</a> by <a href="${m.authorUrl}">${esc(m.author)}</a>, ${esc(m.license)}, via Sketchfab</li>`).join('\n');
  const block = `<!--3d-->\n<h2>3D pet models</h2><p>Models from Sketchfab. Each keeps its own licence.</p><ul>\n${rows}\n</ul>\n<!--/3d-->`;
  let html = readFileSync(CREDITS, 'utf8');
  html = /<!--3d-->[\s\S]*<!--\/3d-->/.test(html) ? html.replace(/<!--3d-->[\s\S]*<!--\/3d-->/, block) : html.includes('</body>') ? html.replace('</body>', block + '\n</body>') : html + '\n' + block + '\n';
  writeFileSync(CREDITS, html);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function api(path, auth) {
  const res = await fetch('https://api.sketchfab.com/v3' + path, { headers: auth ? { Authorization: `Token ${token}` } : {} });
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${await res.text().then((t) => t.slice(0, 120))}`);
  return res.json();
}
const uidOf = (u) => (u.match(/([0-9a-f]{32})/) || [])[1];

async function add(pet, url) {
  if (!petIds.includes(pet)) throw new Error(`unknown pet "${pet}". Pets: ${petIds.join(', ')}`);
  const uid = uidOf(url);
  if (!uid) throw new Error(`no model id in ${url} (use the model page link, it ends with 32 hex characters)`);
  const m = await api(`/models/${uid}`);
  const lic = m.license?.slug ?? 'unknown';
  console.log(`${pet}: "${m.name}" by ${m.user.displayName}, licence ${lic}, ${m.faceCount} faces, downloadable=${m.isDownloadable}`);
  if (!m.isDownloadable) throw new Error('the author has not enabled download for this model');
  if (!OK.includes(lic) && !(allowNc && lic.startsWith('by-nc'))) throw new Error(`licence "${lic}" is not allowed (needs CC0, CC-BY or CC-BY-SA; --allow-nc for non-commercial)`);
  if (m.faceCount > 150000) console.log('  warning: heavy model, it may be slow on phones');
  const dl = await api(`/models/${uid}/download`, true);
  const pick = dl.glb ?? dl.gltf;
  if (!pick) throw new Error('no glb/gltf in the download response');
  const dir = `public/models/${pet}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const bin = Buffer.from(await (await fetch(pick.url)).arrayBuffer());
  let file;
  if (dl.glb) {
    writeFileSync(`${dir}/model.glb`, bin);
    file = `models/${pet}/model.glb`;
  } else {
    writeFileSync(`${dir}/m.zip`, bin);
    execFileSync('unzip', ['-q', '-o', `${dir}/m.zip`, '-d', dir]);
    rmSync(`${dir}/m.zip`);
    file = `models/${pet}/scene.gltf`;
  }
  config[pet] = { file, name: m.name, author: m.user.displayName, authorUrl: m.user.profileUrl, url: m.viewerUrl, license: m.license?.label ?? lic };
  save();
  console.log(`  saved ${file} (${(bin.length / 1048576).toFixed(1)} MB). Look at it in the app; set "scale" or "yaw" in ${CONFIG} to adjust.`);
}

if (args[0] === 'list' || !args.length) {
  console.log(Object.keys(config).length ? config : 'No Sketchfab models yet.', '\nPets:', petIds.join(', '));
} else if (args[0] === 'remove') {
  for (const p of args.slice(1)) { delete config[p]; rmSync(`public/models/${p}`, { recursive: true, force: true }); }
  save();
} else {
  if (!token) { console.error('Set SKETCHFAB_TOKEN first (https://sketchfab.com/settings#password).'); process.exit(1); }
  for (const a of args) {
    const [pet, ...rest] = a.split('=');
    try { await add(pet, rest.join('=')); } catch (e) { console.error(`  FAILED ${pet}: ${e.message}`); }
  }
}
