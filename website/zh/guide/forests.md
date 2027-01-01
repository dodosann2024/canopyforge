# 森林

![500 棵树的森林](../../../docs/preview/forest.jpg)

`createForest` 先生成几棵不同的树，再把每棵重复绘制多次，每一份都有自己的大小、朝向、色调和摆动。

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // 正方形边长（米）；也可以是 [宽, 深] 或 { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);

// 在动画循环中，移动相机之后：
forest.aimShadow(sun, camera); // 可选：相机附近的清晰阴影
forest.update(dt, camera);
```

[在 StackBlitz 中打开森林示例](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js)

`aimShadow` 会让光源及其目标跟随相机移动，因此请把 `sun.target` 也加入场景。

## 树的位置

```js
const forest = createForest({
  count: 300,
  area: [200, 120],
  height: (x, z) => terrain.heightAt(x, z), // 起伏的地面
  keep: (x, z) => Math.abs(z) > 4, // 沿 x 轴的一条路
  clearings: [{ x: 20, z: 30, radius: 12 }],
});

forest.scatter({ count: 600 }); // 很快：不会重新生成树
```

如需精确位置而不是随机分布，请使用 `placements`。

## 生成时不阻塞页面

在主线程上生成这些树需要几秒钟。`forestTrees` 会列出需要生成的树，可以交给 [Worker](./performance#grow-in-a-worker)：

```js
import { createForest, forestTrees } from "canopyforge";

const plan = { count: 500, species: ["oak", "birch"] };
const results = await Promise.all(forestTrees(plan, "medium").map(({ params }) => growInWorker(params)));
const forest = createForest({ ...plan, quality: "medium", results });
```

结果必须保持相同的顺序。

## 为什么能保持流畅

- 近处的树是带三个细节层级的网格，远处的树是从相应方向拍摄的平面图片。
- 三角形数量接近画质等级的上限时，所有树的细节会一起降低，因此绘制 1,000 棵树的开销与 200 棵相近。
- 图片在开始时每帧拍摄一张。可以在显示加载画面时调用 `forest.prepare(renderer)`，一次拍完。
- `forest.getStats()` 返回上一帧绘制的内容。
