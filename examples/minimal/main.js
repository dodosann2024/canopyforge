import * as THREE from "three";
import { createTree } from "canopyforge";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8eb7e0);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
camera.position.set(16, 9, 20);
camera.lookAt(0, 7, 0);

const sun = new THREE.DirectionalLight(0xfff1d2, 3);
sun.position.set(12, 22, 8);
sun.castShadow = true;
scene.add(sun, new THREE.HemisphereLight(0xd7ebff, 0x6d5a3c, 0.7));

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80),
  new THREE.MeshStandardMaterial({ color: 0xb7a27a, roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const tree = createTree({ species: "sycamore", seed: 0, age: 30, quality: "medium" });
tree.setWind({ direction: [1, 0, 0.2], strength: 6 });
tree.setLeafFall({ enabled: true, mode: "occasional", rate: 1 });
scene.add(tree.object);

const other = createTree({ species: "birch", seed: 4, age: 22, quality: "low" });
other.object.position.set(-8, 0, -4);
scene.add(other.object);

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
addEventListener("resize", resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tree.update(dt, now / 1000);
  other.update(dt, now / 1000);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
