# 画质与性能

`quality` 只改变绘制的细节量，不会改变树的形状。

| 画质 | 三角形 | 叶子 | 适用于 |
| --- | --- | --- | --- |
| `mobile` | 76 万 | 25.9 万 | 手机 |
| `low` | 150 万 | 43.2 万 | 平板和较弱的 GPU |
| `medium` | 280 万 | 77.8 万 | 桌面端（默认） |
| `high` | 850 万 | 156 万 | 静态图、特写和高性能 GPU |

以上数字对应一棵 40 年树龄的悬铃木，更年轻的树和大多数其他树种需要更少。超过两三棵树时，请使用 [`createForest`](./forests)，它对整个场景有统一的上限。

| 画质 | 森林的三角形上限 | 清晰阴影的范围 |
| --- | --- | --- |
| `mobile` | 17 万 | 26 米 |
| `low` | 42 万 | 36 米 |
| `medium` | 120 万 | 48 米 |
| `high` | 300 万 | 64 米 |

所有上限见 `QUALITY_BUDGET`、`EFFECT_BUDGET` 和 `FOREST_BUDGET`。

## 在 Worker 中生成 {#grow-in-a-worker}

生成一棵大树可能会短暂阻塞页面。`canopyforge/core` 不依赖 Three.js，可以在 Worker 中运行：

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

## 节省内存

- `tree.releasePlayback()` 释放只有播放生长过程才需要的数据。
- 多棵树可以共用一个结果：`Tree.fromResult(result)` 不会重新生成树。
- 对移除的树、森林和天气调用 `dispose()`。

## 在手机上

- 使用 `quality: "mobile"`，并限制像素比，例如 1.5。
- 每隔几帧才绘制一次阴影贴图：设置 `renderer.shadowMap.autoUpdate = false`，需要更新时再设置 `needsUpdate = true`。
