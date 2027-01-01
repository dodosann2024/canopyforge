import { useFrame, useThree } from "@react-three/fiber";
import { createContext, createElement, forwardRef, Fragment, useContext, useImperativeHandle, useLayoutEffect, useRef, type ReactNode } from "react";
import type * as THREE from "three";
import { Weather as WeatherInstance, type WeatherLight, type WeatherOptions, type WeatherSceneOptions, type WeatherSubject } from "../index";
import { FRAME, unwrap, useInstance, useSetting, type Live, type Refable } from "./support";

const Current = createContext<WeatherInstance | null>(null);

/** A ground for the weather: a mesh, its material, or a ref to either. */
export type Ground = Refable<THREE.Mesh | THREE.Material>;

/** Props of `<Weather>`. */
export interface WeatherProps extends WeatherSceneOptions {
  /** Ground that gets wet, holds puddles and gathers snow. It should lie at height 0. */
  ground?: Ground | Ground[];
  /** Colours of sky and light that the weather borrows. Match them to your scene. */
  light?: Partial<Record<keyof WeatherLight, THREE.ColorRepresentation>>;
  /** Draw what the puddles reflect. On by default. */
  reflections?: boolean;
  /** Your scene. Every `<Tree>` and `<Forest>` in here gets wet and snowed on. */
  children?: ReactNode;
}

/** The `Weather` of the nearest `<Weather>` around this component, or null outside and during the first render. */
export function useWeather(): WeatherInstance | null {
  return useContext(Current);
}

/** Let the weather around this component act on a plant for as long as it lives. */
export function useInWeather([plant, alive]: Live<WeatherSubject>): void {
  const weather = useWeather();
  useLayoutEffect(() => {
    if (!weather || !plant || alive.current !== plant) return;
    weather.add(plant);
    return () => weather.remove(plant);
  }, [weather, plant]);
}

function materialsOf(ground: WeatherProps["ground"]): Set<THREE.Material> {
  const out = new Set<THREE.Material>();
  for (const entry of Array.isArray(ground) ? ground : [ground]) {
    const item = unwrap(entry);
    if (!item) continue;
    for (const material of "isMaterial" in item ? [item] : [(item as THREE.Mesh).material].flat()) out.add(material);
  }
  return out;
}

const CALM: WeatherOptions = { rain: 0, snow: 0, temperature: 4, pace: 1 };

/** Rain and snow for everything inside. The ref gives the `Weather` of the core library. */
export const Weather = forwardRef<WeatherInstance, WeatherProps>(function Weather({ rain, snow, temperature, pace, quality = "medium", velocity = false, ground, light, reflections = true, children }, ref) {
  const live = useInstance(() => new WeatherInstance({ quality, velocity }), [velocity]);
  const [weather, alive] = live;
  const camera = useThree((state) => state.camera);
  useImperativeHandle(ref, () => weather!, [weather]);

  const drawn = useRef({ by: weather, quality });
  useLayoutEffect(() => {
    if (!weather || alive.current !== weather) return;
    if (drawn.current.by === weather && drawn.current.quality !== quality) weather.setQuality(quality);
    drawn.current = { by: weather, quality };
  }, [weather, quality]);
  const asked = [rain, snow, temperature, pace].every((value) => value === undefined) ? undefined : { rain, snow, temperature, pace };
  useSetting<WeatherInstance, Partial<WeatherOptions>>(live, asked, CALM, (it, value) => it.set({ ...CALM, ...JSON.parse(JSON.stringify(value)) }));
  useSetting(live, light, {}, (it, value) => {
    for (const [name, colour] of Object.entries(value)) it.light[name as keyof WeatherLight].set(colour);
  });

  const dressed = useRef<{ by: WeatherInstance | null; materials: Set<THREE.Material> }>({ by: null, materials: new Set() });
  useLayoutEffect(() => {
    if (!weather || alive.current !== weather) return;
    const before = dressed.current.by === weather ? dressed.current.materials : new Set<THREE.Material>();
    const materials = materialsOf(ground);
    for (const material of before) if (!materials.has(material)) weather.removeGround(material);
    for (const material of materials) if (!before.has(material)) weather.addGround(material);
    dressed.current = { by: weather, materials };
  });

  useFrame((state, dt) => weather?.update(dt, state.camera), FRAME.weather);
  useFrame((state) => {
    if (reflections && weather && "isPerspectiveCamera" in camera) weather.renderReflections(state.gl, state.scene, state.camera as THREE.PerspectiveCamera);
  }, FRAME.reflections);

  const object = weather && createElement("primitive", { key: weather.object.uuid, object: weather.object });
  return createElement(Current.Provider, { value: weather }, createElement(Fragment, null, object, children));
});
