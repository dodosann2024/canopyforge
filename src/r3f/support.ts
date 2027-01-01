import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, useState, type DependencyList, type ReactNode, type RefObject } from "react";
import type * as THREE from "three";

/**
 * Order within a frame. Camera controls usually run at -1, then the wind moves on, the weather reads
 * the camera, colliders go where their objects are, plants move, and reflections come last. Only
 * positive numbers take over rendering.
 */
export const FRAME = { wind: -0.35, weather: -0.3, colliders: -0.25, plants: -0.2, reflections: -0.1 } as const;

/** Where a component stands in the scene. Passed on to the `<group>` around it. */
export interface PlacementProps {
  /** Name of the group. */
  name?: string;
  /** Position in metres. */
  position?: THREE.Vector3 | [x: number, y: number, z: number];
  /** Rotation in radians. */
  rotation?: THREE.Euler | [x: number, y: number, z: number];
  /** Size factor, one for all axes or one each. */
  scale?: THREE.Vector3 | [x: number, y: number, z: number] | number;
  /** Set to false to hide it. */
  visible?: boolean;
  /** Objects that move along with it. */
  children?: ReactNode;
}

/** A ref to something, or the thing itself. */
export type Refable<T> = T | RefObject<T | null>;

/** Look inside a ref. */
export function unwrap<T extends object>(value: Refable<T> | null | undefined): T | null {
  return value ? ("current" in value ? value.current : value) : null;
}

interface Disposable {
  dispose(): void;
}

/** The instance to draw, and a ref to the one that is alive during effects, before the next render. */
export type Live<T> = readonly [instance: T | null, alive: RefObject<T | null>];

/**
 * Create something that owns graphics memory, and free it on unmount or when `deps` change.
 * Strict mode mounts twice, so what was disposed once is never used again.
 */
export function useInstance<T extends Disposable>(make: () => T, deps: DependencyList): Live<T> {
  const [instance, setInstance] = useState<T | null>(null);
  const alive = useRef<T | null>(null);
  useLayoutEffect(() => {
    const made = make();
    alive.current = made;
    setInstance(made);
    return () => {
      alive.current = null;
      made.dispose();
    };
  }, deps);
  return [instance, alive];
}

/**
 * Pass a prop on to an instance whenever its content changes. A prop that was never given is left
 * alone, so the instance can be steered through its ref. One that is taken away goes back to `initial`.
 * @param key what to compare instead of the content
 */
export function useSetting<T, V>([instance, alive]: Live<T>, value: V | undefined, initial: V, apply: (instance: T, value: V) => void, key: unknown = JSON.stringify(value)): void {
  const given = useRef<T | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    if (!instance || alive.current !== instance) return;
    if (value === undefined && given.current !== instance) return;
    given.current = value === undefined ? null : instance;
    apply(instance, value ?? initial);
    invalidate();
  }, [instance, key]);
}

/** Fiber would set a property to undefined if it were passed on. */
export function defined(props: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));
}
