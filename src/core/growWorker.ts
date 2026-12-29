import { growTree } from "./grow";
import type { TreeParams } from "./types";

export interface GrowRequest {
  id: number;
  params: TreeParams;
}

self.onmessage = (ev: MessageEvent<GrowRequest>) => {
  const { id, params } = ev.data;
  const result = growTree(params);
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
