import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { GrowResult, Quality, SpeciesId } from "../core/types";
import type { WeatherOptions, WeatherState } from "../core/weather";
import { usualPitch, type ForestPlan } from "../core/forest";
import { Forest, type ForestStats } from "../three/Forest";
import { Tree } from "../three/Tree";
import { Weather } from "../three/weather";
import { addVelocity, type VelocityUniforms } from "../three/shaders";
import { makeGroundTexture, makeHumanTexture } from "../three/textures";
import { QUALITY_BUDGET } from "../core/quality";
import { SPECIES } from "../core/species";
import { MotionBlurRenderer } from "./motionBlur";
import { TouchBall } from "./touchBall";
import { LOOKS, makeGround, makeSky, toneMapped, type EnvironmentId } from "./stage";

export type { EnvironmentId } from "./stage";

/** Wind blows toward -X, across the default view. */
const WIND: [number, number, number] = [-1, 0, 0.18];
/** Turns the default tree so that its broadest side with clear limbs faces the camera. */
const FACING = 3.93;
/** Heading of the camera around a tree that has just been framed. */
const VIEW = 0.42;
/** The old cherry has a front, which is the side it was photographed from. */
const facing = (species: SpeciesId): number => (species === "ancientSakura" ? VIEW : FACING);
const isGiant = (species: SpeciesId): boolean => SPECIES[species].habit?.form?.kind === "monument";

/** Pixels drawn at most on a light viewport; phones pack far more than the eye resolves. */
const LITE_PIXELS = 1.1e6;
/** A light viewport redraws its shadow map every this many frames. */
const LITE_SHADOW_EVERY = 3;

/** Haze that suits a forest seen from inside, and a mossier floor. */
const FOREST_FOG: [number, number] = [55, 330];
const FOREST_FLOOR = 0x3d4630;
/** Metres from the camera to the point it turns around. */
const FOREST_PIVOT = 5;
/** Metres of forest per tree along one side. */
const FOREST_PITCH = 8.6;

/** A forest for `count` trees with a glade winding through it, so there is always something to see. */
export function demoForest(count: number, species: ForestPlan["species"]): ForestPlan {
  const room = forestRoom({ species });
  const area = (Math.sqrt(count) * FOREST_PITCH + 16) * room;
  const wide = (z: number): number => 8 + 2.5 * Math.sin(z * 0.05 + 1);
  // Crowns of giants may close in further, but their roots stay clear of the camera.
  const half = room > 1 ? (z: number): number => Math.max(20, wide(z / room) * room * 0.7) : wide;
  return { count, area, species, keep: (x, z) => Math.abs(x - gladeAt(z / room) * room) > half(z), scale: [0.78, 1.12] };
}
/** How much more room a forest with giants takes than any other. */
const forestRoom = (plan: Pick<ForestPlan, "species">): number => Math.max(1, usualPitch(plan) / 9);
const gladeAt = (z: number): number => 9 * Math.sin(z * 0.045);

export interface ViewportOptions {
  /**
   * For phones and tablets: draws straight to the screen without HDR or motion blur
   * buffers, refreshes shadows less often, and lowers its resolution if frames run slow.
   */
  lite?: boolean;
}

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly canvas: HTMLCanvasElement;
  private readonly sun = new THREE.DirectionalLight();
  private readonly hemi = new THREE.HemisphereLight();
  readonly frame = new MotionBlurRenderer(4);
  private readonly lite: boolean;
  private readonly velocity: VelocityUniforms | undefined;
  private readonly sky: ReturnType<typeof makeSky>;
  private readonly ground: ReturnType<typeof makeGround>;
  private readonly human: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly ruler: THREE.Group;
  private readonly rulerMaterial = new THREE.LineBasicMaterial({ color: 0xe7e1d4 });
  private tree: Tree | null = null;
  /** Takes the place of the single tree while it is there. */
  private forest: Forest | null = null;
  private room = 1;
  private leafy = true;
  private showGrid = true;
  private showRuler = true;
  private windEnabled = true;
  /** Horizontal wind the demo is blowing, toward this world direction. */
  private windDir: [number, number, number] = [...WIND];
  private motionBlur = true;
  private heightM = 16;
  private rulerX = 5.2;
  private frames = 0;
  private slowness = 0;
  private maxRatio = 2;
  /** `maxRatio` of the single tree while a forest is shown. */
  private treeRatio = 2;
  private framedYear: number | undefined;
  /** The user has moved the camera since the tree was last framed. */
  private moved = false;
  /** Made when it first rains or snows. */
  private weather: Weather | null = null;
  private year: number | null = null;
  /** Length of the year being played, 0 when it stands still. */
  private yearSeconds = 0;
  private clouded = false;
  private season = 0;
  /** Walks through the trees while the touch tool is on. */
  private ball: TouchBall | null = null;
  environment: EnvironmentId = "outdoor";
  quality: Quality = "medium";

  constructor(container: HTMLElement, { lite = false }: ViewportOptions = {}) {
    this.lite = lite;
    this.velocity = lite ? undefined : this.frame.view;
    this.sky = makeSky(!lite);
    this.ground = makeGround(this.velocity ?? null);
    this.renderer = new THREE.WebGLRenderer({ antialias: lite, alpha: false, preserveDrawingBuffer: !lite });
    this.renderer.shadowMap.autoUpdate = !lite;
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

    this.controls.addEventListener("start", () => (this.moved = true));
    this.limitTilt();

    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 1.2;
    this.scene.add(this.sky, this.sun, this.sun.target, this.hemi, this.ground.mesh);

    const figure = new THREE.MeshBasicMaterial({ map: makeHumanTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
    if (this.velocity) addVelocity(figure, this.velocity);
    this.human = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.7), figure);
    this.scene.add(this.human);

    if (this.velocity) addVelocity(this.rulerMaterial, this.velocity);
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
    const fog = new THREE.Fog(look.horizon, ...look.fog);
    if (this.lite) fog.color.copy(toneMapped(fog.color, look.exposure));
    this.scene.fog = fog;
    this.placeFog();
    const mat = this.ground.mesh.material;
    mat.color.set(this.floorColor);
    this.ground.line.value.set(look.line);
    this.ground.strength.value = this.gridShown ? look.lineStrength : 0;
    this.sun.color.set(look.sun[0]);
    this.sun.intensity = look.sun[1];
    this.hemi.color.set(look.sky[0]);
    this.hemi.groundColor.set(look.sky[1]);
    this.hemi.intensity = look.sky[2];
    this.renderer.toneMappingExposure = look.exposure;
    if (this.tree) this.tree.setDisplay(this.leafy ? "leafy" : "skeleton");
  }

  private get gridShown(): boolean {
    return this.showGrid && !this.forest;
  }

  private get floorColor(): number {
    return this.forest && this.environment === "outdoor" ? FOREST_FLOOR : LOOKS[this.environment].ground;
  }

  /** Bring rain or snow. The scene clears up by itself once both are 0. */
  setWeather(options: Partial<WeatherOptions>): void {
    if (!this.weather && !options.rain && !options.snow) return;
    this.useWeather().set(options);
  }

  /** Jump to a weather state at once. */
  resetWeather(state: Partial<WeatherState> = {}): void {
    if (!this.weather && Object.keys(state).length === 0) return;
    this.useWeather().reset(state);
    this.applyWeather(0);
  }

  private useWeather(): Weather {
    if (this.weather) return this.weather;
    this.weather = new Weather({ quality: this.quality, velocity: this.velocity ?? false });
    this.scene.add(this.weather.object);
    this.weather.addGround(this.ground.mesh.material);
    const sky = this.sky.material;
    sky.defines = { ...sky.defines, CF_CLOUDS: "" };
    sky.needsUpdate = true;
    const subject = this.forest ?? this.tree;
    if (subject) this.weather.add(subject);
    return this.weather;
  }

  get weatherState(): Readonly<WeatherState> | null {
    return this.weather && !this.weather.idle ? this.weather.state : null;
  }

  /** Time of year from 0 to 1, or null for the plain summer tree. */
  setYear(time: number | null): void {
    this.year = time;
    this.yearSeconds = 0;
    this.tree?.setYear(time);
    this.forest?.setYear(time);
    if (time === null) this.tintForest();
  }

  /** Let the year run, starting from the time it is at. */
  playYear(seconds: number): void {
    this.yearSeconds = seconds;
    this.year = this.yearTime ?? 0.12;
    this.tree?.playYear(seconds, { from: this.year });
    this.forest?.playYear(seconds, { from: this.year });
  }

  pauseYear(): void {
    this.year = this.yearTime;
    this.yearSeconds = 0;
    this.tree?.pauseYear();
    this.forest?.pauseYear();
  }

  get yearTime(): number | null {
    if (this.forest) return this.year === null ? null : this.forest.getYear();
    return this.tree?.getYear() ?? this.year;
  }

  get yearPlaying(): boolean {
    return this.yearSeconds > 0;
  }

  /** Bring in a ball that pushes branches aside, or take it away. Taps next to it hit what is there. */
  setTouch(on: boolean): void {
    if (on === (this.ball !== null)) return;
    if (!on) {
      this.tree?.removeColliders();
      this.forest?.removeColliders();
      this.ball!.dispose();
      this.ball = null;
      this.canvas.style.cursor = "";
      if (this.forest) this.frameForest();
      return;
    }
    this.ball = new TouchBall({
      canvas: this.canvas,
      camera: this.camera,
      dragging: (held) => (this.controls.enabled = !held),
      tap: (ray) => this.poke(ray),
    });
    if (this.velocity) addVelocity(this.ball.mesh.material, this.velocity);
    this.scene.add(this.ball.mesh);
    this.placeBall();
  }

  /** Put the ball in front of what is shown, and let it touch that. */
  private placeBall(): void {
    const { ball, forest, tree, camera } = this;
    if (!ball) return;
    (forest ?? tree)?.addColliders([ball]);
    const ahead = this.controls.target.clone().sub(camera.position).setY(0).normalize();
    if (forest) {
      // Start a few steps from a plant that is easy to push, with the camera behind the ball.
      const spot = camera.position.clone().addScaledVector(ahead, 14).setY(0);
      const { count, position, tree: kind, scale } = forest.placement;
      const plant = new THREE.Vector3();
      let best = Infinity;
      let wide = 0;
      for (let i = 0; i < count; i++) {
        const { height, bounds } = forest.results[kind[i]];
        const away = Math.hypot(position[i * 3] - spot.x, position[i * 3 + 2] - spot.z) * (height * scale[i] < 4 ? 0.5 : 1);
        if (away >= best) continue;
        best = away;
        plant.fromArray(position, i * 3);
        wide = Math.max(bounds.maxX, -bounds.minX, bounds.maxZ, -bounds.minZ) * scale[i];
      }
      const way = plant.clone().sub(spot).setY(0).normalize();
      if (way.lengthSq() === 0) way.copy(ahead);
      const at = plant.addScaledVector(way, -wide - 2.5);
      ball.place(at.x, 0, at.z, 0.5);
      this.controls.target.copy(ball.center).setY(1);
      camera.position.copy(ball.center).addScaledVector(way, -7).setY(2.6);
      this.controls.update();
      return;
    }
    if (!tree) return;
    const { centre, radius, half } = tree.crown();
    const size = THREE.MathUtils.clamp(tree.result.height * 0.045, 0.22, 0.9);
    const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
    // Beside the lower crown, a little toward the camera. On a narrow screen there is more room in front.
    const from = centre.clone().sub(camera.position).dot(ahead);
    const wide = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    let side = radius * 0.95 + size * 2;
    let toward = radius * 0.35;
    for (let i = 0; i < 4 && side > wide * (from - toward) * 0.8 - size; i++) {
      side = Math.max(0, wide * (from - toward) * 0.8 - size);
      toward = Math.max(toward, Math.min(from * 0.5, Math.sqrt(Math.max(0, (radius + size * 2) ** 2 - side ** 2))));
    }
    const at = centre.clone().addScaledVector(right, side).addScaledVector(ahead, -toward);
    ball.place(at.x, centre.y - half * 0.35, at.z, size);
  }

  /** Hit the branch under the pointer, away from the camera. */
  private poke(ray: THREE.Ray): void {
    const { forest, tree } = this;
    const at = new THREE.Vector3();
    let nearest = Infinity;
    const consider = (p: THREE.Vector3, reach: number): void => {
      const along = p.clone().sub(ray.origin).dot(ray.direction);
      if (along <= 0 || along >= nearest || ray.distanceSqToPoint(p) > reach * reach) return;
      nearest = along;
      at.copy(p);
    };
    if (tree && !forest) {
      const nodes = tree.nodePositions();
      const { shoots } = tree.result;
      const p = new THREE.Vector3();
      for (let k = 0; k < shoots.count; k++) consider(tree.object.localToWorld(p.fromArray(nodes, shoots.node[k] * 3)), 0.35);
      if (nearest < Infinity) tree.push(at, ray.direction.clone().multiplyScalar(40), THREE.MathUtils.clamp(tree.result.height * 0.09, 0.6, 1.6));
      return;
    }
    if (!forest) return;
    const { count, position, tree: kind, scale } = forest.placement;
    for (let i = 0; i < count; i++) {
      const { height, bounds } = forest.results[kind[i]];
      const wide = ((bounds.maxX - bounds.minX + bounds.maxZ - bounds.minZ) / 4) * scale[i];
      const foot = new THREE.Vector3().fromArray(position, i * 3);
      const near = new THREE.Vector3();
      ray.distanceSqToSegment(foot, foot.clone().setY(foot.y + height * scale[i]), near);
      // The ray enters the crown before it gets to the trunk.
      const top = foot.clone().setY(near.y);
      if (near.y < 0.2 || near.distanceTo(top) > wide) continue;
      consider(near.addScaledVector(ray.direction, -0.6 * Math.sqrt(Math.max(0, wide * wide - near.distanceToSquared(top)))), 0.01);
    }
    if (nearest < Infinity) forest.push(at, ray.direction.clone().multiplyScalar(40), 1.8);
  }

  private stepBall(dt: number): void {
    const { ball } = this;
    if (!ball) return;
    ball.step(dt);
    // In a forest the camera walks along. A single tree is small enough to stay in view.
    if (!this.forest || ball.dragged) return;
    const way = ball.center.clone().sub(this.controls.target).setY(0).multiplyScalar(1 - Math.exp(-dt * 6));
    this.controls.target.add(way);
    this.camera.position.add(way);
  }

  /** Blend sky, sun and haze from the current look toward an overcast day. */
  private applyWeather(dt: number): void {
    const { weather } = this;
    if (!weather) return;
    if (weather.idle) {
      if (!this.clouded) return;
      this.clouded = false;
      this.setEnvironment(this.environment);
      this.sky.material.uniforms.uClouds.value.x = 0;
      return;
    }
    this.clouded = true;
    const look = LOOKS[this.environment];
    const outdoor = this.environment === "outdoor";
    const { overcast, rain, snow, snowCover } = weather.state;
    const mix = (color: THREE.Color, from: number, to: THREE.Color, k: number): THREE.Color => color.set(from).lerp(to, k);
    // Rain clouds are darker than snow clouds.
    const heavy = Math.min(1, rain * 1.1);
    const low = new THREE.Color(outdoor ? 0x9aa3ac : 0x4a4e53).lerp(new THREE.Color(outdoor ? 0x858f98 : 0x34373b), heavy);
    const high = new THREE.Color(outdoor ? 0x828c97 : 0x3a3e43).lerp(new THREE.Color(outdoor ? 0x67727c : 0x26292d), heavy);
    const sky = this.sky.material.uniforms;
    mix(sky.uZenith.value, look.zenith, high, overcast);
    mix(sky.uHorizon.value, look.horizon, low, overcast);
    mix(sky.uBelow.value, look.below, low, overcast);
    const clouds = sky.uClouds.value as THREE.Vector4;
    clouds.x = overcast * (outdoor ? 1 : 0.35);
    clouds.y += dt * 0.012;
    clouds.z += dt * 0.004;

    this.sun.color.set(look.sun[0]).lerp(new THREE.Color(0xdfe6ee), overcast);
    this.sun.intensity = look.sun[1] * (1 - overcast * (0.86 + 0.09 * heavy));
    mix(this.hemi.color, look.sky[0], new THREE.Color(0xd3dde8), overcast);
    mix(this.hemi.groundColor, look.sky[1], new THREE.Color(0x6e7072), overcast).lerp(new THREE.Color(0xdde6f0), snowCover * 0.75);
    this.hemi.intensity = look.sky[2] * (1 + overcast * (0.3 + heavy * 0.6));
    const { fog } = this.scene;
    if (fog instanceof THREE.Fog) {
      fog.color.copy(sky.uHorizon.value);
      if (this.lite) fog.color.copy(toneMapped(fog.color, look.exposure));
      this.placeFog();
      const thick = Math.max(rain * 0.68, snow * 0.8);
      fog.near *= 1 - thick * 0.7;
      fog.far *= 1 - thick * 0.7;
    }
    this.ground.strength.value = this.gridShown ? look.lineStrength * (1 - Math.min(1, snowCover * 2.2)) * (1 - overcast * 0.85) : 0;

    weather.light.low.copy(sky.uHorizon.value);
    weather.light.high.copy(sky.uZenith.value);
    const lit = this.hemi.intensity / Math.PI;
    weather.light.ambient.copy(this.hemi.color).multiplyScalar(lit * 1.05).addScalar(this.sun.intensity * 0.03);
  }

  setQuality(quality: Quality): void {
    if (quality !== this.quality) this.weather?.setQuality(quality);
    this.quality = quality;
  }

  setLeafy(leafy: boolean): void {
    this.leafy = leafy;
    this.tree?.setDisplay(leafy ? "leafy" : "skeleton");
  }

  setGrid(v: boolean): void {
    this.showGrid = v;
    this.ground.strength.value = this.gridShown ? LOOKS[this.environment].lineStrength : 0;
  }

  setRuler(v: boolean): void {
    this.showRuler = v;
    if (this.forest) return;
    this.ruler.visible = v;
    this.human.visible = v;
    if (this.lite) this.reframe();
  }

  setWindEnabled(v: boolean): void {
    this.windEnabled = v;
    this.tree?.setWind({ enabled: v });
    this.forest?.setWind({ enabled: v });
  }

  /** Aim the wind. Trees, forests, falling leaves and weather pick it up on the next frame. */
  setWindDirection(direction: [number, number, number]): void {
    this.windDir = [direction[0], 0, direction[2]];
    this.tree?.setWind({ direction: this.windDir });
    this.forest?.setWind({ direction: this.windDir });
  }

  setMotionBlur(v: boolean): void {
    this.motionBlur = v;
  }

  setSeason(season: number): void {
    this.season = season;
    this.tree?.setSeason(season);
    this.tintForest();
  }

  /** The autumn tool also lets leaves come down, which a forest does by the calendar. */
  private tintForest(): void {
    if (this.year === null) this.forest?.setYear(this.season > 0 ? 0.6 + 0.24 * this.season : null);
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

  /** Numbers of the forest in view, or null while there is only one tree. */
  get forestStats(): ForestStats | null {
    return this.forest?.getStats() ?? null;
  }

  /** Swap the single tree for a forest of already grown ones, or change how many trees it has. */
  showForest(plan: ForestPlan, results?: Forest["results"]): void {
    this.room = forestRoom(plan);
    if (this.forest && (!results || results === this.forest.results)) {
      this.forest.scatter(plan);
      this.frameForest();
      return;
    }
    const time = this.yearTime;
    this.leaveForest();
    this.forest = new Forest({ ...plan, quality: this.quality, velocity: this.velocity, results: results && [...results] });
    if (this.tree) this.tree.object.visible = false;
    this.scene.add(this.forest.object);
    this.passWeather(this.tree, this.forest);
    this.human.visible = this.ruler.visible = false;
    this.year = time;
    if (time !== null) this.forest.setYear(time);
    if (time !== null && this.yearSeconds > 0) this.forest.playYear(this.yearSeconds, { from: time });
    this.tintForest();
    this.tree?.removeColliders();
    this.forest.prepare(this.renderer);
    this.treeRatio = this.maxRatio;
    this.slowness = 0;
    this.camera.far = 900 * this.room;
    this.controls.maxDistance = 170 * this.room;
    this.stretchGround(this.room);
    this.setEnvironment(this.environment);
    this.frameForest();
  }

  /** Back to the single tree, with the same season and weather. */
  leaveForest(): void {
    const { forest, tree } = this;
    if (!forest) return;
    this.year = this.yearTime;
    this.forest = null;
    forest.object.visible = false;
    if (this.maxRatio !== this.treeRatio) {
      this.maxRatio = this.treeRatio;
      this.resize(this.canvas.clientWidth, this.canvas.clientHeight);
    }
    this.slowness = 0;
    this.camera.far = 600;
    this.controls.maxDistance = 140;
    this.stretchGround(1);
    this.setEnvironment(this.environment);
    this.human.visible = this.ruler.visible = this.showRuler;
    if (tree) {
      tree.object.visible = true;
      if (tree.getYear() !== this.year) tree.setYear(this.year);
    }
    this.passWeather(forest, tree);
    forest.dispose();
    if (!tree) return;
    if (this.year !== null && this.yearSeconds > 0) tree.playYear(this.yearSeconds, { from: this.year });
    this.fitShadow(tree.result);
    this.limitTilt();
    this.frameTree();
  }

  /** What stands there now takes over the snow and the wetness. */
  private passWeather(from: Tree | Forest | null, to: Tree | Forest | null): void {
    const { weather } = this;
    if (!weather) return;
    if (from) weather.remove(from);
    if (to) weather.add(to);
    weather.reset({ ...weather.state });
  }

  private limitTilt(): void {
    const { controls, camera, forest } = this;
    // A finger easily drags the view below the ground.
    const free = this.lite || forest ? 0.54 : 1;
    // Moving away from the glade lifts the camera over the trees instead of into them. Cameras placed by code stay put.
    const away = forest && this.moved ? THREE.MathUtils.smoothstep(camera.position.distanceTo(controls.target), 6, 20) : 0;
    controls.maxPolarAngle = Math.PI * (free + (0.28 - free) * away);
  }

  private stretchGround(times: number): void {
    const { mesh } = this.ground;
    mesh.material.map!.repeat.multiplyScalar(times / mesh.scale.x);
    mesh.scale.setScalar(times);
  }

  /** Stand in the glade and look along it. */
  private frameForest(): void {
    this.moved = false;
    const { room } = this;
    const tall = this.camera.aspect < 1;
    const [from, to] = tall ? [52, 0] : [44, 2];
    const { controls, camera } = this;
    // A turn that is still swinging out must not carry on from the new place.
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
    camera.position.set(gladeAt(from) * room + 1, tall ? 5 : 4, from * room);
    // Turning around a point nearby feels like looking around and keeps the camera out of the crowns.
    const ahead = new THREE.Vector3(gladeAt(to) * room, (tall ? 8.5 : 6) * room, to * room).sub(camera.position).setLength(FOREST_PIVOT);
    controls.target.copy(camera.position).add(ahead);
    camera.updateProjectionMatrix();
    // The tilt allowed from afar would push the camera away from here.
    this.limitTilt();
    controls.update();
    this.placeFog();
    this.placeBall();
  }

  clearTree(): void {
    if (this.tree) {
      this.weather?.remove(this.tree);
      this.year = this.yearTime;
      this.scene.remove(this.tree.object);
      this.tree.dispose();
      this.tree = null;
    }
  }

  showGrowth(result: GrowResult, year: number): void {
    if (!this.tree || this.tree.result !== result) {
      this.clearTree();
      this.tree = Tree.fromResult(result, { quality: this.quality, velocity: this.velocity });
      this.tree.object.rotation.y = facing(result.params.species);
      this.scene.add(this.tree.object);
      this.weather?.add(this.tree);
      this.tree.setWind({ enabled: this.windEnabled, direction: this.windDir });
      this.fitShadow(result);
    }
    this.tree.setGrowthTime(year);
    this.tree.setDisplay(this.leafy ? "leafy" : "skeleton");
    this.heightM = Math.max(2, result.height + 1.2);
    this.placeRuler(result);
  }

  setResult(result: GrowResult, leafy: boolean): void {
    // Growth playback has already built this tree.
    if (this.tree?.result === result && this.tree.quality === this.quality) this.tree.setGrowthTime(result.age);
    else {
      this.clearTree();
      this.tree = Tree.fromResult(result, { quality: this.quality, velocity: this.velocity });
      this.tree.object.rotation.y = facing(result.params.species);
      this.scene.add(this.tree.object);
      this.weather?.add(this.tree);
    }
    if (this.year !== null && this.tree.getYear() === null) {
      this.tree.setYear(this.year);
      if (this.yearSeconds > 0) this.tree.playYear(this.yearSeconds);
    }
    if (this.lite) this.tree.releasePlayback();
    this.leafy = leafy;
    this.tree.setDisplay(leafy ? "leafy" : "skeleton");
    this.tree.setWind({ enabled: this.windEnabled, direction: this.windDir });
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
    if (this.forest) return this.frameForest();
    const turn = VIEW;
    this.framedYear = year;
    this.moved = false;
    const result = this.tree?.result;
    const share = this.tree && result ? (result.heights[Math.max(1, Math.round(year))] ?? result.height) / result.height : 1;
    // Long leaves and low bushes reach past the wood that the fit looks at.
    const species = result?.params.species ?? "sycamore";
    const { look, habit } = SPECIES[species];
    const bush = habit?.form?.kind === "bush";
    const room = look.spray?.paired ? look.leafSize * 2 : bush ? look.spray!.length : 0;
    const h = (result?.height ?? this.heightM) * share + room;
    // Fit the crown as seen from this side, plus a little ground, in whichever direction is tighter.
    const front = turn - facing(species);
    let low = 0;
    let high = 0;
    if (result) {
      const { count, position, death } = result.skeleton;
      for (let i = 0; i < count; i++) {
        if (death[i] !== Infinity) continue;
        const across = position[i * 3] * Math.cos(front) - position[i * 3 + 2] * Math.sin(front);
        low = Math.min(low, across);
        high = Math.max(high, across);
      }
    }
    low *= share;
    high *= share;
    // A narrow screen has no spare room beside the tree, so make some for the ruler.
    if (this.lite && this.showRuler) high = Math.max(high, (this.rulerX + 0.4) * Math.cos(turn));
    const width = Math.max(2, high - low + room * 2) * (bush ? 1.12 : 1);
    const middle = (high + low) / 2;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const dist = Math.max(4, (h * 0.58) / tan, (width * 0.55) / (tan * this.camera.aspect)) + width * 0.18;
    this.controls.target.set(middle * Math.cos(turn), h * 0.47, -middle * Math.sin(turn));
    // A giant looks its size from below, and shows its boughs.
    const eye = Math.max(1.6, h * (isGiant(species) ? 0.17 : 0.36));
    this.camera.position.set(Math.sin(turn) * dist, eye, Math.cos(turn) * dist).add(this.controls.target).setY(eye);
    this.controls.maxDistance = Math.max(140, dist * 1.5);
    this.camera.far = Math.max(600, dist * 2.5 + 300);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.placeFog();
    this.placeBall();
  }

  /** Fit the tree again after the viewport changed shape, unless the user has chosen a view. */
  reframe(): void {
    if (!this.moved) this.frameTree(this.framedYear);
  }

  /** A narrow screen views the tree from farther away; keep the haze behind it. */
  private placeFog(): void {
    const { fog } = this.scene;
    if (!(fog instanceof THREE.Fog)) return;
    if (this.forest && this.environment === "outdoor") {
      const back = Math.max(0, this.camera.position.distanceTo(this.controls.target) - 60);
      [fog.near, fog.far] = FOREST_FOG.map((v) => v * this.room + back);
      return;
    }
    const away = this.camera.position.distanceTo(this.controls.target) - 45;
    const result = this.tree?.result;
    const giant = !this.forest && result !== undefined && isGiant(result.params.species);
    // No haze between the near and the far side of a giant either.
    const extra = giant ? Math.max(0, away + result.bounds.maxX - result.bounds.minX) : this.lite ? Math.max(0, away) : 0;
    const [near, far] = LOOKS[this.environment].fog;
    fog.near = near + extra;
    fog.far = far + extra;
  }

  resize(w: number, h: number): void {
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.lite) this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.maxRatio, Math.sqrt(LITE_PIXELS / (width * height))));
    this.renderer.setSize(width, height, false);
    if (!this.lite) this.frame.setSize(width, height, this.renderer.getPixelRatio());
  }

  /** Resolves when textures are decoded. */
  ready(): Promise<void> {
    return (this.forest ?? this.tree)?.ready ?? Promise.resolve();
  }

  /** Advance wind and leaf fall without drawing. */
  simulate(dt: number, time: number, windSpeed: number, windTime?: number): void {
    const { forest } = this;
    if (!forest && !this.tree) return;
    this.weather?.update(dt, this.camera);
    this.applyWeather(dt);
    if (forest) {
      forest.setWind({ enabled: this.windEnabled, strength: windSpeed, direction: this.windDir });
      forest.aimShadow(this.sun, this.camera);
      forest.update(dt, this.camera, time);
      return;
    }
    if (!this.tree) return;
    this.tree.setWind({ enabled: this.windEnabled, strength: windSpeed, time: windTime, direction: this.windDir });
    this.tree.update(dt, time);
  }

  update(dt: number, time: number, windSpeed: number, windTime?: number): void {
    this.stepBall(Math.min(dt, 0.1));
    // Before drawing, because a new size clears the canvas.
    if (this.lite) this.keepPace(dt);
    this.limitTilt();
    this.controls.update();
    this.simulate(dt, time, windSpeed, windTime);
    this.human.rotation.y = Math.atan2(this.camera.position.x - this.human.position.x, this.camera.position.z - this.human.position.z);
    if (this.lite) {
      const turn = this.frames++ % LITE_SHADOW_EVERY;
      if (turn === 0) this.renderer.shadowMap.needsUpdate = true;
      // Reflections cost about as much as shadows, so they take turns.
      if (turn === 1) this.weather?.renderReflections(this.renderer, this.scene, this.camera);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.weather?.renderReflections(this.renderer, this.scene, this.camera);
    this.frame.shutter = this.motionBlur ? 1 / 40 : 0;
    this.frame.render(this.renderer, this.scene, this.camera, dt);
  }

  /** Trade resolution for speed once a device proves too slow. Long gaps are stalls or hidden tabs, not slow frames. */
  private keepPace(dt: number): void {
    if (!(this.forest ?? this.tree) || (!this.forest && this.growing) || dt > 0.2) return;
    this.slowness += (dt - this.slowness) * 0.04;
    if (this.slowness < 1 / 27 || this.maxRatio <= 1) return;
    this.slowness = 0;
    this.maxRatio = Math.max(1, Math.min(this.maxRatio, this.renderer.getPixelRatio()) * 0.8);
    this.resize(this.canvas.clientWidth, this.canvas.clientHeight);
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
    const form = SPECIES[result.params.species].habit?.form;
    const giant = form?.kind === "monument";
    // Across the view, so that it is no nearer than the crown and its foot stays in the picture.
    this.ruler.rotation.y = giant ? VIEW : 0;
    // In the shade of such a crown a dark figure would not be seen.
    this.human.material.color.setScalar(giant ? 7 : 1);
    if (!giant) return;
    // Out at the edge of such a crown nobody would notice the figure. It stands at the roots instead.
    const foot = result.skeleton.radius[0] * (1.25 + form.trunk.relief.spread);
    this.human.position.set(Math.sin(VIEW) * foot * 0.7 - Math.cos(VIEW) * foot, 0.85, Math.cos(VIEW) * foot * 0.7 + Math.sin(VIEW) * foot);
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
