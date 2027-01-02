import { HOLD } from "./monument";
import { SPECIES } from "./species";
import type { GrowResult } from "./types";

/**
 * Wind rig: how a skeleton is split for animation.
 *
 * - Joints cover trunk, limbs and branches. They are simulated on the CPU.
 * - Twig groups are the small subtrees hanging off joints. Each bends as one
 *   whip in the vertex shader.
 * - Leaves flutter in the vertex shader around their own petiole.
 *
 * Wood, leaf stalks and leaves at the same rest position share the same joint
 * and twig, so they receive exactly the same transform and cannot separate.
 */
export interface WindRig {
  /** Number of joints. Joint 0 is the root and never moves. */
  jointCount: number;
  /** Parent joint, always a smaller index. -1 for the root. */
  parent: Int32Array;
  /** Rest position of each joint. */
  rest: Float32Array;
  /** Skeleton node behind each joint. */
  node: Int32Array;
  /** Branch radius at each joint in metres. */
  radius: Float32Array;
  /** Leaf area carried above the joint, m². */
  sail: Float32Array;
  /** Offset from the parent joint to the centre of that leaf area. */
  lever: Float32Array;
  /** Joints between this one and the tip of its axis. */
  chain: Float32Array;
  /** Number of twigs. */
  twigCount: number;
  /** Pivot xyz and length per twig. Twig 0 is rigid. */
  twigPivot: Float32Array;
  /** Rest direction xyz and phase per twig. */
  twigDir: Float32Array;
  /** Joint index per skeleton node. */
  nodeJoint: Int32Array;
  /** Twig index per skeleton node. */
  nodeTwig: Int32Array;
  /** Length in metres of what hangs below the parent of each joint, for the joints of vines. 0 for wood. */
  hang?: Float32Array;
}

/** One-sided leaf area of a spray, m². Sets how hard wind pulls on the crown. */
const SPRAY_AREA = 0.06;
const SPRAY_LENGTH = 0.32;

/** Species with sprays of their own range from tiny box leaves to palm leaflets, so their area follows from the leaves. */
function sprayArea(result: GrowResult): number {
  const { look } = SPECIES[result.params.species];
  const area = look.spray ? ((look.needle ? 1.2 : 4.5) * look.leafSize ** 2) / look.leafAspect : SPRAY_AREA;
  return area * (look.sail ?? 1);
}

/** Share of the joints that vines get. */
const VINE_SHARE = 0.45;

/** Split a grown tree into joints and twigs for `SwaySolver`. More joints move in more detail and cost more CPU time. A tree with vines may get some more than `maxJoints`. */
export function buildWindRig(result: GrowResult, maxJoints: number): WindRig {
  const s = result.skeleton;
  const n = s.count;
  const alive = (i: number): boolean => s.death[i] === Infinity;

  const hold = s.hold;
  const hangs = (i: number): boolean => hold?.[i] === HOLD.hang;
  const ropes = hold ? ropesOf(result, Math.max(1, maxJoints * VINE_SHARE)) : null;

  const size = new Uint32Array(n);
  for (let i = n - 1; i > 0; i--) {
    if (!alive(i) || hold?.[i]) continue;
    size[i]++;
    size[s.parent[i]] += size[i];
  }
  // Largest subtrees become joints. A parent is never smaller than its child,
  // so the selected set is always connected to the root.
  const sorted = Array.from(size.subarray(1)).filter((v) => v > 0).sort((a, b) => b - a);
  const minSize = Math.max(6, sorted[Math.min(sorted.length - 1, maxJoints - (ropes?.count ?? 0))] + 1);

  const nodeJoint = new Int32Array(n);
  const nodeTwig = new Int32Array(n);
  const joints: number[] = [0];
  /** Joint below each one. */
  const below: number[] = [-1];
  const twigRoots: number[] = [-1];
  for (let i = 1; i < n; i++) {
    const p = s.parent[i];
    if (hold?.[i] === HOLD.cling) {
      nodeJoint[i] = nodeJoint[p];
    } else if (hangs(i)) {
      // A stretch of a vine turns as one piece, around the end of the stretch above it.
      if (nodeJoint[i] > 0) continue;
      below.push(nodeJoint[p]);
      const stretch = ropes!.stretch(i);
      for (const k of stretch) nodeJoint[k] = joints.length;
      joints.push(stretch[stretch.length - 1]);
    } else if (alive(i) && (size[i] >= minSize || ropes?.carries[i]) && nodeTwig[p] === 0) {
      below.push(nodeJoint[p]);
      nodeJoint[i] = joints.length;
      joints.push(i);
    } else {
      nodeJoint[i] = nodeJoint[p];
      if (nodeTwig[p] === 0) {
        nodeTwig[i] = twigRoots.length;
        twigRoots.push(i);
      } else nodeTwig[i] = nodeTwig[p];
    }
  }

  const jointCount = joints.length;
  const parent = new Int32Array(jointCount);
  const rest = new Float32Array(jointCount * 3);
  const radius = new Float32Array(jointCount);
  const sail = new Float32Array(jointCount);
  const lever = new Float32Array(jointCount * 3);
  const chain = new Float32Array(jointCount).fill(1);
  const moment = new Float64Array(jointCount * 3);
  const area = sprayArea(result);
  for (let j = 0; j < jointCount; j++) {
    const i = joints[j];
    parent[j] = below[j];
    rest.set(s.position.subarray(i * 3, i * 3 + 3), j * 3);
    radius[j] = s.radius[i];
  }
  for (let k = 0; k < result.shoots.count; k++) {
    const i = result.shoots.node[k];
    const j = nodeJoint[i];
    sail[j] += area;
    for (let c = 0; c < 3; c++) moment[j * 3 + c] += area * s.position[i * 3 + c];
  }
  for (let j = jointCount - 1; j > 0; j--) {
    const p = parent[j];
    // Bare wood catches a little wind too.
    const wood = radius[j] * 0.3;
    sail[j] += wood;
    for (let c = 0; c < 3; c++) {
      moment[j * 3 + c] += wood * rest[j * 3 + c];
      lever[j * 3 + c] = moment[j * 3 + c] / sail[j] - rest[p * 3 + c];
      moment[p * 3 + c] += moment[j * 3 + c];
    }
    sail[p] += sail[j];
    chain[p] = Math.max(chain[p], chain[j] + 1);
  }

  let hang: Float32Array | undefined;
  if (ropes) {
    hang = new Float32Array(jointCount);
    for (let j = jointCount - 1; j > 0; j--) {
      if (!hangs(joints[j])) continue;
      hang[j] += Math.hypot(...[0, 1, 2].map((c) => rest[j * 3 + c] - rest[parent[j] * 3 + c]));
      if (hangs(joints[parent[j]])) hang[parent[j]] = Math.max(hang[parent[j]], hang[j]);
    }
  }

  const twigCount = twigRoots.length;
  const twigPivot = new Float32Array(twigCount * 4);
  const twigDir = new Float32Array(twigCount * 4);
  const sum = new Float64Array(twigCount * 3);
  for (let i = 1; i < n; i++) {
    const t = nodeTwig[i];
    if (t === 0) continue;
    const a = nodeJoint[i] * 3;
    const dx = s.position[i * 3] - rest[a];
    const dy = s.position[i * 3 + 1] - rest[a + 1];
    const dz = s.position[i * 3 + 2] - rest[a + 2];
    sum[t * 3] += dx;
    sum[t * 3 + 1] += dy;
    sum[t * 3 + 2] += dz;
    twigPivot[t * 4 + 3] = Math.max(twigPivot[t * 4 + 3], Math.hypot(dx, dy, dz) + SPRAY_LENGTH);
  }
  twigPivot[3] = 1e6;
  twigDir[1] = 1;
  for (let t = 1; t < twigCount; t++) {
    const a = nodeJoint[twigRoots[t]] * 3;
    twigPivot.set(rest.subarray(a, a + 3), t * 4);
    const l = Math.hypot(sum[t * 3], sum[t * 3 + 1], sum[t * 3 + 2]) || 1;
    twigDir[t * 4] = sum[t * 3] / l;
    twigDir[t * 4 + 1] = sum[t * 3 + 1] / l;
    twigDir[t * 4 + 2] = sum[t * 3 + 2] / l;
    twigDir[t * 4 + 3] = (t * 2.39996) % (Math.PI * 2);
  }

  return { jointCount, parent, rest, node: Int32Array.from(joints), radius, sail, lever, chain, twigCount, twigPivot, twigDir, nodeJoint, nodeTwig, ...(hang ? { hang } : {}) };
}

/** How vines are cut into stretches, and the wood that carries them. */
function ropesOf(result: GrowResult, most: number): { count: number; carries: Uint8Array; stretch(first: number): number[] } {
  const { count: n, parent, hold } = result.skeleton;
  const carries = new Uint8Array(n);
  /** Nodes hanging on each node, and the last of them. */
  const held = new Uint32Array(n);
  const after = new Int32Array(n).fill(-1);
  let total = 0;
  for (let i = n - 1; i > 0; i--) {
    const p = parent[i];
    if (hold![i] === HOLD.hang) {
      total++;
      held[p]++;
      after[p] = i;
      if (hold![p] !== HOLD.hang) carries[p] = 1;
    } else if (carries[i]) carries[p] = 1;
  }
  const stretchOf = (first: number, longest: number): number[] => {
    const out = [first];
    // It ends where another strand branches off, which turns around that place.
    while (out.length < longest && held[out[out.length - 1]] === 1) out.push(after[out[out.length - 1]]);
    return out;
  };
  const countOf = (longest: number): number => {
    let count = 0;
    const seen = new Uint8Array(n);
    for (let i = 1; i < n; i++) {
      if (hold![i] !== HOLD.hang || seen[i]) continue;
      count++;
      for (const k of stretchOf(i, longest)) seen[k] = 1;
    }
    return count;
  };
  let longest = Math.max(2, Math.floor(total / most));
  while (longest < 64 && countOf(longest) > most) longest++;
  return { count: countOf(longest), carries, stretch: (first) => stretchOf(first, longest) };
}
