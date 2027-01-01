import * as THREE from "three";
import type { QualityBudget } from "../core/quality";
import type { WindRig } from "../core/rig";
import { Rng, hashSeed } from "../core/rng";
import type { SwaySolver } from "../core/sway";
import type { Shoots, SpeciesLook, SprayLook } from "../core/types";

/** One leafy shoot in metres: a short stalk along +Y with leaves facing +Z. */
export interface SprayTemplate {
  geometry: THREE.BufferGeometry;
  leaves: number;
  /** Hinge xyz of each leaf. */
  hinges: Float32Array;
  /** Index count of the stalk, which comes first in the index buffer. */
  stalkIndices: number;
}

export interface FoliagePart {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  template: SprayTemplate;
  /** Shoot index behind each instance. */
  shoots: Int32Array;
  life: THREE.InstancedBufferAttribute;
}

const VARIANTS = 4;
export const PETIOLE = 0.2;

/** Leaves of a shoot with a layout of its own, as angles and places along it. */
interface Seat {
  t: number;
  side: number;
  spread: number;
  lift: number;
  /** Direction round the shoot, instead of to one of its sides. */
  azimuth?: number;
  roll: number;
  size: number;
  wide: number;
}

function seats(rng: Rng, spray: SprayLook, leaves: number, budget: QualityBudget): Seat[] {
  const { spread, lift } = spray;
  if (spray.paired) {
    // Opposite pairs at even steps. Fewer pairs are wider, so that a frond stays as dense.
    const pairs = Math.max(2, Math.round(leaves / 2));
    return Array.from({ length: pairs * 2 }, (_, i) => ({
      t: (Math.floor(i / 2) + 0.5) / pairs + rng.signed() * 0.02,
      side: i % 2 === 0 ? 1 : -1,
      spread: rng.range(...spread),
      lift: rng.range(...lift),
      roll: rng.signed() * 0.12,
      size: (0.95 + rng.next() * 0.1) / budget.leafScale,
      wide: Math.min(2.6, 8 / pairs),
    }));
  }
  return Array.from({ length: leaves }, (_, i) => {
    const last = i === leaves - 1;
    return {
      t: last ? 1 : 0.08 + (0.88 * (i + rng.next() * 0.5)) / Math.max(1, leaves - 1),
      side: i % 2 === 0 ? 1 : -1,
      spread: last ? rng.signed() * 0.2 : rng.range(...spread),
      lift: last ? 0 : rng.range(...lift),
      azimuth: spray.around ? i * 2.39996 + rng.signed() * 0.4 : undefined,
      roll: rng.signed() * 0.5,
      size: 0.75 + rng.next() * 0.42,
      wide: 1,
    };
  });
}

function sprayTemplate(seed: number, look: SpeciesLook, budget: QualityBudget): SprayTemplate {
  const rng = new Rng(hashSeed(seed, 733));
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const hinge: number[] = [];
  const blade: number[] = [];
  const index: number[] = [];
  const hinges: number[] = [];
  // A picture of needles is flat. Two that cross have a volume from every side, and fewer of them fill the crown.
  const crossed = look.needle && budget.stalks;
  let leaves = look.needle ? Math.max(4, Math.round(budget.leavesPerShoot * (look.spray?.around ? 0.5 : crossed ? 0.85 : 1.2))) : budget.leavesPerShoot;
  const layout = look.spray ? seats(rng, look.spray, leaves, budget) : null;
  if (layout) leaves = layout.length;
  const length = look.spray?.length ?? 0.27 + leaves * 0.004;
  const bend = look.spray?.paired ? 0 : rng.signed() * 0.05;
  const stalk = (t: number): THREE.Vector3 => new THREE.Vector3(bend * t * t, length * t, look.spray?.paired ? 0 : 0.035 * t * t);

  // Stalk: a three-sided tapering tube.
  const rings = budget.foldedLeaves ? 3 : 2;
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1);
    const c = stalk(t);
    const radius = 0.0034 * (1 - t * 0.7);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      position.push(c.x + Math.cos(a) * radius, c.y, c.z + Math.sin(a) * radius);
      normal.push(Math.cos(a), 0, Math.sin(a));
      uv.push(k / 3, t);
      hinge.push(c.x, c.y, c.z, -1);
      blade.push(0, 1, 0);
      if (r > 0) {
        const b = r * 3 + k;
        const n = r * 3 + ((k + 1) % 3);
        index.push(b - 3, b, n - 3, n - 3, b, n);
      }
    }
  }
  const stalkIndices = index.length;

  for (let i = 0; i < leaves; i++) {
    const seat = layout?.[i];
    const last = !seat && i === leaves - 1;
    const t = seat ? seat.t : last ? 1 : 0.1 + (0.86 * (i + rng.next() * 0.5)) / Math.max(1, leaves - 1);
    const at = stalk(t);
    const side = i % 2 === 0 ? 1 : -1;
    const spread = seat ? seat.side * seat.spread : last ? rng.signed() * 0.3 : side * (0.75 + rng.next() * 0.6);
    // Leaves leave the shoot sideways, lift toward the light, and hang a little at the tip.
    const dir = new THREE.Vector3(Math.sin(spread), Math.cos(spread), seat ? seat.lift : rng.range(-0.55, 0.5)).normalize();
    if (seat?.azimuth !== undefined) dir.set(Math.sin(seat.spread) * Math.cos(seat.azimuth), Math.cos(seat.spread), Math.sin(seat.spread) * Math.sin(seat.azimuth));
    const face = seat ? new THREE.Vector3(seat.roll, seat.roll * 0.6, 1).normalize() : new THREE.Vector3(rng.signed() * 0.55, rng.signed() * 0.45, 1).normalize();
    const across = new THREE.Vector3().crossVectors(dir, face).normalize();
    face.crossVectors(across, dir).normalize();
    const size = look.leafSize * budget.leafScale * (seat ? seat.size : (0.72 + rng.next() * 0.5) * (last ? 1.05 : 1));
    const half = (size / look.leafAspect) * 0.5 * (seat?.wide ?? 1);
    const total = size / (1 - PETIOLE);
    hinges.push(at.x, at.y, at.z);
    const columns = budget.foldedLeaves && !look.needle ? [-1, 0, 1] : [-1, 1];
    const fold = 0.24 + rng.next() * 0.22;
    for (let plane = 0; plane < (crossed ? 2 : 1); plane++) {
      const base = position.length / 3;
      for (let row = 0; row < 2; row++) {
        for (const c of columns) {
          const lift = columns.length === 3 ? Math.abs(c) * fold * half : 0;
          const p = at.clone().addScaledVector(dir, row * total).addScaledVector(across, c * half).addScaledVector(face, lift);
          // A leaf is folded along its midrib. Needles round a twig are lit like a cylinder.
          const tilt = look.needle ? c * 0.9 : columns.length === 3 ? -c * fold : 0;
          const n = face.clone().addScaledVector(across, tilt).normalize();
          position.push(p.x, p.y, p.z);
          normal.push(n.x, n.y, n.z);
          uv.push(c * 0.5 + 0.5, row);
          hinge.push(at.x, at.y, at.z, i);
          blade.push(dir.x, dir.y, dir.z);
        }
      }
      const w = columns.length;
      for (let c = 0; c < w - 1; c++) index.push(base + c, base + c + 1, base + c + w, base + c + w, base + c + 1, base + c + w + 1);
      [across.x, across.y, across.z, face.x, face.y, face.z] = [face.x, face.y, face.z, -across.x, -across.y, -across.z];
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("cfHinge", new THREE.Float32BufferAttribute(hinge, 4));
  geometry.setAttribute("cfBlade", new THREE.Float32BufferAttribute(blade, 3));
  geometry.setIndex(index);
  return { geometry, leaves, hinges: new Float32Array(hinges), stalkIndices };
}

export function sprayTemplates(look: SpeciesLook, budget: QualityBudget): SprayTemplate[] {
  return Array.from({ length: VARIANTS }, (_, i) => sprayTemplate(i + 1, look, budget));
}

/**
 * Orientation of a shoot: +Y follows the twig, +Z turns to the open side of
 * the crown and the sky, so leaf faces catch light the way real foliage does.
 */
export function shootFrame(shoots: Shoots, k: number, rng: Rng, out: THREE.Quaternion, spray?: SprayLook): THREE.Quaternion {
  const y = new THREE.Vector3().fromArray(shoots.direction, k * 3);
  const o = new THREE.Vector3().fromArray(shoots.outward, k * 3);
  // Side shoots fan out around the twig instead of all following it.
  const swing = new THREE.Vector3(rng.signed(), rng.signed() * 0.7, rng.signed());
  const amount = spray?.swing ?? 0.75;
  y.addScaledVector(swing, amount).addScaledVector(o, spray ? amount * 0.45 : 0.35).normalize();
  const z = new THREE.Vector3(rng.signed() * 0.35, 0.85, rng.signed() * 0.35).addScaledVector(o, 0.55);
  // The leaflets of a frond lie in one plane with its upper side to the sky.
  if (spray?.paired) z.set(y.x * 1e-3, 1, y.z * 1e-3);
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-4) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

const turned = new THREE.Quaternion();
const hingeAt = new THREE.Vector3();

/** Where the shader is drawing the joint between a leaf and its shoot right now, in tree space. */
export function leafHinge(part: FoliagePart, i: number, leaf: number, sway: SwaySolver): [number, number, number] {
  const { iPlace, iTurn, iRef } = part.mesh.geometry.attributes;
  turned.fromBufferAttribute(iTurn, i);
  hingeAt.fromArray(part.template.hinges, leaf * 3).multiplyScalar(iPlace.getW(i)).applyQuaternion(turned);
  return sway.pointAt(iRef.getX(i), iRef.getY(i), hingeAt.x + iPlace.getX(i), hingeAt.y + iPlace.getY(i), hingeAt.z + iPlace.getZ(i));
}

/** Instanced foliage for a set of shoots, one mesh per spray variant. */
export function buildFoliage(
  shoots: Shoots,
  position: Float32Array,
  rig: WindRig,
  templates: SprayTemplate[],
  material: THREE.Material,
  depth: THREE.Material,
  seed: number,
  sizeScale: number,
  /** Only shoots born in this range of years, to split playback foliage into short-lived meshes. */
  born: [number, number] = [-Infinity, Infinity],
  spray?: SprayLook,
): FoliagePart[] {
  const rng = new Rng(hashSeed(seed, 977));
  const buckets: number[][] = templates.map(() => []);
  const frames = new Float32Array(shoots.count * 4);
  const phases = new Float32Array(shoots.count);
  const q = new THREE.Quaternion();
  for (let k = 0; k < shoots.count; k++) {
    shootFrame(shoots, k, rng, q, spray).toArray(frames, k * 4);
    phases[k] = rng.next();
    const v = rng.int(templates.length);
    if (shoots.birth[k] >= born[0] && shoots.birth[k] < born[1]) buckets[v].push(k);
  }
  return templates.map((template, v) => {
    // Open, outer shoots first: they hide the interior, which then fails the depth test early.
    const list = Int32Array.from(buckets[v].sort((a, b) => shoots.light[b] - shoots.light[a]));
    const n = list.length;
    const place = new Float32Array(n * 4);
    const turn = new Float32Array(n * 4);
    const ref = new Float32Array(n * 4);
    const life = new Float32Array(n * 4);
    const out = new Float32Array(n * 3);
    const all = 2 ** template.leaves - 1;
    for (let i = 0; i < n; i++) {
      const k = list[i];
      const node = shoots.node[k];
      place.set([position[node * 3], position[node * 3 + 1], position[node * 3 + 2], shoots.size[k] * sizeScale], i * 4);
      turn.set(frames.subarray(k * 4, k * 4 + 4), i * 4);
      ref.set([rig.nodeJoint[node], rig.nodeTwig[node], phases[k], shoots.light[k]], i * 4);
      life.set([shoots.birth[k], Math.min(1e6, shoots.death[k]), all, 0], i * 4);
      out.set(shoots.outward.subarray(k * 3, k * 3 + 3), i * 3);
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = template.geometry.index;
    for (const [name, attribute] of Object.entries(template.geometry.attributes)) geometry.setAttribute(name, attribute);
    const lifeAttribute = new THREE.InstancedBufferAttribute(life, 4);
    geometry.setAttribute("iPlace", new THREE.InstancedBufferAttribute(place, 4));
    geometry.setAttribute("iTurn", new THREE.InstancedBufferAttribute(turn, 4));
    geometry.setAttribute("iRef", new THREE.InstancedBufferAttribute(ref, 4));
    geometry.setAttribute("iLife", lifeAttribute);
    geometry.setAttribute("iOut", new THREE.InstancedBufferAttribute(out, 3));
    geometry.instanceCount = n;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.customDepthMaterial = depth;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    return { mesh, template, shoots: list, life: lifeAttribute };
  });
}
