import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createTree, SPECIES_IDS } from "canopyforge";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c7d4);
scene.fog = new THREE.Fog(0xb9c7d4, 70, 260);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600);
camera.position.set(0, 7, 40);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 8.5, 0);
controls.maxPolarAngle = 1.55;
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xdbe8f7, 0x7a6b52, 2.2));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
sun.position.set(14, 34, 22);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 90 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.03;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x6f6a4f }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 62 : 38; // room for the whole tree on a phone
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
resize();

const form = document.querySelector("form").elements;
const busy = document.querySelector(".busy");
for (const id of SPECIES_IDS) form.species.add(new Option(id.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`), id));

let tree = null;

function setWind() {
  const strength = Number(form.wind.value);
  form.speed.value = `${strength} m/s`;
  tree?.setWind({ direction: [1, 0, 0.25], strength });
}

// Growing takes a moment and keeps the page busy, so let the browser show the message first.
function plant() {
  busy.hidden = false;
  setTimeout(() => {
    tree?.dispose();
    tree = createTree({ species: form.species.value, quality: "medium" });
    scene.add(tree.object);
    setWind();
    frameTree(tree.result.height);
    busy.hidden = true;
  }, 50);
}

function frameTree(height) {
  const far = Math.max(4, height * 2.3);
  controls.target.set(0, height * 0.5, 0);
  camera.position.set(0, height * 0.42 + 0.5, far);
}

form.species.addEventListener("change", plant);
form.wind.addEventListener("input", setWind);
form.grow.addEventListener("click", () => tree?.playGrowth(8)); // years per second
plant();

let last = 0;
renderer.setAnimationLoop((ms) => {
  const dt = (ms - last) / 1000;
  last = ms;
  controls.update();
  tree?.update(dt);
  renderer.render(scene, camera);
});
