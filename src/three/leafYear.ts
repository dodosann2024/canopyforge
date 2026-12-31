import * as THREE from "three";
import { LeafFlight, type LooseLeaf } from "../core/flight";
import type { EffectBudget } from "../core/quality";
import { Rng, hashSeed } from "../core/rng";
import { AUTUMN_LEAN, BARE_FROM, LEAF_YEAR, foliageShare, isEvergreen, leafColour, leafDropTime, leafStage, leafTraits, wrapYear, type Rgb } from "../core/season";
import type { SwaySolver } from "../core/sway";
import type { SpeciesId } from "../core/types";
import type { WeatherState } from "../core/weather";
import { leafHinge, type FoliagePart } from "./foliage";
import { LooseLeaves } from "./looseLeaves";
import type { VelocityUniforms } from "./shaders";

/** A change of time larger than this in one step is a jump: nothing is seen falling. */
const JUMP = 0.02;
/** How far a long storm can run ahead of the calendar, in years. */
const MAX_LEAD = 0.085;
const BUCKETS = 1 << 16;

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface LeafYearSource {
  foliage: FoliagePart[];
  sway: SwaySolver;
  species: SpeciesId;
  seed: number;
  budget: EffectBudget;
  leafLength: number;
  green: Rgb;
  map: THREE.Texture;
  view: VelocityUniforms | null;
}

/** Takes leaves off one tree as the year goes by, and puts them back in spring. */
export class LeafYear {
  readonly flight: LeafFlight;
  readonly loose: LooseLeaves;
  time = 0.5;
  /** Leaves that are off the tree. */
  dropped = 0;

  private readonly source: LeafYearSource;
  private readonly rng: Rng;
  private readonly total: number;
  /** Leaves in the order they fall, numbered through all parts, with their time. */
  private readonly order: Uint32Array;
  private readonly due: Float32Array;
  private readonly starts: number[] = [];
  private readonly evergreen: boolean;
  /** Wind takes leaves that are nearly ready ahead of their date. */
  private lead = 0;
  private windfall = 0;
  private from = 0.5;

  constructor(source: LeafYearSource) {
    this.source = source;
    this.evergreen = isEvergreen(source.species);
    this.rng = new Rng(hashSeed(source.seed, 8431));
    const limits = { air: source.budget.airLeaves, ground: source.budget.groundLeaves };
    this.flight = new LeafFlight({ ...limits, seed: source.seed });
    this.loose = new LooseLeaves(this.flight, limits, source.map, source.view);
    let total = 0;
    for (const part of source.foliage) {
      this.starts.push(total);
      total += part.shoots.length * part.template.leaves;
    }
    this.total = total;
    this.order = new Uint32Array(total);
    this.due = new Float32Array(total);
    if (!this.evergreen) this.sort();
  }

  /** Share of the crown's full leaf area that is on the tree. */
  get share(): number {
    if (this.evergreen) return 1;
    return this.time < 0.5 ? foliageShare(this.time) : 1 - this.dropped / this.total;
  }

  /** Neither leaves nor visible buds are left to draw. */
  get bare(): boolean {
    return !this.evergreen && (this.time < LEAF_YEAR.swell || this.dropped >= this.total);
  }

  /** Move to a time of year. The leaves follow on the next step. */
  set(time: number): void {
    this.time = wrapYear(time);
  }

  /**
   * @param falling false while leaves are hidden or the tree is still growing
   */
  step(dt: number, wx: number, wz: number, speed: number, weather: WeatherState | null, falling: boolean): void {
    const { flight, time, from } = this;
    let moved = time - from;
    if (moved < -0.5) moved += 1;
    else if (moved > 0.5) moved -= 1;
    this.from = time;
    const jumped = Math.abs(moved) > JUMP || moved < 0;
    if (!this.evergreen && falling) {
      const ripe = time > LEAF_YEAR.turn;
      if (jumped || !ripe) this.lead = 0;
      else {
        const push = Math.min(10, Math.max(0, speed - 4));
        this.lead = Math.min(MAX_LEAD, Math.max(0, this.lead - Math.max(0, moved)) + dt * (0.00035 + push * push * 0.00006 + (weather?.rain ?? 0) * 0.0008));
      }
      let goal = time < 0.5 ? 0 : this.countDue(time + this.lead);
      if (!jumped) {
        // A gale tears off a few healthy leaves too.
        this.windfall += time < 0.5 || time > LEAF_YEAR.turn ? 0 : dt * Math.max(0, speed - 9) * 0.35;
        const torn = Math.floor(this.windfall);
        this.windfall -= torn;
        if (goal < this.dropped && time >= 0.5) goal = this.dropped;
        goal = Math.min(this.total, goal + torn);
      }
      if (goal > this.dropped) this.detach(goal, jumped ? 0 : dt, wx, wz, speed);
      else if (goal < this.dropped) this.attach(goal);
      this.tidy(jumped ? Infinity : dt, wx, wz, speed);
    }
    const hold = Math.min(1, (weather?.wet ?? 0) * 0.55 + (weather?.snowCover ?? 0) * 2);
    flight.step(dt, wx, wz, speed, hold);
    this.loose.object.visible = falling;
    this.loose.sync(time < 0.5 ? smooth(-0.05, 0.12, time) : smooth(0.88, 1.03, time), weather);
  }

  dispose(): void {
    this.loose.dispose();
  }

  /** Where a leaf is on the calendar. */
  private traits(id: number): { part: FoliagePart; shoot: number; leaf: number; traits: ReturnType<typeof leafTraits> } {
    let p = this.starts.length - 1;
    while (this.starts[p] > id) p--;
    const part = this.source.foliage[p];
    const slot = id - this.starts[p];
    const leaf = slot % part.template.leaves;
    const shoot = Math.floor(slot / part.template.leaves);
    const { iPlace, iRef } = part.mesh.geometry.attributes;
    return { part, shoot, leaf, traits: leafTraits(iRef.getZ(shoot), leaf, iRef.getW(shoot), iPlace.getX(shoot), iPlace.getY(shoot), iPlace.getZ(shoot)) };
  }

  /** Bucket sort by the time each leaf lets go. */
  private sort(): void {
    const { total } = this;
    const bucket = new Uint16Array(total);
    const count = new Uint32Array(BUCKETS + 1);
    const span = BARE_FROM - LEAF_YEAR.turn;
    for (let id = 0; id < total; id++) {
      const at = leafDropTime(this.traits(id).traits);
      bucket[id] = Math.min(BUCKETS - 1, Math.max(0, Math.floor(((at - LEAF_YEAR.turn) / span) * BUCKETS)));
      count[bucket[id] + 1]++;
    }
    for (let b = 0; b < BUCKETS; b++) count[b + 1] += count[b];
    for (let id = 0; id < total; id++) {
      const at = count[bucket[id]]++;
      this.order[at] = id;
      this.due[at] = LEAF_YEAR.turn + ((bucket[id] + 1) / BUCKETS) * span;
    }
  }

  private countDue(time: number): number {
    let lo = 0;
    let hi = this.total;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.due[mid] <= time) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  private detach(goal: number, dt: number, wx: number, wz: number, speed: number): void {
    const { flight, rng } = this;
    const count = goal - this.dropped;
    // The crown has far more leaves than can be shown falling, so a steady sample of them flies.
    const flying = Math.min(count, Math.floor(flight.room * dt * (0.3 + Math.min(1, speed / 12) * 0.5) + rng.next()));
    const every = flying > 0 ? count / flying : Infinity;
    let next = flying > 0 ? this.dropped + rng.next() * every : Infinity;
    const touched = new Set<FoliagePart>();
    for (; this.dropped < goal; this.dropped++) {
      const id = this.order[this.dropped];
      const part = this.setAttached(id, false);
      touched.add(part);
      if (this.dropped < Math.floor(next)) continue;
      next += every;
      const leaf = this.loosen(id);
      flight.release(leaf, wx * speed * 0.12, -0.1, wz * speed * 0.12);
    }
    for (const part of touched) part.life.needsUpdate = true;
  }

  private attach(goal: number): void {
    const touched = new Set<FoliagePart>();
    while (this.dropped > goal) touched.add(this.setAttached(this.order[--this.dropped], true));
    for (const part of touched) part.life.needsUpdate = true;
  }

  private setAttached(id: number, on: boolean): FoliagePart {
    let p = this.starts.length - 1;
    while (this.starts[p] > id) p--;
    const part = this.source.foliage[p];
    const slot = id - this.starts[p];
    const leaf = slot % part.template.leaves;
    (part.life.array as Float32Array)[Math.floor(slot / part.template.leaves) * 4 + 2] += on ? 2 ** leaf : -(2 ** leaf);
    return part;
  }

  /** The leaf as the shader is drawing it right now. */
  private loosen(id: number): LooseLeaf {
    const { source, rng } = this;
    const { part, shoot, leaf, traits } = this.traits(id);
    const [x, y, z] = leafHinge(part, shoot, leaf, source.sway);
    const stage = leafStage(this.time < 0.5 ? 0.95 : this.time, traits);
    const colour = leafColour(stage, traits, source.green, AUTUMN_LEAN[source.species]);
    const size = source.leafLength * part.mesh.geometry.attributes.iPlace.getW(shoot) * (1 - stage.dry * 0.12);
    return { x, y, z, size, curl: Math.min(1, 0.12 + rng.next() * 0.22 + stage.dry * (0.3 + 0.35 * traits.late)), colour };
  }

  /** Keep about as many leaves on the ground as the season calls for. */
  private tidy(dt: number, wx: number, wz: number, speed: number): void {
    const { flight, time, rng, total } = this;
    const full = this.source.budget.groundLeaves * 0.9;
    const goal = Math.round(time < 0.5 ? full * (1 - smooth(0.04, 0.32, time)) : full * Math.sqrt(this.dropped / total));
    const lying = flight.settled + flight.airborne;
    if (lying < goal) {
      const count = Math.min(goal - lying, Math.ceil(full * dt * 0.12));
      for (let n = 0; n < count; n++) {
        const id = this.order[rng.int(time < 0.5 ? total : Math.max(1, this.dropped))];
        const leaf = this.loosen(id);
        const drift = leaf.y * (0.15 + 0.12 * speed * rng.next());
        leaf.x += wx * drift + rng.signed() * leaf.y * 0.22;
        leaf.z += wz * drift + rng.signed() * leaf.y * 0.22;
        flight.lay(leaf);
      }
    } else if (flight.settled > goal && (time < 0.5 || dt === Infinity)) {
      flight.decay(Math.min(flight.settled - goal, Math.ceil(full * dt * 0.12)));
    }
  }
}
