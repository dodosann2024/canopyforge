import * as THREE from "three";
import { createForest, createWind, windShader } from "canopyforge";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c7d4);
scene.fog = new THREE.Fog(0xb9c7d4, 25, 110);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);

scene.add(new THREE.HemisphereLight(0xdbe8f7, 0x7a6b52, 2.2));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
sun.position.set(18, 30, 14);
sun.castShadow = true;
scene.add(sun, sun.target);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x5f6340 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// One wind for everything: the bushes, the grass and the seeds in the air.
const wind = createWind({ direction: [1, 0, 0.35], strength: 4, gustiness: 0.5 });

// The character. `body` is the collider, and moves with it.
const HEIGHT = 1.8;
const RADIUS = 0.35;
const hero = new THREE.Mesh(new THREE.CapsuleGeometry(RADIUS, HEIGHT - 2 * RADIUS), new THREE.MeshStandardMaterial({ color: 0xd9692f, roughness: 0.6 }));
hero.castShadow = true;
hero.position.set(0, HEIGHT / 2, 7);
scene.add(hero);
const facing = new THREE.Vector3(0, 0, -1);
const body = { start: new THREE.Vector3(), end: new THREE.Vector3(), radius: RADIUS };
function moveBody() {
  body.start.copy(hero.position).setY(RADIUS);
  body.end.copy(hero.position).setY(HEIGHT - RADIUS);
}
moveBody();

// Grass that bends with the wind on the graphics card.
const breeze = windShader(wind);
const blade = new THREE.PlaneGeometry(0.022, 0.42, 1, 3).translate(0, 0.21, 0);
const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x7d8f4a, side: THREE.DoubleSide, roughness: 0.9 });
grassMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, breeze.uniforms);
  shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${breeze.glsl}`).replace(
    "#include <project_vertex>",
    `vec4 spot = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
    spot.xyz += windAt(spot.xyz, 0.0) * 0.09 * position.y * position.y / 0.42;
    vec4 mvPosition = viewMatrix * spot;
    gl_Position = projectionMatrix * mvPosition;`,
  );
};
const grass = new THREE.InstancedMesh(blade, grassMaterial, 42000);
const spot = new THREE.Object3D();
for (let i = 0; i < grass.count; i++) {
  spot.position.set((Math.random() - 0.5) * 44, 0, (Math.random() - 0.5) * 44);
  spot.rotation.y = Math.random() * Math.PI;
  spot.scale.setScalar(0.5 + Math.random() * 0.8);
  spot.updateMatrix();
  grass.setMatrixAt(i, spot.matrix);
}
grass.frustumCulled = false;
scene.add(grass);

// Seeds that the wind carries, one sample for each of them per frame.
const SEEDS = 260;
const seeds = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xfffbe8, size: 0.06 }));
const places = new Float32Array(SEEDS * 3).map((_, i) => (i % 3 === 1 ? Math.random() * 4 : (Math.random() - 0.5) * 40));
seeds.geometry.setAttribute("position", new THREE.BufferAttribute(places, 3));
seeds.frustumCulled = false;
scene.add(seeds);
const at = new THREE.Vector3();
const air = new THREE.Vector3();
function carrySeeds(dt) {
  for (let i = 0; i < SEEDS; i++) {
    at.fromArray(places, i * 3);
    wind.sample(at, wind.time, air);
    at.addScaledVector(air, dt * 0.7);
    at.y += Math.sin(wind.time * 1.3 + i) * 0.15 * dt;
    // What leaves the clearing comes in again on the other side.
    for (const axis of ["x", "z"]) at[axis] = THREE.MathUtils.euclideanModulo(at[axis] + 20, 40) - 20;
    at.toArray(places, i * 3);
  }
  seeds.geometry.attributes.position.needsUpdate = true;
}

// Growing keeps the page busy, so let the browser show the message first.
let forest = null;
setTimeout(() => {
  forest = createForest({
    species: [{ species: "shrub", weight: 5 }, { species: "boxwood", weight: 2 }, { species: "silverBirch", weight: 1, age: 12 }],
    variants: 2,
    count: 170,
    area: 44,
    spacing: 0.8,
    clearings: [{ x: 0, z: 8, radius: 3 }],
    seed: 4,
    quality: "low",
  });
  scene.add(forest.object);
  forest.setWind(wind);
  forest.addColliders([body]);
  document.querySelector(".busy").hidden = true;
}, 50);

const form = document.querySelector("form").elements;
const setStrength = () => wind.set({ strength: Number(form.wind.value) });
form.wind.addEventListener("input", setStrength);
form.gust.addEventListener("click", () => wind.gust({ peak: 18, length: 2.5 }));
form.strike.addEventListener("click", strike);

/** Hit what stands in front of the character. */
function strike() {
  const reach = hero.position.clone().addScaledVector(facing, 1.1);
  forest?.push(reach, facing.clone().multiplyScalar(60));
}

const keys = new Set();
addEventListener("keydown", (event) => {
  if (event.target.type === "range" && event.code.startsWith("Arrow")) return;
  keys.add(event.code);
  if (event.code === "KeyE" && !event.repeat) strike();
});
addEventListener("keyup", (event) => keys.delete(event.code));
addEventListener("blur", () => keys.clear());

const pointer = new THREE.Vector2();
let held = false;
const aim = (event) => pointer.set((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2);
renderer.domElement.addEventListener("pointerdown", (event) => {
  renderer.domElement.setPointerCapture(event.pointerId);
  aim(event);
  held = true;
});
renderer.domElement.addEventListener("pointermove", aim);
for (const end of ["pointerup", "pointercancel"]) renderer.domElement.addEventListener(end, () => (held = false));

const ray = new THREE.Raycaster();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const goal = new THREE.Vector3();
const pressed = (...codes) => (codes.some((code) => keys.has(code)) ? 1 : 0);
function walk(dt) {
  const step = new THREE.Vector3(pressed("KeyD", "ArrowRight") - pressed("KeyA", "ArrowLeft"), 0, pressed("KeyS", "ArrowDown") - pressed("KeyW", "ArrowUp"));
  if (held) {
    ray.setFromCamera(pointer, camera);
    if (ray.ray.intersectPlane(floor, goal)) step.copy(goal).sub(hero.position).setY(0);
    if (step.length() < 0.15) step.set(0, 0, 0);
  }
  if (step.lengthSq() === 0) return;
  facing.copy(step).normalize();
  hero.position.addScaledVector(facing, 2.6 * dt).clamp(new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, HEIGHT, 20));
  moveBody();
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 60 : 42;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
resize();

const offset = new THREE.Vector3(0, 4.3, 7.2);
let last = 0;
renderer.setAnimationLoop((ms) => {
  const dt = Math.min(0.1, (ms - last) / 1000);
  last = ms;
  walk(dt);
  camera.position.copy(hero.position).add(offset);
  camera.lookAt(hero.position);

  wind.update(dt); // first, so that everything below sees the same moment
  breeze.update();
  carrySeeds(dt);
  form.speed.value = `${wind.speedAt(hero.position).toFixed(1)} m/s`;
  if (forest) {
    forest.aimShadow(sun, camera);
    forest.update(dt, camera);
  }
  renderer.render(scene, camera);
});
