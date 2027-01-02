import type { MonumentForm } from "./monument";
import type { NodeStore } from "./nodes";
import { Rng, hashSeed } from "./rng";
import type { TreeParams } from "./types";

/**
 * Growth habits that competition for light alone does not produce: the whorls of a
 * conifer, the crown of a palm, many stems from one root, and hanging whips.
 * Each fills the same node store as the simulation, year by year, so playback,
 * wind, seasons and weather work the same for all of them.
 */
export interface Habit {
  /** Builds the whole plant by its own rules instead of the simulation. */
  form?: StemForm | BushForm | PalmForm | MonumentForm;
  /** Hanging whips added to a simulated tree. */
  whips?: WhipForm;
  /** Height in metres that ends up clear of limbs in a simulated tree, and of foliage. */
  clearStem?: number;
  browseLine?: number;
  /** How strongly a simulated tree fills the thin sides of its crown, 0 to 1. */
  evenness?: number;
  /** How far a limb may reach past the mean before it slows, relative to that mean. */
  far?: number;
  /** Years a shoot stays leafy in the finished crown of a simulated tree. */
  crownYears?: number;
  /** Years a shoot carries leaves. */
  leafYears?: number;
  /** Buttresses and surface roots, 1 as usual, 0 for a plain foot. */
  roots?: number;
  /** Height of the lowest foliage as a share of the tree. */
  crownBase?: number;
}

/** One order of branches. Lengths in metres, angles in degrees. */
export interface BranchLevel {
  step: number;
  /** Side branches at every node, and how long they are relative to what is left of this branch. */
  sides: number;
  ratio: number;
  /** Added to the length of every side branch. */
  extra: number;
  angle: number;
  /** 1 puts side branches to the left and right only, 0 all round. */
  flat: number;
  /** Share of the branch next to its base that has no side branches. */
  bare: number;
  /** Change of slope along the branch, and another one toward its tip. */
  arch: number;
  tip: number;
  wander: number;
  /** Shorter branches are left out. */
  shortest: number;
  /** Nodes older than this many years carry no leaves. */
  leafy: number;
}

/** A single leader with limbs all the way up. */
export interface StemForm {
  kind: "stem";
  /** How much yearly height growth has slowed by year 40. */
  slowing: number;
  /** Limbs per year, and the share of them that starts from the top of each year's growth. */
  limbs: number;
  /** Extra limbs on a young tree, as a share. They are lost by the time it is 12 m tall. */
  young?: number;
  whorled: number;
  /** Height that ends up clear of limbs. */
  clear: number;
  /** Longest limb as a share of the height. */
  spread: number;
  /** Relative height of the widest place, the width right at the bottom, and how the crown narrows above. */
  belly: number;
  foot: number;
  taper: number;
  /** Slope of the lowest and the topmost limbs, added to what `addAngle` gives. */
  slope: [number, number];
  levels: BranchLevel[];
}

/** Many stems from the ground. */
export interface BushForm {
  kind: "bush";
  stems: number;
  /** Full height and half width in metres. */
  height: number;
  width: number;
  /** Years until it has nearly reached that size. */
  years: number;
  /** Slope of the outer and the inner stems. */
  slope: [number, number];
  levels: BranchLevel[];
}

export interface PalmForm {
  kind: "palm";
  /** Length of a full-grown frond in metres, and how many years it lasts. */
  frond: number;
  life: number;
  /** Radius of the trunk at its foot and below the crown. */
  trunk: [number, number];
}

export interface WhipForm {
  /** Side of the cubes that get one whip each, in metres. */
  spacing: number;
  longest: number;
  step: number;
  /** Height range at which whips end. */
  end: [number, number];
  /** Branches below this height carry none. */
  from: number;
}

const DEG = Math.PI / 180;
const GOLDEN_ANGLE = 2.39996;
const TAU = Math.PI * 2;
/** Same safety limit as in the simulation. */
const MAX_NODES = 420000;

/** Plant a tree that follows its own rules. Returns radii if the pipe model does not apply to it. */
export function plant(nodes: NodeStore, p: TreeParams, form: StemForm | BushForm | PalmForm, base: TreeParams, age: number): Float32Array | null {
  const rng = new Rng(hashSeed(p.seed, 6007));
  if (form.kind === "palm") return palm(nodes, p, form, base, age, rng);
  const grower = new Limbs(nodes, p, base, age, rng, form.levels);
  if (form.kind === "stem") stem(nodes, p, form, age, rng, grower);
  else bush(nodes, p, form, base, age, rng, grower);
  return null;
}

/** Direction from slope and heading in radians. */
function toward(slope: number, heading: number): [number, number, number] {
  return [Math.cos(slope) * Math.cos(heading), Math.sin(slope), Math.cos(slope) * Math.sin(heading)];
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

class Limbs {
  private readonly nodes: NodeStore;
  private readonly age: number;
  private readonly rng: Rng;
  private readonly levels: BranchLevel[];
  private readonly density: number;
  private readonly bend: number;
  private readonly wander: number;

  constructor(nodes: NodeStore, p: TreeParams, base: TreeParams, age: number, rng: Rng, levels: BranchLevel[]) {
    this.nodes = nodes;
    this.age = age;
    this.rng = rng;
    this.levels = levels;
    this.density = p.addSideBranches / Math.max(1, base.addSideBranches);
    this.bend = p.bendMass / Math.max(0.05, base.bendMass);
    this.wander = p.turnRandom / Math.max(0.1, base.turnRandom);
  }

  /**
   * One branch with everything on it.
   * @param end year in which it has its full length
   * @param death year in which it is shed
   */
  grow(from: number, order: number, slope: number, heading: number, length: number, birth: number, end: number, depth: number, death = Infinity): void {
    const { nodes, rng, age } = this;
    const level = this.levels[depth];
    if (length < level.shortest || birth >= end - 0.05) return;
    const n = Math.max(2, Math.round(length / level.step));
    const step = length / n;
    let at = from;
    let [x, y, z] = nodes.pos.subarray(from * 3, from * 3 + 3);
    let turn = heading;
    let tilt = slope;
    let side = rng.chance(0.5) ? 0 : Math.PI;
    let due = rng.next();
    for (let k = 1; k <= n; k++) {
      if (nodes.count >= MAX_NODES) return;
      const t = k / n;
      tilt += ((level.arch * this.bend + level.tip * (t > 0.6 ? 2.5 : 0)) * DEG) / n + rng.signed() * level.wander * this.wander * DEG;
      tilt = Math.min(1.52, Math.max(-1.5, tilt));
      turn += (rng.signed() * level.wander * this.wander * DEG) / Math.max(0.35, Math.cos(tilt));
      const d = toward(tilt, turn);
      // Nothing grows into the ground.
      if (y + d[1] * step < 0.12 && d[1] < 0) {
        d[1] = 0;
        tilt = 0.05;
      }
      x += d[0] * step;
      y += d[1] * step;
      z += d[2] * step;
      const born = birth + (end - birth) * t;
      const id = nodes.add(at, order, x, y, z, d[0], d[1], d[2], born, 0);
      if (at === from) nodes.side[from] = id;
      else nodes.next[at] = id;
      nodes.death[id] = death;
      const bare = (age - born > level.leafy && k < n) || death !== Infinity;
      nodes.leaf[id] = bare ? -1 : 1;
      at = id;
      if (depth + 1 >= this.levels.length || t < level.bare || k === n) continue;
      for (due += level.sides * this.density; due >= 1; due--) {
        side += Math.PI + rng.signed() * 0.25;
        const round = rng.range(0, TAU);
        const azimuth = rng.next() < level.flat ? side : round;
        const sway = level.angle * DEG * (1 + rng.signed() * 0.22);
        const [cx, cy, cz] = split(d, azimuth, sway);
        const long = ((1 - t) * length * level.ratio + level.extra) * rng.range(0.65, 1.2);
        this.grow(id, order + 1, Math.asin(Math.min(1, Math.max(-1, cy))), Math.atan2(cz, cx), long, born + 0.25, end, depth + 1, death);
      }
    }
  }
}

/** Turn away from `d` by `angle`. Azimuth 0 and pi lie to the sides, pi/2 above. */
function split(d: [number, number, number], azimuth: number, angle: number): [number, number, number] {
  const flat = Math.hypot(d[0], d[2]);
  const s = flat > 1e-3 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0];
  const u = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
  const up = u[1] < 0 ? -1 : 1;
  const [ca, sa, c, h] = [Math.cos(angle), Math.sin(angle), Math.cos(azimuth), Math.sin(azimuth) * up];
  return [d[0] * ca + (s[0] * c + u[0] * h) * sa, d[1] * ca + (s[1] * c + u[1] * h) * sa, d[2] * ca + (s[2] * c + u[2] * h) * sa];
}

interface Leader {
  id: number;
  y: number;
  birth: number;
  /** First and last node of its year. */
  last: boolean;
}

/** A nearly straight trunk. */
function leader(nodes: NodeStore, p: TreeParams, age: number, rng: Rng, slowing: number, lean: number): Leader[] {
  const heading = rng.range(0, TAU);
  let dx = Math.cos(heading) * lean;
  let dz = Math.sin(heading) * lean;
  let at = nodes.add(-1, 0, 0, 0, 0, dx, 1, dz, 0, 0);
  nodes.leaf[at] = 0;
  const steps = Math.max(1, p.growNodes);
  const out: Leader[] = [];
  let [x, y, z] = [0, 0, 0];
  for (let year = 0; year < age; year++) {
    const length = p.growLength * (1 - slowing * Math.min(1.4, year / 40)) * Math.min(1, 0.55 + year * 0.15) * rng.range(0.88, 1.12);
    for (let s = 1; s <= steps; s++) {
      dx = dx * 0.93 + rng.signed() * p.turnRandom * 0.004;
      dz = dz * 0.93 + rng.signed() * p.turnRandom * 0.004;
      const l = Math.hypot(dx, 1, dz);
      x += (dx / l) * (length / steps);
      y += length / steps / l;
      z += (dz / l) * (length / steps);
      const birth = year + s / steps;
      const id = nodes.add(at, 0, x, y, z, dx / l, 1 / l, dz / l, birth, 0);
      nodes.next[at] = id;
      // A sapling carries leaves on its stem. Older ones are only seen in playback.
      nodes.leaf[id] = age - birth < 1.2 ? 1 : -1;
      at = id;
      out.push({ id, y, birth, last: s === steps });
    }
  }
  return out;
}

function stem(nodes: NodeStore, p: TreeParams, f: StemForm, age: number, rng: Rng, limbs: Limbs): void {
  const trunk = leader(nodes, p, age, rng, f.slowing, 0.03);
  const height = trunk[trunk.length - 1].y;
  // A young tree keeps its lowest limbs.
  const clear = Math.min(f.clear, height * 0.16);
  let azimuth = rng.range(0, TAU);
  let due = 0.5;
  const steps = Math.max(1, p.growNodes);
  const extra = 1 + (f.young ?? 0) * Math.max(0, 1 - height / 12);
  for (const { id, y, birth, last } of trunk) {
    due += (f.limbs * extra * (p.addSideBranches / 3)) * ((1 - f.whorled) / steps + (last ? f.whorled : 0));
    for (; due >= 1; due--) {
      azimuth += GOLDEN_ANGLE + rng.signed() * 0.3;
      if (age - birth < 0.4) continue;
      const slope = (a: number): number => (90 - p.addAngle + mix(f.slope[0], f.slope[1], a) + rng.signed() * 5) * DEG;
      if (y < clear) {
        // Shed long ago. It is only seen while the tree grows up.
        const years = Math.min(age - birth - 0.5, 5 + y * 3);
        if (rng.chance(0.6) && years > 1) limbs.grow(id, 1, slope(0.3), azimuth, Math.min(1.6, f.spread * p.growLength * years * 0.8), birth, birth + years, 0, birth + years);
        continue;
      }
      const t = (y - clear) / (height - clear);
      const width = t < f.belly ? mix(f.foot, 1, Math.sin((t / f.belly) * Math.PI * 0.5)) : Math.pow((1 - t) / (1 - f.belly), f.taper);
      limbs.grow(id, 1, slope(t), azimuth, (f.spread * height * width + 0.12) * rng.range(0.8, 1.14), birth, age, 0);
    }
  }
}

function bush(nodes: NodeStore, p: TreeParams, f: BushForm, base: TreeParams, age: number, rng: Rng, limbs: Limbs): void {
  const root = nodes.add(-1, 0, 0, 0, 0, 0, 1, 0, 0, 0);
  const foot = nodes.add(root, 0, 0, 0.04, 0, 0, 1, 0, 0.05, 0);
  nodes.next[root] = foot;
  nodes.leaf[root] = nodes.leaf[foot] = 0;
  const size = (1 - Math.exp((-2.6 * age) / f.years)) * (p.growLength / base.growLength);
  const stems = Math.round(f.stems * (p.addSideBranches / base.addSideBranches));
  const start = rng.range(0, TAU);
  for (let i = 0; i < stems; i++) {
    // Evenly over a disc: the first ones stand upright in the middle, the last ones lean out.
    const out = Math.sqrt((i + 0.5) / stems);
    const heading = start + i * GOLDEN_ANGLE + rng.signed() * 0.2;
    const slope = (mix(f.slope[1], f.slope[0], out) + (base.addAngle - p.addAngle) + rng.signed() * 6) * DEG;
    // Long enough to reach a rounded box of the full size. The few stems in the very middle stay a little lower.
    const reach = (0.84 + 0.16 * Math.min(1, out * 2)) / ((Math.cos(slope) / f.width) ** 2.6 + (Math.sin(slope) / f.height) ** 2.6) ** (1 / 2.6);
    const birth = 0.1 + Math.min(age * 0.4, f.years * 0.5) * rng.next() * out;
    // It rises a little beside the middle, so the foot is a clump and not a point.
    const base_ = nodes.add(foot, 1, Math.cos(heading) * out * 0.16 * f.width, 0.06, Math.sin(heading) * out * 0.16 * f.width, 0, 1, 0, birth, 0);
    nodes.side[foot] = base_;
    nodes.leaf[base_] = 0;
    const first = nodes.count;
    limbs.grow(base_, 1, slope, heading, reach * size * rng.range(0.84, 1.04), birth, age, 0);
    // The stem carries on from its foot. It is not a side branch of it.
    if (nodes.count > first) {
      nodes.next[base_] = first;
      nodes.side[base_] = -1;
    }
  }
}

function palm(nodes: NodeStore, p: TreeParams, f: PalmForm, base: TreeParams, age: number, rng: Rng): Float32Array {
  const heading = rng.range(0, TAU);
  const lean = rng.range(0.03, 0.22) * (p.turnRandom / Math.max(0.1, base.turnRandom));
  const thick = (p.thickenTips / base.thickenTips) * Math.min(1, 0.35 + age * 0.1);
  const radii: number[] = [f.trunk[0] * thick];
  const steps = Math.max(2, p.growNodes);
  let at = nodes.add(-1, 0, 0, 0, 0, 0, 1, 0, 0, 0);
  nodes.leaf[at] = 0;
  const trunk: Leader[] = [];
  let [x, y, z] = [0, 0, 0];
  const total = age * steps;
  for (let k = 1; k <= total; k++) {
    const t = k / total;
    const year = k / steps;
    // It leans out at the foot and straightens up as it grows.
    const tilt = lean * (1 - t) * 2 + Math.sin(t * 5 + heading) * 0.03;
    const length = (p.growLength / steps) * (1 - 0.35 * Math.min(1.3, year / 40));
    const d = toward(Math.PI / 2 - tilt, heading);
    x += d[0] * length;
    y += d[1] * length;
    z += d[2] * length;
    const id = nodes.add(at, 0, x, y, z, d[0], d[1], d[2], year, 0);
    nodes.next[at] = id;
    nodes.leaf[id] = 0;
    radii[id] = (f.trunk[1] + (f.trunk[0] - f.trunk[1]) * Math.exp(-y / 0.55) + 0.02 * (1 - t)) * thick;
    at = id;
    trunk.push({ id, y, birth: year, last: false });
  }
  const perYear = (p.addSideBranches * 9) / f.life;
  const grown = Math.min(1, 0.45 + age * 0.07);
  let azimuth = rng.range(0, TAU);
  for (let born = 0.15; born < age - 0.02; born += 1 / perYear) {
    azimuth += GOLDEN_ANGLE + rng.signed() * 0.12;
    const death = born + f.life;
    const alive = death > age;
    // Every other frond is enough for the years gone by.
    if (!alive && rng.chance(0.4)) continue;
    const a = alive ? (age - born) / f.life : rng.range(0.15, 0.8);
    const seat = trunk[Math.min(trunk.length - 1, Math.max(0, Math.floor(born * steps) - 1))];
    const young = alive ? Math.min(1, 0.3 + a * 5) : 1;
    const long = f.frond * young * Math.min(grown, 0.45 + born * 0.07) * rng.range(0.9, 1.08);
    const slope = mix(80, -34, Math.pow(a, 0.85)) + (base.addAngle - p.addAngle) + rng.signed() * 6;
    const arch = -mix(30, 74, Math.min(1, a * 1.6)) * (p.bendMass / base.bendMass) * rng.range(0.85, 1.15);
    frond(seat, slope * DEG, azimuth, long, arch * DEG, Math.max(born, seat.birth), Math.min(age, born + 0.5), alive ? Infinity : death);
  }
  return Float32Array.from({ length: nodes.count }, (_, i) => radii[i] ?? 0.003);

  function frond(seat: Leader, slope: number, turn: number, length: number, arch: number, birth: number, end: number, death: number): void {
    const n = 20;
    let from = seat.id;
    let [px, py, pz] = nodes.pos.subarray(from * 3, from * 3 + 3);
    let tilt = slope;
    // Leaflets are longest in the middle. The stalk at the base has none. Nodes
    // are as far apart as their leaflets are long, so they leave no gaps.
    const size = (t: number): number => 0.5 + 0.72 * Math.sin(Math.min(1, t * 1.12 + 0.08) * Math.PI * 0.86);
    const stalk = 3;
    let sum = 0;
    for (let k = stalk + 1; k <= n; k++) sum += size((k - stalk) / (n - stalk));
    let t = 0;
    for (let k = 1; k <= n; k++) {
      const blade = k <= stalk ? 0 : size((k - stalk) / (n - stalk));
      const part = k <= stalk ? 0.14 / stalk : (blade / sum) * 0.86;
      t += part;
      // A frond is stiff at its base and gives way toward the tip.
      tilt = Math.max(-1.5, tilt + arch * 2 * t * part);
      const d = toward(tilt, turn + Math.sin(t * 2 + birth * 9) * 0.06);
      px += d[0] * length * part;
      py += d[1] * length * part;
      pz += d[2] * length * part;
      const id = nodes.add(from, 1, px, Math.max(0.05, py), pz, d[0], d[1], d[2], birth + Math.max(0.02, end - birth) * t, 0);
      if (k === 1) nodes.side[from] = id;
      else nodes.next[from] = id;
      nodes.death[id] = death;
      const leaflets = blade * (length / f.frond);
      nodes.leaf[id] = death === Infinity ? leaflets : -leaflets;
      radii[id] = 0.021 * Math.pow(Math.max(0, 1 - t * 0.93), 0.9) * (length / f.frond) * thick + 0.002;
      from = id;
    }
  }
}

/** Long thin shoots that hang from the outer twigs. Goes last, so nothing else moves. */
export function hangWhips(nodes: NodeStore, p: TreeParams, f: WhipForm, age: number): void {
  const rng = new Rng(hashSeed(p.seed, 6011));
  const existing = nodes.count;
  const scale = p.addSideBranches / 3;
  /** One cube gets one whip. Cohorts of the past are thinner, as they only dress the growing tree. */
  const cohort = (since: number, until: number, cell: number, limit: number, death: number): void => {
    const taken = new Set<string>();
    const hosts: number[] = [];
    for (let i = existing - 1; i > 0; i--) {
      if (nodes.order[i] === 0 || nodes.birth[i] < since || nodes.birth[i] > until || nodes.death[i] < death || nodes.pos[i * 3 + 1] < Math.min(f.from, until * 0.16)) continue;
      const key = [0, 1, 2].map((c) => Math.floor(nodes.pos[i * 3 + c] / cell)).join();
      if (taken.has(key)) continue;
      taken.add(key);
      hosts.push(i);
    }
    for (let k = hosts.length; k > limit; k--) hosts.splice(rng.int(k), 1);
    for (const host of hosts) whip(host, Math.min(until + 1, age), death);
  };
  const whip = (host: number, end: number, death: number): void => {
    const [hx, hy, hz] = nodes.pos.subarray(host * 3, host * 3 + 3);
    const [dx, dy, dz] = nodes.dir.subarray(host * 3, host * 3 + 3);
    const room = hy - rng.range(...f.end) * Math.min(1, hy / 4);
    const length = Math.min(room, f.longest * rng.range(0.45, 1));
    const n = Math.round(length / f.step);
    if (n < 4) return;
    // Twigs deep in the crown point anywhere, so lean out from the trunk as well.
    const out = Math.hypot(hx, hz) || 1;
    let turn = Math.atan2(dz + (hz / out) * 0.6, dx + (hx / out) * 0.6) + rng.signed() * 0.5;
    let tilt = Math.min(0.7, Math.asin(Math.min(1, Math.max(-1, dy))));
    let [x, y, z] = [hx, hy, hz];
    let at = host;
    const birth = Math.min(nodes.birth[host] + 0.3, end - 0.6);
    const start = Math.max(nodes.birth[host], birth);
    const sway = rng.range(0, TAU);
    for (let k = 1; k <= n; k++) {
      tilt += (-1.5 - tilt) * 0.3;
      turn += Math.sin(k * 0.45 + sway) * 0.12;
      const d = toward(Math.min(1.5, tilt + Math.sin(k * 0.3 + sway) * 0.05), turn);
      x += d[0] * f.step;
      y += d[1] * f.step;
      z += d[2] * f.step;
      const id = nodes.add(at, nodes.order[host] + 1, x, y, z, d[0], d[1], d[2], start + ((end - start) * k) / n, 0);
      if (at === host) nodes.side[host] = id;
      else nodes.next[at] = id;
      nodes.death[id] = death;
      nodes.leaf[id] = death === Infinity ? 1 : -1;
      at = id;
    }
  };
  for (let year = 4; year < age - 4; year += 3) cohort(year - 3, year, f.spacing * 1.4, 50 + year * 6, year + 4);
  cohort(age - 7, age, f.spacing / Math.sqrt(Math.max(0.2, scale)), 1500, Infinity);
}
