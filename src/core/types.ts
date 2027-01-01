export type SpeciesId =
  | "sycamore"
  | "oak"
  | "pine"
  | "birch"
  | "willow"
  | "spruce"
  | "cherry"
  | "palm"
  | "maple"
  | "silverBirch"
  | "weepingWillow"
  | "shrub"
  | "boxwood";
export type LeafForm = "cards" | "needles" | "clusters";
export type Quality = "mobile" | "low" | "medium" | "high";

export interface TreeParams {
  species: SpeciesId;
  leafForm: LeafForm;
  age: number;
  seed: number;
  addAngle: number;
  addFork: number;
  favorBright: number;
  growLength: number;
  bendMass: number;
  detail: number;
  addSideBranches: number;
  addChance: number;
  addChanceReduce: number;
  addOnlyOnEnd: number;
  addBudLife: number;
  addRegenerate: number;
  addTwist: number;
  addHorizontal: number;
  addUp: number;
  favorEnd: number;
  favorEndReduce: number;
  favorRising: number;
  growNodes: number;
  thickenTips: number;
  thickenTipsReduce: number;
  thickenJoin: number;
  thickenDeadwood: number;
  turnRandom: number;
  turnToLight: number;
  turnUp: number;
  turnToHorizon: number;
  shadeArea: number;
  shadeAreaDepth: number;
  shadeAreaReduce: number;
}

/**
 * Branch graph stored as flat arrays. Index 0 is the root and a parent always
 * precedes its children, so a forward loop walks root to tip and a backward
 * loop walks tip to root.
 */
export interface Skeleton {
  count: number;
  parent: Int32Array;
  /** Child that continues the same axis, or -1 at a tip. */
  next: Int32Array;
  /** Branch order: 0 trunk, 1 limb, 2 branch... */
  order: Uint8Array;
  /** xyz per node, metres, Y up. */
  position: Float32Array;
  radius: Float32Array;
  /** Fractional year in which the node appears. */
  birth: Float32Array;
  /** Year in which the branch was shed; Infinity while it is alive. */
  death: Float32Array;
}

/** Leaf-bearing shoot. One spray of leaves is attached at `node`. */
export interface Shoots {
  count: number;
  node: Int32Array;
  /** Unit growth direction, xyz. */
  direction: Float32Array;
  /** Unit outward normal of the local foliage mass, xyz. Used for soft shading. */
  outward: Float32Array;
  /** 0 = buried in the crown, 1 = open sky. */
  light: Float32Array;
  /** Relative size, around 1. */
  size: Float32Array;
  birth: Float32Array;
  /** Year in which the shoot turns into bare wood; Infinity on the finished tree. */
  death: Float32Array;
}

export interface Bounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface GrowResult {
  params: TreeParams;
  skeleton: Skeleton;
  /** Shoots carrying leaves on the finished tree. */
  shoots: Shoots;
  /** Shoots that carried leaves at an earlier age. Only needed for growth playback. */
  pastShoots: Shoots;
  /** Tree height at the end of each year, index 0..age. */
  heights: Float32Array;
  /** Living node count at the end of each year, index 0..age. */
  nodeCounts: Uint32Array;
  height: number;
  age: number;
  /** Living branch segments. */
  unitCount: number;
  /** Living nodes. */
  nodeCount: number;
  growMs: number;
  bounds: Bounds;
}

export interface SpeciesLook {
  /** Multiplied with the bark texture. */
  bark: [number, number, number];
  leaf: [number, number, number];
  /** Light transmitted through a backlit leaf. */
  leafThrough: [number, number, number];
  /** Leaf blade length in metres. */
  leafSize: number;
  leafAspect: number;
  needle: boolean;
  /** Outline of the leaf. Species without one use their own or the lobed default. */
  shape?: "maple" | "ovate" | "round" | "lance" | "leaflet" | "sprig" | "triangle";
  /** Colour of young wood and twigs, linear. */
  twig?: [number, number, number];
  /** Wood thinner than this, in metres of radius, starts to take the colour of twigs. */
  twigSize?: number;
  /** How much wind a shoot catches next to its leaves alone, default 1. Stiff crowns use less. */
  sail?: number;
  /** Bark drawn in code instead of the bundled one. */
  barkPattern?: "birch" | "cherry" | "palm";
  /** How leaves sit on a shoot and shoots on a branch. Without it they fan out all round. */
  spray?: SprayLook;
}

export interface SprayLook {
  /** How far shoots stray from the direction of their branch. 0 follows it exactly. */
  swing: number;
  /** Angle between a leaf and its shoot in radians, smallest and largest. */
  spread: [number, number];
  /** How far leaves stand out of the plane of the shoot, lowest and highest. */
  lift: [number, number];
  /** Length of a shoot in metres. */
  length: number;
  /** Leaves in opposite pairs, as on a feather. Holds the number of pairs per quality level's leaf count. */
  paired?: boolean;
}

export interface WindKeyframe {
  id: string;
  time: number;
  peak: number;
  length: number;
}

export interface WindClip {
  duration: number;
  loop: boolean;
  base: number;
  gusts: WindKeyframe[];
}
