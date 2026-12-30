import type { Vec3 } from "./math";

export type SpeciesId = "sycamore" | "oak" | "pine" | "birch" | "willow";
export type LeafForm = "cards" | "needles" | "clusters";
export type Quality = "low" | "medium" | "high";

export interface GrowOptions {
  quality?: Quality;
}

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

export interface TreeNode {
  parent: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  radius: number;
  year: number;
  order: number;
  alive: boolean;
  light: number;
  leaf: boolean;
}

export interface YearSnapshot {
  year: number;
  nodeCount: number;
  height: number;
  positions: Float32Array;
  radii: Float32Array;
  parents: Int32Array;
  alive: Uint8Array;
}

export interface LeafInstance {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  tx: number;
  ty: number;
  tz: number;
  scale: number;
  node: number;
  twist: number;
  year: number;
  light: number;
}

export interface GrowResult {
  params: TreeParams;
  nodes: TreeNode[];
  leaves: LeafInstance[];
  snapshots: YearSnapshot[];
  height: number;
  age: number;
  unitCount: number;
  nodeCount: number;
  growMs: number;
  quality: Quality;
  bounds: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
}

export interface SpeciesLook {
  bark: [number, number, number];
  barkDark: [number, number, number];
  leaf: [number, number, number];
  leafBack: [number, number, number];
  leafSize: number;
  leafAspect: number;
  needle: boolean;
  crownBias: number;
  trunkRatio: number;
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

export function nodePos(n: TreeNode): Vec3 {
  return { x: n.x, y: n.y, z: n.z };
}

export function nodeDir(n: TreeNode): Vec3 {
  return { x: n.dx, y: n.dy, z: n.dz };
}
