# Getting started

## Install

```bash
npm install canopyforge three
```

`three` has to be 0.160 or newer. The package is ESM only and brings its own TypeScript declarations.

::: tip Version 0.2.0
This documentation describes version 0.2.0. If [npm](https://www.npmjs.com/package/canopyforge) still shows an older version, install from GitHub. This builds the library during installation:

```bash
npm install github:dodosann2024/canopyforge three
```

The [changelog](https://github.com/dodosann2024/canopyforge/blob/main/CHANGELOG.md) lists what each version added.
:::

| Import | Contents | Needs |
| --- | --- | --- |
| `canopyforge` | Trees, forests and weather for Three.js | `three` |
| `canopyforge/core` | Growth, wind and seasons as plain data, for workers and Node.js | nothing |
| `canopyforge/glb` | [Animated GLB files](./export) for Unity, Godot and Blender | `three` |
| `canopyforge/r3f` | [React components and hooks](./react) | `three`, `react`, `@react-three/fiber` |

## Your first tree

```js
import * as THREE from "three";
import { createTree } from "canopyforge";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4cc);
scene.add(new THREE.HemisphereLight(0xcfe0f5, 0x6b5d48, 1.5));
const sun = new THREE.DirectionalLight(0xfff2dd, 3);
sun.position.set(15, 30, 20);
scene.add(sun);

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 300);
camera.position.set(0, 7, 42);
camera.lookAt(0, 9.5, 0);

const tree = createTree({ species: "sycamore", quality: "medium" });
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  tree.update((ms - last) / 1000); // seconds since the last frame
  last = ms;
  renderer.render(scene, camera);
});
```

[Open this example on StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js)

Three things to know:

- `tree.object` is a `THREE.Group`. Move, turn or scale it like any other object. Units are metres.
- `tree.update(dt)` moves everything. Call it once per frame.
- `tree.dispose()` frees the memory on the graphics card when you no longer need the tree.

## Wind and growth

```js
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // m/s
tree.playGrowth(8); // years per second
tree.setGrowthTime(12.5); // or show one moment
```

For gusts, pass a curve. `defaultWindClip()` returns one to start from:

```js
import { defaultWindClip } from "canopyforge";

tree.setWind({ curve: defaultWindClip() });
```

## Lights and shadows

The library does not add lights. Trees cast and receive shadows once your renderer and light have them enabled. `QUALITY_BUDGET[quality].shadowMap` suggests a size for the shadow map.

## Next

- [Other species, and how to shape a tree](./species)
- [A whole forest](./forests)
- [Seasons, rain and snow](./seasons-weather)
