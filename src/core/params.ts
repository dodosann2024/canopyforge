import type { LeafForm, SpeciesId, TreeParams } from "./types";
import { SPECIES, SPECIES_IDS } from "./species";

/** Sensible range and step of every numeric growth parameter, for sliders and for `clampParam`. */
export const PARAM_LIMITS: Record<string, { min: number; max: number; step: number }> = {
  age: { min: 1, max: 80, step: 1 },
  seed: { min: 0, max: 99999, step: 1 },
  addAngle: { min: 8, max: 90, step: 0.1 },
  addFork: { min: 0, max: 1, step: 0.001 },
  favorBright: { min: 0, max: 1, step: 0.001 },
  growLength: { min: 0.15, max: 1.6, step: 0.001 },
  bendMass: { min: 0, max: 1.5, step: 0.001 },
  detail: { min: 0.25, max: 1.6, step: 0.001 },
  addSideBranches: { min: 0, max: 5, step: 1 },
  addChance: { min: 0, max: 1, step: 0.001 },
  addChanceReduce: { min: 0, max: 0.95, step: 0.001 },
  addOnlyOnEnd: { min: 0, max: 1, step: 0.001 },
  addBudLife: { min: 1, max: 8, step: 1 },
  addRegenerate: { min: 0, max: 1, step: 0.001 },
  addTwist: { min: 0, max: 180, step: 0.1 },
  addHorizontal: { min: 0, max: 1, step: 0.001 },
  addUp: { min: -0.4, max: 1, step: 0.001 },
  favorEnd: { min: 0, max: 1, step: 0.001 },
  favorEndReduce: { min: 0, max: 1, step: 0.001 },
  favorRising: { min: 0, max: 1, step: 0.001 },
  growNodes: { min: 1, max: 8, step: 1 },
  thickenTips: { min: 0.002, max: 0.03, step: 0.0001 },
  thickenTipsReduce: { min: 0, max: 0.8, step: 0.001 },
  thickenJoin: { min: 0.2, max: 1.4, step: 0.001 },
  thickenDeadwood: { min: 0, max: 1, step: 0.001 },
  turnRandom: { min: 0, max: 25, step: 0.1 },
  turnToLight: { min: 0, max: 1, step: 0.001 },
  turnUp: { min: -0.4, max: 1, step: 0.001 },
  turnToHorizon: { min: 0, max: 1, step: 0.001 },
  shadeArea: { min: 0.5, max: 20, step: 0.01 },
  shadeAreaDepth: { min: 0.05, max: 2, step: 0.001 },
  shadeAreaReduce: { min: 0, max: 1, step: 0.001 },
};

/** Round a value to the step of a parameter and keep it within its limits. */
export function clampParam(key: keyof TreeParams, value: number): number {
  const lim = PARAM_LIMITS[key as string];
  if (!lim) return value;
  const stepped = Math.round(value / lim.step) * lim.step;
  return Math.min(lim.max, Math.max(lim.min, Number(stepped.toFixed(6))));
}

/** A fresh copy of the preset of a species. */
export function defaultParams(species: SpeciesId = "sycamore"): TreeParams {
  return { ...SPECIES[species].params };
}

/** Copy a set of parameters. */
export function cloneParams(p: TreeParams): TreeParams {
  return { ...p };
}

/** Change the species. The seed stays, and so does an age that was chosen by hand: otherwise the new species starts at its own usual age. */
export function applySpecies(base: TreeParams, species: SpeciesId): TreeParams {
  const next = { ...SPECIES[species].params };
  if (base.age !== SPECIES[base.species].params.age) next.age = base.age;
  next.seed = base.seed;
  next.leafForm = SPECIES[species].params.leafForm;
  return next;
}

export function isLeafForm(v: string): v is LeafForm {
  return v === "cards" || v === "needles" || v === "clusters";
}

export function isSpeciesId(v: string): v is SpeciesId {
  return (SPECIES_IDS as string[]).includes(v);
}

/** What a species that follows its own growth rules listens to. */
const FORM_KEYS: (keyof TreeParams)[] = ["age", "seed", "growLength", "growNodes", "addAngle", "addSideBranches", "bendMass", "turnRandom", "thickenTips", "shadeArea", "shadeAreaDepth"];
/** What all of them but palms listen to, as those have no branches that join or die. */
const BRANCH_KEYS: (keyof TreeParams)[] = ["thickenJoin", "thickenTipsReduce"];

/** Whether a growth parameter changes anything for a species. Palms, conifers, birches, shrubs and the giants follow their own rules. */
export function paramApplies(species: SpeciesId, key: keyof TreeParams): boolean {
  const kind = SPECIES[species].habit?.form?.kind;
  if (!kind || !(key in PARAM_LIMITS) || key === "detail" || FORM_KEYS.includes(key)) return true;
  if (kind === "monument") return key === "thickenJoin";
  return (kind !== "palm" && BRANCH_KEYS.includes(key)) || (kind === "stem" && key === "thickenDeadwood");
}

/** Names of all growth parameters, in the order a user interface might show them. */
export const GROWTH_KEYS: (keyof TreeParams)[] = [
  "species",
  "leafForm",
  "age",
  "seed",
  "addAngle",
  "addFork",
  "favorBright",
  "growLength",
  "bendMass",
  "detail",
  "addSideBranches",
  "addChance",
  "addChanceReduce",
  "addOnlyOnEnd",
  "addBudLife",
  "addRegenerate",
  "addTwist",
  "addHorizontal",
  "addUp",
  "favorEnd",
  "favorEndReduce",
  "favorRising",
  "growNodes",
  "thickenTips",
  "thickenTipsReduce",
  "thickenJoin",
  "thickenDeadwood",
  "turnRandom",
  "turnToLight",
  "turnUp",
  "turnToHorizon",
  "shadeArea",
  "shadeAreaDepth",
  "shadeAreaReduce",
];
