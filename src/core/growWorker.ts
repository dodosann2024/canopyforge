import { growTree } from "./grow";
import type { GrowResult, TreeParams } from "./types";

export interface GrowRequest {
  id: number;
  params: TreeParams;
}

/** One message per simulated year, then the result. */
export interface GrowReply {
  id: number;
  year?: number;
  result?: GrowResult;
}

self.onmessage = (ev: MessageEvent<GrowRequest>) => {
  const { id, params } = ev.data;
  const port = self as unknown as Worker;
  const result = growTree(params, (year) => port.postMessage({ id, year } satisfies GrowReply));
  port.postMessage({ id, result } satisfies GrowReply, buffers(result));
};

/** Every typed array in the result can be handed over without a copy. */
function buffers(result: GrowResult): ArrayBuffer[] {
  return [result, result.skeleton, result.shoots, result.pastShoots]
    .flatMap((part) => Object.values(part) as unknown[])
    .filter((value) => ArrayBuffer.isView(value))
    .map((value) => value.buffer as ArrayBuffer);
}
