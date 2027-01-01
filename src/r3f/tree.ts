import { useFrame } from "@react-three/fiber";
import { createElement, forwardRef, useImperativeHandle, useMemo } from "react";
import { createLeafFall, defaultParams, GROWTH_KEYS, growTree, Tree as TreeInstance, type GrowResult, type LeafFallOptions, type SpeciesId, type TreeParams, type TreeRenderOptions } from "../index";
import { useTouched } from "./contact";
import { useClimate, type ClimateProps } from "./seasons";
import { defined, FRAME, useInstance, useSetting, type PlacementProps } from "./support";
import { useInWeather } from "./weather";

/** Options of `useTree`: a species, any growth parameter, how to draw it, and wind and seasons. */
export interface UseTreeOptions extends Partial<TreeParams>, TreeRenderOptions, ClimateProps {
  /** Species preset. Defaults to `sycamore`. */
  species?: SpeciesId;
  /** A tree grown elsewhere, for example in a worker. Species and growth parameters are then ignored. */
  result?: GrowResult;
  /** Show the leaves or the bare skeleton. */
  display?: "leafy" | "skeleton";
  /** Show the tree at an age in years. By default it is fully grown. */
  growthTime?: number;
  /** Play growth from a seedling at this many years per second. */
  playGrowth?: number;
  /** How leaves come off while no time of year is set. */
  leafFall?: Partial<LeafFallOptions>;
}

/** Props of `<Tree>`. */
export interface TreeProps extends UseTreeOptions, PlacementProps {}

function paramsOf(options: UseTreeOptions): TreeParams {
  const given = Object.fromEntries(GROWTH_KEYS.filter((name) => options[name] !== undefined).map((name) => [name, options[name]])) as Partial<TreeParams>;
  return { ...defaultParams(given.species), ...given };
}

/**
 * Grow a tree, keep it moving and free it again. Returns null during the first render, then the
 * tree; draw it with `<primitive object={tree.object} />`. Growing happens when species or growth
 * parameters change. Inside `<Weather>` rain and snow act on it.
 */
export function useTree(options: UseTreeOptions = {}): TreeInstance | null {
  const { quality = "medium", bark, velocity, result, display, growthTime, playGrowth, leafFall } = options;
  const params = paramsOf(options);
  const grown = useMemo(() => result ?? growTree(params), [result ?? JSON.stringify(params)]);
  const live = useInstance(() => TreeInstance.fromResult(grown, { quality, bark, velocity }), [grown, quality, bark, velocity]);
  const [tree] = live;

  useClimate(live, options);
  useSetting<TreeInstance, "leafy" | "skeleton">(live, display, "leafy", (it, mode) => it.setDisplay(mode));
  useSetting(live, leafFall, {}, (it, value) => it.setLeafFall({ ...createLeafFall().options, ...value }));
  const growth = growthTime === undefined && playGrowth === undefined ? undefined : { growthTime, playGrowth };
  useSetting<TreeInstance, { growthTime?: number; playGrowth?: number }>(live, growth, {}, (it, { growthTime: year, playGrowth: speed }) => (speed ? it.playGrowth(speed) : it.setGrowthTime(year ?? it.result.age)));
  useInWeather(live);
  useTouched(live);
  useFrame((_, dt) => tree?.update(dt), FRAME.plants);
  return tree;
}

/** A single tree. The ref gives the `Tree` of the core library, for everything that has no prop. */
export const Tree = forwardRef<TreeInstance, TreeProps>(function Tree({ children, name, position, rotation, scale, visible, ...options }, ref) {
  const tree = useTree(options);
  useImperativeHandle(ref, () => tree!, [tree]);
  return createElement("group", defined({ name, position, rotation, scale, visible }), tree && createElement("primitive", { key: tree.object.uuid, object: tree.object }), children);
});
