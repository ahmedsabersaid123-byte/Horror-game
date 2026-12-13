import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';

const $ = id => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x89939a);
const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.05, 250);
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
const key = new THREE.DirectionalLight(0xffe4c5, 2.5);
key.position.set(-10, 18, 12);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -15;
key.shadow.camera.right = 15;
key.shadow.camera.top = 15;
key.shadow.camera.bottom = -15;
scene.add(key);
const fill = new THREE.DirectionalLight(0xc5d9ff, 1.25);
fill.position.set(12, 9, -14);
scene.add(fill);
const roomFill = new THREE.PointLight(0xffd8a6, 28, 24, 2);
roomFill.position.set(0, 4, 0);
scene.add(roomFill);

const houseRoot = new THREE.Group();
scene.add(houseRoot);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = true;
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotate = false;
const loader = new GLTFLoader();

function frameModel(object) {
  const bounds = new THREE.Box3().setFromObject(object);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const radius = Math.max(size.length() * 0.68, 7);
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(radius * 0.95, radius * 0.75, radius * 1.15));
  camera.near = 0.05;
  camera.far = radius * 9;
  camera.updateProjectionMatrix();
  controls.minDistance = 3.5;
  controls.maxDistance = radius * 2.5;
  controls.update();
}

async function loadHouse() {
  setStatus('تحميل البيت الكامل بطابقين…');
  const gltf = await loader.loadAsync('/assets/townhouse-two-storey.glb');
  const model = gltf.scene;
  model.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      mats.forEach(material => { material.envMapIntensity = 0.9; });
    }
  });
  houseRoot.add(model);
  frameModel(model);
  $('asset-title').textContent = 'TWO STOREYS · 2 BEDROOMS · BATHROOM · KITCHEN · LIVING ROOM';
  setStatus('البيت جاهز · طابقان متصلان بسلم · اسحب للتدوير وقرّب للتفاصيل');
}

$('reset-view').addEventListener('click', () => {
  if (houseRoot.children[0]) frameModel(houseRoot.children[0]);
});
$('rotate-toggle').addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  $('rotate-toggle').classList.toggle('selected', controls.autoRotate);
});
loadHouse().catch(error => {
  console.error(error);
  setStatus('فشل تحميل موديل البيت');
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
