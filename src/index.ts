export {
  growTree,
  sampleGrowth,
  childrenMap,
  liveBounds,
  defaultParams,
  cloneParams,
  applySpecies,
  clampParam,
  PARAM_LIMITS,
  GROWTH_KEYS,
  SPECIES,
  SPECIES_IDS,
  QUALITY_BUDGET,
  createLeafFall,
  stepLeafFall,
  foliageColor,
  foliageRetention,
  defaultWindClip,
  cloneWind,
  windSpeedAt,
  sampleWindCurve,
  nextGustId,
} from "./core/index";

export type {
  TreeParams,
  TreeNode,
  GrowResult,
  GrowOptions,
  YearSnapshot,
  LeafInstance,
  SpeciesId,
  LeafForm,
  Quality,
  WindClip,
  WindKeyframe,
  FallingLeaf,
  LeafFallState,
  LeafFallOptions,
} from "./core/index";

export { Tree, createTree } from "./three/Tree";
export type { TreeOptions, TreeStats, WindControl } from "./three/Tree";
export { makeBarkTexture, makeLeafTexture, makeGroundTexture, makeHumanTexture } from "./three/textures";
