import type { NodeStore } from "./nodes";
import { Rng, hashSeed } from "./rng";
import { TrunkRelief, type ReliefSpec } from "./trunkRelief";
import type { TreeParams } from "./types";

/**
 * Solitary giants. Centuries of weather shape them more than one rule of growth,
 * so their outline and main boughs are given, and everything finer is worked out:
 * clouds of foliage fill the outline without leaving holes, and branches reach
 * every cloud, and every twig in it, along the cheapest way from the wood that is
 * already there (the balanced spanning tree of Cuntz et al. 2010, "One rule to
 * grow them all"). All lengths are metres on a tree of the usual age and size.
 */
export interface MonumentForm {
  kind: "monument";
  /** Age at which it has the size given here. */
  mature: number;
  trunk: {
    /** Radius above the roots, and height to which the leader goes on inside the crown. */
    radius: number;
    top: number;
    /** No branch joins the trunk below this height. */
    clear: number;
    relief: ReliefSpec;
  };
  /** Outline at one or more headings. What lies between is interpolated. */
  outline: OutlineSlice[];
  boughs: Bough[];
  clouds: {
    /** Smallest and largest radius, and height relative to width. */
    radius: [number, number];
    flat: number;
    /** Distance between clouds relative to their radii: 1 lets them touch. */
    gap: number;
    /** Depth below the upper outline, in radii, down to which clouds lie side by side. */
    shell: number;
    /** Gap between the clouds deeper inside. */
    inner: number;
    /** How much the clouds of the roof stand out of the outline or stay below it, in radii. */
    rough: number;
    /** Distance between the ends of twigs. */
    twig: number;
  };
  /** Distance between nodes along boughs, and along twigs. */
  step: [number, number];
  /** Branches that carry up to this many twigs have leaves. */
  leafy: number;
  /** Side of the cells in which light is worked out, and shade of one shoot relative to one of a common tree. */
  light: { cell: number; shade: number };
  vines?: VineForm;
}

/** Cut through the crown. Places are distance from the trunk and height. */
export interface OutlineSlice {
  /** Degrees from +X toward +Z. */
  heading: number;
  top: [number, number][];
  under: [number, number][];
}

export interface Bough {
  /** Headings in degrees, or how many go out evenly all round. */
  headings: number[] | number;
  /** Places along the bough, as in the outline. The first one lies inside the trunk. */
  path: [number, number][];
  /** How far length and height may differ from bough to bough, as a share. */
  vary?: number;
  /** Heavy side boughs on each. */
  forks?: number;
  /** Girth near the trunk relative to what its twigs ask for. It fades toward the end. */
  girth?: number;
}

export interface VineForm {
  /** Side of the squares, seen from above, that get a vine or a few. */
  spacing: number;
  step: number;
  /** Shortest and longest. */
  length: [number, number];
  /** Height above the ground where the longest end. */
  end: [number, number];
  /** Share of bare aerial roots. */
  roots: number;
  /** Size of the leaves relative to those in the crown. */
  leaf: number;
  /** Lianas that climb the trunk. */
  climbers: number;
  /** Distance between the long lianas that fall like a curtain from the rim of the crown. */
  rim: number;
}

/** How a node is held, see `Skeleton.hold`. */
export const HOLD = { wood: 0, hang: 1, cling: 2 } as const;

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const MAX_NODES = 420000;
/** Share of the lifetime that foliage of the past stays on a bough before the crown moves on. */
const YOUNG_YEARS = 0.13;

type Vec = [number, number, number];

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const unit = ([x, y, z]: Vec): Vec => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

/** Size relative to the usual age. Growth slows down but does not stop. */
export function monumentSize(f: MonumentForm, age: number): number {
  const at = (a: number): number => 1 - Math.exp((-2.1 * (a + 1.5)) / f.mature);
  return at(age) / at(f.mature);
}

/** Largest distance of the outline from the trunk. */
export const monumentReach = (f: MonumentForm): number => Math.max(...f.outline.map((slice) => slice.top[slice.top.length - 1][0]));

/** Height on a line through places, straight in between. */
function heightAt(line: [number, number][], r: number): number {
  let i = 1;
  while (i < line.length - 1 && line[i][0] < r) i++;
  const [[r0, h0], [r1, h1]] = [line[i - 1], line[i]];
  return mix(h0, h1, Math.min(1, Math.max(0, (r - r0) / Math.max(1e-6, r1 - r0))));
}

/** The space that the crown fills. */
class Outline {
  private readonly waves: [number, number, number][];

  constructor(private readonly slices: OutlineSlice[], private readonly scale: number, rng: Rng) {
    this.waves = [2, 3, 5, 7].map((n) => [n, rng.range(0, TAU), 0.045 / Math.sqrt(n)]);
  }

  /** Reach, and lower and upper limit at a share of it. */
  at(x: number, z: number): { share: number; reach: number; low: number; high: number } {
    const turn = Math.atan2(z, x);
    const r = Math.hypot(x, z) / this.scale;
    const { slices } = this;
    const wave = 1 + this.waves.reduce((sum, [n, phase, size]) => sum + Math.sin(turn * n + phase) * size, 0);
    const degrees = ((turn / DEG) % 360 + 360) % 360;
    let b = slices.findIndex((slice) => slice.heading > degrees);
    if (b < 0) b = 0;
    const a = (b + slices.length - 1) % slices.length;
    const width = (slices[b].heading - slices[a].heading + 360) % 360 || 360;
    const t = smooth((((degrees - slices[a].heading + 360) % 360) / width) % 1);
    const far = (slice: OutlineSlice): number => slice.top[slice.top.length - 1][0];
    const reach = mix(far(slices[a]), far(slices[b]), t) * wave;
    const share = r / reach;
    const on = (key: "top" | "under"): number => mix(heightAt(slices[a][key], share * far(slices[a])), heightAt(slices[b][key], share * far(slices[b])), t);
    return { share, reach: reach * this.scale, low: on("under") * this.scale, high: on("top") * (0.5 + 0.5 * wave) * this.scale };
  }
}

interface Cloud {
  at: Vec;
  r: number;
}

/** Radii and holds of a grown monument, node by node. */
export interface Monument {
  radius: Float32Array;
  hold: Uint8Array;
}

export function plantMonument(nodes: NodeStore, p: TreeParams, f: MonumentForm, base: TreeParams, age: number): Monument {
  const rng = new Rng(hashSeed(p.seed, 6029));
  const size = monumentSize(f, age) * (p.growLength / base.growLength);
  const wander = p.turnRandom / base.turnRandom;
  const density = Math.max(0.15, p.addSideBranches / base.addSideBranches);
  const fine = (base.growNodes / p.growNodes) * Math.pow(Math.min(1, size), 0.35);
  const [stride, twigStride] = f.step.map((s) => s * fine);
  const outline = new Outline(f.outline, size, rng);
  const reach = monumentReach(f) * size;

  /** Way from the root to each node. */
  const way: number[] = [];
  /** Radius relative to what the twigs above ask for. */
  const swell: number[] = [];
  const hold: number[] = [];
  const given = new Map<number, number>();
  const at = (i: number): Vec => [nodes.pos[i * 3], nodes.pos[i * 3 + 1], nodes.pos[i * 3 + 2]];
  const facing = (i: number): Vec => [nodes.dir[i * 3], nodes.dir[i * 3 + 1], nodes.dir[i * 3 + 2]];

  const add = (from: number, order: number, [x, y, z]: Vec): number => {
    const a = from < 0 ? ([0, -1, 0] as Vec) : at(from);
    const length = from < 0 ? 0 : Math.hypot(x - a[0], y - a[1], z - a[2]);
    const d = unit([x - a[0], y - a[1], z - a[2]]);
    const id = nodes.add(from, order, x, y, z, d[0], d[1], d[2], 0, 0);
    way[id] = from < 0 ? 0 : way[from] + length;
    swell[id] = 1;
    hold[id] = HOLD.wood;
    return id;
  };

  // --- trunk ----------------------------------------------------------------
  const lean: Vec = [rng.signed() * 0.02, 0, rng.signed() * 0.02];
  const trunk: number[] = [add(-1, 0, [0, 0, 0])];
  const top = f.trunk.top * size;
  const rises = Math.max(6, Math.round(top / stride));
  const sway = rng.range(0, TAU);
  for (let k = 1; k <= rises; k++) {
    const t = k / rises;
    // Straight where it is thick, and winding like a branch inside the crown.
    const out = Math.max(0, t - 0.3) ** 1.5 * top * 0.1 * wander;
    trunk.push(add(trunk[k - 1], 0, [lean[0] * t * top + Math.cos(sway + t * 5) * out, t * top, lean[2] * t * top + Math.sin(sway + t * 5) * out]));
    nodes.next[trunk[k - 1]] = trunk[k];
  }

  // --- boughs ---------------------------------------------------------------
  /** Nodes that later branches may join. */
  const hosts: number[] = trunk.filter((i) => nodes.pos[i * 3 + 1] >= f.trunk.clear * size);
  const steeper = Math.tan((base.addAngle - p.addAngle) * DEG * 0.5);
  const droop = p.bendMass - base.bendMass;
  for (const bough of f.boughs) {
    const { path, vary = 0.08, forks = 2, girth = 1 } = bough;
    const start = rng.range(0, TAU);
    const headings = typeof bough.headings === "number" ? Array.from({ length: bough.headings }, (_, i) => start + ((i + rng.signed() * 0.16) / (bough.headings as number)) * TAU) : bough.headings.map((h) => (h + rng.signed() * 4) * DEG);
    for (const heading of headings) grow(path, heading, 1 + rng.signed() * vary, 1 + rng.signed() * vary, forks, girth);
  }

  function grow(path: [number, number][], heading: number, long: number, high: number, forks: number, girth: number): void {
    const end = path[path.length - 1][0];
    // The outline at this heading, so that no bough sticks out of the crown.
    const fit = Math.min(1, (outline.at(Math.cos(heading), Math.sin(heading)).reach * 0.93) / (end * long * size)) * long;
    const places = path.map(([r, h], i): [number, number] => [r * fit * size, (i === 0 ? h : h * high + r * steeper * 0.4 - droop * 1.6 * (r / end) ** 2) * size]);
    const from = trunk.reduce((best, i) => (Math.abs(nodes.pos[i * 3 + 1] - places[0][1]) < Math.abs(nodes.pos[best * 3 + 1] - places[0][1]) ? i : best), trunk[1]);
    const [aside1, aside2, lift1] = [crooked(rng), crooked(rng), crooked(rng)];
    const slow = rng.range(0, TAU);
    const total = places.reduce((sum, [r, h], i) => sum + (i ? Math.hypot(r - places[i - 1][0], h - places[i - 1][1]) : 0), 0);
    const steps = Math.max(5, Math.round(total / stride));
    const wave = 1 / Math.max(0.5, 2.1 * Math.sqrt(size * f.trunk.radius));
    const bend = 0.36 * wander * Math.sqrt(size * f.trunk.radius);
    const own: number[] = [];
    let last = from;
    for (let k = 1; k <= steps; k++) {
      const [r, h] = curve(places, k / steps);
      const s = (k / steps) * total;
      const free = Math.min(1, s / (4 * f.trunk.radius * size));
      // It winds to the sides and bends up and down a little less, with a slow turn on top.
      const aside = free * (bend * (aside1(s * wave) + 0.4 * aside2(s * wave * 2.4)) + r * 0.05 * wander * Math.sin((s / total) * 4 + slow));
      const lift = free * bend * 0.7 * lift1(s * wave * 1.2);
      const [c, n] = [Math.cos(heading), Math.sin(heading)];
      const id = add(last, 1, [c * r - n * aside, Math.max(0.5 * Math.min(1, size), h + lift), n * r + c * aside]);
      // Muscles where it leaves the trunk.
      swell[id] = mix(girth, 1, smooth(k / steps)) * (1 + 0.45 * Math.exp(-s / (2.2 * f.trunk.radius * size)));
      if (k > 2) hosts.push(id);
      own.push(id);
      last = id;
    }
    // Heavy side boughs, left and right in turns, that spread out between it and its neighbours.
    const first = rng.chance(0.5) ? 1 : -1;
    for (let k = 0; k < forks; k++) {
      const seat = own[Math.floor(steps * (0.26 + (0.34 * (k + rng.next() * 0.7)) / forks))];
      const way_ = heading + first * (k % 2 ? -1 : 1) * rng.range(0.26, 0.5);
      const room = outline.at(Math.cos(way_), Math.sin(way_)).reach;
      const far = Math.min(room * 0.9, Math.max(Math.hypot(at(seat)[0], at(seat)[2]) * 1.5, places[places.length - 1][0] * rng.range(0.8, 1.02)));
      const spot = outline.at(Math.cos(way_) * far, Math.sin(way_) * far);
      const y = mix(at(seat)[1], mix(spot.low, spot.high, rng.range(0.3, 0.62)), 0.8);
      hosts.push(...reachOut(seat, [Math.cos(way_) * far, y, Math.sin(way_) * far], [Math.cos(way_), 0.1, Math.sin(way_)], stride, 0.13));
    }
  }

  // --- clouds ---------------------------------------------------------------
  const clouds: Cloud[] = [];
  const [small, large] = f.clouds.radius.map((r) => r * Math.sqrt(Math.min(1, size)) * Math.min(1, 0.4 + size));
  const settle = (tries: number, gap: number, ok: (depth: number, above: number, share: number, r: number) => boolean): void => {
    for (let k = 0; k < tries; k++) {
      const turn = rng.range(0, TAU);
      const far = Math.sqrt(rng.next()) * reach * 1.05;
      const x = Math.cos(turn) * far;
      const z = Math.sin(turn) * far;
      const room = outline.at(x, z);
      const r = rng.range(small, large) * (1 - 0.25 * room.share ** 3);
      const tall = r * f.clouds.flat;
      // The whole cloud stays inside. Where the crown is thin, it may fill all of it.
      if (room.share > 1 - (r * 0.75) / room.reach) continue;
      const [low, high] = [room.low + tall * 0.8, room.high - tall];
      const y = high <= low ? (room.low + room.high) / 2 : rng.range(low, high + tall * f.clouds.rough);
      if (!ok((room.high - tall - y) / tall, (y - room.low) / tall, room.share, r)) continue;
      if (clouds.some((c) => ((c.at[0] - x) ** 2 + ((c.at[1] - y) / f.clouds.flat) ** 2 + (c.at[2] - z) ** 2) < ((c.r + r) * gap) ** 2)) continue;
      clouds.push({ at: [x, y, z], r });
    }
  };
  // First the roof, until no more fits, so it has no holes. Then the lower rim, and some inside.
  settle(9000, f.clouds.gap, (depth) => depth < f.clouds.shell);
  close(3000);
  settle(5000, f.clouds.gap, (_, above, share) => above < 1.8 && share > 0.42);
  settle(5000, f.clouds.inner, (_, __, share) => share > 0.16);

  /** Random places leave a gap here and there. Seen from above, every spot gets a cloud. */
  function close(tries: number): void {
    for (let k = 0; k < tries; k++) {
      const turn = rng.range(0, TAU);
      const far = Math.sqrt(rng.next()) * reach;
      const [x, z] = [Math.cos(turn) * far, Math.sin(turn) * far];
      const room = outline.at(x, z);
      const r = mix(small, large, 0.4);
      if (room.share > 1 - r / room.reach || clouds.some((c) => Math.hypot(c.at[0] - x, c.at[2] - z) < c.r)) continue;
      clouds.push({ at: [x, Math.max((room.low + room.high) / 2, room.high - r * f.clouds.flat * rng.range(0.9, 1.6)), z], r });
    }
  }

  const joints = clouds.map((cloud) => ({ cloud, cost: Infinity, from: -1 }));
  const offer = (ids: number[]): void => {
    for (const joint of joints) {
      for (const i of ids) {
        const cost = price(i, joint.cloud.at, 0.34);
        if (cost < joint.cost) [joint.cost, joint.from] = [cost, i];
      }
    }
  };
  offer(hosts);
  while (joints.length > 0 && nodes.count < MAX_NODES) {
    let best = 0;
    for (let k = 1; k < joints.length; k++) if (joints[k].cost < joints[best].cost) best = k;
    const { cloud, from } = joints[best];
    joints[best] = joints[joints.length - 1];
    joints.pop();
    const [x, y, z] = cloud.at;
    const outward = unit([x / reach, 0.25 + (y / top) * 0.5, z / reach]);
    // The branch ends low in the cloud, and its twigs open up from there.
    const goal: Vec = [x - outward[0] * cloud.r * 0.45, y - outward[1] * cloud.r * 0.45 * f.clouds.flat, z - outward[2] * cloud.r * 0.45];
    const branch = reachOut(from, goal, outward, stride, 0.11);
    offer(branch);
    fill(cloud, branch.length ? branch : [from]);
  }

  /** What it costs to reach a place from a node: the way there, a sharp turn, and a share of the way from the root. */
  function price(i: number, [x, y, z]: Vec, balance: number): number {
    const dx = x - nodes.pos[i * 3];
    const dy = y - nodes.pos[i * 3 + 1];
    const dz = z - nodes.pos[i * 3 + 2];
    const d = Math.hypot(dx, dy, dz) + 1e-6;
    // Branches rise. Only the lowest foliage hangs from above.
    const down = Math.max(0, -dy) * 0.9;
    const straight = (dx * nodes.dir[i * 3] + dy * nodes.dir[i * 3 + 1] + dz * nodes.dir[i * 3 + 2]) / d;
    return d * (1.35 - 0.35 * straight + (straight < 0.1 ? 0.6 : 0)) + down + balance * way[i];
  }

  /** A curved branch from a node to a place. */
  function reachOut(from: number, goal: Vec, arrive: Vec, step: number, bow: number): number[] {
    const a = at(from);
    const chord: Vec = [goal[0] - a[0], goal[1] - a[1], goal[2] - a[2]];
    const d = Math.hypot(...chord);
    const steps = Math.round(d / step);
    if (steps < 1) return [];
    const along = facing(from);
    const keep = 0.5 * Math.max(0, along[0] * chord[0] + along[1] * chord[1] + along[2] * chord[2]) / d;
    const leave = unit([0, 1, 2].map((c) => along[c] * keep + chord[c] / d) as Vec);
    const sides = [crooked(rng), crooked(rng), crooked(rng)];
    const turns = Math.max(1, d / (step * 4.5));
    const out: number[] = [];
    let last = from;
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const [h1, h2, h3] = [t * t * (3 - 2 * t), t * (1 - t) * (1 - t), t * t * (t - 1)];
      const off = Math.sin(t * Math.PI) ** 0.5 * bow * wander * Math.min(d, step * 9);
      last = add(last, 2, [0, 1, 2].map((c) => a[c] + chord[c] * h1 + leave[c] * d * h2 + arrive[c] * d * 0.7 * h3 + sides[c](t * turns) * off) as Vec);
      out.push(last);
    }
    return out;
  }

  /** Twigs to every part of a cloud. */
  function fill(cloud: Cloud, entry: number[]): void {
    const { at: middle, r } = cloud;
    const gap = (f.clouds.twig * Math.pow(Math.min(1, size), 0.3)) / Math.cbrt(density);
    const wanted = Math.min(400, Math.round((2.3 * f.clouds.flat * r ** 3) / gap ** 3) + 3);
    const ends: { at: Vec; cost: number; from: number }[] = [];
    for (let k = 0; k < wanted * 12 && ends.length < wanted; k++) {
      const d = unit([rng.signed(), rng.signed(), rng.signed()]);
      // More toward the surface, which is uneven.
      const far = r * Math.pow(rng.next(), 0.42) * (1 + 0.14 * Math.sin(d[0] * 5 + middle[0]) * Math.sin(d[2] * 5 + middle[2]));
      const q: Vec = [middle[0] + d[0] * far, middle[1] + d[1] * far * f.clouds.flat, middle[2] + d[2] * far];
      if (q[1] < 0.5 || ends.some((e) => (e.at[0] - q[0]) ** 2 + (e.at[1] - q[1]) ** 2 + (e.at[2] - q[2]) ** 2 < (gap * 0.72) ** 2)) continue;
      ends.push({ at: q, cost: Infinity, from: -1 });
    }
    const near = (ids: number[]): void => {
      for (const end of ends) {
        for (const i of ids) {
          const cost = price(i, end.at, 0.3);
          if (cost < end.cost) [end.cost, end.from] = [cost, i];
        }
      }
    };
    near(entry.slice(-Math.max(2, Math.ceil((r * 1.3) / stride))));
    while (ends.length > 0 && nodes.count < MAX_NODES) {
      let best = 0;
      for (let k = 1; k < ends.length; k++) if (ends[k].cost < ends[best].cost) best = k;
      const end = ends[best];
      ends[best] = ends[ends.length - 1];
      ends.pop();
      const a = at(end.from);
      const away = unit([end.at[0] - a[0] + (end.at[0] - middle[0]) * 0.5, end.at[1] - a[1] + 0.35 * gap, end.at[2] - a[2] + (end.at[2] - middle[2]) * 0.5]);
      near(reachOut(end.from, end.at, away, twigStride, 0.07));
    }
  }

  const wood = nodes.count;

  // --- thickness ------------------------------------------------------------
  const flow = new Float64Array(wood);
  const tip = p.thickenTips * 0.5;
  const pick = new Float64Array(wood).fill(-1);
  for (let i = wood - 1; i > 0; i--) {
    flow[i] += flow[i] === 0 ? 1 : 0.04;
    const q = nodes.parent[i];
    flow[q] += flow[i];
    if (nodes.order[q] === 0) continue;
    // The strongest and straightest shoot carries the branch on.
    const straight = nodes.dir[i * 3] * nodes.dir[q * 3] + nodes.dir[i * 3 + 1] * nodes.dir[q * 3 + 1] + nodes.dir[i * 3 + 2] * nodes.dir[q * 3 + 2];
    const worth = flow[i] * (1.2 + straight);
    if (worth > pick[q]) [pick[q], nodes.next[q]] = [worth, i];
  }
  const thick = f.trunk.radius * Math.pow(size, 1.15) * (p.thickenJoin / base.thickenJoin);
  const power = Math.max(0.36, Math.log(Math.max(2, thick / tip)) / Math.log(Math.max(8, flow[0])));
  // The trunk stays thick until the boughs have left it.
  const fork = f.trunk.clear * size;
  for (const i of trunk) {
    const above = smooth(Math.min(1, Math.max(0, (nodes.pos[i * 3 + 1] - fork * 1.05) / (fork * 1.5))));
    given.set(i, Math.max(tip * Math.pow(flow[i], power), thick * mix(1, 0.22, above)));
  }
  const radius = (i: number): number => tip * Math.pow(flow[i], power) * swell[i];
  for (let i = 1; i < wood; i++) {
    const q = nodes.parent[i];
    if (nodes.order[i] === 0) continue;
    nodes.order[i] = Math.min(9, nodes.order[q] + (nodes.next[q] === i ? 0 : 1));
    if (nodes.next[q] !== i) nodes.side[q] = i;
  }

  // --- time -----------------------------------------------------------------
  const longest = way.reduce((a, b) => Math.max(a, b), 1);
  const born = (distance: number): number => age * 0.97 * Math.pow(distance / longest, 1.3);
  for (let i = 0; i < wood; i++) {
    nodes.birth[i] = born(way[i]);
    // Bare wood had leaves while it was the end of a branch.
    nodes.leaf[i] = i < 2 ? 0 : flow[i] <= f.leafy ? 1 : -Math.min(1, 0.4 + nodes.birth[i] * 0.05);
  }
  /** Height that the lasting wood has reached at a time. */
  const tall = new Float32Array(Math.ceil(age) * 4 + 2);
  for (let i = 0; i < wood; i++) {
    const k = Math.min(tall.length - 1, Math.ceil(nodes.birth[i] * 4));
    tall[k] = Math.max(tall[k], nodes.pos[i * 3 + 1]);
  }
  for (let k = 1; k < tall.length; k++) tall[k] = Math.max(tall[k], tall[k - 1]);

  // Tufts that dressed the young crown and were shed as it moved outward. Only playback shows them.
  const spread = Math.min(1, 0.35 + size);
  for (let i = 3; i < wood && age > 2; i++) {
    if (flow[i] <= f.leafy * 2 || !rng.chance(0.55)) continue;
    const birth = nodes.birth[i];
    const death = birth + Math.max(1.5, age * YOUNG_YEARS * rng.range(0.7, 1.3));
    if (death > age - 0.5) continue;
    const length = spread * f.clouds.radius[0] * Math.min(1, 0.25 + birth / (age * 0.35)) * 0.8;
    for (let k = 0; k < 3; k++) {
      let last = i;
      const d = unit([rng.signed() + facing(i)[0], rng.range(-0.25, 1), rng.signed() + facing(i)[2]]);
      for (let s = 1; s <= 4; s++) {
        const a = at(last);
        const when = birth + (s / 4) * Math.min(2, (death - birth) * 0.4);
        const limit = tall[Math.min(tall.length - 1, Math.floor(when * 4))];
        const id = add(last, Math.min(9, nodes.order[i] + 1), [a[0] + d[0] * (length / 4), Math.min(Math.max(0.1, a[1] + d[1] * (length / 4)), Math.max(limit, a[1] * 0.98)), a[2] + d[2] * (length / 4)]);
        if (s > 1) nodes.next[last] = id;
        nodes.birth[id] = when;
        nodes.death[id] = death;
        nodes.leaf[id] = -Math.min(1, 0.4 + birth * 0.05);
        given.set(id, tip * (5 - s));
        last = id;
      }
    }
  }

  if (f.vines) hangVines(f.vines);

  const result: Monument = { radius: new Float32Array(nodes.count), hold: Uint8Array.from(hold) };
  for (let i = 0; i < nodes.count; i++) result.radius[i] = given.get(i) ?? radius(i);
  return result;

  /** Lianas and aerial roots under the boughs, and lianas on the trunk. */
  function hangVines(v: VineForm): void {
    const span = v.spacing * Math.sqrt(Math.min(1, size)) / Math.sqrt(density);
    const step = v.step * Math.pow(Math.min(1, size), 0.3);
    const squares = new Map<string, number[]>();
    const foot = f.trunk.radius * size;
    for (let i = 1; i < wood; i++) {
      const [x, y, z] = at(i);
      // Strong enough to carry one, and low in the crown.
      if (flow[i] < 50 || nodes.order[i] === 0 || Math.hypot(x, z) < foot * 1.25 || y > outline.at(x, z).low + 7 * size) continue;
      const key = `${Math.floor(x / span)},${Math.floor(z / span)}`;
      squares.get(key)?.push(i) ?? squares.set(key, [i]);
    }
    for (const list of squares.values()) {
      const bundle = rng.chance(0.3) ? 2 + rng.int(3) : 1;
      for (let k = 0; k < bundle; k++) vine(v, list[rng.int(list.length)], step, rng.chance(v.roots));
    }
    // The rim lies outside the boughs, so its lianas hang from the foliage, out in the sun.
    const places = Math.round((TAU * reach) / (v.rim * Math.sqrt(Math.min(1, size))));
    const rim: number[][] = Array.from({ length: places }, () => []);
    for (let i = 1; i < wood; i++) {
      if (flow[i] < 5 || flow[i] > 60) continue;
      const [x, y, z] = at(i);
      const { share, low, high } = outline.at(x, z);
      if (share > 0.74 && share < 0.96 && y < mix(low, high, 0.6)) rim[Math.floor((Math.atan2(z, x) / TAU + 0.5) * places) % places].push(i);
    }
    for (const list of rim) if (list.length > 0) vine(v, list[rng.int(list.length)], step, rng.chance(v.roots * 0.4), rng.range(0.45, 1));
    const relief = new TrunkRelief(f.trunk.relief, p.seed);
    for (let k = 0; k < v.climbers; k++) climber(v, relief, (k + rng.next() * 0.8) / v.climbers * TAU, step * 0.9);
  }

  function vine(v: VineForm, host: number, step: number, bare: boolean, long = rng.chance(Math.hypot(at(host)[0], at(host)[2]) < f.trunk.radius * size * 2 ? 0.6 : 0.34) ? rng.range(0.7, 1) : rng.next() ** 1.5): void {
    let [x, y, z] = at(host);
    const most = y - rng.range(...v.end) * Math.min(1, size);
    // Most are middling, some reach almost to the ground.
    const wish = mix(v.length[0], v.length[1], long) * size;
    const steps = Math.floor(Math.min(most, wish) / step);
    if (steps < 4) return;
    const start = Math.min(age - 1, nodes.birth[host] + (age - nodes.birth[host]) * rng.range(0.15, 0.4));
    if (start <= nodes.birth[host]) return;
    const width = (bare ? rng.range(0.03, 0.075) : rng.range(0.018, 0.032)) * Math.sqrt(size);
    const [turn, pace, swing] = [rng.range(0, TAU), rng.range(0.25, 0.5), rng.range(0.02, 0.07)];
    let last = host;
    const strand = (from: number, count: number, whole: number, thickness: number): void => {
      last = from;
      const begin = from === host ? start : nodes.birth[from];
      for (let k = 1; k <= count; k++) {
        const t = (k + whole - count) / whole;
        x += Math.cos(turn + k * pace) * swing * step * 2.2;
        z += Math.sin(turn + k * pace) * swing * step * 2.2;
        y -= step;
        const id = add(last, Math.min(9, nodes.order[host] + 1), [x, y, z]);
        if (last !== host && nodes.next[last] === -1) nodes.next[last] = id;
        else nodes.side[last] = id;
        hold[id] = HOLD.hang;
        nodes.birth[id] = mix(begin, age, t * 0.96);
        nodes.leaf[id] = bare ? 0 : v.leaf * (1 - 0.35 * t) * rng.range(0.8, 1.2);
        given.set(id, Math.max(0.006, thickness * (1 - 0.65 * t)));
        last = id;
      }
    };
    strand(host, steps, steps, width);
    // An aerial root frays into a few thin ends.
    if (bare) {
      const end = last;
      for (let k = 0; k < 3; k++) {
        let from = end;
        for (let back = 2 + rng.int(Math.max(1, steps >> 1)); back > 0 && nodes.parent[from] !== host; back--) from = nodes.parent[from];
        [x, y, z] = at(from);
        x += rng.signed() * 0.16;
        z += rng.signed() * 0.16;
        const room = Math.floor((y - 0.4) / step);
        const count = Math.min(room, 3 + rng.int(6));
        if (count > 2) strand(from, count, count, width * 0.5);
      }
    }
  }

  /** A liana that runs up the bark. It belongs to the trunk, so it never swings through it. */
  function climber(v: VineForm, relief: TrunkRelief, angle: number, step: number): void {
    const height = f.trunk.clear * size;
    const from = rng.range(0, 0.35) * height;
    const to = Math.min(height * 1.15, from + rng.range(0.35, 0.9) * height);
    let a = angle;
    let y = Math.max(0.15, from);
    const twist = rng.signed() * 0.02;
    const skin = (): { seat: number; at: Vec } => {
      const seat = trunk[Math.min(trunk.length - 1, Math.max(1, Math.round((y / top) * rises)))];
      const [cx, , cz] = at(seat);
      const r = thick * relief.scale(a, y / size) + 0.03;
      return { seat, at: [cx + Math.cos(a) * r, y, cz - Math.sin(a) * r] };
    };
    const birth = age * rng.range(0.5, 0.75);
    const first = skin();
    let last = first.seat;
    const steps = Math.ceil(((to - from) * 1.25) / step);
    for (let k = 0; k <= steps && y < to; k++) {
      const place = k ? skin() : first;
      const id = add(last, 1, place.at);
      if (k) nodes.next[last] = id;
      hold[id] = HOLD.cling;
      nodes.birth[id] = Math.max(nodes.birth[last], mix(birth, age * 0.97, k / steps));
      nodes.leaf[id] = v.leaf * rng.range(0.75, 1.25);
      given.set(id, 0.03 * Math.sqrt(size) * (1 - (0.6 * k) / steps));
      const slope = (relief.scale(a, (y + 0.3) / size) - relief.scale(a, y / size)) * (thick / 0.3);
      y += (step * rng.range(0.8, 1.05)) / Math.hypot(1, slope);
      a += twist + rng.signed() * 0.03;
      last = id;
    }
  }
}

/** Random bends between -1 and 1, one per unit, with the blunt corners of old wood. */
function crooked(rng: Rng): (at: number) => number {
  const seed = rng.int(1 << 30);
  const turn = (i: number): number => new Rng(hashSeed(seed, i)).signed();
  return (at) => {
    const i = Math.floor(at);
    const t = at - i;
    return mix(turn(i), turn(i + 1), mix(t, smooth(t), 0.6));
  };
}

/** Smooth way through places at equal parameter steps per metre (Catmull-Rom). */
function curve(places: [number, number][], t: number): [number, number] {
  const lengths = places.map(([r, h], i) => (i ? Math.hypot(r - places[i - 1][0], h - places[i - 1][1]) : 0));
  let left = t * lengths.reduce((a, b) => a + b, 0);
  let i = 1;
  while (i < places.length - 1 && left > lengths[i]) left -= lengths[i++];
  const u = Math.min(1, left / Math.max(1e-6, lengths[i]));
  const at = (k: number): [number, number] => places[Math.min(places.length - 1, Math.max(0, k))];
  const [a, b, c, d] = [at(i - 2), at(i - 1), at(i), at(i + 1)];
  return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3)) as [number, number];
}
