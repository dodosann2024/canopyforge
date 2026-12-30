import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { GrowResult, Quality } from "../core/types";
import { Tree } from "../three/Tree";
import { makeGroundTexture, makeHumanTexture } from "../three/textures";

export type EnvironmentId = "studio" | "outdoor";

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly canvas: HTMLCanvasElement;
  private readonly sun = new THREE.DirectionalLight(0xfff4dc, 3.6);
  private readonly hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5c4a32, 0.48);
  private readonly fill = new THREE.AmbientLight(0xffffff, 0.08);
  private readonly ground: THREE.Mesh;
  private readonly grid: THREE.GridHelper;
  private readonly human: THREE.Sprite;
  private readonly ruler: THREE.Group;
  private tree: Tree | null = null;
  private leafy = true;
  private showGrid = true;
  private showRuler = true;
  private windEnabled = true;
  private motionBlur = true;
  private heightM = 16;
  private rulerX = 5.2;
  environment: EnvironmentId = "outdoor";
  quality: Quality = "medium";

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.canvas = this.renderer.domElement;
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
    this.camera.position.set(14, 8, 18);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 6, 0);
    this.controls.maxDistance = 140;
    this.controls.minDistance = 1.2;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.DOLLY,
    };

    this.sun.position.set(16, 26, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 2.2;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.camera.left = -22;
    this.sun.shadow.camera.right = 22;
    this.sun.shadow.camera.top = 22;
    this.sun.shadow.camera.bottom = -22;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 1.4;
    this.sun.shadow.intensity = 1;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.fill);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ map: makeGroundTexture(true), roughness: 0.96, metalness: 0 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.grid = new THREE.GridHelper(90, 90, 0x6a5e4c, 0x8a7b66);
    this.grid.position.y = 0.02;
    this.scene.add(this.grid);

    this.human = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeHumanTexture(), transparent: true, depthWrite: false }),
    );
    this.human.scale.set(0.62, 1.7, 1);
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
    this.scene.fog = new THREE.Fog(outdoor ? 0xc5d0c4 : 0x2a2c30, outdoor ? 36 : 48, outdoor ? 110 : 130);
    const mat = this.ground.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.map = makeGroundTexture(outdoor);
    mat.color.set(outdoor ? 0xffffff : 0x3a3c40);
    mat.needsUpdate = true;
    this.hemi.intensity = outdoor ? 0.5 : 0.38;
    this.sun.intensity = outdoor ? 3.7 : 3.3;
    this.fill.intensity = outdoor ? 0.07 : 0.1;
    this.renderer.toneMappingExposure = outdoor ? 1.08 : 1.0;
    const gridMat = this.grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = outdoor ? 0.38 : 0.55;
    if (this.tree) this.tree.setDisplay(this.leafy ? "leafy" : "skeleton");
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
  }

  setLeafy(leafy: boolean): void {
    this.leafy = leafy;
    this.tree?.setDisplay(leafy ? "leafy" : "skeleton");
  }

  setGrid(v: boolean): void {
    this.showGrid = v;
    this.grid.visible = this.showGrid;
  }

  setRuler(v: boolean): void {
    this.showRuler = v;
    this.ruler.visible = v;
    this.human.visible = v;
  }

  setWindEnabled(v: boolean): void {
    this.windEnabled = v;
    this.tree?.setWind({ enabled: v });
  }

  setMotionBlur(v: boolean): void {
    this.motionBlur = v;
    this.tree?.setMotionBlur(v ? 1 : 0);
  }

  setSeason(season: number): void {
    this.tree?.setSeason(season);
  }

  setLeafFall(enabled: boolean, mode: "occasional" | "autumn"): void {
    this.tree?.setLeafFall({ enabled, mode, rate: mode === "autumn" ? 1.4 : 1 });
  }

  regrowFoliage(): void {
    this.tree?.regrowFoliage();
  }

  settleSeason(): void {
    this.tree?.defoliateToSeason();
  }

  getStats(): { wood: number; leaves: number; total: number; attached: number; falling: number } {
    const stats = this.tree?.getStats();
    const wood = stats?.woodTriangles ?? 0;
    const leaves = this.leafy ? (stats?.leafTriangles ?? 0) : 0;
    return { wood, leaves, total: wood + leaves, attached: stats?.attachedLeaves ?? 0, falling: stats?.fallingLeaves ?? 0 };
  }

  clearTree(): void {
    if (this.tree) {
      this.scene.remove(this.tree.object);
      this.tree.dispose();
      this.tree = null;
    }
  }

  showGrowth(result: GrowResult, year: number): void {
    if (!this.tree || this.tree.result !== result) {
      this.clearTree();
      this.tree = Tree.fromResult(result, this.quality);
      this.scene.add(this.tree.object);
      this.fitShadow(result);
    }
    this.tree.setGrowthTime(year);
    this.tree.setDisplay(this.leafy ? "leafy" : "skeleton");
    this.heightM = Math.max(2, result.height + 1.2);
    this.placeRuler(result);
  }

  setResult(result: GrowResult, leafy: boolean): void {
    this.clearTree();
    this.tree = Tree.fromResult(result, this.quality);
    this.scene.add(this.tree.object);
    this.leafy = leafy;
    this.tree.setDisplay(leafy ? "leafy" : "skeleton");
    this.tree.setWind({ enabled: this.windEnabled, direction: [1, 0, 0.22] });
    this.tree.setMotionBlur(this.motionBlur ? 1 : 0);
    this.heightM = Math.max(2, result.height + 1.4);
    this.placeRuler(result);
    this.fitShadow(result);
    this.frameTree();
  }

  playGrowth(result: GrowResult): void {
    this.showGrowth(result, 0);
    const instant = typeof location !== "undefined" && new URLSearchParams(location.search).has("instant");
    if (instant) this.tree?.setGrowthTime(result.age);
    else this.tree?.playGrowth(7);
  }

  get growing(): boolean {
    return this.tree?.isGrowing ?? false;
  }

  get growthYear(): number {
    return this.tree?.growthProgress ?? 0;
  }

  frameTree(): void {
    const result = this.tree?.result;
    const grown = this.tree && result && this.tree.growthProgress < result.age - 0.05
      ? result.snapshots[Math.max(1, Math.round(this.tree.growthProgress))]?.height ?? result.height
      : result?.height;
    const h = grown ?? this.heightM;
    let crown = 0;
    if (result) {
      for (const node of result.nodes) {
        if (!node.alive) continue;
        crown = Math.max(crown, Math.hypot(node.x, node.z));
      }
    }
    const span = result ? Math.max(h * 1.12, crown * 2.05, this.rulerX + 1.1) : h;
    const dist = Math.max(9, span * 1.18);
    const close = typeof location !== "undefined" && new URLSearchParams(location.search).has("close");
    if (close) {
      const reach = Math.max(6.5, crown * 1.35);
      this.controls.target.set(crown * 0.15, h * 0.62, 0);
      this.camera.position.set(reach * 0.55, h * 0.58, reach * 0.72);
    } else {
      this.controls.target.set(0, h * 0.46, 0);
      this.camera.position.set(dist * 0.48, h * 0.34, dist * 0.78);
    }
    this.controls.update();
  }

  resize(w: number, h: number): void {
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  update(dt: number, time: number, windSpeed: number, windTime?: number): void {
    this.controls.update();
    if (this.tree) {
      this.tree.setWind({
        enabled: this.windEnabled,
        strength: windSpeed,
        time: windTime,
        direction: [1, 0, 0.22],
      });
      this.tree.update(dt, time);
    }
    this.tree?.setMotionBlur(this.motionBlur ? 1 : 0);
    this.renderer.render(this.scene, this.camera);
  }

  exportRoot(): THREE.Object3D {
    const root = new THREE.Group();
    root.name = "CanopyForgeTree";
    if (!this.tree) return root;
    root.add(this.tree.object.clone(true));
    return root;
  }

  private fitShadow(result: GrowResult): void {
    const span = Math.max(
      8,
      result.bounds.maxX - result.bounds.minX,
      result.bounds.maxZ - result.bounds.minZ,
      result.height,
    );
    const cam = this.sun.shadow.camera;
    const half = span * 0.72;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.far = span * 3.2;
    cam.updateProjectionMatrix();
    this.sun.target.position.set(0, result.height * 0.35, 0);
    this.sun.position.set(span * 0.7, span * 1.15, span * 0.45);
  }

  private placeRuler(result: GrowResult): void {
    const crown = Math.max(result.bounds.maxX, -result.bounds.minX, result.bounds.maxZ, -result.bounds.minZ);
    this.rulerX = crown + 1.6;
    this.rebuildRuler();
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
    const x = this.rulerX;
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, h, 0)]);
    this.ruler.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xe7e1d4 })));
    const step = h > 12 ? 2 : 1;
    for (let y = 0; y <= h + 0.01; y += step) {
      const tick = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x - 0.16, y, 0),
        new THREE.Vector3(x + 0.16, y, 0),
      ]);
      this.ruler.add(new THREE.Line(tick, new THREE.LineBasicMaterial({ color: 0xe7e1d4 })));
    }
    this.human.position.set(x, 0.85, 0.45);
    this.ruler.visible = this.showRuler;
    this.human.visible = this.showRuler;
  }
}
