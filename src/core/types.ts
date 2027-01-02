/** Name of a species preset. */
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
  | "boxwood"
  | "grandSakura"
  | "ancientSakura"
  | "worldTree";
/** Foliage kind stored with a preset. Saved by the demo, but not read by the current engine. */
export type LeafForm = "cards" | "needles" | "clusters";
/** How much detail is drawn. The shape of the tree is the same at every level. */
export type Quality = "mobile" | "low" | "medium" | "high";

/**
 * Everything that decides how a tree grows. Start from `defaultParams(species)`
 * and change what you need. Some species follow growth rules of their own and
 * ignore part of the list, see `paramApplies`.
 */
export interface TreeParams {
  /** Species preset. It sets leaves, bark, colours and growth habit. */
  species: SpeciesId;
  /** Stored with the preset. The current engine does not read it. */
  leafForm: LeafForm;
  /** Age in years, 1 to 80. */
  age: number;
  /** Same seed and parameters, same tree. */
  seed: number;
  /** Angle between a new side branch and its parent, in degrees. */
  addAngle: number;
  /** Chance that a strong tip splits into two equal leaders, 0..1. */
  addFork: number;
  /** How strongly growth goes to the best-lit branches, 0..1. Higher values make crowns clumpier. */
  favorBright: number;
  /** Length of a full year of growth in metres. */
  growLength: number;
  /** How far limbs sag under their own weight. */
  bendMass: number;
  /** Kept for saved files. The current engine does not read it; use `quality` instead. */
  detail: number;
  /** How readily side buds grow into branches. 3 is normal. */
  addSideBranches: number;
  /** Chance that a side bud with enough light grows out, 0..1. */
  addChance: number;
  /** How much that chance falls with every branch order, 0..0.95. */
  addChanceReduce: number;
  /** Above 0, only buds on recent growth branch out. 1 is the strictest. */
  addOnlyOnEnd: number;
  /** Years that an unused bud stays awake. */
  addBudLife: number;
  /** How often sleeping buds stay able to wake when light reaches them again, 0..1. */
  addRegenerate: number;
  /** Extra turn between one bud and the next along a branch, in degrees. */
  addTwist: number;
  /** Flattens new side branches, 0..1. */
  addHorizontal: number;
  /** Lifts new side branches, or lowers them if negative. */
  addUp: number;
  /** How much the tip of a branch is favoured over its side buds, 0..1. */
  favorEnd: number;
  /** How much that preference fades as the tree matures, 0..1. */
  favorEndReduce: number;
  /** Kept for saved files. The current engine does not read it. */
  favorRising: number;
  /** Nodes that a strong shoot adds per year. More nodes give more buds and smoother curves. */
  growNodes: number;
  /** Thickness of the finest twigs in metres (diameter). */
  thickenTips: number;
  /** Makes the finest twigs pass on less thickness to the branch below, 0..0.8. */
  thickenTipsReduce: number;
  /** How much thickness branches add up to where they join. Lower values give thinner trunks. */
  thickenJoin: number;
  /** How much shed branches still count toward the thickness of the trunk, 0..1. */
  thickenDeadwood: number;
  /** Random change of direction at every node, in degrees. */
  turnRandom: number;
  /** How strongly shoots bend toward light, 0..1. */
  turnToLight: number;
  /** Pulls growing shoots up, or down if negative. */
  turnUp: number;
  /** Levels growing shoots toward the horizontal, 0..1. */
  turnToHorizon: number;
  /** How much shade one leafy shoot casts. Higher values thin out the inner crown. */
  shadeArea: number;
  /** How far down that shade reaches. */
  shadeAreaDepth: number;
  /** How much better shaded branches survive, 0..1. */
  shadeAreaReduce: number;
}

/**
 * Branch graph stored as flat arrays. Index 0 is the root and a parent always
 * precedes its children, so a forward loop walks root to tip and a backward
 * loop walks tip to root.
 */
export interface Skeleton {
  /** Number of nodes, living and shed. */
  count: number;
  /** Index of the parent node, -1 for the root. */
  parent: Int32Array;
  /** Child that continues the same axis, or -1 at a tip. */
  next: Int32Array;
  /** Branch order: 0 trunk, 1 limb, 2 branch... */
  order: Uint8Array;
  /** xyz per node, metres, Y up. */
  position: Float32Array;
  /** Radius per node in metres. */
  radius: Float32Array;
  /** Fractional year in which the node appears. */
  birth: Float32Array;
  /** Year in which the branch was shed; Infinity while it is alive. */
  death: Float32Array;
  /** How each node is held: 0 grows as wood, 1 hangs down freely like a vine, 2 clings to the trunk. Only species with vines have it. */
  hold?: Uint8Array;
}

/** Leaf-bearing shoot. One spray of leaves is attached at `node`. */
export interface Shoots {
  /** Number of shoots. */
  count: number;
  /** Skeleton node that each shoot grows from. */
  node: Int32Array;
  /** Unit growth direction, xyz. */
  direction: Float32Array;
  /** Unit outward normal of the local foliage mass, xyz. Used for soft shading. */
  outward: Float32Array;
  /** 0 = buried in the crown, 1 = open sky. */
  light: Float32Array;
  /** Relative size, around 1. */
  size: Float32Array;
  /** Fractional year in which the shoot appears. */
  birth: Float32Array;
  /** Year in which the shoot turns into bare wood; Infinity on the finished tree. */
  death: Float32Array;
}

/** Axis-aligned box around the living tree, in metres. */
export interface Bounds {
  /** Lowest x. */
  minX: number;
  /** Lowest y. */
  minY: number;
  /** Lowest z. */
  minZ: number;
  /** Highest x. */
  maxX: number;
  /** Highest y. */
  maxY: number;
  /** Highest z. */
  maxZ: number;
}

/** A grown tree. Plain data without any reference to Three.js, so a worker can send it to the page. */
export interface GrowResult {
  /** Parameters it was grown from. */
  params: TreeParams;
  /** Branches, including those that were shed on the way. */
  skeleton: Skeleton;
  /** Shoots carrying leaves on the finished tree. */
  shoots: Shoots;
  /** Shoots that carried leaves at an earlier age. Only needed for growth playback. */
  pastShoots: Shoots;
  /** Tree height at the end of each year, index 0..age. */
  heights: Float32Array;
  /** Living node count at the end of each year, index 0..age. */
  nodeCounts: Uint32Array;
  /** Height of the finished tree in metres. */
  height: number;
  /** Age in years. */
  age: number;
  /** Living branch segments. */
  unitCount: number;
  /** Living nodes. */
  nodeCount: number;
  /** Time the simulation took, in milliseconds. */
  growMs: number;
  /** Box around the finished tree. */
  bounds: Bounds;
}

/** How a species is drawn. Colours are linear RGB. */
export interface SpeciesLook {
  /** Multiplied with the bark texture. */
  bark: [number, number, number];
  /** Colour of a summer leaf. */
  leaf: [number, number, number];
  /** Light transmitted through a backlit leaf. */
  leafThrough: [number, number, number];
  /** Leaf blade length in metres. */
  leafSize: number;
  /** Length of a leaf divided by its width. */
  leafAspect: number;
  /** Draws needles instead of leaf blades. */
  needle: boolean;
  /** Outline of the leaf. Species without one use their own or the lobed default. */
  shape?: "maple" | "ovate" | "round" | "lance" | "leaflet" | "sprig" | "tuft" | "triangle";
  /** Colour of young wood and twigs, linear. */
  twig?: [number, number, number];
  /** Wood thinner than this, in metres of radius, starts to take the colour of twigs. */
  twigSize?: number;
  /** How much wind a shoot catches next to its leaves alone, default 1. Stiff or dense crowns use less. */
  sail?: number;
  /** Bark drawn in code instead of the bundled one. */
  barkPattern?: "birch" | "cherry" | "palm";
  /** How leaves sit on a shoot and shoots on a branch. Without it they fan out all round. */
  spray?: SprayLook;
  /** Flowers that differ from those of the common cherry. */
  flower?: FlowerLook;
}

/** Flowers of a species that blossoms. */
export interface FlowerLook {
  /** Multiplied with the colour of the common cherry. */
  tint: [number, number, number];
  /** Length of a loose petal in metres. */
  petal: number;
}

/** Arrangement of leaves and shoots for species that do not fan out all round. */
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
  /** Leaves all round the shoot, as on a bottle brush. */
  around?: boolean;
}

/** One gust on the timeline of a `WindClip`. */
export interface WindKeyframe {
  /** Unique name within the clip, see `nextGustId`. */
  id: string;
  /** Time of the strongest moment in seconds. */
  time: number;
  /** Wind speed at that moment in m/s. */
  peak: number;
  /** Length of the gust from start to end in seconds. */
  length: number;
}

/** Editable wind over time: a base speed with gusts on top. */
export interface WindClip {
  /** Length of the clip in seconds. */
  duration: number;
  /** Start over at the end. */
  loop: boolean;
  /** Wind speed between gusts in m/s. */
  base: number;
  /** Gusts in any order. They may overlap. */
  gusts: WindKeyframe[];
}
