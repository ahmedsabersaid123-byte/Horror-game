import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x89949b);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 300);
camera.position.set(16, 12, 18);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.45;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe5efff, 0x777064, 2.0));
const keyLight = new THREE.DirectionalLight(0xffe4c1, 2.4);
keyLight.position.set(-12, 20, 15);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -18;
keyLight.shadow.camera.right = 18;
keyLight.shadow.camera.top = 18;
keyLight.shadow.camera.bottom = -18;
keyLight.shadow.bias = -0.0002;
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xc4d9ff, 1.15);
fillLight.position.set(14, 9, -12);
scene.add(fillLight);
const frontFill = new THREE.DirectionalLight(0xfff0db, 0.75);
frontFill.position.set(0, 6, 18);
scene.add(frontFill);

const modelRoot = new THREE.Group();
scene.add(modelRoot);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = true;
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.45;

const assets = {
  interior: { url: '/assets/cutaway-house-interior.glb', label: 'TWO-STOREY INTERIOR', scale: 6 },
  exterior: { url: '/assets/abandoned-mansion.glb', label: 'MANSION EXTERIOR', scale: 7 },
  bedroom: { url: '/assets/abandoned-room-interior.glb', label: 'ROOM DETAIL', scale: 5.5 }
};
const cache = new Map();
const loader = new GLTFLoader();
let current = 'interior';
let loadToken = 0;

function fitCamera(object) {
  const bounds = new THREE.Box3().setFromObject(object);
  const center = bounds.getCenter(new THREE.Vector3());
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 1);
  controls.target.copy(center);
  camera.near = Math.max(0.05, radius / 150);
  camera.far = radius * 30;
  camera.position.copy(center).add(new THREE.Vector3(radius * 1.25, radius * 0.78, radius * 1.55));
  camera.updateProjectionMatrix();
  controls.minDistance = radius * 0.7;
  controls.maxDistance = radius * 5;
  controls.update();
}

function setStatus(text) {
  $('status').textContent = text;
}

async function showAsset(key) {
  current = key;
  const token = ++loadToken;
  $('asset-title').textContent = assets[key].label;
  document.querySelectorAll('[data-asset]').forEach((button) => {
    button.classList.toggle('selected', button.dataset.asset === key);
  });
  setStatus('LOADING 3D MODEL…');
  controls.autoRotate = false;
  modelRoot.clear();

  try {
    let model = cache.get(key);
    if (!model) {
      const gltf = await new Promise((resolve, reject) => {
        loader.load(
          assets[key].url,
          resolve,
          (event) => {
            if (token === loadToken && event.total) {
              const pct = Math.round((event.loaded / event.total) * 100);
              setStatus('LOADING MODEL ' + pct + '%');
            }
          },
          reject
        );
      });
      model = gltf.scene;
      model.scale.setScalar(assets[key].scale);
      model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.material) {
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach((material) => {
            material.envMapIntensity = 1;
            material.needsUpdate = true;
          });
        }
      });
      cache.set(key, model);
    }
    if (token !== loadToken) return;
    modelRoot.add(model);
    fitCamera(model);
    setStatus('MODEL READY · DRAG TO ROTATE · PINCH TO ZOOM');
    controls.autoRotate = true;
  } catch (error) {
    if (token !== loadToken) return;
    setStatus('MODEL LOAD FAILED — CHECK ASSET DOWNLOAD');
    $('error-detail').textContent = String(error);
    $('error-panel').classList.remove('hidden');
  }
}

document.querySelectorAll('[data-asset]').forEach((button) => {
  button.addEventListener('click', () => showAsset(button.dataset.asset));
});
$('reset-view').addEventListener('click', () => {
  if (modelRoot.children[0]) fitCamera(modelRoot.children[0]);
});
$('rotate-toggle').addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  $('rotate-toggle').classList.toggle('selected', controls.autoRotate);
});
renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; });
showAsset('interior');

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
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
});
window.addEventListener('error', (event) => {
  $('error-detail').textContent = event.message;
  $('error-panel').classList.remove('hidden');
});
