import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createForest, yearDate } from "canopyforge";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c7d4);
scene.fog = new THREE.Fog(0xb9c7d4, 60, 320);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600);
camera.position.set(0, 19, 96);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 6, 0);
controls.maxPolarAngle = 1.55;
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xdbe8f7, 0x7a6b52, 2.2));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
sun.position.set(30, 50, 20);
sun.castShadow = true;
scene.add(sun, sun.target); // the forest moves both along with the camera

const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ color: 0x6f6a4f }));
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
let forest = null;

function scatter() {
  form.trees.value = form.count.value;
  const count = Number(form.count.value);
  forest?.scatter({ count, area: Math.sqrt(count) * 9 });
}

function setYear() {
  const year = Math.min(0.999, Number(form.year.value));
  const { month, day } = yearDate(year);
  form.date.value = new Date(2001, month - 1, day).toLocaleDateString("en", { day: "numeric", month: "short" });
  forest?.setYear(year);
}

// Growing takes a few seconds and keeps the page busy, so let the browser show the message first.
setTimeout(() => {
  forest = createForest({
    species: [{ species: "maple", weight: 3 }, { species: "silverBirch", weight: 2 }, "spruce"],
    clearings: [{ x: 0, z: 78, radius: 34 }],
    count: 400,
    quality: "low",
  });
  scene.add(forest.object);
  scatter();
  setYear();
  forest.setWind({ direction: [1, 0, 0.4], strength: 6 });
  document.querySelector(".busy").hidden = true;
}, 50);

form.count.addEventListener("input", scatter);
form.year.addEventListener("input", setYear);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const dt = (ms - last) / 1000;
  last = ms;
  controls.update();
  if (forest) {
    forest.aimShadow(sun, camera); // sharp shadows near the camera
    forest.update(dt, camera);
    const { visible, triangles } = forest.getStats();
    form.stats.value = `${visible} in view, ${Math.round(triangles / 1000)}k triangles`;
  }
  renderer.render(scene, camera);
});
