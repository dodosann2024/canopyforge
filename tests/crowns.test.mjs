import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";
import { crownMetrics, foliageRadius } from "./crown-metrics.mjs";

/** A young, a middle-aged and a mature tree of each species. */
const AGES = {
  sycamore: [12, 25, 40],
  oak: [12, 25, 40],
  pine: [12, 25, 40],
  birch: [12, 25, 40],
  willow: [12, 25, 40],
  spruce: [10, 20, 35],
  maple: [10, 20, 35],
  cherry: [8, 15, 24],
  silverBirch: [8, 16, 30],
  weepingWillow: [10, 20, 30],
  palm: [8, 16, 30],
  shrub: [3, 5, 8],
  boxwood: [4, 8, 12],
  grandSakura: [15, 30, 60],
  ancientSakura: [15, 30, 60],
  worldTree: [20, 45, 80],
};
const SEEDS = [1, 2, 3, 4, 5, 6];

const MOST = { hole: 0.16, lean: 0.18, shift: 0.14, seam: 0.62, spike: 1.6 };
const LEAST = { bald: 0.35, sector: 0.45, around: 0.35 };
/** A young tree has a handful of limbs, so one of them weighs more. */
const MOST_YOUNG = { ...MOST, lean: 0.28, shift: 0.22, spike: 2 };
/** The sycamore keeps the shapes of the first release, and a few of its seeds lean more. */
const MOST_SYCAMORE = { ...MOST, lean: 0.27, shift: 0.28, spike: 1.7 };
/** The trunk of a palm leans, so its fronds reach farther from the foot on one side. */
const MOST_PALM = { ...MOST, spike: 1.8 };
const LEAST_SYCAMORE = { bald: 0.35, sector: 0.33, around: 0.27 };

let server;
let core;
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
});
after(() => server.close());

test("the audit covers every species", () => assert.deepEqual(Object.keys(AGES).sort(), [...core.SPECIES_IDS].sort()));

for (const [species, ages] of Object.entries(AGES)) {
  test(`${species}: no seed has a hole in its crown or a missing side`, () => {
    const radius = foliageRadius(core.SPECIES[species].look);
    for (const age of ages) {
      const most = species === "sycamore" ? MOST_SYCAMORE : species === "palm" ? MOST_PALM : age === ages[0] ? MOST_YOUNG : MOST;
      const least = species === "sycamore" ? LEAST_SYCAMORE : LEAST;
      for (const seed of SEEDS) {
        const found = crownMetrics(core.growTree({ ...core.defaultParams(species), age, seed }), radius);
        for (const [name, limit] of Object.entries(most)) assert.ok(found[name] <= limit, `${age} years, seed ${seed}: ${name} is ${found[name].toFixed(3)}, at most ${limit}`);
        for (const [name, limit] of Object.entries(least)) assert.ok(found[name] >= limit, `${age} years, seed ${seed}: ${name} is ${found[name].toFixed(3)}, at least ${limit}`);
      }
    }
  });
}
