import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});

try {
  const grow = await server.ssrLoadModule("/src/core/grow.ts");
  const paramsMod = await server.ssrLoadModule("/src/core/params.ts");
  const species = ["sycamore", "oak", "pine", "birch", "willow"];
  for (const id of species) {
    const p = paramsMod.defaultParams(id);
    p.age = id === "sycamore" ? 30 : 24;
    const a = grow.growTree(p);
    const b = grow.growTree(p);
    const same =
      a.nodeCount === b.nodeCount &&
      a.leaves.length === b.leaves.length &&
      Math.abs(a.height - b.height) < 1e-6;
    console.log(
      `${id}: nodes=${a.nodeCount} live=${a.unitCount} leaves=${a.leaves.length} height=${a.height.toFixed(2)}m time=${a.growMs.toFixed(1)}ms deterministic=${same}`,
    );
    if (!same) throw new Error(`${id} is not deterministic`);
    if (a.height < 3) throw new Error(`${id} too short`);
    if (a.leaves.length < 200) throw new Error(`${id} too few leaves`);
  }

  const narrow = paramsMod.defaultParams("sycamore");
  narrow.addAngle = 38.5;
  const wide = grow.growTree(paramsMod.defaultParams("sycamore"));
  const slim = grow.growTree(narrow);
  const span = (r) => {
    let m = 0;
    for (const n of r.nodes) {
      if (!n.alive) continue;
      m = Math.max(m, Math.hypot(n.x, n.z));
    }
    return m;
  };
  console.log(`sycamore span wide=${span(wide).toFixed(2)} slim=${span(slim).toFixed(2)} height wide=${wide.height.toFixed(2)} slim=${slim.height.toFixed(2)}`);
  if (span(slim) >= span(wide) * 0.96) {
    throw new Error("lower addAngle did not narrow the crown");
  }
} finally {
  await server.close();
}
