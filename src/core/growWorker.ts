import { growTree } from "./grow";
import type { GrowResult, TreeParams } from "./types";

export interface GrowRequest {
  id: number;
  params: TreeParams;
}

self.onmessage = (ev: MessageEvent<GrowRequest>) => {
  const { id, params } = ev.data;
  const result = growTree(params);
  (self as unknown as Worker).postMessage({ id, result }, buffers(result));
};

/** Every typed array in the result can be handed over without a copy. */
function buffers(result: GrowResult): ArrayBuffer[] {
  return [result, result.skeleton, result.shoots, result.pastShoots]
    .flatMap((part) => Object.values(part) as unknown[])
    .filter((value) => ArrayBuffer.isView(value))
    .map((value) => value.buffer as ArrayBuffer);
}
