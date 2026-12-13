import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'public', 'assets', 'modular');
const packUrl = 'https://3dassets.dev/api/v1/packs/cozy-home-interiors';
const demoUrl = 'https://3dassets.dev/api/v1/demos/cozy-home-interiors';
const characterUrl = 'https://tevy.dev/models/casual-walker/v1/lod0.glb';

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed ${response.status}: ${url}`);
  return response.json();
}
async function download(url, destination, minimum = 1000) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Asset download failed ${response.status}: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < minimum) throw new Error(`Asset appears incomplete: ${url}`);
  await writeFile(destination, bytes);
  return bytes.length;
}
function assetByTitle(assets, pattern, required = true) {
  const asset = assets.find(item => pattern.test(item.title));
  if (!asset && required) throw new Error(`Required modular asset not found: ${pattern}`);
  return asset;
}
const [demo, pack] = await Promise.all([getJson(demoUrl), getJson(packUrl)]);
const assets = pack.data.assets;
const bySlug = new Map(assets.map(asset => [asset.slug, asset]));
await mkdir(outDir, { recursive: true });

let totalBytes = 0;
for (let i = 0; i < assets.length; i++) {
  const asset = assets[i];
  totalBytes += await download(asset.cdnUrl, path.join(outDir, `${asset.slug}.glb`));
  if ((i + 1) % 20 === 0 || i === assets.length - 1) {
    console.log(`Downloaded individual models ${i + 1}/${assets.length}`);
  }
}

const placements = demo.data.scene.placements
  .filter(item => !item.asset.includes('ceiling-deck'))
  .map(item => ({ ...item, level: 0 }));

const wood = assetByTitle(assets, /^Floor Wood 2 m/i);
const wall = assetByTitle(assets, /^Wall Straight 2 m/i);
const windowWall = assetByTitle(assets, /^Wall Window 2 m/i);
const frontDoor = assetByTitle(assets, /^Wall Front Door 2 m/i);
const doorWall = assetByTitle(assets, /^Wall Door 2 m/i);
const stair = assetByTitle(assets, /^Stair Flight/i);
const rail = assetByTitle(assets, /^Stair Landing Rail 1 m/i, false);
const bed = assetByTitle(assets, /Bed/i, false);
const bedside = assetByTitle(assets, /Side Table/i, false);
const rug = assetByTitle(assets, /Living Rug/i, false);
const lamp = assetByTitle(assets, /Table Lamp/i, false);
const plant = assetByTitle(assets, /Plant Small/i, false);

const add = (asset, x, y, z, rotation = 0, level = 1) => {
  if (!asset) return;
  placements.push({ asset: asset.slug, position: [x, y, z], rotation, level });
};

// Upper floor: 12 × 8 m deck, each piece is its own GLB instance.
for (const x of [-5, -3, -1, 1, 3, 5]) {
  for (const z of [-3, -1, 1, 3]) add(wood, x, 3, z);
}
// Upper floor outer walls, with real window and entrance modules.
for (const x of [-5, -3, -1, 1, 3, 5]) {
  add(x === 1 || x === 3 ? windowWall : wall, x, 3.1, -4.1, 0);
  add(x === -1 ? frontDoor : wall, x, 3.1, 4.1, 180);
}
for (const z of [-3, -1, 1, 3]) {
  add(wall, -6.1, 3.1, z, 90);
  add(wall, 6.1, 3.1, z, 270);
}
// Two internal partitions with a proper doorway between rooms.
for (const x of [-3, -1, 1, 3]) add(x === 1 ? doorWall : wall, x, 3.1, 0, 0);
for (const z of [-3, -1, 1, 3]) add(z === 1 ? doorWall : wall, 0, 3.1, z, 90);
// The staircase rises along +X from the ground floor to the upper landing.
add(stair, 4.2, 0, 0, 0, 0);
if (rail) {
  add(rail, 4.2, 3, -0.72, 0);
  add(rail, 4.2, 3, 0.72, 0);
}
// Separate furniture pieces on the upper floor.
if (bed) {
  add(bed, -3.6, 3, -2.2, 0);
  add(bed, 2.8, 3, 2.2, 180);
}
if (bedside) {
  add(bedside, -4.8, 3, -2.2, 0);
  add(bedside, 1.7, 3, 2.2, 0);
}
if (rug) {
  add(rug, -3, 3.08, -2, 0);
  add(rug, 3, 3.08, 2, 0);
}
if (lamp) add(lamp, -4.7, 3, -3.2, 0);
if (plant) add(plant, 5.2, 3, 3.2, 0);

const characterPath = path.join(root, 'public', 'assets', 'casual-walker.glb');
const characterBytes = await download(characterUrl, characterPath, 100000);
const layout = {
  title: 'Two-storey modular house',
  license: 'CC0 1.0 Universal',
  source: demo.data.url,
  character: '/assets/casual-walker.glb',
  spawn: demo.data.spawn,
  bounds: { min: [-6.4, 0, -4.4], max: [6.4, 6.4, 4.4] },
  assetCount: assets.length,
  placements: placements.map(item => ({
    asset: item.asset,
    url: `/assets/modular/${item.asset}.glb`,
    position: item.position,
    rotation: item.rotation || 0,
    level: item.level || 0
  })),
  assetCatalog: assets.map(asset => ({
    slug: asset.slug,
    title: asset.title,
    url: `/assets/modular/${asset.slug}.glb`,
    license: asset.license?.name || 'CC0 1.0 Universal'
  }))
};
await writeFile(path.join(root, 'public', 'assets', 'modular-house-layout.json'), JSON.stringify(layout, null, 2));
console.log(`House assembled from ${placements.length} individual placements, ${assets.length} separate GLB models, plus animated character (${(characterBytes / 1024).toFixed(0)} KB). Total downloaded: ${(totalBytes / 1024 / 1024).toFixed(2)} MB.`);
