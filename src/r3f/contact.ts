import { useFrame, useThree } from "@react-three/fiber";
import { createElement, forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { CapsuleCollider } from "../index";
import { defined, FRAME, type Live, type PlacementProps } from "./support";

interface Touchable {
  addColliders(colliders: Iterable<CapsuleCollider>): void;
  removeColliders(colliders?: Iterable<CapsuleCollider>): void;
}

/** Plants and colliders of one scene, so that neither has to know about the other. */
class Meeting {
  private readonly plants = new Set<Touchable>();
  private readonly colliders = new Set<CapsuleCollider>();

  plant(plant: Touchable): () => void {
    this.plants.add(plant);
    if (this.colliders.size > 0) plant.addColliders(this.colliders);
    return () => {
      this.plants.delete(plant);
      plant.removeColliders(this.colliders);
    };
  }

  collider(collider: CapsuleCollider): () => void {
    this.colliders.add(collider);
    for (const plant of this.plants) plant.addColliders([collider]);
    return () => {
      this.colliders.delete(collider);
      for (const plant of this.plants) plant.removeColliders([collider]);
    };
  }
}

const meetings = new WeakMap<THREE.Scene, Meeting>();

function useMeeting(): Meeting {
  const scene = useThree((state) => state.scene);
  let meeting = meetings.get(scene);
  if (!meeting) meetings.set(scene, (meeting = new Meeting()));
  return meeting;
}

/** Let the colliders of the scene push a plant for as long as it lives. */
export function useTouched([plant, alive]: Live<Touchable>): void {
  const meeting = useMeeting();
  useLayoutEffect(() => (plant && alive.current === plant ? meeting.plant(plant) : undefined), [meeting, plant]);
}

/** Props of `<Collider>`. */
export interface ColliderProps extends PlacementProps {
  /** Radius in metres. Defaults to 0.5. */
  radius?: number;
  /** Full height of a capsule in metres, along its own y axis and around its middle. Without it the collider is a ball. */
  height?: number;
  /** Strongest push against wood in newtons. Defaults to 250. */
  force?: number;
}

/**
 * A ball or capsule that pushes the branches and leaves of every `<Tree>` and `<Forest>` in the scene aside.
 * Put it inside whatever moves, such as a character, or put a mesh inside it. The ref gives its `<group>`.
 */
export const Collider = forwardRef<THREE.Group, ColliderProps>(function Collider({ radius = 0.5, height = 0, force, children, ...place }, ref) {
  const meeting = useMeeting();
  const group = useRef<THREE.Group>(null);
  useImperativeHandle(ref, () => group.current!, []);
  const body = useMemo(() => ({ start: new THREE.Vector3(), end: new THREE.Vector3(), radius, force }), []);
  const follow = (): void => {
    const it = group.current;
    if (!it) return;
    it.updateWorldMatrix(true, false);
    const half = Math.max(0, height / 2 - radius);
    body.start.set(0, -half, 0).applyMatrix4(it.matrixWorld);
    body.end.set(0, half, 0).applyMatrix4(it.matrixWorld);
    body.radius = radius * it.matrixWorld.getMaxScaleOnAxis();
    body.force = force;
  };
  useLayoutEffect(() => {
    follow();
    return meeting.collider(body);
  }, [meeting]);
  useFrame(follow, FRAME.colliders);
  return createElement("group", { ref: group, ...defined({ ...place }) }, children);
});
