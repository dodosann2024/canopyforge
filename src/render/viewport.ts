import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { GrowResult, YearSnapshot } from "../core/types";
import {
  buildSkeletonGeometry,
  buildTreeMeshes,
  skinLeaves,
  skinWood,
  type TreeMeshes,
} from "./treeMesh";
import { makeGroundTexture, makeHumanTexture } from "./textures";
import { WindSim } from "./windSim";

export type EnvironmentId = "studio" | "outdoor";

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly canvas: HTMLCanvasElement;
  private readonly sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
  private readonly hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6a5a40, 0.85);
  private readonly ground: THREE.Mesh;
  private readonly grid: THREE.GridHelper;
  private readonly human: THREE.Sprite;
  private readonly ruler: THREE.Group;
  private tree: TreeMeshes | null = null;
  private wind: WindSim | null = null;
  private result: GrowResult | null = null;
  private leafy = true;
  private showGrid = true;
  private showRuler = true;
  private showHuman = true;
  private windEnabled = true;
  private motionBlur = true;
  private frameBlur = 0;
  private heightM = 16;
  environment: EnvironmentId = "outdoor";

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement;
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 400);
    this.camera.position.set(14, 8, 18);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 6, 0);
    this.controls.maxDistance = 120;
    this.controls.minDistance = 1.2;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.DOLLY,
    };

    this.sun.position.set(12, 22, 8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 120;
    this.sun.shadow.camera.left = -32;
    this.sun.shadow.camera.right = 32;
    this.sun.shadow.camera.top = 32;
    this.sun.shadow.camera.bottom = -32;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.hemi, new THREE.AmbientLight(0xffffff, 0.32));

    const groundTex = makeGroundTexture(true);
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95, metalness: 0 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.grid = new THREE.GridHelper(80, 80, 0x5c5346, 0x7a6e5c);
    this.grid.position.y = 0.015;
    this.scene.add(this.grid);

    this.human = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeHumanTexture(), transparent: true, depthWrite: false }),
    );
    this.human.scale.set(0.7, 1.7, 1);
    this.human.position.set(4.6, 0.85, 0);
    this.scene.add(this.human);

    this.ruler = new THREE.Group();
    this.scene.add(this.ruler);
    this.setEnvironment("outdoor");
    this.resize(container.clientWidth, container.clientHeight);
  }

  setEnvironment(env: EnvironmentId): void {
    this.environment = env;
    const outdoor = env === "outdoor";
    this.scene.background = new THREE.Color(outdoor ? 0x8eb7e0 : 0x2a2c30);
    this.scene.fog = new THREE.Fog(outdoor ? 0xc5d0c4 : 0x2a2c30, outdoor ? 28 : 40, outdoor ? 90 : 110);
    const mat = this.ground.material as THREE.MeshStandardMaterial;
    mat.map = makeGroundTexture(outdoor);
    mat.color.set(outdoor ? 0xffffff : 0x3a3c40);
    mat.needsUpdate = true;
    this.hemi.intensity = outdoor ? 1.05 : 0.85;
    this.sun.intensity = outdoor ? 2.3 : 2.1;
    this.tintSkeleton();
    this.renderer.toneMappingExposure = outdoor ? 1.05 : 0.92;
    (this.grid.material as THREE.Material).opacity = outdoor ? 0.42 : 0.62;
    (this.grid.material as THREE.Material).transparent = true;
  }

  setLeafy(leafy: boolean): void {
    this.leafy = leafy;
    this.applyVisibility();
  }

  setGrid(v: boolean): void {
    this.showGrid = v;
    this.grid.visible = v;
  }

  setRuler(v: boolean): void {
    this.showRuler = v;
    this.ruler.visible = v;
  }

  setWindEnabled(v: boolean): void {
    this.windEnabled = v;
    if (!v && this.wind) this.wind.reset();
  }

  setMotionBlur(v: boolean): void {
    this.motionBlur = v;
  }

  getStats(): { wood: number; leaves: number; total: number } {
    const wood = this.tree?.woodTriangles ?? 0;
    const leaves = this.leafy ? (this.tree?.leafTriangles ?? 0) : 0;
    return { wood, leaves, total: wood + leaves };
  }

  clearTree(): void {
    if (this.tree) {
      this.scene.remove(this.tree.wood, this.tree.skeleton);
      if (this.tree.leaves) this.scene.remove(this.tree.leaves);
      this.tree.dispose();
      this.tree = null;
    }
    this.wind = null;
    this.result = null;
  }

  showSnapshot(snapshot: YearSnapshot): void {
    if (!snapshot) return;
    if (this.tree) {
      this.tree.wood.visible = false;
      if (this.tree.leaves) this.tree.leaves.visible = false;
      this.scene.remove(this.tree.skeleton);
      this.tree.skeleton.geometry.dispose();
      this.tree.skeleton.geometry = buildSkeletonGeometry(snapshot);
      this.tree.skeleton.visible = true;
      this.scene.add(this.tree.skeleton);
    } else {
      const skeleton = new THREE.LineSegments(
        buildSkeletonGeometry(snapshot),
        new THREE.LineBasicMaterial({ color: 0x3f3832 }),
      );
      this.scene.add(skeleton);
      this.tree = {
        wood: new THREE.Mesh(),
        skeleton,
        leaves: null,
        leafCount: 0,
        woodTriangles: 0,
        leafTriangles: 0,
        dispose: () => {
          skeleton.geometry.dispose();
          (skeleton.material as THREE.Material).dispose();
        },
      };
    }
    this.heightM = Math.max(2, snapshot.height + 1.2);
    this.rebuildRuler();
  }

  setResult(result: GrowResult, leafy: boolean): void {
    this.clearTree();
    this.result = result;
    this.wind = new WindSim(result.nodes);
    this.tree = buildTreeMeshes(result);
    this.scene.add(this.tree.wood);
    this.scene.add(this.tree.skeleton);
    if (this.tree.leaves) this.scene.add(this.tree.leaves);
    this.leafy = leafy;
    this.heightM = Math.max(2, result.height + 1.4);
    this.rebuildRuler();
    this.tintSkeleton();
    this.applyVisibility();
    this.frameTree();
  }

  private tintSkeleton(): void {
    if (!this.tree) return;
    const line = this.tree.skeleton.material as THREE.LineBasicMaterial;
    line.color.set(this.environment === "outdoor" ? 0x3f3832 : 0xc8c2b6);
  }

  frameTree(): void {
    const h = this.result?.height ?? this.heightM;
    const dist = Math.max(10, h * 1.72);
    this.controls.target.set(0, h * 0.48, 0);
    this.camera.position.set(dist * 0.58, h * 0.46, dist * 0.82);
    this.controls.update();
  }

  resize(w: number, h: number): void {
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  update(dt: number, time: number, windSpeed: number): void {
    this.controls.update();
    if (this.wind && this.tree && this.tree.woodTriangles > 0 && this.windEnabled && windSpeed > 0.15) {
      this.wind.step(Math.min(dt, 0.033), windSpeed, time);
      skinWood(this.tree.wood, this.wind.rest, this.wind.now);
      if (this.tree.leaves) skinLeaves(this.tree.leaves, this.wind.now, time, windSpeed);
    }
    this.frameBlur = this.motionBlur ? Math.min(0.72, windSpeed / 55) : 0;
    this.renderer.domElement.style.filter = this.frameBlur > 0.08 ? `blur(${(this.frameBlur * 1.6).toFixed(2)}px)` : "";
    this.renderer.render(this.scene, this.camera);
  }

  exportRoot(): THREE.Object3D {
    const root = new THREE.Group();
    root.name = "CanopyForgeTree";
    if (!this.tree || !this.result) return root;
    const wood = this.tree.wood.clone();
    wood.material = new THREE.MeshStandardMaterial({
      color: 0x8a7a62,
      roughness: 0.9,
    });
    root.add(wood);
    if (this.tree.leaves) {
      const leaves = this.tree.leaves.clone();
      root.add(leaves);
    }
    return root;
  }

  private applyVisibility(): void {
    if (!this.tree) return;
    const hasWood = this.tree.woodTriangles > 0;
    this.tree.wood.visible = this.leafy && hasWood;
    this.tree.skeleton.visible = !this.leafy || !hasWood;
    if (this.tree.leaves) this.tree.leaves.visible = this.leafy && hasWood;
    this.grid.visible = this.showGrid;
    this.ruler.visible = this.showRuler;
    this.human.visible = this.showHuman;
  }

  private rebuildRuler(): void {
    while (this.ruler.children.length) {
      const c = this.ruler.children.pop()!;
      this.ruler.remove(c);
      if (c instanceof THREE.Line) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
    }
    const h = this.heightM;
    const x = 4.6;
    const pts = [new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, h, 0)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.ruler.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xd8d2c4 })));
    const step = h > 12 ? 2 : 1;
    for (let y = 0; y <= h + 0.01; y += step) {
      const tick = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x - 0.18, y, 0),
        new THREE.Vector3(x + 0.18, y, 0),
      ]);
      this.ruler.add(new THREE.Line(tick, new THREE.LineBasicMaterial({ color: 0xd8d2c4 })));
    }
    this.human.position.set(x, 0.85, 0.35);
    this.ruler.visible = this.showRuler;
  }
}
