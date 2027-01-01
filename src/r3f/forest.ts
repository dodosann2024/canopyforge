import { useFrame } from "@react-three/fiber";
import { createElement, forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import { Forest as ForestInstance, forestTrees, growTree, type ForestOptions, type ScatterOptions } from "../index";
import { useTouched } from "./contact";
import { useClimate, type ClimateProps } from "./seasons";
import { defined, FRAME, unwrap, useInstance, type PlacementProps, type Refable } from "./support";
import { useInWeather } from "./weather";

/** Options of `useForest`. Pass `height` and `keep` as functions that stay the same between renders. */
export interface UseForestOptions extends ForestOptions, ClimateProps {
  /** Sun whose shadow should follow the camera through the forest. Its target has to be at the origin. */
  sun?: Refable<THREE.DirectionalLight>;
}

/** Props of `<Forest>`. `scale` is the size range of the trees, not that of the group. */
export interface ForestProps extends UseForestOptions, Omit<PlacementProps, "scale"> {}

/**
 * Grow a forest, keep it moving and free it again. Returns null during the first render, then the
 * forest; draw it with `<primitive object={forest.object} />`. Trees are grown again when species,
 * variants, seed or quality change. Count, area and everything else about their places is quick.
 */
export function useForest(options: UseForestOptions = {}): ForestInstance | null {
  const { quality = "medium", bark, velocity, floor = true, results, species, variants, seed, sun } = options;
  const { count, area, spacing, scale, height, keep, clearings, placements } = options;
  const places: ScatterOptions = { count, area, spacing, scale, height, keep, clearings, placements };
  const plan = { ...places, species, variants, seed };
  const trees = forestTrees(plan, quality);
  const grown = useMemo(() => results ?? trees.map((tree) => growTree(tree.params)), [results ?? JSON.stringify(trees.map((tree) => tree.params))]);
  const live = useInstance(() => new ForestInstance({ ...plan, quality, bark, velocity, floor, results: grown }), [grown, JSON.stringify([trees, seed]), quality, bark, velocity, floor]);
  const [forest, alive] = live;

  const placed = useRef<ForestInstance | null>(null);
  useLayoutEffect(() => {
    if (!forest || alive.current !== forest) return;
    if (placed.current === forest) forest.scatter(places);
    placed.current = forest;
  }, [forest, JSON.stringify(places), height, keep]);

  useClimate(live, options);
  useInWeather(live);
  useTouched(live);

  const aimed = useRef<THREE.Vector3 | null>(null);
  useFrame(({ camera }, dt) => {
    if (!forest) return;
    const light = unwrap(sun);
    if (light) {
      // `aimShadow` moves the light. If it is somewhere else now, the scene has given it a new direction.
      if (!aimed.current?.equals(light.position)) light.target.position.set(0, 0, 0);
      forest.aimShadow(light, camera);
      aimed.current = (aimed.current ?? light.position.clone()).copy(light.position);
    }
    forest.update(dt, camera);
  }, FRAME.plants);
  return forest;
}

/** Many trees at once. The ref gives the `Forest` of the core library, for everything that has no prop. */
export const Forest = forwardRef<ForestInstance, ForestProps>(function Forest({ children, name, position, rotation, visible, ...options }, ref) {
  const forest = useForest(options);
  useImperativeHandle(ref, () => forest!, [forest]);
  return createElement("group", defined({ name, position, rotation, visible }), forest && createElement("primitive", { key: forest.object.uuid, object: forest.object }), children);
});
