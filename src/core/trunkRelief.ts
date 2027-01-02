import { Rng, hashSeed } from "./rng";

/** Shape of a huge old trunk. Heights in metres on a tree of the usual size. */
export interface ReliefSpec {
  /** Large roots that run into the trunk, and how far the foot spreads relative to the trunk. */
  buttresses: number;
  spread: number;
  /** How much of that is in the roots, 0 for an even cone to 1. */
  cut: number;
  /** Height at which most of the foot has run out. */
  rise: number;
  /** Strands that the trunk seems to be made of, and how deep the grooves between them are. */
  strands: number;
  groove: number;
  /** Strands wind round the trunk by this many radians per metre. */
  twist: number;
  /** Length of the roots on the ground, and how many there are at each buttress. */
  roots: [number, number];
  /** Metres covered by one repeat of the bark texture. */
  bark: number;
}

const TAU = Math.PI * 2;

/** Buttresses and grooves of a monumental trunk, as a multiplier on its radius. */
export class TrunkRelief {
  /** Same meaning as in the root flare of common trees. */
  readonly roots: { angle: number; strength: number }[] = [];
  private readonly strands: { at: number; width: number; depth: number; wave: number }[] = [];

  constructor(readonly spec: ReliefSpec, seed: number) {
    const rng = new Rng(hashSeed(seed, 6053));
    const start = rng.range(0, TAU);
    for (let i = 0; i < spec.buttresses; i++) this.roots.push({ angle: start + ((i + rng.signed() * 0.3) / spec.buttresses) * TAU, strength: rng.range(0.6, 1.2) });
    for (let i = 0; i < spec.strands; i++) {
      this.strands.push({ at: start + ((i + rng.signed() * 0.34) / spec.strands) * TAU, width: rng.range(0.75, 1.3), depth: rng.range(0.6, 1.25), wave: rng.range(0, TAU) });
    }
  }

  /** Radius multiplier at an angle and a height in metres on a tree of the usual size. */
  scale(angle: number, height: number): number {
    const { spec } = this;
    const h = Math.max(0, height);
    const turn = (from: number): number => Math.atan2(Math.sin(angle - from), Math.cos(angle - from));
    let lobe = 0;
    // Roots are broad where they leave the trunk and narrow at the ground.
    const narrow = (1.5 / spec.buttresses) * (1 + 0.5 * Math.min(1, h / spec.rise));
    for (const root of this.roots) lobe = Math.max(lobe, root.strength * Math.exp(-((turn(root.angle) / narrow) ** 2)));
    const foot = 0.75 * Math.exp(-h / spec.rise) + 0.25 * Math.exp((-h / spec.rise) * 3.4);
    return 1 + foot * spec.spread * (1 - spec.cut + spec.cut * lobe) + spec.groove * (this.ridge(angle, h) - 0.75) * (1 + foot * spec.spread * 0.6);
  }

  /** Place between the bottom of a groove, 0, and the back of a strand, about 1. */
  ridge(angle: number, height: number): number {
    const { strands, twist } = this.spec;
    let out = 0;
    for (const s of this.strands) {
      const from = angle - (s.at + height * twist + 0.05 * Math.sin(height * 0.7 + s.wave));
      const d = Math.atan2(Math.sin(from), Math.cos(from)) / ((Math.PI / strands) * s.width);
      if (Math.abs(d) < 1) out = Math.max(out, s.depth * Math.sqrt(1 - d * d));
    }
    return out;
  }
}
