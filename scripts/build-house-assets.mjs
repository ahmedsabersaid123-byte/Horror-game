import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'public', 'assets', 'house');
const demoUrl = 'https://3dassets.dev/api/v1/demos/cozy-home-interiors';
const packUrl = 'https://3dassets.dev/api/v1/packs/cozy-home-interiors';

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed ${response.status}: ${url}`);
  return response.json();
}
async function download(url, destination) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Asset download failed ${response.status}: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1000) throw new Error(`Asset appears incomplete: ${url}`);
  await writeFile(destination, bytes);
  return bytes.length;
}

const [demo, pack] = await Promise.all([getJson(demoUrl), getJson(packUrl)]);
const scene = demo.data.scene;
const bySlug = new Map(pack.data.assets.map(asset => [asset.slug, asset]));
const unique = [...new Set(scene.placements.map(item => item.asset))];
await mkdir(outDir, { recursive: true });

let totalBytes = 0;
for (const slug of unique) {
  const asset = bySlug.get(slug);
  if (!asset?.cdnUrl) throw new Error(`Missing model in pack manifest: ${slug}`);
  const filename = `${slug}.glb`;
  totalBytes += await download(asset.cdnUrl, path.join(outDir, filename));
  console.log(`Downloaded ${asset.title}: ${(totalBytes / 1024).toFixed(0)} KB total`);
}

const layout = {
  title: demo.data.title,
  license: 'CC0 1.0 Universal',
  source: demo.data.url,
  bounds: demo.data.bounds,
  spawn: scene.spawn,
  placements: scene.placements.map(item => ({
    asset: item.asset,
    url: `/assets/house/${item.asset}.glb`,
    position: item.position,
    rotation: item.rotation
  }))
};
await writeFile(path.join(root, 'public', 'assets', 'house-layout.json'), JSON.stringify(layout, null, 2));
const twoStoreyUrl = 'https://www.innerscene.com/api/library/townhouse-duplex-unit-120-m2-on-two-storeys-f23866b6/download';
totalBytes += await download(twoStoreyUrl, path.join(root, 'public', 'assets', 'townhouse-two-storey.glb'));
console.log(`House scene ready: ${layout.placements.length} placements, ${unique.length} imported models plus complete two-storey townhouse, ${(totalBytes / 1024 / 1024).toFixed(2)} MB.`);
