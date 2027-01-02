import { hangWhips, plant } from "./habit";
import { LightField } from "./light";
import { monumentReach, monumentSize, plantMonument, type Monument } from "./monument";
import { NodeStore } from "./nodes";
import { Rng, hashSeed } from "./rng";
import { SPECIES } from "./species";
import type { Bounds, GrowResult, Shoots, Skeleton, TreeParams } from "./types";

/** Leaf shade cast by one shoot, relative to its shadeArea. */
const SHADE = 0.0235;
/** How fast shade fades with depth below a leaf, and how much of it spreads sideways. */
const SHADE_DECAY = 0.18;
const SHADE_SPREAD = 0.5;
/** Shoots made per unit of light collected by the whole tree. */
const VIGOUR = 2.1;
/** Light a dormant side bud attracts, relative to a leafy shoot. */
const BUD_PULL = 0.55;
/** Buds in less light than this stay dormant. */
const BUD_LIGHT = 0.4;
/** Limbs that collect less light than this per node are shed. */
const SHED = 0.34;
/** The trunk leads while young, then gives way so that the crown broadens. */
const LEAD = 0.08;
const LEAD_FALL = 0.8;
/** How much yearly growth has slowed by year 40, for all shoots and additionally for the trunk. */
const SLOWING = 0.17;
const TRUNK_SLOWING = 0.4;
/** Height in metres that ends up clear of limbs, on the trunk and for hanging foliage. */
const CLEAR_STEM = 3.0;
const BROWSE_LINE = 3.2;
/** Bend per metre of lever that limbs take from their own weight. */
const SAG = 0.02;
/** Years a shoot stays leafy in the finished crown; a little longer than while growing, for a fuller look. */
const CROWN_YEARS = 4;
/** Directions and height bands in which the sides of an even crown are compared. A young crown has too few shoots for fine bands. */
const SIDES = 8;
const BANDS = 7;
const YOUNG_BANDS = 3;
const FINE_BANDS_FROM = 12;
/** Metres per year by which the lowest limbs of an even crown move up, so that it stays one crown instead of a dome above an old tier. */
const CROWN_RISE = 0.08;
const CROWN_RISE_FROM = 15;
/** Buds on the trunk and its limbs stay awake where a part of the crown needs this much more. */
const WAKE = 1.3;
/** How firmly the leader of an even crown returns above its foot. */
const UPRIGHT = 0.12;
/** Years in which an even crown makes more limbs than its parameters ask for. */
const YOUNG = 20;
/** Shoots this many times as far out as the average one stand out of the crown. */
const FAR = 1.5;
const GOLDEN_ANGLE = 2.39996;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
/** Upper bound on nodes ever created, living or shed. Keeps odd parameters from running away. */
const MAX_NODES = 420000;
/** Years a shoot keeps its leaves before it turns into bare wood. */
const LEAF_YEARS = 2;

/**
 * Grow a tree year by year.
 *
 * Every year the crown casts shade, buds collect light, and the light they
 * gather is passed to the root and handed back out as vigour (the extended
 * Borchert-Honda model from Palubicki et al. 2009). Bright shoots extend toward
 * light, shaded branches are shed. Crown shape, foliage clumps and bare inner
 * limbs all follow from that competition; nothing fits the tree to an envelope.
 *
 * `onYear` is called after each simulated year, for progress display.
 */
export function growTree(params: TreeParams, onYear?: (year: number, age: number) => void): GrowResult {
  const started = now();
  const p = params;
  const age = Math.max(1, Math.round(p.age));
  const rng = new Rng(hashSeed(p.seed, 17));
  const nodes = new NodeStore();
  const { habit = {}, params: preset } = SPECIES[p.species];
  const leafYears = habit.leafYears ?? LEAF_YEARS;

  const internode = p.growLength / Math.max(1, p.growNodes);
  const giant = habit.form?.kind === "monument" ? habit.form : null;
  const giantSize = giant ? Math.max(0.1, monumentSize(giant, age) * (p.growLength / preset.growLength)) : 0;
  const reach = giant ? monumentReach(giant) * giantSize * 1.15 + 2 : Math.min(22, 3 + age * p.growLength * 0.62);
  const cell = giant ? Math.max(0.28, giant.light.cell * Math.sqrt(giantSize)) : Math.max(0.28, internode * 1.9);
  const field = new LightField(reach, giant ? giant.outline[0].top[0][1] * giantSize * 1.2 + 3 : Math.min(42, 4 + age * p.growLength * 1.25), cell);
  // Leaf area per node, normalised so that parameters keep their meaning at any grid size.
  const leafShade = (p.shadeArea / 8) * SHADE * (giant ? giant.light.shade : internode / 0.15) / (cell * cell);
  const keep = Math.exp(-cell * SHADE_DECAY / Math.max(0.05, p.shadeAreaDepth));

  const evenness = habit.evenness ?? 0;
  /** What a shoot in each part of the crown gets, relative to what its light earns. */
  const need = new Float64Array(SIDES * BANDS).fill(1);
  let bandFrom = 0;
  let bandHeight = 1;
  /** Mean distance of the foliage from the trunk, in metres. */
  let meanReach = 0;
  let bands = YOUNG_BANDS;

  let browseLine = -0.8;
  let gather = new Float32Array(0);
  let tips = gather;
  let vigour = gather;
  const heights = new Float32Array(age + 1);
  const nodeCounts = new Uint32Array(age + 1);
  heights[0] = 0;
  nodeCounts[0] = 1;

  /** Extend an axis from `from` by `steps` internodes. */
  function extend(store: NodeStore, from: number, order: number, dir: number[], steps: number, year: number, scale: number): number {
    let [dx, dy, dz] = dir;
    let at = from;
    const slow = 1 - SLOWING * Math.min(1, year / 40) - (order === 0 ? TRUNK_SLOWING * Math.min(1, year / 40) : 0);
    const len = internode * scale * slow;
    const random = p.turnRandom * DEG;
    for (let s = 0; s < steps; s++) {
      if (store.count >= MAX_NODES) break;
      const px = store.pos[at * 3];
      const py = store.pos[at * 3 + 1];
      const pz = store.pos[at * 3 + 2];
      // Light gradient: which way does shade fall off fastest?
      const e = cell * 1.1;
      const gx = field.shadeAt(px - e, py, pz) - field.shadeAt(px + e, py, pz);
      const gy = field.shadeAt(px, py - e, pz) - field.shadeAt(px, py + e, pz);
      const gz = field.shadeAt(px, py, pz - e) - field.shadeAt(px, py, pz + e);
      const g = Math.hypot(gx, gy, gz);
      const light = g > 1e-6 ? (p.turnToLight * Math.min(1, g * 1.6)) / g : 0;
      dx += gx * light + rng.signed() * random;
      dy += gy * light + rng.signed() * random + p.turnUp * 0.12;
      dz += gz * light + rng.signed() * random;
      dy -= dy * p.turnToHorizon * 0.18;
      if (order === 0) dy += 0.09;
      if (order === 0 && evenness > 0) {
        // The leader grows back over its foot, so that the whole crown stays above it.
        const back = (UPRIGHT * evenness) / Math.max(0.4, Math.hypot(px, pz));
        dx -= px * back;
        dz -= pz * back;
      }
      const n = Math.hypot(dx, dy, dz) || 1;
      dx /= n;
      dy /= n;
      dz /= n;
      if (py + dy * len < 0.25 && order > 0) {
        dy = Math.abs(dy) * 0.3;
      }
      const born = year + (s + 1) / steps;
      const azimuth = store.azimuth[at] + GOLDEN_ANGLE + p.addTwist * DEG + rng.signed() * 0.35;
      const id = store.add(at, order, px + dx * len, py + dy * len, pz + dz * len, dx, dy, dz, born, azimuth);
      if (at === from && store.next[from] !== -1) store.side[from] = id;
      else if (at === from && store.order[from] !== order) store.side[from] = id;
      else store.next[at] = id;
      at = id;
    }
    return at;
  }

  let radius: Float32Array | null = null;
  let monument: Monument | null = null;
  if (habit.form) {
    if (giant) radius = (monument = plantMonument(nodes, p, giant, preset, age)).radius;
    else if (habit.form.kind !== "monument") radius = plant(nodes, p, habit.form, preset, age);
    for (let year = 1; year < age; year++) {
      measure(year, (i) => nodes.birth[i] <= year && nodes.death[i] > year);
      onYear?.(year, age);
    }
  } else simulate();

  function simulate(): void {
    const lean = rng.range(0, TAU);
    nodes.add(-1, 0, 0, 0, 0, Math.cos(lean) * 0.03, 1, Math.sin(lean) * 0.03, 0, 0);
    // A seedling: one short leader.
    extend(nodes, 0, 0, [Math.cos(lean) * 0.03, 1, Math.sin(lean) * 0.03], 2, 0, 1);
    for (let year = 1; year < age; year++) {
      const n0 = nodes.count;
      if (gather.length < nodes.cap) {
        gather = new Float32Array(nodes.cap);
        tips = new Float32Array(nodes.cap);
        vigour = new Float32Array(nodes.cap);
      }

      browseLine = Math.min(habit.browseLine ?? BROWSE_LINE, year * 0.075) - 0.8;
      field.clear();
      for (let i = 1; i < n0; i++) {
        if (nodes.death[i] !== Infinity || year - nodes.birth[i] >= LEAF_YEARS) continue;
        field.add(nodes.pos[i * 3], nodes.pos[i * 3 + 1], nodes.pos[i * 3 + 2], leafShade);
      }
      field.sweep(keep, SHADE_SPREAD);

      // Tip to root: collect light.
      gather.fill(0, 0, n0);
      tips.fill(0, 0, n0);
      const maturity = Math.min(1, year / 28);
      for (let i = n0 - 1; i > 0; i--) {
        if (nodes.death[i] !== Infinity) continue;
        const tip = nodes.next[i] === -1;
        const dormant = nodes.bud[i] === 1 && nodes.side[i] === -1;
        if (dormant && year - nodes.birth[i] > p.addBudLife + 1 && !(nodes.order[i] < 2 && needAt(i) > WAKE)) {
          // Old buds sleep. A few wake again where an opening lets light in.
          if (rng.next() > p.addRegenerate * 0.004) nodes.bud[i] = 0;
        }
        if (tip || nodes.bud[i] === 1) {
          const light = lightAt(i);
          if (tip) {
            gather[i] += light;
            tips[i] += 1;
          }
          if (nodes.bud[i] === 1 && nodes.side[i] === -1) gather[i] += light * BUD_PULL;
        }
        const parent = nodes.parent[i];
        gather[parent] += gather[i];
        tips[parent] += tips[i];
      }

      if (evenness > 0) findNeed(n0, year);

      // Shed branches whose shoots no longer earn their keep.
      const shedBelow = SHED * (1 - p.shadeAreaReduce * 0.7);
      for (let i = 1; i < n0; i++) {
        if (nodes.death[i] !== Infinity) continue;
        const parent = nodes.parent[i];
        if (nodes.death[parent] !== Infinity) {
          nodes.death[i] = nodes.death[parent];
          continue;
        }
        if (nodes.side[parent] !== i || year - nodes.birth[i] < 2) continue;
        const mean = gather[i] / Math.max(1, tips[i]);
        const low = nodes.order[i] === 1 && nodes.pos[i * 3 + 1] < clearStem(year) && year > 6;
        if (mean < shedBelow / Math.max(1, needAt(i)) || low) {
          nodes.death[i] = year;
          gather[parent] -= gather[i];
        }
      }

      // Root to tip: hand vigour back out.
      vigour.fill(0, 0, n0);
      vigour[0] = gather[0] * VIGOUR;
      const dominance = 0.5 + p.favorEnd * 0.28 - p.favorEndReduce * maturity * 0.12;
      for (let i = 0; i < n0; i++) {
        if (nodes.death[i] !== Infinity) continue;
        const v = vigour[i];
        const next = nodes.next[i];
        const side = nodes.side[i] !== -1 && nodes.death[nodes.side[i]] === Infinity ? nodes.side[i] : -1;
        const tip = next === -1;
        const hasBud = nodes.bud[i] === 1 && nodes.side[i] === -1 && i > 0;
        const here = tip || hasBud ? lightAt(i) : 0;
        const qMain = tip ? here : gather[next];
        const qSide = side !== -1 ? gather[side] : hasBud ? here * BUD_PULL : 0;
        const lead = nodes.order[i] === 0 ? dominance + LEAD * (1 - maturity * LEAD_FALL) : dominance;
        const power = 0.7 + p.favorBright * 0.55;
        const a = lead * Math.pow(Math.max(0, qMain), power);
        const b = (1 - lead) * Math.pow(Math.max(0, qSide), power);
        const share = a + b > 0 ? a / (a + b) : 1;
        if (tip) growTip(i, v * share, here, year);
        else vigour[next] = v * share;
        if (side !== -1) vigour[side] = v * (1 - share);
        else if (hasBud) growBud(i, v * (1 - share), here, year);
      }

      measure(year, (i) => nodes.death[i] === Infinity);
      onYear?.(year, age);
    }
  }

  function measure(year: number, alive: (i: number) => boolean): void {
    let top = 0;
    let count = 0;
    for (let i = 0; i < nodes.count; i++) {
      if (!alive(i)) continue;
      count++;
      top = Math.max(top, nodes.pos[i * 3 + 1]);
    }
    heights[year] = top;
    nodeCounts[year] = count;
  }

  function clearStem(year: number): number {
    const rise = evenness > 0 ? CROWN_RISE * Math.max(0, year - CROWN_RISE_FROM) : 0;
    return Math.min(habit.clearStem ?? CLEAR_STEM, 0.2 + year * 0.09) + rise;
  }

  function lightAt(i: number): number {
    const x = nodes.pos[i * 3];
    const y = nodes.pos[i * 3 + 1];
    const z = nodes.pos[i * 3 + 2];
    // Browse line: twigs near the ground of an older tree never last.
    const browse = Math.min(1, Math.max(0, (y - browseLine) / 0.8));
    return Math.exp(-field.shadeAt(x, y + cell * 0.5, z)) * browse;
  }

  /**
   * Compare the foliage on every side of the crown, in each height band and overall.
   * Competition for light makes an early lead grow: a limb that got ahead shades its neighbours, and their side of
   * the crown stays thin for good. Here the thin side gets more, before the difference can build up.
   */
  function findNeed(n0: number, year: number): void {
    const load = new Float64Array(SIDES * BANDS);
    const reach = new Float64Array(SIDES * BANDS);
    const all = new Float64Array(SIDES);
    bandFrom = clearStem(year);
    bands = year > FINE_BANDS_FROM ? BANDS : YOUNG_BANDS;
    bandHeight = Math.max(0.5, (heights[year - 1] - bandFrom) / bands);
    let far = 0;
    let shootCount = 0;
    for (let i = 1; i < n0; i++) {
      if (nodes.death[i] !== Infinity || nodes.order[i] === 0 || year - nodes.birth[i] >= LEAF_YEARS) continue;
      const x = nodes.pos[i * 3];
      const z = nodes.pos[i * 3 + 2];
      // Foliage far out counts for more, as it makes the outline.
      const weight = 0.3 + Math.hypot(x, z);
      far += weight - 0.3;
      shootCount++;
      const band = bandOf(i);
      between(Math.atan2(z, x), (side, share) => {
        load[band * SIDES + side] += share * weight;
        reach[band * SIDES + side] += share * weight * weight;
        all[side] += share * weight;
      });
    }
    meanReach = far / Math.max(1, shootCount);
    const wish = (row: Float64Array, side: number): number => Math.pow((row.reduce((sum, l) => sum + l, 0) / SIDES + 0.5) / (row[side] + 0.5), evenness);
    for (let b = 0; b < bands; b++) {
      const row = load.subarray(b * SIDES, (b + 1) * SIDES);
      let total = 0;
      let given = 0;
      for (let side = 0; side < SIDES; side++) {
        const n = Math.min(2.5, Math.max(0.4, wish(row, side) * Math.sqrt(wish(all, side))));
        need[b * SIDES + side] = n;
        total += row[side];
        given += row[side] * n;
      }
      // What the full sides give away goes to the thin ones. The crown as a whole loses nothing.
      if (given > 0) for (let side = 0; side < SIDES; side++) need[b * SIDES + side] *= total / given;
    }
    if (year <= FINE_BANDS_FROM) return;
    // No layer may stay thin or narrow between two that are full or wide: the crown would have a seam or a waist.
    const layers = Array.from({ length: bands }, (_, b) => load.subarray(b * SIDES, (b + 1) * SIDES).reduce((sum, l) => sum + l, 0));
    for (let i = 0; i < reach.length; i++) reach[i] /= Math.max(1e-6, load[i]);
    for (let b = 1; b < bands - 1; b++) {
      const seam = Math.min(Math.max(...layers.slice(0, b)), Math.max(...layers.slice(b + 1))) / Math.max(1, layers[b]);
      for (let i = b * SIDES; i < (b + 1) * SIDES; i++) {
        const waist = Math.min(reach[i - SIDES], reach[i + SIDES]) / Math.max(0.3, reach[i]);
        need[i] *= (Math.min(2, Math.max(1, seam)) * Math.min(2, Math.max(1, waist))) ** 2;
      }
    }
  }

  function bandOf(i: number): number {
    return Math.min(bands - 1, Math.max(0, Math.floor((nodes.pos[i * 3 + 1] - bandFrom) / bandHeight)));
  }

  function needAt(i: number): number {
    if (evenness === 0) return 1;
    // A bud on the trunk fills the side it points to.
    const d = nodes.order[i] === 0 ? turned([nodes.dir[i * 3], nodes.dir[i * 3 + 1], nodes.dir[i * 3 + 2]], nodes.azimuth[i], 1) : [nodes.pos[i * 3], 0, nodes.pos[i * 3 + 2]];
    const band = bandOf(i) * SIDES;
    let sum = 0;
    between(Math.atan2(d[2], d[0]), (side, share) => (sum += share * need[band + side]));
    return sum;
  }

  function growTip(i: number, v: number, light: number, year: number): void {
    if (nodes.order[i] > 0) {
      // A limb that stands out of the crown slows down, and fills its side with side shoots instead.
      const out = year > YOUNG ? Math.hypot(nodes.pos[i * 3], nodes.pos[i * 3 + 2]) / ((habit.far ?? FAR) * meanReach) : 0;
      v *= evenness > 0 && out > 1 ? Math.min(1, needAt(i)) / (out * out) : needAt(i);
    }
    const steps = Math.min(p.growNodes + (nodes.order[i] === 0 ? 1 : 0), Math.floor(v + rng.next() * 0.6));
    if (steps < 1) return;
    const dir = [nodes.dir[i * 3], nodes.dir[i * 3 + 1], nodes.dir[i * 3 + 2]];
    const order = nodes.order[i];
    if (order > 0 && steps >= 2 && light > 0.4 && rng.chance(p.addFork)) {
      // Fork: two nearly equal leaders.
      const side = turned(dir, nodes.azimuth[i], p.addAngle * 0.42 * DEG);
      const other = turned(dir, nodes.azimuth[i] + Math.PI, p.addAngle * 0.32 * DEG);
      extend(nodes, i, order, other, steps, year, 1);
      extend(nodes, i, order + 1, side, steps, year, 1);
      nodes.bud[i] = 0;
      return;
    }
    extend(nodes, i, order, dir, steps, year, 0.85 + 0.15 * Math.min(1, v / p.growNodes));
  }

  function growBud(i: number, v: number, light: number, year: number): void {
    const order = nodes.order[i];
    const boost = needAt(i);
    v *= boost;
    // A young crown has few limbs, and every one that is missing shows.
    const early = evenness > 0 ? 1 + 2 * Math.max(0, 1 - year / YOUNG) : 1;
    const chance = boost * early * p.addChance * Math.pow(1 - p.addChanceReduce * 0.32, Math.max(0, order - 1));
    const steps = Math.min(p.growNodes, Math.floor(v + rng.next() * 0.5));
    // Where foliage is missing, a bud makes do with less light.
    const enough = evenness > 0 && year > FINE_BANDS_FROM ? BUD_LIGHT / Math.max(1, boost) : BUD_LIGHT;
    if (steps < 1 || light < enough) return;
    if (rng.next() > chance * (p.addSideBranches / 3)) return;
    if (p.addOnlyOnEnd > 0 && year - nodes.birth[i] > 1 + (1 - p.addOnlyOnEnd) * 2) return;
    nodes.bud[i] = 0;
    const dir = [nodes.dir[i * 3], nodes.dir[i * 3 + 1], nodes.dir[i * 3 + 2]];
    const angle = p.addAngle * DEG * (1 + rng.signed() * 0.16) * (order === 0 ? 1.37 : 1.12);
    const d = turned(dir, nodes.azimuth[i], angle);
    d[1] = d[1] * (1 - p.addHorizontal * 0.45) + p.addUp * 0.3;
    extend(nodes, i, order + 1, d, steps, year, 0.9);
  }

  // --- finish ---------------------------------------------------------------
  heights[age] = heights[age - 1] || nodes.pos[nodes.count * 3 - 2];
  nodeCounts[age] = nodeCounts[age - 1] || nodes.count;

  if (!radius) {
    radius = thicken(nodes, p);
    if (!habit.form) sag(nodes, radius, p.bendMass);
    if (habit.whips) {
      hangWhips(nodes, p, habit.whips, age);
      radius = thicken(nodes, p);
    }
    // A bush has no trunk that is as thick as all of its stems together.
    if (habit.form?.kind === "bush") radius[0] = radius[1] = Math.min(radius[0], radius.subarray(2).reduce((a, b) => Math.max(a, b), 0) * 1.05);
  }

  field.clear();
  for (let i = 1; i < nodes.count; i++) {
    if (nodes.death[i] !== Infinity || nodes.leaf[i] <= 0 || (!giant && age - nodes.birth[i] >= leafYears + 1)) continue;
    field.add(nodes.pos[i * 3], nodes.pos[i * 3 + 1], nodes.pos[i * 3 + 2], leafShade);
  }
  field.sweep(keep, SHADE_SPREAD);

  const skeleton: Skeleton = {
    count: nodes.count,
    parent: nodes.parent.slice(0, nodes.count),
    next: nodes.next.slice(0, nodes.count),
    order: nodes.order.slice(0, nodes.count),
    position: nodes.pos.slice(0, nodes.count * 3),
    radius,
    birth: nodes.birth.slice(0, nodes.count),
    death: nodes.death.slice(0, nodes.count),
    ...(giant?.vines && monument ? { hold: monument.hold } : {}),
  };
  const { shoots, pastShoots } = collectShoots(nodes, field, age, cell, p, leafYears, habit.crownYears ?? CROWN_YEARS, habit.form !== undefined, habit.form?.kind === "palm");

  let nodeCount = 0;
  const bounds: Bounds = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
  for (let i = 0; i < nodes.count; i++) {
    if (nodes.death[i] !== Infinity) continue;
    nodeCount++;
    bounds.minX = Math.min(bounds.minX, nodes.pos[i * 3]);
    bounds.maxX = Math.max(bounds.maxX, nodes.pos[i * 3]);
    bounds.maxY = Math.max(bounds.maxY, nodes.pos[i * 3 + 1]);
    bounds.minZ = Math.min(bounds.minZ, nodes.pos[i * 3 + 2]);
    bounds.maxZ = Math.max(bounds.maxZ, nodes.pos[i * 3 + 2]);
  }
  heights[age] = bounds.maxY;
  nodeCounts[age] = nodeCount;

  return {
    params: { ...params },
    skeleton,
    shoots,
    pastShoots,
    heights,
    nodeCounts,
    height: bounds.maxY,
    age,
    unitCount: nodeCount - 1,
    nodeCount,
    growMs: now() - started,
    bounds,
  };
}

function now(): number {
  return typeof performance === "undefined" ? Date.now() : performance.now();
}

/** Rotate `dir` away from itself by `angle`, toward the side given by `azimuth`. */
function turned(dir: number[], azimuth: number, angle: number): number[] {
  const [x, y, z] = dir;
  // Reference axis is chosen so azimuth 0 stays stable along a gently curving shoot.
  let tx = Math.abs(y) < 0.94 ? z : 1;
  let ty = 0;
  let tz = Math.abs(y) < 0.94 ? -x : 0;
  const d = tx * x + ty * y + tz * z;
  tx -= d * x;
  ty -= d * y;
  tz -= d * z;
  const tl = Math.hypot(tx, ty, tz) || 1;
  tx /= tl;
  ty /= tl;
  tz /= tl;
  const bx = y * tz - z * ty;
  const by = z * tx - x * tz;
  const bz = x * ty - y * tx;
  const c = Math.cos(azimuth);
  const s = Math.sin(azimuth);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  return [
    x * ca + (tx * c + bx * s) * sa,
    y * ca + (ty * c + by * s) * sa,
    z * ca + (tz * c + bz * s) * sa,
  ];
}

/** Share out a heading between the two sides of the crown next to it. */
function between(heading: number, give: (side: number, share: number) => void): void {
  const at = (heading / TAU + 1) * SIDES;
  const side = Math.floor(at);
  give(side % SIDES, 1 - (at - side));
  give((side + 1) % SIDES, at - side);
}

/** Pipe model: the cross-section below a fork carries what is above it. */
function thicken(nodes: NodeStore, p: TreeParams): Float32Array {
  const n = nodes.count;
  const radius = new Float32Array(n);
  const flow = new Float64Array(n);
  const exponent = 2 + Math.max(0, 1 - p.thickenJoin) * 0.25;
  const tip = p.thickenTips * 0.5;
  const tipFlow = Math.pow(tip * (1 - p.thickenTipsReduce * 0.5), exponent);
  for (let i = n - 1; i >= 0; i--) {
    // Each internode adds a little wood of its own, so long bare limbs still taper.
    flow[i] += nodes.next[i] === -1 && nodes.side[i] === -1 ? tipFlow : tipFlow * 0.12;
    radius[i] = Math.pow(flow[i], 1 / exponent);
    const parent = nodes.parent[i];
    if (parent < 0) continue;
    const dead = nodes.death[i] !== Infinity;
    if (!dead || nodes.death[parent] !== Infinity) flow[parent] += flow[i];
    else flow[parent] += flow[i] * p.thickenDeadwood * 0.5;
  }
  return radius;
}

/** Let limbs droop under their own weight, thick bases least. */
function sag(nodes: NodeStore, radius: Float32Array, amount: number): void {
  if (amount <= 0) return;
  const n = nodes.count;
  const mass = new Float64Array(n);
  const mx = new Float64Array(n);
  const mz = new Float64Array(n);
  const pos = nodes.pos;
  const rest = pos.slice(0, n * 3);
  for (let i = n - 1; i > 0; i--) {
    const own = 0.004 + radius[i] * radius[i] * 300;
    mass[i] += own;
    mx[i] += own * rest[i * 3];
    mz[i] += own * rest[i * 3 + 2];
    if (nodes.death[i] !== Infinity) continue;
    const q = nodes.parent[i];
    mass[q] += mass[i];
    mx[q] += mx[i];
    mz[q] += mz[i];
  }
  // Accumulated rotation per node as a quaternion, root first.
  const rot = new Float64Array(n * 4);
  rot[3] = 1;
  for (let i = 1; i < n; i++) {
    const q = nodes.parent[i];
    let qx = rot[q * 4];
    let qy = rot[q * 4 + 1];
    let qz = rot[q * 4 + 2];
    let qw = rot[q * 4 + 3];
    if (nodes.order[i] > 0) {
      const lx = mx[i] / mass[i] - rest[q * 3];
      const lz = mz[i] / mass[i] - rest[q * 3 + 2];
      const lever = Math.hypot(lx, lz);
      // Real deflection scales with load over r^4, but wood keeps correcting its
      // own posture as it grows. What remains is a slow curve on long heavy limbs.
      const angle = amount * SAG * smooth((lever - 0.4) / 2.6) * smooth((radius[i] - 0.008) / 0.02);
      if (lever > 1e-4 && angle > 1e-5) {
        // Axis is horizontal and perpendicular to the lever: up × lever.
        const h = angle * 0.5;
        const ax = (lz / lever) * Math.sin(h);
        const az = (-lx / lever) * Math.sin(h);
        const w = Math.cos(h);
        const nx = w * qx + ax * qw - az * qy;
        const ny = w * qy + az * qx - ax * qz;
        const nz = w * qz + az * qw + ax * qy;
        const nw = w * qw - ax * qx - az * qz;
        qx = nx;
        qy = ny;
        qz = nz;
        qw = nw;
      }
    }
    rot[i * 4] = qx;
    rot[i * 4 + 1] = qy;
    rot[i * 4 + 2] = qz;
    rot[i * 4 + 3] = qw;
    const ox = rest[i * 3] - rest[q * 3];
    const oy = rest[i * 3 + 1] - rest[q * 3 + 1];
    const oz = rest[i * 3 + 2] - rest[q * 3 + 2];
    const [rx, ry, rz] = rotate(qx, qy, qz, qw, ox, oy, oz);
    pos[i * 3] = pos[q * 3] + rx;
    pos[i * 3 + 1] = Math.max(0.3 * Math.min(1, nodes.order[i]), pos[q * 3 + 1] + ry);
    pos[i * 3 + 2] = pos[q * 3 + 2] + rz;
    const [ux, uy, uz] = rotate(qx, qy, qz, qw, nodes.dir[i * 3], nodes.dir[i * 3 + 1], nodes.dir[i * 3 + 2]);
    nodes.dir[i * 3] = ux;
    nodes.dir[i * 3 + 1] = uy;
    nodes.dir[i * 3 + 2] = uz;
  }
}

function smooth(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

function rotate(qx: number, qy: number, qz: number, qw: number, x: number, y: number, z: number): [number, number, number] {
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
}

function collectShoots(nodes: NodeStore, field: LightField, age: number, cell: number, p: TreeParams, leafYears: number, crownYears: number, formed: boolean, even: boolean): { shoots: Shoots; pastShoots: Shoots } {
  const rng = new Rng(hashSeed(p.seed, 41));
  const now: number[] = [];
  const past: number[] = [];
  for (let i = 2; i < nodes.count; i++) {
    const old = age - nodes.birth[i];
    const tip = nodes.next[i] === -1;
    if (nodes.leaf[i] === 0) continue;
    if (nodes.death[i] === Infinity && (formed ? nodes.leaf[i] > 0 : old < crownYears || tip)) now.push(i);
    else past.push(i);
  }
  // Playback only needs enough foliage to dress the smaller crown of each year.
  const perYear = new Float64Array(age + 1);
  for (const i of past) perYear[Math.min(age, Math.floor(nodes.birth[i]))]++;
  const kept = past.filter((i) => rng.next() < 4500 / perYear[Math.min(age, Math.floor(nodes.birth[i]))]);

  const pack = (list: number[], finished: boolean): Shoots => {
    const out: Shoots = {
      count: list.length,
      node: Int32Array.from(list),
      direction: new Float32Array(list.length * 3),
      outward: new Float32Array(list.length * 3),
      light: new Float32Array(list.length),
      size: new Float32Array(list.length),
      birth: new Float32Array(list.length),
      death: new Float32Array(list.length).fill(Infinity),
    };
    const e = cell * 1.6;
    list.forEach((i, k) => {
      const x = nodes.pos[i * 3];
      const y = nodes.pos[i * 3 + 1];
      const z = nodes.pos[i * 3 + 2];
      out.direction.set([nodes.dir[i * 3], nodes.dir[i * 3 + 1], nodes.dir[i * 3 + 2]], k * 3);
      let gx = field.densityAt(x - e, y, z) - field.densityAt(x + e, y, z);
      let gy = field.densityAt(x, y - e, z) - field.densityAt(x, y + e, z);
      let gz = field.densityAt(x, y, z - e) - field.densityAt(x, y, z + e);
      const g = Math.hypot(gx, gy, gz);
      if (g < 1e-6) [gx, gy, gz] = [nodes.dir[i * 3], nodes.dir[i * 3 + 1], nodes.dir[i * 3 + 2]];
      else [gx, gy, gz] = [gx / g, gy / g, gz / g];
      out.outward.set([gx, gy, gz], k * 3);
      out.light[k] = Math.exp(-field.shadeAt(x, y + cell * 0.4, z));
      // A frond tapers evenly. All other shoots differ from each other.
      const size = 0.82 + rng.next() * 0.36;
      out.size[k] = (even ? 1 : size) * Math.abs(nodes.leaf[i]);
      out.birth[k] = nodes.birth[i];
      if (!finished) out.death[k] = Math.min(nodes.death[i], nodes.birth[i] + leafYears);
    });
    return out;
  };
  return { shoots: pack(now, true), pastShoots: pack(kept, false) };
}

/** The skeleton at one moment of its growth. */
export interface GrowthSample {
  /** Age in years, after clamping to the age of the tree. */
  year: number;
  /** Nodes that exist at this age. */
  count: number;
  /** Height at this age in metres. */
  height: number;
  /** xyz for every node of the skeleton. Unborn nodes sit on their parent. */
  positions: Float32Array;
  /** Radius per node in metres, 0 for nodes that do not exist yet. */
  radii: Float32Array;
}

/** Thickness of a node at `year`, relative to its final radius. */
export function growthScale(birth: number, age: number, year: number): number {
  if (year <= birth) return 0;
  return Math.pow(Math.min(1, (year - birth) / Math.max(0.5, age - birth)), 1.15);
}

/** Skeleton at a fractional year, continuous in `year`. */
export function sampleGrowth(result: GrowResult, year: number): GrowthSample {
  const s = result.skeleton;
  const t = Math.min(result.age, Math.max(0, year));
  const positions = s.position.slice();
  const radii = new Float32Array(s.count);
  let count = 0;
  let height = 0;
  for (let i = 0; i < s.count; i++) {
    const parent = s.parent[i];
    const from = parent < 0 ? -1 : s.birth[parent];
    if (t < s.birth[i] && parent >= 0) {
      const k = Math.max(0, (t - from) / Math.max(1e-4, s.birth[i] - from));
      for (let c = 0; c < 3; c++) positions[i * 3 + c] = positions[parent * 3 + c] + (s.position[i * 3 + c] - s.position[parent * 3 + c]) * k;
      if (k <= 0) continue;
    }
    if (t >= s.death[i]) continue;
    radii[i] = s.radius[i] * growthScale(s.birth[i], result.age, t);
    if (t >= s.birth[i]) count++;
    height = Math.max(height, positions[i * 3 + 1]);
  }
  return { year: t, count, height, positions, radii };
}
