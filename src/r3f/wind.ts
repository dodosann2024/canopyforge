import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, useState } from "react";
import { createWind, type Wind, type WindOptions } from "../index";
import { FRAME } from "./support";

const USUAL = { direction: [1, 0, 0.22], strength: 3.2, gustiness: 0.3, curve: null, enabled: true, origin: [0, 0, 0], gustSpeed: 14, height: null } satisfies WindOptions;

/**
 * One wind for the whole scene, moved on once per frame before anything reads it. Hand it to
 * `<Tree wind={wind}>` and `<Forest wind={wind}>`, and call `wind.sample` in `useFrame` for particles,
 * flags and physics. Options may change at any time; `height` should stay the same function between renders.
 */
export function useWind(options: WindOptions = {}): Wind {
  const [wind] = useState(() => createWind(options));
  const invalidate = useThree((state) => state.invalidate);
  const given = useRef<WindOptions>(options);
  useLayoutEffect(() => {
    const now = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
    // What is no longer given goes back to its default, and what never was stays as `wind.set` left it.
    const gone = Object.fromEntries(Object.entries(USUAL).filter(([name]) => given.current[name as keyof WindOptions] !== undefined && !(name in now)));
    wind.set({ ...gone, ...now });
    given.current = now;
    invalidate();
  }, [wind, JSON.stringify(options), options.height]);
  useFrame((_, dt) => wind.update(dt), FRAME.wind);
  return wind;
}
