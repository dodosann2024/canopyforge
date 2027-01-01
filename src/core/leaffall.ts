import { Rng, hashSeed } from "./rng";

/** How leaves fall while no time of year is set. */
export interface LeafFallOptions {
  /** Master switch. */
  enabled: boolean;
  /** Occasional drops, or a season-driven shed. */
  mode: "occasional" | "autumn";
  /** Multiplier on the detach rate. */
  rate: number;
  /** Wind speed, m/s, above which gusts start stripping leaves. */
  gustThreshold: number;
  /** Hard cap on airborne plus settled leaves kept in the simulation. */
  maxAirborne: number;
  /** Seed for the random part of the flight. */
  seed: number;
}

/** One leaf on its way down or lying on the ground. Positions are in metres in tree space. */
export interface FallingLeaf {
  /** Position x. */
  x: number;
  /** Position y. */
  y: number;
  /** Position z. */
  z: number;
  /** Velocity x in m/s. */
  vx: number;
  /** Velocity y in m/s. */
  vy: number;
  /** Velocity z in m/s. */
  vz: number;
  /** Heading in radians. */
  yaw: number;
  /** Pitch in radians. */
  pitch: number;
  /** Roll in radians. */
  roll: number;
  /** Turning speed in radians per second. */
  spin: number;
  /** Length of the leaf in metres. */
  scale: number;
  /** Random number that sets its flutter apart from that of other leaves. */
  phase: number;
  /** Seconds since it came off. */
  age: number;
  /** Lies still on the ground. */
  settled: boolean;
  /** Autumn colour it had when it came off, 0 green to 1 brown. */
  tint: number;
}

/** Leaves that have come off, and what is needed to move them. */
export interface LeafFallState {
  /** Settings in use. */
  options: LeafFallOptions;
  /** All loose leaves. */
  leaves: FallingLeaf[];
  /** Random number generator of this simulation. */
  rng: Rng;
  /** Leaves detached since the last reset, for stats. */
  detached: number;
}

export const DEFAULT_LEAF_FALL: LeafFallOptions = {
  enabled: true,
  mode: "occasional",
  rate: 1,
  gustThreshold: 11,
  maxAirborne: 1800,
  seed: 1,
};

/** Start an empty leaf fall simulation. */
export function createLeafFall(options: Partial<LeafFallOptions> = {}): LeafFallState {
  const merged = { ...DEFAULT_LEAF_FALL, ...options };
  return {
    options: merged,
    leaves: [],
    rng: new Rng(hashSeed(merged.seed, 91)),
    detached: 0,
  };
}

/** 0 = full summer green, 1 = late autumn brown. */
export function foliageColor(season: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, season));
  const green: [number, number, number] = [0.42, 0.55, 0.16];
  const gold: [number, number, number] = [0.78, 0.62, 0.16];
  const rust: [number, number, number] = [0.62, 0.28, 0.1];
  const brown: [number, number, number] = [0.38, 0.22, 0.1];
  const mix = (a: [number, number, number], b: [number, number, number], u: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
  if (t < 0.4) return mix(green, gold, t / 0.4);
  if (t < 0.75) return mix(gold, rust, (t - 0.4) / 0.35);
  return mix(rust, brown, (t - 0.75) / 0.25);
}

/** Fraction of foliage that should still be attached at this season. */
export function foliageRetention(season: number): number {
  const t = Math.min(1, Math.max(0, season));
  if (t < 0.35) return 1;
  const u = (t - 0.35) / 0.65;
  return Math.max(0, 1 - u * u * (3 - 2 * u));
}

/** Chance that one attached leaf lets go during `dt`. */
export function detachChance(options: LeafFallOptions, windSpeed: number, season: number, dt: number): number {
  if (!options.enabled) return 0;
  const gust = Math.max(0, windSpeed - options.gustThreshold);
  // Per leaf and second. A crown holds well over 100 000 leaves, so this comes to
  // about one leaf every few seconds in a breeze and a handful per second in a storm.
  const gustRate = gust * gust * 1.1e-7;
  const breeze = 1.5e-6;
  const autumn = options.mode === "autumn" ? (1 - foliageRetention(season)) * 0.004 : 0;
  return Math.min(0.35, (breeze + gustRate + autumn) * options.rate * dt);
}

/** Let one leaf go at a position in tree space. The oldest settled leaf makes room if there are too many. */
export function spawnFallingLeaf(
  state: LeafFallState,
  x: number,
  y: number,
  z: number,
  scale: number,
  windX: number,
  windZ: number,
  windSpeed: number,
  tint: number,
): void {
  if (state.leaves.length >= state.options.maxAirborne) {
    const drop = state.leaves.findIndex((leaf) => leaf.settled);
    if (drop >= 0) state.leaves.splice(drop, 1);
    else state.leaves.shift();
  }
  const rng = state.rng;
  state.leaves.push({
    x,
    y,
    z,
    vx: windX * windSpeed * 0.3 + rng.signed() * 0.4,
    vy: -0.15 - rng.next() * 0.25,
    vz: windZ * windSpeed * 0.3 + rng.signed() * 0.4,
    yaw: rng.range(0, Math.PI * 2),
    pitch: rng.signed() * 0.6,
    roll: rng.signed() * 0.6,
    spin: rng.signed() * 4,
    scale,
    phase: rng.range(0, Math.PI * 2),
    age: 0,
    settled: false,
    tint,
  });
  state.detached++;
}

/** Move all loose leaves by `dt` seconds. The wind direction is a horizontal unit vector, the speed in m/s. */
export function stepLeafFall(
  state: LeafFallState,
  dt: number,
  windX: number,
  windZ: number,
  windSpeed: number,
  time: number,
  groundY = 0.02,
): void {
  const clamped = Math.min(dt, 0.25);
  for (const leaf of state.leaves) {
    if (leaf.settled) continue;
    leaf.age += clamped;
    const flutter = Math.sin(time * 9 + leaf.phase);
    const sway = Math.cos(time * 6.5 + leaf.phase * 1.7);
    // Leaves fall slowly and slip sideways; gusts carry them farther.
    const drag = 1.6 + windSpeed * 0.04;
    const targetVx = windX * windSpeed * 0.62 + flutter * (0.35 + windSpeed * 0.03);
    const targetVz = windZ * windSpeed * 0.62 + sway * (0.35 + windSpeed * 0.03);
    leaf.vx += (targetVx - leaf.vx) * Math.min(1, drag * clamped);
    leaf.vz += (targetVz - leaf.vz) * Math.min(1, drag * clamped);
    leaf.vy += (-1.35 - leaf.vy) * Math.min(1, 2.4 * clamped);
    leaf.vy += Math.abs(flutter) * 0.15 * clamped;
    leaf.x += leaf.vx * clamped;
    leaf.y += leaf.vy * clamped;
    leaf.z += leaf.vz * clamped;
    leaf.yaw += leaf.spin * clamped;
    leaf.pitch += flutter * 2.2 * clamped;
    leaf.roll += sway * 1.8 * clamped;
    if (leaf.y <= groundY) {
      leaf.y = groundY;
      leaf.vx *= 0.2;
      leaf.vz *= 0.2;
      leaf.vy = 0;
      leaf.pitch = -Math.PI / 2;
      leaf.roll *= 0.2;
      if (Math.hypot(leaf.vx, leaf.vz) < 0.35 || leaf.age > 8) leaf.settled = true;
    }
  }
}
