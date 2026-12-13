import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import './style.css';

const $ = id => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x89939a);
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 180);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xeaf1ff, 0x777064, 1.9));
const keyLight = new THREE.DirectionalLight(0xffe4c5, 2.0);
keyLight.position.set(-10, 18, 12);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xc5d9ff, 1.15);
fillLight.position.set(12, 9, -14);
scene.add(fillLight);
const ambientInterior = new THREE.PointLight(0xffd8a6, 18, 24, 2);
ambientInterior.position.set(0, 4, 0);
scene.add(ambientInterior);

const houseRoot = new THREE.Group();
scene.add(houseRoot);
const loader = new GLTFLoader();
// KTX2 textures must be registered before any GLB is loaded.
const ktx2Loader = new KTX2Loader()
  .setTranscoderPath('/basis/')
  .detectSupport(renderer);
loader.setKTX2Loader(ktx2Loader);
const modelCache = new Map();
const doorTargets = [];
const wallColliders = [];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

let player = null;
let character = null;
let mixer = null;
let idleAction = null;
let walkAction = null;
let activeAction = null;
let floorY = 0;
let playerYaw = Math.PI;
let cameraYaw = Math.PI;
let cameraPitch = 0.34;
let houseBounds = { minX: -5.7, maxX: 5.7, minZ: -3.7, maxZ: 3.7 };
const clock = new THREE.Clock();

const sticks = {
  move: { x: 0, y: 0, active: false, id: null },
  look: { x: 0, y: 0, active: false, id: null }
};

function setStatus(message) { $('status').textContent = message; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function bindStick(kind, zoneId, knobId) {
  const zone = $(zoneId);
  const knob = $(knobId);
  const stick = sticks[kind];
  const maxRadius = 43;
  function update(event) {
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const length = Math.hypot(dx, dy);
    if (length > maxRadius) {
      dx = dx / length * maxRadius;
      dy = dy / length * maxRadius;
    }
    stick.x = dx / maxRadius;
    stick.y = dy / maxRadius;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
  zone.addEventListener('pointerdown', event => {
    event.preventDefault();
    stick.active = true;
    stick.id = event.pointerId;
    zone.setPointerCapture(event.pointerId);
    update(event);
  });
  zone.addEventListener('pointermove', event => {
    if (!stick.active || stick.id !== event.pointerId) return;
    event.preventDefault();
    update(event);
  });
  const release = event => {
    if (!stick.active || (event && stick.id !== event.pointerId)) return;
    stick.active = false;
    stick.id = null;
    stick.x = 0;
    stick.y = 0;
    knob.style.transform = 'translate(0px,0px)';
  };
  zone.addEventListener('pointerup', release);
  zone.addEventListener('pointercancel', release);
  zone.addEventListener('lostpointercapture', release);
}
bindStick('move', 'move-stick', 'move-knob');
bindStick('look', 'look-stick', 'look-knob');

async function loadAsset(slug) {
  if (!modelCache.has(slug)) {
    const gltf = await loader.loadAsync(`/assets/modular/${slug}.glb`);
    modelCache.set(slug, gltf);
  }
  return modelCache.get(slug);
}

function prepareModel(model) {
  model.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach(material => { material.envMapIntensity = 0.8; });
    }
  });
}

function addPlacement(placement, sourceScene) {
  const root = new THREE.Group();
  const model = sourceScene.clone(true);
  prepareModel(model);
  root.add(model);
  root.position.set(...placement.position);
  root.rotation.y = THREE.MathUtils.degToRad(placement.rotation || 0);
  root.userData.asset = placement.asset;
  houseRoot.add(root);

  const slug = placement.asset;
  if (slug.includes('wall-') && !slug.includes('wall-door') &&
      !slug.includes('front-door') && !slug.includes('patio-slider')) {
    const box = new THREE.Box3().setFromObject(root);
    wallColliders.push(box);
  }
  if (slug.includes('wall-door') || slug.includes('front-door') || slug.includes('patio-slider')) {
    let pivot = null;
    root.traverse(node => {
      if (!pivot && /door|slider|leaf/i.test(node.name) && node.children.length > 0) pivot = node;
    });
    if (pivot) {
      doorTargets.push({ root, pivot, closed: pivot.rotation.y, open: false, target: pivot.rotation.y });
    }
  }
  return root;
}

function findClip(clips, regex) {
  return clips.find(clip => regex.test(clip.name));
}

function setCharacterMotion(moving) {
  const next = moving ? walkAction : idleAction;
  if (!next || activeAction === next) return;
  if (activeAction) activeAction.fadeOut(0.18);
  next.reset().fadeIn(0.18).play();
  activeAction = next;
}

async function loadPlayer(layout) {
  const gltf = await loader.loadAsync(layout.character || '/assets/casual-walker.glb');
  character = gltf.scene;
  prepareModel(character);
  player = new THREE.Group();
  player.add(character);
  player.position.set(...layout.spawn.position);
  playerYaw = THREE.MathUtils.degToRad(layout.spawn.yaw || 180);
  cameraYaw = playerYaw;
  player.rotation.y = playerYaw;
  scene.add(player);

  mixer = new THREE.AnimationMixer(character);
  const idleClip = findClip(gltf.animations, /idle/i);
  const walkClip = findClip(gltf.animations, /walk/i);
  const lookClip = findClip(gltf.animations, /look.?around/i);
  idleAction = idleClip ? mixer.clipAction(idleClip) : null;
  walkAction = walkClip ? mixer.clipAction(walkClip) : null;
  if (idleAction) {
    idleAction.play();
    activeAction = idleAction;
  }
  if (lookClip && idleAction) {
    const look = mixer.clipAction(lookClip);
    $('look-hint').textContent = 'تحريك الكاميرا بالعصاية اليمنى';
    look.clampWhenFinished = true;
  }
}

async function buildHouse() {
  setStatus('تحميل قطع البيت المنفصلة…');
  const response = await fetch('/assets/modular-house-layout.json');
  if (!response.ok) throw new Error('ملف تخطيط البيت غير موجود');
  const layout = await response.json();
  const unique = [...new Set(layout.placements.map(item => item.asset))];
  let loaded = 0;
  const loadedModels = new Map();
  await Promise.all(unique.map(async slug => {
    loadedModels.set(slug, await loadAsset(slug));
    loaded++;
    setStatus(`تحميل موديلات البيت ${loaded}/${unique.length}…`);
  }));

  for (const placement of layout.placements) {
    const source = loadedModels.get(placement.asset);
    addPlacement(placement, source.scene);
  }
  houseRoot.updateMatrixWorld(true);
  await loadPlayer(layout);
  setStatus(`بيت من طابقين · ${layout.assetCount} موديل منفصل · حرّك العصا اليسرى للمشي`);
  $('asset-title').textContent = 'MODULAR HOUSE · TWO FLOORS · ANIMATED PLAYER';
}

function blockedAt(x, z, y) {
  const playerBox = new THREE.Box3(
    new THREE.Vector3(x - 0.26, y + 0.08, z - 0.26),
    new THREE.Vector3(x + 0.26, y + 1.62, z + 0.26)
  );
  return wallColliders.some(box => box.intersectsBox(playerBox));
}

function updateMovement(delta) {
  if (!player) return;
  const move = sticks.move;
  const magnitude = Math.hypot(move.x, move.y);
  const moving = magnitude > 0.12;
  setCharacterMotion(moving);

  if (sticks.look.active) {
    cameraYaw -= sticks.look.x * delta * 2.1;
    cameraPitch = clamp(cameraPitch + sticks.look.y * delta * 1.25, 0.12, 0.82);
  }

  if (!moving) return;
  const forward = -move.y;
  const strafe = move.x;
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  const dx = (sin * forward + cos * strafe) * 2.05 * delta;
  const dz = (cos * forward - sin * strafe) * 2.05 * delta;
  const nextX = clamp(player.position.x + dx, houseBounds.minX, houseBounds.maxX);
  const nextZ = clamp(player.position.z + dz, houseBounds.minZ, houseBounds.maxZ);

  const stairZone = Math.abs(nextZ) < 0.72 && nextX > 1.5 && nextX < 5.8;
  let nextFloor = floorY;
  if (stairZone) {
    nextFloor = 3 * clamp((nextX - 1.6) / 4.0, 0, 1);
  } else if (nextX < 1.4 && floorY < 1.5) {
    nextFloor = 0;
  } else if (nextX > 5.8 && floorY > 1.5) {
    nextFloor = 3;
  }

  if (!blockedAt(nextX, nextZ, nextFloor)) {
    player.position.x = nextX;
    player.position.z = nextZ;
    floorY = nextFloor;
    player.position.y = floorY;
  }
  playerYaw = Math.atan2(dx, dz);
  player.rotation.y = playerYaw;
}

function updateCamera(delta) {
  if (!player) return;
  const distance = 4.2;
  const horizontal = Math.cos(cameraPitch) * distance;
  const desired = new THREE.Vector3(
    player.position.x - Math.sin(cameraYaw) * horizontal,
    player.position.y + 1.55 + Math.sin(cameraPitch) * distance,
    player.position.z - Math.cos(cameraYaw) * horizontal
  );
  const alpha = 1 - Math.exp(-7 * delta);
  camera.position.lerp(desired, alpha);
  const target = new THREE.Vector3(player.position.x, player.position.y + 1.25, player.position.z);
  camera.lookAt(target);
}

function handleDoorTap(event) {
  if (!player) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(doorTargets.map(item => item.root), true);
  if (!hits.length) return;
  let owner = hits[0].object;
  while (owner && !doorTargets.some(item => item.root === owner)) owner = owner.parent;
  const target = doorTargets.find(item => item.root === owner);
  if (target) {
    target.open = !target.open;
    target.target = target.closed + (target.open ? -1.25 : 0);
    setStatus(target.open ? 'الباب اتفتح' : 'الباب اتقفل');
  }
}
renderer.domElement.addEventListener('pointerdown', handleDoorTap);

$('reset-view').addEventListener('click', () => {
  if (!player) return;
  cameraYaw = playerYaw;
  cameraPitch = 0.34;
});
$('look-hint').addEventListener('click', () => {
  if (!player) return;
  cameraYaw = playerYaw;
  cameraPitch = 0.34;
});

buildHouse().catch(error => {
  console.error(error);
  setStatus('فشل تحميل البيت أو الشخصية');
  $('error-detail').textContent = String(error);
  $('error-panel').classList.remove('hidden');
});
window.addEventListener('unhandledrejection', event => {
  console.error('Asset loading rejection:', event.reason);
  $('error-detail').textContent = String(event.reason);
  $('error-panel').classList.remove('hidden');
});

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  updateMovement(delta);
  updateCamera(delta);
  if (mixer) mixer.update(delta);
  for (const door of doorTargets) {
    const diff = door.target - door.pivot.rotation.y;
    door.pivot.rotation.y += diff * Math.min(1, delta * 7);
  }
  renderer.render(scene, camera);
}

animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
});
window.addEventListener('error', event => {
  $('error-detail').textContent = event.message;
  $('error-panel').classList.remove('hidden');
});
