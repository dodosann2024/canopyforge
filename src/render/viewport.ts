import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { GrowResult, Quality } from "../core/types";
import { Tree } from "../three/Tree";
import { addVelocity } from "../three/shaders";
import { makeGroundTexture, makeHumanTexture } from "../three/textures";
import { QUALITY_BUDGET } from "../core/quality";
import { MotionBlurRenderer } from "./motionBlur";
import { LOOKS, makeGround, makeSky, type EnvironmentId } from "./stage";

export type { EnvironmentId } from "./stage";

/** Wind blows toward -X, across the default view. */
const WIND: [number, number, number] = [-1, 0, 0.18];
/** Turns the default tree so that its broadest side with clear limbs faces the camera. */
const FACING = 3.93;

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly canvas: HTMLCanvasElement;
  private readonly sun = new THREE.DirectionalLight();
  private readonly hemi = new THREE.HemisphereLight();
  readonly frame = new MotionBlurRenderer(4);
  private readonly sky = makeSky();
  private readonly ground = makeGround(this.frame.view);
  private readonly human: THREE.Mesh;
  private readonly ruler: THREE.Group;
  private readonly rulerMaterial = new THREE.LineBasicMaterial({ color: 0xe7e1d4 });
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
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.canvas = this.renderer.domElement;
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 600);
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

    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 1.2;
    this.scene.add(this.sky, this.sun, this.sun.target, this.hemi, this.ground.mesh);

    const figure = new THREE.MeshBasicMaterial({ map: makeHumanTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
    addVelocity(figure, this.frame.view);
    this.human = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.7), figure);
    this.scene.add(this.human);

    addVelocity(this.rulerMaterial, this.frame.view);
    this.ruler = new THREE.Group();
    this.scene.add(this.ruler);
    this.ground.mesh.material.map = makeGroundTexture();
    this.setEnvironment("outdoor");
    this.resize(container.clientWidth, container.clientHeight);
  }

  setEnvironment(env: EnvironmentId): void {
    this.environment = env;
    const look = LOOKS[env];
    const sky = this.sky.material.uniforms;
    sky.uZenith.value.set(look.zenith);
    sky.uHorizon.value.set(look.horizon);
    sky.uBelow.value.set(look.below);
    this.scene.fog = new THREE.Fog(look.horizon, ...look.fog);
    const mat = this.ground.mesh.material;
    mat.color.set(look.ground);
    this.ground.line.value.set(look.line);
    this.ground.strength.value = this.showGrid ? look.lineStrength : 0;
    this.sun.color.set(look.sun[0]);
    this.sun.intensity = look.sun[1];
    this.hemi.color.set(look.sky[0]);
    this.hemi.groundColor.set(look.sky[1]);
    this.hemi.intensity = look.sky[2];
    this.renderer.toneMappingExposure = look.exposure;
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
    this.ground.strength.value = v ? LOOKS[this.environment].lineStrength : 0;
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
      this.tree = Tree.fromResult(result, { quality: this.quality, velocity: this.frame.view });
      this.tree.object.rotation.y = FACING;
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
    this.tree = Tree.fromResult(result, { quality: this.quality, velocity: this.frame.view });
    this.tree.object.rotation.y = FACING;
    this.scene.add(this.tree.object);
    this.leafy = leafy;
    this.tree.setDisplay(leafy ? "leafy" : "skeleton");
    this.tree.setWind({ enabled: this.windEnabled, direction: WIND });
    this.heightM = Math.max(2, result.height + 1.4);
    this.placeRuler(result);
    this.fitShadow(result);
    this.frameTree();
  }

  playGrowth(result: GrowResult): void {
    this.showGrowth(result, 0);
    // Hold the view the finished tree will need, so it grows into the frame.
    this.frameTree(result.age);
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

  frameTree(year = this.tree?.growthProgress ?? 0): void {
    const turn = 0.42;
    const result = this.tree?.result;
    const share = this.tree && result ? (result.heights[Math.max(1, Math.round(year))] ?? result.height) / result.height : 1;
    const h = (result?.height ?? this.heightM) * share;
    // Fit the crown as seen from this side, plus a little ground, in whichever direction is tighter.
    let low = 0;
    let high = 0;
    if (result) {
      const { count, position, death } = result.skeleton;
      for (let i = 0; i < count; i++) {
        if (death[i] !== Infinity) continue;
        const across = position[i * 3] * Math.cos(turn - FACING) - position[i * 3 + 2] * Math.sin(turn - FACING);
        low = Math.min(low, across);
        high = Math.max(high, across);
      }
    }
    const width = Math.max(2, (high - low) * share);
    const middle = ((high + low) / 2) * share;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const dist = Math.max(4, (h * 0.58) / tan, (width * 0.55) / (tan * this.camera.aspect)) + width * 0.18;
    this.controls.target.set(middle * Math.cos(turn), h * 0.47, -middle * Math.sin(turn));
    this.camera.position.set(Math.sin(turn) * dist, Math.max(1.6, h * 0.36), Math.cos(turn) * dist).add(this.controls.target).setY(Math.max(1.6, h * 0.36));
    this.controls.update();
  }

  resize(w: number, h: number): void {
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.frame.setSize(width, height, this.renderer.getPixelRatio());
  }

  /** Resolves when textures are decoded. */
  ready(): Promise<void> {
    return this.tree?.ready ?? Promise.resolve();
  }

  /** Advance wind and leaf fall without drawing. */
  simulate(dt: number, time: number, windSpeed: number, windTime?: number): void {
    if (!this.tree) return;
    this.tree.setWind({ enabled: this.windEnabled, strength: windSpeed, time: windTime, direction: WIND });
    this.tree.update(dt, time);
  }

  update(dt: number, time: number, windSpeed: number, windTime?: number): void {
    this.controls.update();
    this.simulate(dt, time, windSpeed, windTime);
    this.human.rotation.y = Math.atan2(this.camera.position.x - this.human.position.x, this.camera.position.z - this.human.position.z);
    this.frame.shutter = this.motionBlur ? 1 / 40 : 0;
    this.frame.render(this.renderer, this.scene, this.camera, dt);
  }

  private fitShadow(result: GrowResult): void {
    const b = result.bounds;
    const across = Math.max(8, b.maxX - b.minX, b.maxZ - b.minZ);
    const reach = Math.hypot(across * 0.5, result.height * 0.5) * 1.12;
    const size = QUALITY_BUDGET[this.quality].shadowMap;
    const { shadow } = this.sun;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    const cam = shadow.camera;
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    cam.near = 1;
    cam.far = reach * 4;
    cam.updateProjectionMatrix();
    this.sun.target.position.set(0, result.height * 0.5, 0);
    this.sun.position.copy(this.sun.target.position).addScaledVector(new THREE.Vector3(0.38, 1, 0.6).normalize(), reach * 2);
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
      }
    }
    const h = this.heightM;
    const x = this.rulerX;
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, h, 0)]);
    this.ruler.add(new THREE.Line(geo, this.rulerMaterial));
    const step = h > 12 ? 2 : 1;
    for (let y = 0; y <= h + 0.01; y += step) {
      const tick = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x - 0.16, y, 0),
        new THREE.Vector3(x + 0.16, y, 0),
      ]);
      this.ruler.add(new THREE.Line(tick, this.rulerMaterial));
    }
    this.human.position.set(x, 0.85, 0.45);
    this.ruler.visible = this.showRuler;
    this.human.visible = this.showRuler;
  }
}
