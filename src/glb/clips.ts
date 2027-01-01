import * as THREE from "three";
import { buildWindRig } from "../core/rig";
import { SwaySolver } from "../core/sway";
import type { GrowResult } from "../core/types";
import type { TreeBones } from "./bones";

/** Keys of a clip. Times are shared by all bones. */
export interface BoneClip {
  times: Float32Array;
  /** One array per bone, or null for a bone that does not change. */
  values: (Float32Array | null)[];
}

/** Branches that take part in the simulation behind the clip. */
const JOINTS = 1100;
const SUBSTEP = 1 / 60;
/** Seconds of wind before the first key, so that the tree is already moving. */
const WARMUP = 4;
/** Smallest size of a bone that has not grown yet. Nothing may be exactly flat. */
const UNBORN = 0.01;

/**
 * Wind that ends as it began. The same simulation that moves the live tree runs for a while, its
 * branches are turned into bones, and the end of the recording is blended into what came before its start.
 */
export function bakeSway(result: GrowResult, bones: TreeBones, { seconds, rate, speed, gustiness, direction }: { seconds: number; rate: number; speed: number; gustiness: number; direction: [number, number] }): BoneClip {
  const rig = buildWindRig(result, JOINTS);
  const sway = new SwaySolver(rig);
  sway.setDirection(...direction);
  const frames = Math.max(2, Math.round(seconds * rate));
  const overlap = Math.max(1, Math.min(frames - 1, Math.round(Math.min(1.6, seconds * 0.35) * rate)));
  const turn = (Math.PI * 2) / seconds;
  const wind = (t: number): number => speed * Math.max(0, 1 + gustiness * (0.6 * Math.sin(turn * t) + 0.4 * Math.sin(turn * 2 * t + 1.3)));

  const poses: Float32Array[] = [];
  let time = -WARMUP - overlap / rate;
  const first = Math.round(WARMUP * rate);
  for (let f = 0; f <= first + overlap + frames; f++) {
    if (f >= first) poses.push(bonePose(result, bones, sway));
    const steps = Math.ceil(1 / rate / SUBSTEP - 1e-6);
    for (let i = 0; i < steps; i++) {
      time += 1 / rate / steps;
      sway.step(1 / rate / steps, wind(time));
    }
  }
  const a = new THREE.Quaternion();
  const b = new THREE.Quaternion();
  const values = bones.parent.map((_, bone) => {
    if (bone === 0) return null;
    const out = new Float32Array((frames + 1) * 4);
    for (let f = 0; f <= frames; f++) {
      a.fromArray(poses[overlap + f], bone * 4);
      const t = (f - (frames - overlap)) / overlap;
      if (t > 0) a.slerp(b.fromArray(poses[overlap + f - frames], bone * 4), t * t * (3 - 2 * t));
      // Neighbouring keys stay on the same side, so that players take the short way.
      if (f > 0 && a.x * out[f * 4 - 4] + a.y * out[f * 4 - 3] + a.z * out[f * 4 - 2] + a.w * out[f * 4 - 1] < 0) a.set(-a.x, -a.y, -a.z, -a.w);
      a.normalize().toArray(out, f * 4);
    }
    return out;
  });
  return { times: Float32Array.from({ length: frames + 1 }, (_, f) => (f * seconds) / frames), values };
}

/** Rotation of each bone inside its parent that brings its end to where the simulation has it. */
function bonePose(result: GrowResult, bones: TreeBones, sway: SwaySolver): Float32Array {
  const { rig } = sway;
  const { position } = result.skeleton;
  const rest = (node: number): THREE.Vector3 => new THREE.Vector3().fromArray(position, node * 3);
  const world: { q: THREE.Quaternion; p: THREE.Vector3 }[] = [{ q: new THREE.Quaternion(), p: rest(0) }];
  const out = new Float32Array(bones.count * 4);
  out[3] = 1;
  for (let b = 1; b < bones.count; b++) {
    const up = world[bones.parent[b]];
    const pivot = rest(bones.pivot[b]);
    const end = rest(bones.end[b]);
    const p = pivot.clone().sub(rest(bones.pivot[bones.parent[b]])).applyQuaternion(up.q).add(up.p);
    const goal = new THREE.Vector3(...sway.pointAt(rig.nodeJoint[bones.end[b]], rig.nodeTwig[bones.end[b]], end.x, end.y, end.z)).sub(p);
    // The joint halfway has the twist, and the last bit of turning takes the end to its place.
    const q = new THREE.Quaternion().fromArray(sway.current, rig.nodeJoint[bones.end[b]] * 8).slerp(new THREE.Quaternion().fromArray(sway.current, rig.nodeJoint[bones.pivot[b]] * 8), 0.5);
    const now = end.sub(pivot).applyQuaternion(q);
    if (now.lengthSq() > 1e-8 && goal.lengthSq() > 1e-8) q.premultiply(new THREE.Quaternion().setFromUnitVectors(now.normalize(), goal.normalize()));
    world.push({ q, p });
    up.q.clone().invert().multiply(q).toArray(out, b * 4);
  }
  return out;
}

/**
 * Growth from a seedling. The tree is as tall as it was at each age, limbs come in one after another,
 * and the trunk stays slender until late. All bones rest without a turn, so each may have its own
 * thickness and length without skewing the next.
 */
export function bakeGrowth(result: GrowResult, bones: TreeBones, { seconds, rate }: { seconds: number; rate: number }): BoneClip {
  const { age, heights, height } = result;
  const { order } = result.skeleton;
  const frames = Math.max(2, Math.round(seconds * rate));
  const values = bones.parent.map(() => new Float32Array((frames + 1) * 3));
  const trunk = bones.parent.map((_, b) => b === 0 || order[bones.lead[b]] === 0);
  // Limbs of one trunk start in a mixed order, so a young tree is never bare on one side or at the top.
  const starts = bones.parent.map((up, b) => (trunk[b] || !trunk[up] ? 0 : 0.5 * ((b * 0.618034) % 1)));
  for (let f = 0; f <= frames; f++) {
    const year = (f / frames) * age;
    const low = Math.min(age, Math.floor(year));
    const tall = heights[low] + (heights[Math.min(age, low + 1)] - heights[low]) * (year - low);
    const size = f === frames ? 1 : Math.min(1, Math.max(UNBORN, tall / height));
    const whole: [number, number][] = [];
    for (let b = 0; b < bones.count; b++) {
      const t = Math.min(1, Math.max(0, (size - starts[b]) / (1 - starts[b])));
      // Thickness and length as a share of the finished tree.
      if (trunk[b]) whole[b] = [Math.max(UNBORN, size ** 1.25), size];
      else if (trunk[bones.parent[b]]) whole[b] = [0, 0].fill(Math.max(UNBORN ** 1.5, size ** 0.3 * t ** 0.65)) as [number, number];
      else whole[b] = whole[bones.parent[b]];
      const [wide, long] = bones.parent[b] < 0 ? [1, 1] : whole[bones.parent[b]];
      values[b].set([whole[b][0] / wide, whole[b][1] / long, whole[b][0] / wide], f * 3);
    }
  }
  return { times: Float32Array.from({ length: frames + 1 }, (_, f) => (f * seconds) / frames), values: values.map((v) => (v.every((e) => Math.abs(e - 1) < 1e-6) ? null : v)) };
}
