import * as THREE from "three";
import { MESH_LEVELS, type ForestBudget } from "../core/forest";
import { QUALITY_BUDGET, type QualityBudget } from "../core/quality";
import { HOLD } from "../core/monument";
import { Rng, hashSeed } from "../core/rng";
import { SPECIES } from "../core/species";
import type { GrowResult, SpeciesLook } from "../core/types";
import { shootFrame } from "./foliage";
import { footOf, tube, WoodBuffer, woodLight, type Ring } from "./wood";

/** Leaves along one side of a card. Cards are as large as real twigs, so leaves keep their size. */
const CARD_LEAVES = 6;
const FROND_SPAN = 2;
/** Share of a card that leaves cover. */
export const CARD_COVER = 0.42;
/** Cards may grow this much past their natural size where there are too few to carry all the leaves. */
const CARD_STRETCH = 1.7;
/** Largest flex a vertex can store. */
export const FLEX_RANGE = 8;

/**
 * Side of a card in metres. A card of a palm is a piece of a frond, a little
 * wider than the two leaflets across it.
 */
export const cardSpan = (look: SpeciesLook): number => look.leafSize * (look.spray?.paired ? FROND_SPAN : CARD_LEAVES);

/** Fine wood for trees close by, and coarse wood for everything else. */
const RADIAL: Record<"fine" | "coarse", QualityBudget["radial"]> = { fine: [22, 12, 7, 4, 3], coarse: [9, 6, 4, 3, 3] };

export interface TreeParts {
  /** Leaf cards. Any part of the index buffer from its start is an even sample of the crown. */
  cards: THREE.BufferGeometry;
  cardCount: number;
  /** Cards are parts of one larger leaf, so they are drawn all or not at all. */
  whole: boolean;
  /** Its limbs are thin, so all of them stay in view to hold the shape of a bare tree. */
  slender: boolean;
  /** Wood, thickest branches first in the index buffer. */
  wood: { fine: THREE.BufferGeometry; coarse: THREE.BufferGeometry };
  height: number;
  /** Middle height and radius of a ball around the whole tree. */
  ball: [number, number];
  /** Middle height, radius and half height of the crown. */
  crown: [number, number, number];
  trunk: number;
}

/** Share of the wood shown next to a share of the leaf cards. Mirrored in the vertex shader. */
export const woodShare = (keep: number): number => Math.min(1, 0.35 + 1.5 * keep);

/** Turn a grown tree into the small meshes that a forest draws many times. */
export function buildTreeParts(result: GrowResult, budget: Pick<ForestBudget, "cards" | "wood">): TreeParts {
  const sway = limbSway(result);
  const cards = buildCards(result, sway, budget.cards);
  const light = woodLight(result);
  const fine = buildForestWood(result, sway, light, budget.wood[0], "fine");
  const coarse = buildForestWood(result, sway, light, budget.wood[1], "coarse");
  const { height } = result;
  const middle = height * 0.52;
  let reach = 0;
  for (const g of [cards.geometry, fine, coarse]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getY(i) - middle, p.getZ(i)));
  }
  const ball: [number, number] = [middle, reach + cards.size * 0.75];
  for (const g of [cards.geometry, fine, coarse]) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, ball[0], 0), ball[1]);
  return { cards: cards.geometry, cardCount: cards.count, whole: SPECIES[result.params.species].look.spray?.paired === true, slender: SPECIES[result.params.species].look.twig !== undefined, wood: { fine, coarse }, height, ball, crown: crownOf(result), trunk: result.skeleton.radius[0] };
}

/** Triangles drawn for one tree at a mesh level. */
export function levelTriangles(parts: TreeParts, level: number): { cards: number; wood: number } {
  const cards = Math.ceil(parts.cardCount * (parts.whole ? 1 : MESH_LEVELS[level]));
  const wood = level === 0 ? parts.wood.fine : parts.wood.coarse;
  const all = wood.index!.count / 3;
  return { cards: cards * 2, wood: Math.ceil(level === 0 || parts.slender ? all : all * Math.min(1, woodShare(MESH_LEVELS[level]) * 1.08)) };
}

/** Middle of the foliage and the ellipsoid that holds nine tenths of it. */
function crownOf(result: GrowResult): [number, number, number] {
  const { shoots, skeleton } = result;
  const heights = Array.from(shoots.node, (n) => skeleton.position[n * 3 + 1]).sort((a, b) => a - b);
  const radii = Array.from(shoots.node, (n) => Math.hypot(skeleton.position[n * 3], skeleton.position[n * 3 + 2])).sort((a, b) => a - b);
  const at = (list: number[], t: number): number => list[Math.min(list.length - 1, Math.floor(list.length * t))] ?? result.height * 0.5;
  const [low, high] = [at(heights, 0.04), at(heights, 0.985)];
  return [(low + high) / 2, Math.max(0.2, at(radii, 0.93)), Math.max(0.2, (high - low) / 2)];
}

interface LimbSway {
  /** How far each node gives in the wind. 0 on the trunk, and growing without steps along every branch. */
  flex: Float32Array;
  /** Shared by everything on one limb, so nothing comes apart. */
  phase: Float32Array;
  /** Share of a touch that each node follows: 0 for thick wood, growing along thin branches to 1. */
  give: Float32Array;
}

function limbSway(result: GrowResult): LimbSway {
  const s = result.skeleton;
  const rng = new Rng(hashSeed(result.params.seed, 4201));
  const flex = new Float32Array(s.count);
  const phase = new Float32Array(s.count).fill(-1);
  const give = new Float32Array(s.count);
  for (let i = 1; i < s.count; i++) {
    const p = s.parent[i];
    // A liana on the bark stays where the trunk is.
    if (s.hold?.[i] === HOLD.cling) continue;
    const length = Math.hypot(s.position[i * 3] - s.position[p * 3], s.position[i * 3 + 1] - s.position[p * 3 + 1], s.position[i * 3 + 2] - s.position[p * 3 + 2]);
    give[i] = Math.min(1, give[p] + length * 3 * Math.min(1, (0.012 / s.radius[i]) ** 2));
    if (s.order[i] === 0) continue;
    phase[i] = phase[p] >= 0 ? phase[p] : rng.next();
    const step = Math.hypot(s.position[i * 3] - s.position[p * 3], s.position[i * 3 + 1] - s.position[p * 3 + 1], s.position[i * 3 + 2] - s.position[p * 3 + 2]);
    flex[i] = Math.min(FLEX_RANGE * 0.98, flex[p] + step * Math.min(1, 0.028 / (s.radius[i] + 0.012)));
  }
  for (let i = 0; i < s.count; i++) phase[i] = Math.max(0, phase[i]);
  return { flex, phase, give };
}

/** Interleave three 10-bit coordinates, so that neighbours in the list are neighbours in space. */
function morton(x: number, y: number, z: number): number {
  let code = 0;
  for (let b = 9; b >= 0; b--) code = code * 8 + (((x >> b) & 1) * 4 + ((y >> b) & 1) * 2 + ((z >> b) & 1));
  return code;
}

/** Order of visiting 0..n-1 in which every beginning is spread evenly over the whole range. */
function spreadOrder(n: number): number[] {
  const bits = Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
  const out: number[] = [];
  for (let i = 0; i < 1 << bits; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    if (r < n) out.push(r);
  }
  return out;
}

function buildCards(result: GrowResult, sway: LimbSway, limit: number): { geometry: THREE.BufferGeometry; count: number; size: number } {
  const { shoots, skeleton } = result;
  const { look } = SPECIES[result.params.species];
  const span = cardSpan(look);
  const n = shoots.count;

  // Leaf area of the crown decides how many cards it takes, and how large they are.
  let area = 0;
  for (let k = 0; k < n; k++) area += shoots.size[k] ** 2;
  area *= QUALITY_BUDGET.high.leavesPerShoot * (look.needle ? 0.7 : 1) * ((look.leafSize * look.leafSize) / look.leafAspect) * 0.5;
  const wanted = (area * 0.85) / (span * span * CARD_COVER);
  const count = Math.min(n, limit, Math.max(Math.min(n, 60), Math.round(wanted)));
  const paired = look.spray?.paired === true;
  const stretch = paired ? 1 : Math.min(CARD_STRETCH, Math.max(0.85, Math.sqrt(wanted / Math.max(1, count))));

  const { minX, minY, minZ, maxX, maxY, maxZ } = result.bounds;
  const grid = 1023 / Math.max(1e-3, maxX - minX, maxY - minY, maxZ - minZ);
  const codes = Array.from({ length: n }, (_, k) => {
    const p = shoots.node[k] * 3;
    const at = (c: number, low: number): number => Math.min(1023, Math.max(0, Math.round((skeleton.position[p + c] - low) * grid)));
    return morton(at(0, minX), at(1, minY), at(2, minZ));
  });
  const sorted = Int32Array.from({ length: n }, (_, k) => k).sort((a, b) => codes[a] - codes[b] || a - b);
  // Twigs in the light are seen, twigs deep inside hardly ever.
  let sum = 0;
  const weight = Float64Array.from(sorted, (k) => (sum += 0.3 + shoots.light[k]));
  const picked: number[] = paired ? frondCards(result, span) : [];
  for (let i = paired ? count : 0, k = 0; i < count; i++) {
    const goal = ((i + 0.5) / count) * sum;
    while (k < n - 1 && weight[k] < goal) k++;
    picked.push(sorted[k]);
    if (k < n - 1) k++;
  }

  const total = picked.length;
  const position = new Float32Array(total * 12);
  const turn = new Int16Array(total * 16);
  const out = new Int8Array(total * 16);
  const leaf = new Uint16Array(total * 16);
  const flex = new Uint16Array(total * 8);
  const give = new Float32Array(total * 4);
  const from = new Uint32Array(total * 4);
  const index = new Uint32Array(total * 6);
  const rng = new Rng(hashSeed(result.params.seed, 4211));
  const q = new THREE.Quaternion();
  spreadOrder(total).forEach((slot, i) => {
    const k = picked[slot];
    const node = shoots.node[k];
    shootFrame(shoots, k, rng, q, look.spray);
    const phase = rng.next();
    const size = stretch * shoots.size[k] * (paired ? 1 : 0.85 + rng.next() * 0.3);
    // Both sides of a frond rise a little, so its cards lean left and right in turns.
    if (paired) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), slot % 2 ? 0.22 : -0.22));
    for (let c = 0; c < 4; c++) {
      const v = i * 4 + c;
      position.set(skeleton.position.subarray(node * 3, node * 3 + 3), v * 3);
      turn.set([q.x, q.y, q.z, q.w].map((e) => Math.round(e * 32767)), v * 4);
      out.set([...shoots.outward.subarray(k * 3, k * 3 + 3), shoots.light[k]].map((e) => Math.round(Math.min(1, Math.max(-1, e)) * 127)), v * 4);
      leaf.set([c / 3, phase, Math.min(1, size / 4), paired ? 0 : i / total].map((e) => Math.round(e * 65535)), v * 4);
      flex.set([sway.flex[node] / FLEX_RANGE, sway.phase[node]].map((e) => Math.round(e * 65535)), v * 2);
      give[v] = sway.give[node];
      from[v] = node;
    }
    index.set([0, 1, 2, 2, 1, 3].map((c) => i * 4 + c), i * 6);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aTurn", new THREE.BufferAttribute(turn, 4, true));
  geometry.setAttribute("aOut", new THREE.BufferAttribute(out, 4, true));
  geometry.setAttribute("aLeaf", new THREE.BufferAttribute(leaf, 4, true));
  geometry.setAttribute("aFlex", new THREE.BufferAttribute(flex, 2, true));
  geometry.setAttribute("aGive", new THREE.BufferAttribute(give, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.userData.node = from;
  return { geometry, count: total, size: span * stretch * 1.5 };
}

/** Shoots along each frond that are far enough apart for cards to cover it with some overlap. */
function frondCards({ shoots, skeleton: s }: GrowResult, span: number): number[] {
  const out: number[] = [];
  let since = Infinity;
  for (let k = 0; k < shoots.count; k++) {
    const node = shoots.node[k];
    const from = s.parent[node];
    since += Math.hypot(...[0, 1, 2].map((c) => s.position[node * 3 + c] - s.position[from * 3 + c]));
    if (k > 0 && shoots.node[k - 1] === from && since < span * shoots.size[k] * 0.42) continue;
    out.push(k);
    since = 0;
  }
  return out;
}

/** Living branches as simple tubes, thickest first, until the triangles run out. */
function buildForestWood(result: GrowResult, sway: LimbSway, light: Float32Array, triangles: number, kind: "fine" | "coarse"): THREE.BufferGeometry {
  const s = result.skeleton;
  const alive = (i: number): boolean => s.death[i] === Infinity;
  const starts: number[] = [];
  for (let i = 1; i < s.count; i++) if (alive(i) && s.next[s.parent[i]] !== i) starts.push(i);
  starts.sort((a, b) => s.radius[b] - s.radius[a] || a - b);
  const out = new WoodBuffer();
  const budget = { ...QUALITY_BUDGET.low, radial: RADIAL[kind] };
  const flare = footOf(result, new Rng(hashSeed(result.params.seed, 301)));
  const ends: number[] = [];
  const order: number[] = [];
  // From below, leaves on a vine without a stem would hang in the air. The stems are the thinnest wood, so they get a share of their own, leafy ones first.
  const hangs = (i: number): boolean => s.hold?.[i] === HOLD.hang;
  const leafy = new Set(s.hold && kind === "fine" ? result.shoots.node : []);
  const bears = (i: number): boolean => {
    for (let k = i; k !== -1; k = s.next[k]) if (leafy.has(k)) return true;
    return false;
  };
  const vines = kind === "fine" ? starts.filter(hangs) : [];
  const stems = [...vines.filter(bears), ...vines.filter((i) => !bears(i))];
  const limbs = stems.length ? starts.filter((i) => !hangs(i)) : starts;
  const share = stems.length ? triangles * 0.8 : triangles;
  for (const first of [0, ...limbs, ...stems]) {
    if (first !== 0 && out.index.length / 3 >= (hangs(first) ? triangles : share)) continue;
    const rings = axis(first);
    if (rings.length < 2) continue;
    // The grooves of a giant may take a third of the triangles.
    if (first === 0 && flare.giant) budget.radial = [Math.max(3, Math.min(budget.radial[0], (triangles * 0.35) / ((2 * rings.length * flare.giant.relief.spec.strands) / 7))), ...RADIAL[kind].slice(1)] as QualityBudget["radial"];
    // `from` carries the place in the order, and is known only afterwards.
    order.push(out.size);
    tube(out, rings, hangs(first) ? { ...budget, radial: [3, 3, 3, 3, 3] } : budget, first === 0 ? flare : null);
    ends.push(out.index.length);
  }
  const n = out.size;
  const all = Math.max(1, out.index.length);
  const flex = new Uint16Array(n * 2);
  const branch = new Float32Array(n * 3);
  const give = new Float32Array(n);
  const from = new Uint32Array(n);
  for (let a = 0, v = 0; a < order.length; a++) {
    for (; v < (order[a + 1] ?? n); v++) {
      const [x, y, z, sways] = out.centre.slice(v * 4, v * 4 + 4);
      const radius = Math.hypot(out.position[v * 3] - x, out.position[v * 3 + 1] - y, out.position[v * 3 + 2] - z);
      flex.set([Math.round((sways / FLEX_RANGE) * 65535), Math.round(out.meta[v * 4 + 1] * 65535)], v * 2);
      branch.set([a === 0 ? 0 : ends[a] / all, radius, out.meta[v * 4 + 3]], v * 3);
      from[v] = out.meta[v * 4 + 2];
      give[v] = sway.give[from[v]];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(out.position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(Int8Array.from(out.normal, (e) => Math.round(e * 127)), 3, true));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(out.uv, 2));
  geometry.setAttribute("aFlex", new THREE.BufferAttribute(flex, 2, true));
  /** Place in the order from thick to thin, radius, light. */
  geometry.setAttribute("aBranch", new THREE.BufferAttribute(branch, 3));
  geometry.setAttribute("aGive", new THREE.BufferAttribute(give, 1));
  /** Skeleton node behind each vertex. */
  geometry.userData.node = from;
  geometry.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(out.index) : Uint16Array.from(out.index), 1));
  return geometry;

  function axis(first: number): Ring[] {
    const chain: number[] = first === 0 ? [] : [s.parent[first]];
    for (let i = first; i !== -1 && alive(i); i = s.next[i]) chain.push(i);
    const rings = simplify(chain).map((i) => ring(i, s.radius[i]));
    if (first === 0) {
      // The trunk reaches into the ground, so slopes never show its end.
      const foot = ring(0, s.radius[0]);
      rings.unshift({ ...foot, y: foot.y - 1.2 });
      if (rings[2] && rings[2].y > 1.2) {
        const [a, b] = [rings[1], rings[2]];
        const foot = flare.giant ? flare.giant.relief.spec.rise * flare.giant.size : 0;
        const cuts = (foot ? (kind === "fine" ? [0.12, 0.35, 0.8, 1.5, 2.5] : [0.3, 1.1]).map((y) => y * foot) : kind === "fine" ? [0.25, 0.7, 1.6] : [0.5]).filter((y) => y < b.y);
        rings.splice(2, 0, ...cuts.map((y) => ({ ...a, y, x: a.x + ((b.x - a.x) * y) / b.y, z: a.z + ((b.z - a.z) * y) / b.y, radius: a.radius + ((b.radius - a.radius) * y) / b.y })));
      }
    } else if (rings.length > 1) {
      rings[0].radius = Math.min(s.radius[first] * 1.3 + 0.001, rings[0].radius * 0.96);
      // It moves with the limb it belongs to from the start.
      rings[0].twig = rings[1].twig;
    }
    return rings;
  }

  function ring(i: number, radius: number): Ring {
    const [x, y, z] = s.position.subarray(i * 3, i * 3 + 3);
    return { x, y, z, radius, joint: sway.flex[i], twig: sway.phase[i], birth: 0, fx: x, fy: y, fz: z, from: 0, death: i, light: light[i] };
  }

  /** Drop nodes that a straight piece passes closely enough (Ramer, Douglas and Peucker). */
  function simplify(chain: number[]): number[] {
    const keep = new Uint8Array(chain.length);
    keep[0] = keep[chain.length - 1] = 1;
    const spans: [number, number][] = [[0, chain.length - 1]];
    const at = (k: number): THREE.Vector3 => new THREE.Vector3().fromArray(s.position, chain[k] * 3);
    for (let span = spans.pop(); span; span = spans.pop()) {
      const [a, b] = span;
      const line = new THREE.Line3(at(a), at(b));
      let worst = 0;
      let split = -1;
      for (let k = a + 1; k < b; k++) {
        const slack = hangs(chain[k]) ? 0.25 : kind === "fine" ? s.radius[chain[k]] * 0.2 + 0.015 : s.radius[chain[k]] * 0.4 + 0.07;
        const p = at(k);
        const off = p.distanceTo(line.closestPointToPoint(p, true, new THREE.Vector3())) / slack;
        if (off > Math.max(1, worst)) [worst, split] = [off, k];
      }
      if (split > 0) {
        keep[split] = 1;
        spans.push([a, split], [split, b]);
      }
    }
    return chain.filter((_, k) => keep[k]);
  }
}
