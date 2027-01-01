import * as THREE from "three";
import { BranchCover } from "../core/cover";
import { Debris } from "../core/debris";
import type { EffectBudget } from "../core/quality";
import { Rng, hashSeed } from "../core/rng";
import type { SwaySolver } from "../core/sway";
import type { WeatherState } from "../core/weather";
import { leafHinge, type FoliagePart } from "./foliage";
import { RIG_TEXTURE_WIDTH } from "./shaders";

export interface TreeCoverSource {
  sway: SwaySolver;
  foliage: FoliagePart[];
  /** Rest positions of the living nodes, xyz, and which node each one is. */
  position: Float32Array;
  nodes: Int32Array;
  seed: number;
  budget: EffectBudget;
  /** Velocity attachment present. */
  velocity: boolean;
}

/** Snow and water on one tree: loads the branches, and drops clumps, snow dust and drips from them. */
export class TreeCover {
  readonly cover: BranchCover;
  readonly object = new THREE.Group();
  readonly texture: THREE.DataTexture;
  readonly clumps: Debris;
  readonly puffs: Debris;
  readonly drips: Debris;
  private readonly source: TreeCoverSource;
  private readonly rng: Rng;
  /** Nodes sorted by joint, with the first index of each joint. */
  private readonly nodeOf: Int32Array;
  private readonly firstNode: Int32Array;
  private readonly draws: DebrisMesh[];
  private readonly light = { value: new THREE.Color(1, 1, 1) };
  private dripping = 0;

  constructor(source: TreeCoverSource) {
    this.source = source;
    const { sway, budget, seed } = source;
    this.rng = new Rng(hashSeed(seed, 5099));
    this.cover = new BranchCover(sway.rig, seed);
    const joints = sway.rig.jointCount;
    const rows = Math.max(1, Math.ceil(joints / RIG_TEXTURE_WIDTH));
    this.texture = new THREE.DataTexture(new Float32Array(RIG_TEXTURE_WIDTH * rows * 4), RIG_TEXTURE_WIDTH, rows, THREE.RGBAFormat, THREE.FloatType);
    this.texture.needsUpdate = true;
    this.firstNode = new Int32Array(joints + 1);
    for (const node of source.nodes) this.firstNode[sway.rig.nodeJoint[node] + 1]++;
    for (let j = 0; j < joints; j++) this.firstNode[j + 1] += this.firstNode[j];
    const at = this.firstNode.slice();
    this.nodeOf = new Int32Array(source.nodes.length);
    for (const node of source.nodes) this.nodeOf[at[sway.rig.nodeJoint[node]]++] = node;

    this.clumps = new Debris("clump", budget.clumps, seed);
    this.puffs = new Debris("puff", budget.puffs, seed);
    this.drips = new Debris("drip", budget.drips, seed);
    this.draws = [
      new DebrisMesh(this.clumps, 0, this.light, source.velocity),
      new DebrisMesh(this.puffs, 1, this.light, source.velocity),
      new DebrisMesh(this.drips, 2, this.light, source.velocity),
    ];
    this.object.name = "TreeWeather";
    for (const draw of this.draws) this.object.add(draw.mesh);
    sway.weight = this.cover.weight;
    sway.droop = this.cover.droop;
  }

  /** Brightness of the particles, matched to the scene's light. */
  setLight(color: THREE.Color): void {
    this.light.value.copy(color);
  }

  step(dt: number, wx: number, wz: number, speed: number, weather: WeatherState, foliage: number, pace: number, visible: boolean): void {
    const { cover, source, clumps, puffs } = this;
    cover.step(dt, weather, source.sway, foliage, pace);
    for (const slide of cover.slides) if (visible) this.shed(slide.joint, slide.amount, slide.area);
    this.drip(visible ? dt : 0, weather, foliage);
    clumps.step(dt, wx, wz, speed);
    // A clump breaks up into powder when it lands, and trails some on the way.
    for (let i = 0; i < clumps.hits.length; i += 4) {
      if (this.rng.chance(0.4)) puffs.add(clumps.hits[i], 0.08, clumps.hits[i + 1], clumps.hits[i + 2] * 2.6, 0, 0.5, 0);
    }
    puffs.step(dt, wx, wz, speed);
    this.drips.step(dt, wx, wz, speed);
    const data = this.texture.image.data as unknown as Float32Array;
    for (let j = 0; j < cover.snow.length; j++) {
      data[j * 4] = cover.snow[j];
      data[j * 4 + 1] = cover.droop[j];
    }
    this.texture.needsUpdate = true;
    for (const draw of this.draws) draw.sync();
  }

  dispose(): void {
    this.source.sway.weight = null;
    this.source.sway.droop = null;
    this.object.removeFromParent();
    this.texture.dispose();
    for (const draw of this.draws) draw.dispose();
  }

  private nodeAt(joint: number): [number, number, number] | null {
    const from = this.firstNode[joint];
    const count = this.firstNode[joint + 1] - from;
    if (count === 0) return null;
    const node = this.nodeOf[from + this.rng.int(count)];
    const { sway, position } = this.source;
    return sway.pointAt(joint, sway.rig.nodeTwig[node], position[node * 3], position[node * 3 + 1], position[node * 3 + 2]);
  }

  private shed(joint: number, amount: number, area: number): void {
    const { rng, clumps, puffs } = this;
    const mass = amount * Math.min(3, 0.5 + Math.sqrt(area) * 0.5);
    const lumps = Math.max(1, Math.round(mass * clumps.options.capacity * 0.016));
    for (let n = 0; n < lumps; n++) {
      const p = this.nodeAt(joint);
      if (p) clumps.add(p[0], p[1], p[2], rng.range(0.02, 0.085) * (0.7 + amount * 0.6), rng.signed() * 0.4, rng.range(-0.6, 0.2), rng.signed() * 0.4);
    }
    const clouds = Math.max(1, Math.round(mass * puffs.options.capacity * 0.014));
    for (let n = 0; n < clouds; n++) {
      const p = this.nodeAt(joint);
      if (p) puffs.add(p[0], p[1], p[2], rng.range(0.07, 0.18) * (0.6 + amount * 0.7), rng.signed() * 0.5, rng.range(-0.5, 0.3), rng.signed() * 0.5);
    }
  }

  private drip(dt: number, weather: WeatherState, foliage: number): void {
    const { rng, drips, source } = this;
    this.dripping += dt * weather.wet * weather.wet * drips.options.capacity * (0.25 + 0.75 * foliage) * 0.8;
    for (; this.dripping >= 1; this.dripping--) {
      const part = source.foliage[rng.int(source.foliage.length)];
      if (part.shoots.length === 0) continue;
      const [x, y, z] = leafHinge(part, rng.int(part.shoots.length), rng.int(part.template.leaves), source.sway);
      drips.add(x, y - 0.06, z, rng.range(0.006, 0.011), 0, -rng.next() * 2, 0);
    }
  }
}

const KIND = ["CF_CLUMP", "CF_PUFF", "CF_DRIP"] as const;

/** Camera-facing sprites for one pool of particles. */
class DebrisMesh {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly pool: Debris;
  private readonly attributes: THREE.InstancedBufferAttribute[];

  constructor(pool: Debris, kind: 0 | 1 | 2, light: { value: THREE.Color }, velocity: boolean) {
    this.pool = pool;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const attach = (name: string, array: Float32Array, size: number): THREE.InstancedBufferAttribute => {
      const attribute = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
      return attribute;
    };
    this.attributes = [attach("aAt", pool.position, 3), attach("aGo", pool.velocity, 3), attach("aSize", pool.size, 1), attach("aAge", pool.age, 1), attach("aSeed", pool.seed, 1)];
    const material = new THREE.ShaderMaterial({
      defines: { [KIND[kind]]: "", ...(velocity ? { CF_VELOCITY: "" } : {}) },
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uLight: light, uLife: { value: pool.life } },
      fog: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aAt;
        attribute vec3 aGo;
        attribute float aSize;
        attribute float aAge;
        attribute float aSeed;
        varying vec2 vUv;
        varying vec3 vInfo; // age share, seed, visibility
        uniform float uLife;
        #include <fog_pars_vertex>
        void main() {
          vUv = position.xy;
          vec4 mvPosition = modelViewMatrix * vec4(aAt, 1.0);
          float small = 0.0011 * -mvPosition.z;
          float size = max(aSize, small);
          vInfo = vec3(aAge / uLife, aSeed, clamp(aSize / small, 0.25, 1.0));
          #ifdef CF_DRIP
            // Stretch along the fall, as an eye or a camera sees it.
            vec2 along = (modelViewMatrix * vec4(aGo, 0.0)).xy;
            float run = length(along);
            along = run > 1e-3 ? along / run : vec2(0.0, -1.0);
            mvPosition.xy += vec2(-along.y, along.x) * position.x * size * 0.4 + along * position.y * (size + run * 0.011);
          #else
            float a = aSeed * 6.28 + aAge * (aSeed - 0.5) * 3.0;
            mvPosition.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
          #endif
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #ifdef CF_VELOCITY
        layout(location = 1) out highp vec4 cfVelocity;
        #endif
        varying vec2 vUv;
        varying vec3 vInfo;
        uniform vec3 uLight;
        #include <common>
        #include <fog_pars_fragment>
        float cfHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float cfNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(cfHash(i), cfHash(i + vec2(1.0, 0.0)), f.x), mix(cfHash(i + vec2(0.0, 1.0)), cfHash(i + 1.0), f.x), f.y);
        }
        void main() {
          float r = length(vUv);
          vec3 color = uLight;
          float a;
          #ifdef CF_CLUMP
            // Loose snow: a firm core that crumbles into powder at its rim, darker below.
            vec2 seed = vUv + vInfo.y * 50.0;
            float lump = r * (1.25 + 0.5 * cfNoise(seed * 1.3)) + (cfNoise(seed * 3.1) - 0.5) * 0.42 + (cfNoise(seed * 9.0) - 0.5) * 0.22;
            a = (1.0 - smoothstep(0.34, 0.95, lump)) * vInfo.z;
            a *= a * (3.0 - 2.0 * a);
            color *= 0.74 + 0.26 * smoothstep(-0.55, 0.5, vUv.y + (cfNoise(seed * 3.1) - 0.5) * 0.7);
          #elif defined(CF_PUFF)
            float cloud = cfNoise(vUv * 2.1 + vInfo.y * 40.0) * 0.6 + cfNoise(vUv * 5.3 + vInfo.y * 90.0) * 0.4;
            a = smoothstep(0.95, 0.0, r + (cloud - 0.5) * 1.1) * (0.35 + cloud * 0.5) * 0.42;
            // Loose grains, not mist.
            a *= 0.45 + 1.3 * smoothstep(0.5, 0.85, cfNoise(vUv * 19.0 + vInfo.y * 70.0));
            a *= smoothstep(0.0, 0.05, vInfo.x) * pow(1.0 - vInfo.x, 1.7);
          #else
            a = (1.0 - smoothstep(0.35, 1.0, abs(vUv.x))) * (1.0 - vUv.y * vUv.y) * 0.42 * vInfo.z;
          #endif
          if (a < 0.004) discard;
          gl_FragColor = vec4(color, a);
          #ifdef CF_VELOCITY
          cfVelocity = vec4(0.0);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = ["SnowClumps", "SnowDust", "Drips"][kind];
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    geometry.instanceCount = 0;
    this.mesh.visible = false;
  }

  sync(): void {
    const { pool, mesh } = this;
    mesh.geometry.instanceCount = pool.count;
    mesh.visible = pool.count > 0;
    if (!mesh.visible) return;
    for (const attribute of this.attributes) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, pool.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
