import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createTree, createWeather, seasonTemperature, yearDate } from "canopyforge";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c7d4);
scene.fog = new THREE.Fog(0xb9c7d4, 60, 240);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600);
camera.position.set(3, 5.5, 41);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 8, 0);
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

const weather = createWeather({ quality: "medium" });
weather.addGround(ground.material); // puddles and snow on the ground
scene.add(weather.object);

const form = document.querySelector("form").elements;
let tree = null;

function setWeather() {
  // Snow only stays when it is cold, whatever the calendar says.
  const temperature = seasonTemperature(Number(form.year.value));
  const snow = Number(form.snow.value);
  weather.set({ rain: Number(form.rain.value), snow, temperature: snow > 0 ? Math.min(-3, temperature) : temperature });
}

function showDate(year) {
  const { month, day } = yearDate(year);
  form.date.value = new Date(2001, month - 1, day).toLocaleDateString("en", { day: "numeric", month: "short" });
}

function setYear() {
  const year = Math.min(0.999, Number(form.year.value));
  tree?.setYear(year);
  form.play.ariaPressed = "false";
  showDate(year);
  setWeather();
}

form.year.addEventListener("input", setYear);
form.rain.addEventListener("input", setWeather);
form.snow.addEventListener("input", setWeather);
form.play.addEventListener("click", () => {
  if (!tree) return;
  if (tree.isYearPlaying) tree.pauseYear();
  else tree.playYear(40); // one year in 40 seconds
  form.play.ariaPressed = String(tree.isYearPlaying);
});

// Growing takes a moment and keeps the page busy, so let the browser show the message first.
setTimeout(() => {
  tree = createTree({ species: "sycamore", quality: "medium" });
  tree.setWind({ direction: [1, 0, 0.3], strength: 5 });
  scene.add(tree.object);
  weather.add(tree);
  setYear();
  document.querySelector(".busy").hidden = true;
}, 50);

const clear = { sky: new THREE.Color(0xb9c7d4), sun: sun.intensity };
const grey = new THREE.Color(0x8a949c);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const dt = (ms - last) / 1000;
  last = ms;
  controls.update();
  if (tree?.isYearPlaying) {
    form.year.value = tree.getYear();
    showDate(tree.getYear());
    setWeather();
  }
  weather.update(dt, camera); // before the tree
  tree?.update(dt);

  // The library leaves your lights and sky alone. This is one way to follow the weather.
  const { overcast } = weather.state;
  scene.background.lerpColors(clear.sky, grey, overcast);
  scene.fog.color.copy(scene.background);
  weather.light.low.copy(scene.background);
  sun.intensity = clear.sun * (1 - 0.85 * overcast);

  weather.renderReflections(renderer, scene, camera); // what the puddles show
  renderer.render(scene, camera);
});
