import * as THREE from "three";
import type { QualityBudget } from "../core/quality";
import type { WindRig } from "../core/rig";
import { Rng, hashSeed } from "../core/rng";
import { SPECIES } from "../core/species";
import type { GrowResult } from "../core/types";

const TAU = Math.PI * 2;
/** Metres covered by one repeat of the bark texture. */
const BARK_TILE = 1.15;
const NEVER = 1e6;
/** Branches thinner than this lose rings at lower quality. */
const TWIG = 0.013;
/** Branches thinner than this cast no shadow of their own; their leaves do. */
const SHADOW_TWIG = 0.007;
/** Shed branches kept for growth playback. */
const MAX_PAST_NODES = 26000;

export interface Ring {
  x: number;
  y: number;
  z: number;
  radius: number;
  joint: number;
  twig: number;
  birth: number;
  /** Centre and birth of the ring below, which this one grows out of. */
  fx: number;
  fy: number;
  fz: number;
  from: number;
  death: number;
  light: number;
}

export class WoodBuffer {
  position: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  centre: number[] = [];
  origin: number[] = [];
  meta: number[] = [];
  index: number[] = [];

  get size(): number {
    return this.position.length / 3;
  }

  vertex(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, ring: Ring): void {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.centre.push(ring.x, ring.y, ring.z, ring.joint);
    this.origin.push(ring.fx, ring.fy, ring.fz, ring.birth);
    this.meta.push(ring.from, ring.twig, ring.death, ring.light);
  }

  /** Join two rings that may have different segment counts. Each ring stores segs + 1 vertices. */
  stitch(a: number, segsA: number, b: number, segsB: number): void {
    let i = 0;
    let j = 0;
    while (i < segsA || j < segsB) {
      if (j >= segsB || (i < segsA && (i + 1) * segsB <= (j + 1) * segsA)) {
        this.index.push(a + i, a + i + 1, b + j);
        i++;
      } else {
        this.index.push(a + i, b + j + 1, b + j);
        j++;
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("cfCentre", new THREE.Float32BufferAttribute(this.centre, 4));
    g.setAttribute("cfFrom", new THREE.Float32BufferAttribute(this.origin, 4));
    g.setAttribute("cfMeta", new THREE.Float32BufferAttribute(this.meta, 4));
    g.setIndex(this.index);
    return g;
  }
}

/** Buttress lobes at the foot of the trunk. */
export class RootFlare {
  readonly roots: { angle: number; strength: number }[] = [];

  /** @param strength 1 for a full foot, 0 for a plain cylinder */
  constructor(rng: Rng, private readonly strength = 1) {
    const count = 7 + rng.int(3);
    const start = rng.range(0, TAU);
    for (let i = 0; i < count; i++) {
      this.roots.push({ angle: start + ((i + rng.signed() * 0.28) / count) * TAU, strength: 0.6 + rng.next() * 0.6 });
    }
  }

  /** Radius multiplier around the trunk at a given height. */
  scale(angle: number, height: number): number {
    let lobe = 0;
    for (const r of this.roots) {
      const d = Math.atan2(Math.sin(angle - r.angle), Math.cos(angle - r.angle));
      lobe += r.strength * Math.exp(-(d * d) / 0.055);
    }
    const h = Math.max(0, height);
    const foot = Math.exp(-h / 0.3) * 1.0 + Math.exp(-h / 1.1) * 0.34;
    const flute = 0.035 * Math.sin(angle * 5 + 1.1) + 0.022 * Math.sin(angle * 9 + h * 0.9);
    return 1 + foot * (0.3 + lobe * 0.95) * this.strength + flute * Math.exp(-h / 5) * this.strength;
  }
}

export interface WoodGeometry {
  geometry: THREE.BufferGeometry;
  triangles: number;
  /** Branches thick enough to cast a visible shadow come first in the index buffer. */
  shadowIndices: number;
}

/**
 * Skylight reaching the bark at each node, 0..1. Taken from the shoots around it,
 * so limbs deep in the crown are dark and the open bole is not.
 */
export function woodLight(result: GrowResult): Float32Array {
  const s = result.skeleton;
  const cell = 1.2;
  const sums = new Map<string, [number, number]>();
  const key = (i: number): string => [0, 1, 2].map((c) => Math.round(s.position[i * 3 + c] / cell)).join();
  for (let k = 0; k < result.shoots.count; k++) {
    const id = key(result.shoots.node[k]);
    const e = sums.get(id) ?? [0, 0];
    e[0] += result.shoots.light[k];
    e[1]++;
    sums.set(id, e);
  }
  const light = new Float32Array(s.count);
  for (let i = 0; i < s.count; i++) {
    const e = sums.get(key(i));
    const here = e ? e[0] / e[1] : 0.5;
    light[i] = i === 0 ? 0.6 : light[s.parent[i]] * 0.7 + here * 0.3;
  }
  return light;
}

function segmentsFor(radius: number, height: number, budget: QualityBudget, trunk: boolean): number {
  const [foot, bole, limb, branch, twig] = budget.radial;
  if (trunk && height < 2.2) return foot;
  if (radius > 0.13) return bole;
  if (radius > 0.045) return limb;
  if (radius > TWIG) return branch;
  return twig;
}

/** Tubes for the living tree (`past` false) or for branches it has already shed. */
export function buildWood(result: GrowResult, rig: WindRig, budget: QualityBudget, light: Float32Array, past: boolean): WoodGeometry {
  const s = result.skeleton;
  const out = new WoodBuffer();
  const rng = new Rng(hashSeed(result.params.seed, 301));
  const strength = SPECIES[result.params.species].habit?.roots ?? 1;
  const flare = new RootFlare(rng, strength);
  const use = past ? pastNodes(result) : null;

  const thin: number[] = [];
  const include = (i: number): boolean => (use ? use[i] === 1 : s.death[i] === Infinity);
  for (let i = past ? 1 : 0; i < s.count; i++) {
    if (!include(i)) continue;
    const p = s.parent[i];
    // An axis starts at the root or wherever a node does not simply continue its parent.
    if (p >= 0 && s.next[p] === i && include(p)) continue;
    if (s.radius[i] < SHADOW_TWIG) thin.push(i);
    else axis(i);
  }
  if (!past && strength > 0) surfaceRoots(out, result.skeleton.radius[0] * (0.4 + 0.6 * strength), flare, budget, rng);
  const shadowIndices = out.index.length;
  thin.forEach(axis);
  const geometry = out.build();
  return { geometry, triangles: out.index.length / 3, shadowIndices };

  function axis(first: number): void {
    const trunk = first === 0;
    const rings: Ring[] = [];
    const chain: number[] = [];
    for (let i = first; i !== -1 && include(i); i = s.next[i]) chain.push(i);
    if (trunk) {
      // Start a little below ground so the flare never floats on uneven terrain.
      rings.push(ringAt(0, -0.25, s.radius[0]));
    } else {
      const p = s.parent[first];
      const r = Math.min(s.radius[first] * 1.3 + 0.001, s.radius[p] * 0.96);
      rings.push({ ...ringAt(first, 0, r), x: s.position[p * 3], y: s.position[p * 3 + 1], z: s.position[p * 3 + 2], fx: s.position[p * 3], fy: s.position[p * 3 + 1], fz: s.position[p * 3 + 2], from: s.birth[p] });
    }
    for (let k = 0; k < chain.length; k++) {
      const i = chain[k];
      if (s.radius[i] < TWIG && k < chain.length - 1 && (k % budget.twigStep !== 0 || budget.twigStep === Infinity)) continue;
      const from = rings[rings.length - 1];
      const to = ringAt(i, 0, s.radius[i]);
      const cuts = trunk && to.y < 2.4 ? 4 : 1;
      for (let c = 1; c <= cuts; c++) {
        const t = c / cuts;
        const last = rings[rings.length - 1];
        rings.push({
          ...to,
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          z: from.z + (to.z - from.z) * t,
          radius: from.radius + (to.radius - from.radius) * t,
          birth: from.birth + (to.birth - from.birth) * t,
          fx: last.x,
          fy: last.y,
          fz: last.z,
          from: last.birth,
        });
      }
    }
    if (rings.length < 2) return;
    tube(out, rings, budget, trunk ? flare : null);
  }

  function ringAt(i: number, lift: number, radius: number): Ring {
    return {
      x: s.position[i * 3],
      y: s.position[i * 3 + 1] + lift,
      z: s.position[i * 3 + 2],
      radius,
      joint: rig.nodeJoint[i],
      twig: rig.nodeTwig[i],
      birth: s.birth[i],
      fx: s.position[i * 3],
      fy: s.position[i * 3 + 1] + lift,
      fz: s.position[i * 3 + 2],
      from: s.birth[i],
      death: s.death[i] === Infinity ? NEVER : s.death[i],
      light: light[i],
    };
  }
}

/** Larger shed branches first; tiny shaded twigs would never be noticed. */
function pastNodes(result: GrowResult): Uint8Array {
  const s = result.skeleton;
  const size = new Uint32Array(s.count);
  for (let i = s.count - 1; i > 0; i--) {
    if (s.death[i] === Infinity) continue;
    size[i]++;
    if (s.death[s.parent[i]] !== Infinity) size[s.parent[i]] += size[i];
  }
  const roots: number[] = [];
  for (let i = 1; i < s.count; i++) if (size[i] > 0 && s.death[s.parent[i]] === Infinity) roots.push(i);
  roots.sort((a, b) => size[b] - size[a] || a - b);
  const use = new Uint8Array(s.count);
  let left = MAX_PAST_NODES;
  for (const r of roots) {
    if (size[r] > left || size[r] < 3) continue;
    left -= size[r];
    use[r] = 1;
  }
  for (let i = 1; i < s.count; i++) if (s.death[i] !== Infinity && use[s.parent[i]]) use[i] = 1;
  return use;
}

export function tube(out: WoodBuffer, rings: Ring[], budget: QualityBudget, flare: RootFlare | null): void {
  const n = rings.length;
  const tangent = new THREE.Vector3();
  const before = new THREE.Vector3();
  const u = new THREE.Vector3();
  const w = new THREE.Vector3();
  const p = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  let widest = 0;
  for (const r of rings) widest = Math.max(widest, r.radius);
  const around = Math.max(1, Math.round((TAU * widest) / BARK_TILE));
  let v = 0;
  let base = -1;
  let segsBefore = 0;
  let first = true;
  const trunkRows: { base: number; segs: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = rings[Math.max(0, i - 1)];
    const b = rings[Math.min(n - 1, i + 1)];
    const r = rings[i];
    tangent.set(b.x - a.x, b.y - a.y, b.z - a.z);
    if (tangent.lengthSq() < 1e-12) tangent.set(0, 1, 0);
    tangent.normalize();
    if (first) {
      u.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
      if (u.lengthSq() < 1e-3) u.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
      u.normalize();
      first = false;
    } else {
      turn.setFromUnitVectors(before, tangent);
      u.applyQuaternion(turn).addScaledVector(tangent, -u.dot(tangent)).normalize();
      const step = Math.hypot(r.x - rings[i - 1].x, r.y - rings[i - 1].y, r.z - rings[i - 1].z);
      // Keep bark texels roughly square as the branch tapers.
      v += step / Math.max(0.3, (TAU * r.radius) / around);
    }
    before.copy(tangent);
    w.crossVectors(tangent, u);
    const segs = segmentsFor(r.radius, r.y, budget, flare !== null);
    const start = out.size;
    for (let k = 0; k <= segs; k++) {
      const angle = (k / segs) * TAU;
      nrm.set(0, 0, 0).addScaledVector(u, Math.cos(angle)).addScaledVector(w, Math.sin(angle));
      const radius = flare ? r.radius * flare.scale(angle, r.y) : r.radius;
      p.set(r.x, r.y, r.z).addScaledVector(nrm, radius);
      out.vertex(p, nrm, (k / segs) * around, v, r);
    }
    if (base >= 0) out.stitch(base, segsBefore, start, segs);
    if (flare) trunkRows.push({ base: start, segs });
    base = start;
    segsBefore = segs;
  }
  if (flare) flareNormals(out, trunkRows);
}

/** The flared foot is far from a cylinder, so take normals from the surface itself. */
function flareNormals(out: WoodBuffer, rows: { base: number; segs: number }[]): void {
  const at = (i: number): THREE.Vector3 => new THREE.Vector3(out.position[i * 3], out.position[i * 3 + 1], out.position[i * 3 + 2]);
  for (let r = 1; r < rows.length - 1; r++) {
    const row = rows[r];
    if (rows[r - 1].segs !== row.segs || rows[r + 1].segs !== row.segs) break;
    for (let k = 0; k <= row.segs; k++) {
      const left = at(row.base + ((k - 1 + row.segs) % row.segs));
      const right = at(row.base + ((k + 1) % row.segs));
      const across = right.sub(left);
      const up = at(rows[r + 1].base + k).sub(at(rows[r - 1].base + k));
      const n = across.cross(up).normalize();
      const i = (row.base + k) * 3;
      if (n.x * out.normal[i] + n.y * out.normal[i + 1] + n.z * out.normal[i + 2] < 0) n.negate();
      out.normal[i] = n.x;
      out.normal[i + 1] = n.y;
      out.normal[i + 2] = n.z;
    }
  }
}

/** Roots that leave the flare, run along the surface and sink into the ground. */
function surfaceRoots(out: WoodBuffer, trunk: number, flare: RootFlare, budget: QualityBudget, rng: Rng): void {
  if (trunk < 0.05) return;
  const joint: Ring = { x: 0, y: 0, z: 0, radius: 0, joint: 0, twig: 0, birth: 0, fx: 0, fy: 0, fz: 0, from: 0, death: NEVER, light: 0.55 };
  const segs = Math.max(6, budget.radial[2]);

  const root = (x: number, z: number, heading: number, thickness: number, length: number, lift: number, depth: number): void => {
    const steps = 14;
    const points: THREE.Vector3[] = [];
    let angle = heading;
    let px = x;
    let pz = z;
    const drift = rng.signed() * 0.05;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = thickness * Math.pow(1 - t, 0.75) + 0.006;
      const y = lift * Math.exp(-t * 7) + r * (0.35 - 1.5 * t) + 0.02 * Math.sin(t * 9 + heading * 3) * (1 - t);
      points.push(new THREE.Vector3(px, y, pz));
      angle += drift + rng.signed() * 0.17;
      px += Math.cos(angle) * (length / steps);
      pz += Math.sin(angle) * (length / steps);
      if (depth === 0 && i === 4 + rng.int(4) && thickness > 0.05) {
        root(px, pz, angle + (rng.chance(0.5) ? 1 : -1) * rng.range(0.45, 0.8), r * 0.72, length * 0.55, 0, 1);
      }
    }
    let base = -1;
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();
    const top = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      tangent.subVectors(points[Math.min(steps, i + 1)], points[Math.max(0, i - 1)]).normalize();
      side.crossVectors(up, tangent).normalize();
      top.crossVectors(tangent, side);
      const r = thickness * Math.pow(1 - i / steps, 0.75) + 0.006;
      const start = out.size;
      for (let k = 0; k <= segs; k++) {
        const a = (k / segs) * TAU;
        n.set(0, 0, 0).addScaledVector(side, Math.cos(a)).addScaledVector(top, Math.sin(a));
        // Taller than wide near the trunk, like a buttress.
        p.copy(points[i]).addScaledVector(side, Math.cos(a) * r * 0.85).addScaledVector(top, Math.sin(a) * r * 1.15);
        out.vertex(p, n, (k / segs) * 1, (i / steps) * length * 1.3, joint);
      }
      if (base >= 0) out.stitch(base, segs, start, segs);
      base = start;
    }
  };

  for (const r of flare.roots) {
    const x = Math.cos(r.angle) * trunk * 0.95;
    const z = Math.sin(r.angle) * trunk * 0.95;
    // The trunk frame starts at +X and turns toward -Z, matching RootFlare.scale.
    root(x, -z, -r.angle, trunk * 0.4 * (0.7 + r.strength * 0.4), trunk * (4 + rng.next() * 3.5), trunk * 0.62, 0);
  }
}
