import * as THREE from "three";
import { growTree, sampleGrowth } from "../core/grow";
import {
  createLeafFall,
  detachChance,
  foliageRetention,
  spawnFallingLeaf,
  stepLeafFall,
  type LeafFallOptions,
  type LeafFallState,
} from "../core/leaffall";
import { defaultParams } from "../core/params";
import { windSpeedAt } from "../core/windclip";
import type { GrowResult, Quality, SpeciesId, TreeParams, WindClip } from "../core/types";
import { buildTreeMeshes, setLeafMotion, type BuiltTree } from "./mesh";
import { makeLeafTexture } from "./textures";
import { WindSolver } from "./wind";

export interface WindControl {
  /** Horizontal wind direction. Y is ignored. */
  direction?: THREE.Vector3 | [number, number, number];
  /** Steady wind speed in m/s. Ignored while a curve is playing. */
  strength?: number;
  /** Optional editable gust curve. When set, strength comes from the curve. */
  curve?: WindClip | null;
  /** Curve time in seconds. If omitted, the tree advances the curve itself. */
  time?: number;
  enabled?: boolean;
}

export interface TreeOptions extends Partial<TreeParams> {
  species?: SpeciesId;
  quality?: Quality;
  /** Grow immediately. Default true. */
  grow?: boolean;
}

export interface TreeStats {
  age: number;
  height: number;
  nodes: number;
  units: number;
  woodTriangles: number;
  leafTriangles: number;
  attachedLeaves: number;
  fallingLeaves: number;
  growMs: number;
}

/**
 * A procedural tree that can be added to an existing Three.js scene.
 * Growth simulation data stays on `result` and does not depend on rendering.
 */
export class Tree {
  readonly object = new THREE.Group();
  result: GrowResult;
  readonly quality: Quality;
  private built: BuiltTree;
  private wind: WindSolver;
  private fall: LeafFallState;
  private leafTex: THREE.Texture;
  private fallingMesh: THREE.InstancedMesh;
  private display: "leafy" | "skeleton" = "leafy";
  private season = 0;
  private growthYear: number;
  private growthPlaying = false;
  private growthSpeed = 8;
  private windEnabled = true;
  private windDir = new THREE.Vector3(1, 0, 0.22);
  private windStrength = 3.2;
  private windCurve: WindClip | null = null;
  private windTime = 0;
  private windTimeExternal = false;
  private clock = 0;
  private motionBlur = 1;
  private disposed = false;
  private attachedCount: number;
  private skeletonMat: THREE.MeshStandardMaterial;
  private growthRadii: Float32Array | null = null;

  constructor(result: GrowResult, quality: Quality = result.quality) {
    this.result = result;
    this.quality = quality;
    this.growthYear = result.age;
    this.object.name = "CanopyForgeTree";
    this.built = buildTreeMeshes(result, quality);
    this.wind = new WindSolver(result.nodes);
    this.fall = createLeafFall({ seed: result.params.seed + 3 });
    this.attachedCount = result.leaves.length;
    this.leafTex = makeLeafTexture(result.params.species);
    this.fallingMesh = this.makeFallingMesh();
    this.skeletonMat = new THREE.MeshStandardMaterial({
      color: 0x8a7764,
      roughness: 0.92,
      metalness: 0,
    });
    this.built.wood.userData.bark = this.built.wood.material;
    // Skeleton view keeps the same skinned wood so thickness and wind stay visible.
    this.skeletonMat.onBeforeCompile = (this.built.wood.material as THREE.MeshStandardMaterial).onBeforeCompile;
    this.skeletonMat.customProgramCacheKey = () => "canopy-wood-skin";
    this.object.add(this.built.wood, this.fallingMesh);
    if (this.built.leaves) this.object.add(this.built.leaves);
    this.built.setGrowthYear(result.age + 1);
    this.syncWindRest();
  }

  static create(options: TreeOptions = {}): Tree {
    const species = options.species ?? "sycamore";
    const params = { ...defaultParams(species), ...options, species };
    const quality = options.quality ?? "medium";
    const result = growTree(params, { quality });
    return new Tree(result, quality);
  }

  static fromResult(result: GrowResult, quality: Quality = result.quality): Tree {
    return new Tree(result, quality);
  }

  getStats(): TreeStats {
    const falling = this.fall.leaves.length;
    return {
      age: this.result.age,
      height: this.result.height,
      nodes: this.result.nodeCount,
      units: this.result.unitCount,
      woodTriangles: this.built.woodTriangles,
      leafTriangles: this.display === "leafy" ? this.built.leafTriangles : 0,
      attachedLeaves: this.attachedCount,
      fallingLeaves: falling,
      growMs: this.result.growMs,
    };
  }

  setDisplay(mode: "leafy" | "skeleton"): void {
    this.display = mode;
    const leafy = mode === "leafy";
    if (this.built.leaves) this.built.leaves.visible = leafy;
    this.built.wood.material = leafy ? this.built.wood.material : this.skeletonMat;
    // Keep the bark material stored on the mesh userData so leafy mode can restore it.
    if (!leafy) {
      this.built.wood.userData.bark = this.built.wood.userData.bark ?? this.built.wood.material;
      this.built.wood.material = this.skeletonMat;
    } else if (this.built.wood.userData.bark) {
      this.built.wood.material = this.built.wood.userData.bark;
    }
  }

  setGrowthTime(year: number): void {
    this.growthPlaying = false;
    this.applyGrowth(year);
  }

  playGrowth(yearsPerSecond = 8): void {
    this.growthSpeed = yearsPerSecond;
    this.growthPlaying = true;
    this.applyGrowth(0);
  }

  get growthProgress(): number {
    return this.growthYear;
  }

  get isGrowing(): boolean {
    return this.growthPlaying;
  }

  /** 0 disables foliage streaks; 1 is the default motion-blur amount. */
  setMotionBlur(amount: number): void {
    this.motionBlur = Math.max(0, Math.min(1.5, amount));
  }

  setWind(control: WindControl): void {
    if (control.enabled !== undefined) this.windEnabled = control.enabled;
    if (control.direction) {
      if (Array.isArray(control.direction)) this.windDir.set(control.direction[0], 0, control.direction[2]);
      else this.windDir.set(control.direction.x, 0, control.direction.z);
      if (this.windDir.lengthSq() < 1e-6) this.windDir.set(1, 0, 0);
      this.windDir.normalize();
    }
    if (control.strength !== undefined) this.windStrength = Math.max(0, control.strength);
    if (control.curve !== undefined) this.windCurve = control.curve;
    if (control.time !== undefined) {
      this.windTime = control.time;
      this.windTimeExternal = true;
    }
  }

  setSeason(season: number): void {
    this.season = Math.min(1, Math.max(0, season));
    // Season tints the foliage. Attachment is handled by physical detachment so
    // leaves leave the branch instead of vanishing in the shader.
    this.built.setSeason(this.season, 1);
  }

  getSeason(): number {
    return this.season;
  }

  setLeafFall(options: Partial<LeafFallOptions>): void {
    this.fall.options = { ...this.fall.options, ...options };
    this.setSeason(this.season);
  }

  /** Put every leaf back on the tree and clear fallen leaves. */
  regrowFoliage(): void {
    const attr = this.built.leafAttached;
    if (attr) {
      const meta = attr.array as Float32Array;
      for (let i = 0; i < meta.length; i += 4) meta[i + 2] = 1;
      attr.needsUpdate = true;
    }
    this.attachedCount = this.result.leaves.length;
    this.fall.leaves.length = 0;
    this.fall.detached = 0;
    this.season = 0;
    this.built.setSeason(0, 1);
  }

  /** Detach leaves until the attached fraction matches the current season. */
  defoliateToSeason(): void {
    const attr = this.built.leafAttached;
    if (!attr) return;
    const target = this.fall.options.mode === "autumn" ? foliageRetention(this.season) : 1;
    const attached = attr.array as Float32Array;
    const leaves = this.result.leaves;
    const want = Math.round(target * leaves.length);
    let guard = 0;
    while (this.attachedCount > want && guard < leaves.length * 2) {
      const i = guard % leaves.length;
      const strict = guard < leaves.length;
      guard++;
      if (attached[i * 4 + 2] < 0.5) continue;
      if (strict && !this.prefersShed(i)) continue;
      this.detachLeaf(i, attached, this.currentWindSpeed());
    }
    attr.needsUpdate = true;
  }

  update(dt: number, time = this.clock + dt): void {
    if (this.disposed) return;
    const step = Math.min(Math.max(dt, 0), 0.25);
    this.clock = time;
    if (this.growthPlaying) {
      const next = this.growthYear + step * this.growthSpeed;
      this.applyGrowth(next);
      if (next >= this.result.age) this.growthPlaying = false;
    }
    if (this.windCurve && !this.windTimeExternal) {
      this.windTime += step;
      if (this.windCurve.loop) this.windTime %= this.windCurve.duration;
    }
    const speed = this.currentWindSpeed();
    if (this.windEnabled && speed > 0.05 && !this.growthPlaying) {
      // Substep so a slow frame still advances the same seconds of wind.
      let remain = step;
      while (remain > 1e-4) {
        const h = Math.min(0.033, remain);
        this.wind.step(h, speed, this.clock - remain, this.windDir.x, this.windDir.z);
        remain -= h;
      }
      this.writeNodes(this.wind.now, this.currentRadii());
    } else if (!this.growthPlaying) {
      this.writeNodes(this.wind.rest, this.currentRadii());
    }
    setLeafMotion(
      this.built.leaves,
      this.clock,
      this.windEnabled ? speed : 0,
      this.windDir.x,
      this.windDir.z,
      this.motionBlur,
    );
    this.updateLeafFall(step, speed);
    this.syncFallingMesh();
  }

  currentWindSpeed(): number {
    if (!this.windEnabled) return 0;
    if (this.windCurve) return windSpeedAt(this.windCurve, this.windTime);
    return this.windStrength;
  }

  /** World-space positions of skeleton nodes after the latest wind step. */
  nodePositions(): Float32Array {
    return this.wind.now;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.object.removeFromParent();
    this.built.dispose();
    this.skeletonMat.dispose();
    this.fallingMesh.geometry.dispose();
    (this.fallingMesh.material as THREE.Material).dispose();
    this.leafTex.dispose();
    this.object.clear();
  }

  private applyGrowth(year: number): void {
    this.growthYear = Math.max(0, Math.min(this.result.age, year));
    const sample = sampleGrowth(this.result, this.growthYear);
    // Nodes that do not exist yet stay collapsed; the shader still reads the full buffer.
    const positions = new Float32Array(this.result.nodes.length * 3);
    const radii = new Float32Array(this.result.nodes.length);
    positions.set(sample.positions);
    radii.set(sample.radii);
    for (let i = sample.count; i < this.result.nodes.length; i++) {
      const p = this.result.nodes[i].parent;
      positions[i * 3] = positions[Math.max(0, p) * 3];
      positions[i * 3 + 1] = positions[Math.max(0, p) * 3 + 1];
      positions[i * 3 + 2] = positions[Math.max(0, p) * 3 + 2];
      radii[i] = 0.001;
    }
    this.built.nodes.write(positions, radii, this.result.nodes.length);
    this.built.restNodes.write(positions, radii, this.result.nodes.length);
    this.built.setGrowthYear(this.growthYear);
    this.wind.rest.set(positions);
    this.wind.now.set(positions);
    this.growthRadii = this.growthYear < this.result.age - 0.001 ? radii : null;
  }

  private currentRadii(): Float32Array {
    // Partial growth must keep the sampled radii. Mature radii on a young
    // skeleton turn the leader into a thick stub.
    if (this.growthRadii) return this.growthRadii;
    const radii = new Float32Array(this.result.nodes.length);
    for (let i = 0; i < radii.length; i++) radii[i] = this.result.nodes[i].radius;
    return radii;
  }

  private writeNodes(positions: Float32Array, radii: Float32Array): void {
    this.built.nodes.write(positions, radii, this.result.nodes.length);
  }

  private syncWindRest(): void {
    const radii = this.currentRadii();
    this.built.restNodes.write(this.wind.rest, radii, this.result.nodes.length);
    this.built.nodes.write(this.wind.now, radii, this.result.nodes.length);
  }

  private updateLeafFall(dt: number, speed: number): void {
    const attr = this.built.leafAttached;
    if (!attr || this.growthPlaying || this.display !== "leafy") {
      stepLeafFall(this.fall, dt, this.windDir.x, this.windDir.z, speed, this.clock);
      return;
    }
    const attached = attr.array as Float32Array;
    const leaves = this.result.leaves;
    let dirty = false;
    if (this.fall.options.mode === "autumn") {
      const want = Math.round(foliageRetention(this.season) * leaves.length);
      const budget = Math.min(this.attachedCount - want, Math.max(8, Math.ceil(leaves.length * dt * 0.22)));
      if (budget > 0) {
        const start = Math.floor(this.clock * 90) % Math.max(1, leaves.length);
        let dropped = 0;
        for (let k = 0; k < leaves.length && dropped < budget; k++) {
          const i = (start + k * 17) % leaves.length;
          if (attached[i * 4 + 2] < 0.5) continue;
          if (!this.prefersShed(i)) continue;
          this.detachLeaf(i, attached, speed);
          dropped++;
        }
        dirty = dropped > 0;
      }
    }
    const chance = detachChance(this.fall.options, speed, this.season, dt);
    if (chance > 0 && this.attachedCount > 0) {
      // Check a rotating window so a large crown stays cheap.
      const window = Math.min(leaves.length, 2800);
      const start = Math.floor(this.clock * 60) % Math.max(1, leaves.length);
      for (let k = 0; k < window; k++) {
        const i = (start + k * 17) % leaves.length;
        if (attached[i * 4 + 2] < 0.5) continue;
        if (this.fall.rng.next() > chance * (leaves.length / window)) continue;
        this.detachLeaf(i, attached, speed);
        dirty = true;
      }
    }
    if (dirty) attr.needsUpdate = true;
    stepLeafFall(this.fall, dt, this.windDir.x, this.windDir.z, speed, this.clock);
  }

  /** Interior and shaded leaves leave first, so autumn does not hollow the crown from the outside. */
  private prefersShed(index: number): boolean {
    const lf = this.result.leaves[index];
    const height = Math.max(1, this.result.height);
    const radial = Math.hypot(lf.x, lf.z);
    let crown = 1;
    const b = this.result.bounds;
    crown = Math.max(crown, Math.hypot(Math.max(Math.abs(b.minX), Math.abs(b.maxX)), Math.max(Math.abs(b.minZ), Math.abs(b.maxZ))));
    const interior = 1 - Math.min(1, radial / crown);
    const shade = 1 - lf.light;
    const low = 1 - Math.min(1, lf.y / height);
    const score = shade * 0.5 + interior * 0.32 + low * 0.18;
    const gate = this.season < 0.55 ? 0.42 : this.season < 0.8 ? 0.28 : 0.12;
    if (score >= gate) return true;
    // A minority of outer leaves still drop so the edge thins instead of staying a shell.
    return ((index * 17) % 100) / 100 < 0.18 + this.season * 0.25;
  }

  private detachLeaf(index: number, attached: Float32Array, speed: number): void {
    const lf = this.result.leaves[index];
    const n = lf.node;
    const node = this.result.nodes[n];
    const parent = Math.max(0, node.parent);
    const rest = this.wind.rest;
    const now = this.wind.now;
    const rdx = rest[n * 3] - rest[parent * 3];
    const rdy = rest[n * 3 + 1] - rest[parent * 3 + 1];
    const rdz = rest[n * 3 + 2] - rest[parent * 3 + 2];
    const ndx = now[n * 3] - now[parent * 3];
    const ndy = now[n * 3 + 1] - now[parent * 3 + 1];
    const ndz = now[n * 3 + 2] - now[parent * 3 + 2];
    const ox = lf.x - node.x;
    const oy = lf.y - node.y;
    const oz = lf.z - node.z;
    const rotated = rotateOffset(ox, oy, oz, rdx, rdy, rdz, ndx, ndy, ndz);
    attached[index * 4 + 2] = 0;
    this.attachedCount--;
    spawnFallingLeaf(
      this.fall,
      now[n * 3] + rotated[0],
      now[n * 3 + 1] + rotated[1],
      now[n * 3 + 2] + rotated[2],
      lf.scale,
      this.windDir.x,
      this.windDir.z,
      speed,
      this.season,
    );
  }

  private makeFallingMesh(): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(0.7, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: this.leafTex,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.75,
      color: 0xffffff,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, this.fall.options.maxAirborne);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  }

  private syncFallingMesh(): void {
    const mesh = this.fallingMesh;
    const leaves = this.fall.leaves;
    mesh.count = leaves.length;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const color = new THREE.Color();
    for (let i = 0; i < leaves.length; i++) {
      const leaf = leaves[i];
      p.set(leaf.x, leaf.y, leaf.z);
      e.set(leaf.pitch, leaf.yaw, leaf.roll);
      q.setFromEuler(e);
      s.setScalar(leaf.scale);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      const warm = 0.55 + leaf.tint * 0.4;
      color.setRGB(0.45 + warm * 0.4, 0.5 - leaf.tint * 0.15, 0.12);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

function rotateOffset(
  ox: number,
  oy: number,
  oz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): [number, number, number] {
  const al = Math.hypot(ax, ay, az) || 1;
  const bl = Math.hypot(bx, by, bz) || 1;
  ax /= al;
  ay /= al;
  az /= al;
  bx /= bl;
  by /= bl;
  bz /= bl;
  const cx = ay * bz - az * by;
  const cy = az * bx - ax * bz;
  const cz = ax * by - ay * bx;
  const s = Math.hypot(cx, cy, cz);
  const c = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz));
  if (s < 1e-5) return c > 0 ? [ox, oy, oz] : [-ox, -oy, -oz];
  const kx = cx / s;
  const ky = cy / s;
  const kz = cz / s;
  const dot = kx * ox + ky * oy + kz * oz;
  return [
    ox * c + (ky * oz - kz * oy) * s + kx * dot * (1 - c),
    oy * c + (kz * ox - kx * oz) * s + ky * dot * (1 - c),
    oz * c + (kx * oy - ky * ox) * s + kz * dot * (1 - c),
  ];
}

export function createTree(options: TreeOptions = {}): Tree {
  return Tree.create(options);
}
