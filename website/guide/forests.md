# Forests

![A forest of 500 trees](../../docs/preview/forest.jpg)

`createForest` grows a few different trees and draws each of them many times, with its own size, heading, tint and sway.

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // side of a square in metres; also [width, depth] or { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);

// In the animation loop, after moving the camera:
forest.aimShadow(sun, camera); // optional: sharp shadows near the camera
forest.update(dt, camera);
```

[Open the forest example on StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js)

`aimShadow` moves the light and its target along with the camera. Add `sun.target` to the scene too.

## Where trees stand

```js
const forest = createForest({
  count: 300,
  area: [200, 120],
  height: (x, z) => terrain.heightAt(x, z), // uneven ground
  keep: (x, z) => Math.abs(z) > 4, // a road along the x axis
  clearings: [{ x: 20, z: 30, radius: 12 }],
});

forest.scatter({ count: 600 }); // quick: nothing is grown again
```

Use `placements` for exact positions instead of a random scatter.

## Grow without blocking the page

Growing the trees takes a few seconds on the main thread. `forestTrees` lists what has to be grown, so that [workers](./performance#grow-in-a-worker) can do it:

```js
import { createForest, forestTrees } from "canopyforge";

const plan = { count: 500, species: ["oak", "birch"] };
const results = await Promise.all(forestTrees(plan, "medium").map(({ params }) => growInWorker(params)));
const forest = createForest({ ...plan, quality: "medium", results });
```

The results have to stay in the same order.

## How it stays fast

- Near trees are meshes with three levels of detail. Far ones are flat pictures taken from the matching direction.
- Detail drops everywhere before the triangle budget of the quality level is exceeded, so 1,000 trees cost about as much to draw as 200.
- The pictures are taken one per frame at the start. Call `forest.prepare(renderer)` behind a loading screen to take them all at once.
- `forest.getStats()` tells what the last frame drew.
