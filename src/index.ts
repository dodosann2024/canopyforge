export {
  growTree,
  sampleGrowth,
  defaultParams,
  cloneParams,
  applySpecies,
  clampParam,
  PARAM_LIMITS,
  GROWTH_KEYS,
  SPECIES,
  SPECIES_IDS,
  QUALITY_BUDGET,
  buildWindRig,
  SwaySolver,
  createLeafFall,
  stepLeafFall,
  foliageColor,
  foliageRetention,
  defaultWindClip,
  cloneWind,
  windSpeedAt,
  sampleWindCurve,
  nextGustId,
  EFFECT_BUDGET,
  WeatherModel,
  LeafFlight,
  BranchCover,
  foliageShare,
  leafDropTime,
  leafStage,
  leafTraits,
  seasonTemperature,
  seasonWeather,
  yearDate,
} from "./core/index";

export type {
  TreeParams,
  Skeleton,
  Shoots,
  Bounds,
  GrowResult,
  SpeciesId,
  LeafForm,
  Quality,
  WindClip,
  WindKeyframe,
  FallingLeaf,
  LeafFallState,
  LeafFallOptions,
  WindRig,
  QualityBudget,
  EffectBudget,
  FlightOptions,
  LeafStage,
  LeafTraits,
  LooseLeaf,
  SnowSlide,
  WeatherOptions,
  WeatherState,
} from "./core/index";

export { Tree, createTree } from "./three/Tree";
export { Weather, createWeather } from "./three/weather";
export type { WeatherLight, WeatherSceneOptions } from "./three/weather";
export type { TreeOptions, TreeRenderOptions, TreeStats, WindControl } from "./three/Tree";
export type { VelocityUniforms } from "./three/shaders";
export type { BarkTextures } from "./three/textures";
export { loadBarkTextures, makeLeafTexture, makeGroundTexture, makeHumanTexture } from "./three/textures";
