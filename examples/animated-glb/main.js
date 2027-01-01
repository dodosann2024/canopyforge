import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { defaultParams, growTree } from "canopyforge/core";
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c7d4);
scene.fog = new THREE.Fog(0xb9c7d4, 60, 240);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = 1.55;
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xdbe8f7, 0x7a6b52, 2.4));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
sun.position.set(14, 26, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 16, bottom: -14 });
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0x6f6a4f }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const form = document.querySelector("form").elements;
const busy = document.querySelector(".busy");
const loader = new GLTFLoader();
let shown = null;

/** Grow a tree, export it, and load the file the way any other program would. */
async function load() {
  const species = form.species.value;
  const file = await exportTreeGlb(growTree(defaultParams(species)), { quality: "medium", growth: true, variants: SEASONS });
  form.size.value = `${(file.byteLength / 1e6).toFixed(1)} MB`;

  const gltf = await loader.parseAsync(file, "");
  gltf.scene.traverse((item) => {
    if (!item.isMesh) return;
    item.castShadow = item.receiveShadow = true;
    item.frustumCulled = false; // the bones move it out of its resting bounds
  });
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clip = (name) => mixer.clipAction(gltf.animations.find((animation) => animation.name === name));
  clip("Sway").play();
  if (shown) scene.remove(shown.gltf.scene);
  scene.add(gltf.scene);
  shown = { file, gltf, mixer, species, grow: clip("Grow").setLoop(THREE.LoopOnce) };
  shown.grow.clampWhenFinished = true;
  await setSeason();

  const { height } = gltf.asset.extras;
  controls.target.set(0, height * 0.48, 0);
  camera.position.set(0, height * 0.5, height * (camera.aspect < 1 ? 3.4 : 1.9));
}

/** Each season is a material variant of the leaves. */
async function setSeason() {
  const { parser, scene: tree } = shown.gltf;
  const leaves = tree.getObjectByName("Leaves");
  const { variants } = parser.json.extensions.KHR_materials_variants;
  const index = variants.findIndex(({ name }) => name === form.season.value);
  const { mappings } = leaves.userData.gltfExtensions.KHR_materials_variants;
  const { material } = mappings.find((mapping) => mapping.variants.includes(index));
  leaves.material = await parser.getDependency("material", material);
  parser.assignFinalMaterial(leaves);
}

/** Growing and exporting keep the page busy, so let the browser show the message first. */
function start() {
  busy.hidden = false;
  setTimeout(() => load().finally(() => (busy.hidden = true)), 50);
}
form.species.addEventListener("change", start);
form.season.addEventListener("change", () => shown && setSeason());
form.grow.addEventListener("click", () => shown?.grow.reset().play());
form.save.addEventListener("click", () => {
  if (!shown) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([shown.file], { type: "model/gltf-binary" }));
  link.download = `${shown.species}.glb`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
resize();
start();

let last = 0;
renderer.setAnimationLoop((ms) => {
  shown?.mixer.update((ms - last) / 1000);
  last = ms;
  controls.update();
  renderer.render(scene, camera);
});
