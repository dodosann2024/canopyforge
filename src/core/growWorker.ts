import { growTree } from "./grow";
import type { Quality, TreeParams } from "./types";

export interface GrowRequest {
  id: number;
  params: TreeParams;
  quality?: Quality;
}

self.onmessage = (ev: MessageEvent<GrowRequest>) => {
  const { id, params, quality } = ev.data;
  const result = growTree(params, { quality });
  const snapshots = result.snapshots.map((s) => ({
    year: s.year,
    nodeCount: s.nodeCount,
    height: s.height,
    positions: s.positions,
    radii: s.radii,
    parents: s.parents,
    alive: s.alive,
  }));
  (self as unknown as Worker).postMessage(
    {
      id,
      result: {
        ...result,
        snapshots,
      },
    },
    [
      ...snapshots.flatMap((s) => [s.positions.buffer, s.radii.buffer, s.parents.buffer, s.alive.buffer]),
    ],
  );
};
