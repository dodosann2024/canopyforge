import { createServer } from "vite";

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
try {
  const core = await server.ssrLoadModule("/src/core/index.ts");
  const species = ["sycamore", "oak", "pine", "birch", "willow"];
  for (const id of species) {
    const params = core.defaultParams(id);
    params.age = id === "sycamore" ? 30 : 22;
    const a = core.growTree(params, { quality: "low" });
    const b = core.growTree(params, { quality: "low" });
    assert(a.nodeCount === b.nodeCount && a.leaves.length === b.leaves.length, `${id} not deterministic`);
    assert(Math.abs(a.height - b.height) < 1e-6, `${id} height drifted`);
    assert(a.height > 3, `${id} too short`);
    assert(a.leaves.length > 400, `${id} too few leaves`);
    assert(a.nodes[0].radius > 0.04, `${id} trunk radius too small`);
    console.log(
      `${id}: nodes=${a.nodeCount} leaves=${a.leaves.length} height=${a.height.toFixed(2)} rootR=${a.nodes[0].radius.toFixed(3)} ${a.growMs.toFixed(0)}ms`,
    );
  }

  const wide = core.growTree(core.defaultParams("sycamore"), { quality: "low" });
  const narrowParams = core.defaultParams("sycamore");
  narrowParams.addAngle = 38.5;
  const slim = core.growTree(narrowParams, { quality: "low" });
  const span = (result) => {
    let m = 0;
    for (const n of result.nodes) if (n.alive) m = Math.max(m, Math.hypot(n.x, n.z));
    return m;
  };
  assert(span(slim) < span(wide) * 0.96, "lower addAngle did not narrow the crown");

  const mid = core.sampleGrowth(wide, 12.4);
  assert(mid.count > 10 && mid.height > 1, "growth sample failed");

  const clip = core.defaultWindClip();
  assert(core.windSpeedAt(clip, 4.5) > core.windSpeedAt(clip, 0.2), "gust peak missing");

  assert(core.foliageRetention(0) === 1, "summer should keep foliage");
  assert(core.foliageRetention(1) === 0, "late autumn should be bare");
  const fall = core.createLeafFall({ seed: 4, maxAirborne: 8 });
  const chance = core.detachChance
    ? 0
    : 0;
  void chance;
  const { detachChance } = await server.ssrLoadModule("/src/core/leaffall.ts");
  assert(detachChance(fall.options, 28, 0.2, 0.5) > detachChance(fall.options, 3, 0.2, 0.5), "stronger wind should strip more leaves");
  core.spawnFallingLeaf?.(fall, 0, 4, 0, 0.2, 1, 0, 12, 0.6);
  const leafApi = await server.ssrLoadModule("/src/core/leaffall.ts");
  leafApi.spawnFallingLeaf(fall, 0, 4, 0, 0.2, 1, 0, 12, 0.6);
  for (let i = 0; i < 240; i++) core.stepLeafFall(fall, 1 / 30, 1, 0, 12, i / 30);
  assert(fall.leaves[0].y <= 0.03, "fallen leaf did not reach the ground");
  assert(fall.leaves[0].x > 0.2, "fallen leaf did not drift with the wind");
  console.log("growth, wind, and leaf-fall tests passed");
} finally {
  await server.close();
}
