# Quality and performance

`quality` changes how much is drawn, never the shape of the tree.

| Quality | Triangles | Leaves | Meant for |
| --- | --- | --- | --- |
| `mobile` | 0.76 M | 259 k | Phones |
| `low` | 1.5 M | 432 k | Tablets and weaker GPUs |
| `medium` | 2.8 M | 778 k | Desktop (default) |
| `high` | 8.5 M | 1.56 M | Stills, close-ups, strong GPUs |

The numbers are for one 40-year-old sycamore. Younger trees and most other species need less. For more than two or three trees, use [`createForest`](./forests): it keeps to a budget for the whole scene.

| Quality | Triangles of a forest, at most | Range of sharp shadows |
| --- | --- | --- |
| `mobile` | 170 k | 26 m |
| `low` | 420 k | 36 m |
| `medium` | 1.2 M | 48 m |
| `high` | 3 M | 64 m |

All limits are in `QUALITY_BUDGET`, `EFFECT_BUDGET` and `FOREST_BUDGET`.

## Grow in a worker {#grow-in-a-worker}

Growing a large tree can block the page for a moment. `canopyforge/core` does not need Three.js and runs in a worker:

```js
// grow.worker.js
import { growTree } from "canopyforge/core";

onmessage = ({ data }) => postMessage(growTree(data));
```

```js
// main.js
import { defaultParams, Tree } from "canopyforge";

function growInWorker(params) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./grow.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      resolve(data);
      worker.terminate();
    };
    worker.onerror = reject;
    worker.postMessage(params);
  });
}

const result = await growInWorker({ ...defaultParams("oak"), age: 50 });
const tree = Tree.fromResult(result, { quality: "medium" });
scene.add(tree.object);
```

## Save memory

- `tree.releasePlayback()` frees what only growth playback needs.
- Reuse one result for several trees: `Tree.fromResult(result)` does not grow anything.
- Call `dispose()` on trees, forests and weather that you remove.

## On phones

- Use `quality: "mobile"` and limit the pixel ratio, for example to 1.5.
- Draw the shadow map only every few frames: set `renderer.shadowMap.autoUpdate = false` and `needsUpdate = true` when you want a new one.
