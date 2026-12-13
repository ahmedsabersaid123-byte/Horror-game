import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x879096);

const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.05, 250);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xeaf1ff, 0x777064, 2.1));
const sun = new THREE.DirectionalLight(0xffe5c7, 2.2);
sun.position.set(-10, 18, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -18;
sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18;
sun.shadow.camera.bottom = -18;
scene.add(sun);
const fill = new THREE.DirectionalLight(0xc6d9ff, 1.1);
fill.position.set(12, 10, -14);
scene.add(fill);
const interiorFill = new THREE.PointLight(0xffd8a3, 32, 22, 2);
interiorFill.position.set(0, 2.4, 0);
scene.add(interiorFill);

const house = new THREE.Group();
scene.add(house);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = true;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotate = false;
controls.target.set(0, 1.3, 0);

const loader = new GLTFLoader();
const modelCache = new Map();
let sceneBounds = null;

function fitHouse() {
  if (!sceneBounds) return;
  const min = new THREE.Vector3(...sceneBounds.min);
  const max = new THREE.Vector3(...sceneBounds.max);
  const center = min.clone().add(max).multiplyScalar(0.5);
  const size = max.clone().sub(min);
  const radius = Math.max(size.length() * 0.62, 8);
  controls.target.set(center.x, Math.max(1.2, center.y + 0.4), center.z);
  camera.position.copy(controls.target).add(new THREE.Vector3(radius * 0.95, radius * 0.72, radius * 1.15));
  camera.near = 0.05;
  camera.far = radius * 8;
  camera.updateProjectionMatrix();
  controls.minDistance = 4;
  controls.maxDistance = radius * 2.4;
  controls.update();
}

function setStatus(message) { $('status').textContent = message; }

async function buildHouse() {
  setStatus('تحميل مخطّط البيت والموديلات…');
  const response = await fetch('/assets/house-layout.json');
  if (!response.ok) throw new Error('House layout file is missing');
  const layout = await response.json();
  sceneBounds = layout.bounds;

  const unique = [...new Set(layout.placements.map(item => item.asset))];
  let loaded = 0;
  await Promise.all(unique.map(async (slug) => {
    const gltf = await loader.loadAsync(`/assets/house/${slug}.glb`);
    const source = gltf.scene;
    source.traverse(node => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material) {
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach(material => { material.envMapIntensity = 0.8; });
      }
    });
    modelCache.set(slug, source);
    loaded++;
    setStatus(`تحميل الموديلات ${loaded}/${unique.length}…`);
  }));

  for (const item of layout.placements) {
    const model = modelCache.get(item.asset).clone(true);
    model.position.set(...item.position);
    model.rotation.y = THREE.MathUtils.degToRad(item.rotation || 0);
    house.add(model);
  }

  fitHouse();
  setStatus(`البيت جاهز · ${layout.placements.length} قطعة مركّبة · اسحب للتدوير وقرّب للتفاصيل`);
  $('asset-title').textContent = 'COMPLETE HOUSE · WALLS · FLOORS · CEILING · FURNITURE · RUGS';
}

$('reset-view').addEventListener('click', fitHouse);
$('rotate-toggle').addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  $('rotate-toggle').classList.toggle('selected', controls.autoRotate);
});

buildHouse().catch(error => {
  console.error(error);
  setStatus('فشل تحميل البيت الكامل');
  $('error-detail').textContent = String(error);
  $('error-panel').classList.remove('hidden');
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
});
window.addEventListener('error', event => {
  $('error-detail').textContent = event.message;
  $('error-panel').classList.remove('hidden');
});
