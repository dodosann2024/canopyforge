[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

Procedural trees for Three.js that grow year by year, bend in the wind, and live through the seasons, snow, and rain.

![One tree in spring, summer, autumn, and winter](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[Open the live demo](https://dodosann2024.github.io/canopyforge/)** · **[Documentation](https://dodosann2024.github.io/canopyforge/docs/)**

CanopyForge is an MIT-licensed JavaScript library. It simulates how a tree grows, then draws the result as a regular Three.js object that you add to your own scene. The growth simulation also runs without a renderer, for example in a worker or in Node.js. The editor in this repository is a demo built on top of the library.

## Features

- **Growth.** Buds compete for light, shaded limbs die off, and the wood thickens every year. The same seed and parameters always give the same tree. Presets are included for 16 species, from oak and maple to cherry, palm, spruce, and shrubs.
- **Wind.** The trunk, limbs, and branches sway on springs, twigs bend along arcs, and every leaf flutters around its own stalk. Set a steady wind, or play a timeline of gusts.
- **Seasons and leaf life cycle.** Each leaf has its own dates: it buds, unfolds, grows, turns yellow, orange, or red, dries, and drops. Hold any moment of the year or let the year play. Evergreens stay green.
- **Falling leaves.** Leaves drop from where they hang, flutter and drift with the wind, and settle on the ground. Strong gusts bring them down early.
- **Snow.** Flakes drift in the wind. Snow gathers on branches and weighs them down until gusts shake it loose. On the ground it builds up real depth and slowly melts away.
- **Rain and puddles.** Rain ranges from drizzle to downpour. It darkens bark, leaves, and soil. Puddles collect in hollows, reflect the tree and the sky, ripple, and dry up again.
- **Forests.** Hundreds of trees in one scene, drawn from a few grown ones. Near trees are meshes with several levels of detail, far ones are flat pictures, and wind, seasons, and weather reach all of them.
- **Game interaction.** Characters, balls, or any moving spheres and capsules push branches and leaves aside, and the tree swings back. One wind can drive trees, grass, particles, and physics alike.
- **Animated GLB export.** Save a tree for Unity, Godot, or Blender with bones, a wind loop, growth, and the four seasons.
- **Quality levels.** `mobile`, `low`, `medium`, and `high` change how much detail is drawn, never the shape of the tree.
- **Mobile.** The `mobile` level is meant for phones, and the demo has its own touch layout for phones and tablets.
- **TypeScript and React.** Every type and option is declared and documented. React Three Fiber components are an optional extra import.

## Gallery

Everything here is drawn by the library and the demo in this repository. The animations are sped up or shortened.

| Growth | Wind |
| --- | --- |
| ![Growth](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![Wind](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **A year of leaves** | **Falling autumn leaves** |
| ![A year of leaves](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![Falling autumn leaves](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **Snow building up, then shaken off by a gust** | **Rain, puddles, and drying** |
| ![Snow building up, then shaken off by a gust](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![Rain, puddles, and drying](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| 40-year-old sycamore | Skeleton view | Storm at 30 m/s |
| --- | --- | --- |
| ![40-year-old sycamore](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![Skeleton view](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![Storm at 30 m/s](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **Buds opening** | **October** | **Snow on branches and ground** |
| ![Buds opening](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![October](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![Snow on branches and ground](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **Downpour** | **Puddles reflecting the tree** | **The demo on a desktop** |
| ![Downpour](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![Puddles reflecting the tree](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![The demo on a desktop](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

The demo on a phone-sized screen:

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="The demo on a phone">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="The weather panel on a phone">
</p>

## Installation

```bash
npm install canopyforge three
```

Or install the latest `main` from GitHub, which builds the library during installation:

```bash
npm install github:dodosann2024/canopyforge three
```

`three` is a peer dependency (0.160 or newer; development uses 0.188). The package is ESM only and includes TypeScript declarations.

This page describes version 0.2.0. If the badge at the top still shows an older version, install from GitHub. The [changelog](CHANGELOG.md) lists what each version added.

## Quick start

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
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // wind speed in m/s
tree.playGrowth(8); // years per second
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object` is a `THREE.Group`, so you can move, rotate, or scale it. One scene can hold several trees, each with its own wind and leaves. Call `tree.dispose()` when you no longer need one.

### Seasons and weather

Both are off until you use them. This continues the example above:

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // one year per minute
tree.setYear(0.82); // or hold a moment: 0 is 1 January, 0.82 is late October

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // optional: puddles and snow on the ground
weather.set({ rain: 0.8 }); // or { snow: 0.8, temperature: -3 }

// In the animation loop:
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // optional: puddles mirror the scene
renderer.render(scene, camera);
```

### Species

![The species presets](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

Sixteen presets work in `createTree` and `createForest` alike, with wind, seasons, snow, and every level of detail:

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // in full bloom, about 13 April
```

| `species` | Tree | What to expect |
| --- | --- | --- |
| `"cherry"` | Cherry | Pink blossom in April before the leaves come, then falling petals. Orange in autumn. |
| `"maple"` | Maple | Dense, broad crown. Strong orange and red in October, at `setYear(0.79)`. |
| `"silverBirch"` | Silver birch | Slender, with white bark and fine twigs. Yellow in autumn. |
| `"weepingWillow"` | Weeping willow | Long shoots that hang almost to the ground and swing in the wind. |
| `"spruce"` | Spruce | Conifer with a conical crown down to the ground. Evergreen. |
| `"palm"` | Palm | One bare trunk with a crown of fronds. Evergreen. |
| `"shrub"` | Shrub | Loose bush, about 2 m tall. Loses its leaves in winter. |
| `"boxwood"` | Boxwood | Low, dense bush, about 1 m tall. Evergreen. |
| `"grandSakura"` | Grand sakura | A monumental old cherry, 18 m tall and 37 m wide. Long dark boughs sweep low over the ground below an even dome of blossom. |
| `"ancientSakura"` | Ancient sakura | A lopsided old cherry on purpose: a high, round dome on one side and a long, low wing of blossom on the other. |
| `"worldTree"` | World tree | A giant, 44 m tall and 90 m wide, with a fluted trunk, buttress roots, and vines that swing in the wind. Evergreen. |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | Sycamore, oak, pine, birch, willow | The first five presets. This birch and willow have broad crowns, so for the classic slender and weeping shapes use `silverBirch` and `weepingWillow`. |

Some presets, such as spruce and palm, follow growth rules of their own and ignore some parameters. `paramApplies(species, key)` tells which ones have an effect.

The three giants need room: place the camera far enough away, and set `camera.far` to several hundred metres for the world tree. They have fewer triangles than a sycamore of the same quality.

### Forests

![A forest of 500 trees](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest` grows a few different trees and draws each of them many times, with its own size, heading, tint, and sway. This continues the examples above:

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // side of a square in metres; also [width, depth] or { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // optional
weather.add(forest); // optional

// In the animation loop, after moving the camera:
forest.aimShadow(sun, camera); // optional: sharp shadows near the camera
forest.update(dt, camera, time);
```

Detail falls with distance and keeps to a triangle budget, so 1,000 trees cost about as much to draw as 200. Growing the trees takes a few seconds. To keep the page responsive, grow the list from `forestTrees(options, quality)` in workers and pass the results to `createForest` as `results`, in the same order.

### Characters and game wind

![A ball rolls through a bush, which closes behind it](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

Give a tree or a forest the bodies that should touch it, and let everything in the scene share one wind:

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // moved by your game
const ball = { center: mesh.position, radius: 0.4 }; // follows the mesh
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // a hit: place and impulse in N·s

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // at any time

// In the animation loop:
wind.update(dt); // before the trees
const { x, z } = wind.sample(mesh.position); // the wind right there, in m/s
```

Bushes and twigs yield at once, thick limbs hold. `wind.sample` returns the same gusts and eddies that bend the trees at that place, now or a few seconds ahead. `windShader(wind)` does the same in a shader, for grass and flags. In a forest, only trees near enough to be drawn as meshes react. Nothing stops your character, so leave that to your physics engine. In React, use `<Collider>` and `useWind`. The [interaction guide](https://dodosann2024.github.io/canopyforge/docs/guide/interaction) has the details.

### Unity, Godot, and Blender

![One maple exported once per season, in Godot](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb` writes a tree with a skeleton and animation clips to one file:

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway, Grow, and four seasons
```

The wind clip `Sway` loops without a seam, and `Grow` runs from seedling to full size. Seasons are material variants, which Godot does not read, so export one file per season for it with `year: SEASONS.autumn`. The files pass the Khronos glTF validator and were tried in Three.js, Godot 4.8, and Blender 5.2, but not in Unity itself. The [export guide](https://dodosann2024.github.io/canopyforge/docs/guide/export) explains the import into each program.

### React Three Fiber

`canopyforge/r3f` has components for React Three Fiber 8 and 9. They update and clean up by themselves:

```jsx
import { Canvas } from "@react-three/fiber";
import { Forest, Tree, Weather } from "canopyforge/r3f";

<Canvas shadows camera={{ position: [0, 4, 25] }}>
  <hemisphereLight intensity={2} />
  <directionalLight position={[15, 30, 20]} intensity={3} castShadow />
  <Weather snow={0.6} temperature={-3}>
    <Tree species="maple" wind={6} />
    <Forest species={["spruce", "silverBirch"]} count={200} clearings={[{ x: 0, z: 0, radius: 15 }]} />
  </Weather>
</Canvas>
```

React and Fiber are optional peer dependencies, and the core library does not use them. There are also the hooks `useTree`, `useForest`, and `useWeather`. The [React guide](https://dodosann2024.github.io/canopyforge/docs/guide/react) has the details.

### Examples

Small projects that run in the browser. Change the code and see the result:

| Example | Shows | Open |
| --- | --- | --- |
| One tree | Species, wind, growth playback | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [Source](examples/basic-tree) |
| Forest | Mixed species, time of year, shadows | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [Source](examples/forest) |
| Seasons and weather | A playing year, rain, puddles, snow | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [Source](examples/weather-seasons) |
| Characters and wind | A character in the bushes, grass and seeds in the same wind, gusts | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [Source](examples/interaction) |
| Animated GLB | Export, seasons, growth, download | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [Source](examples/animated-glb) |
| React Three Fiber | Tree, forest, and weather as components | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [Source](examples/react-three-fiber) |

If StackBlitz stays at "Cloning repo from GitHub", reload the page.

### Simulation only

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core` does not import Three.js.

## API

The [API reference](https://dodosann2024.github.io/canopyforge/docs/api/tree) lists every type, option, and method. These are the calls you need most.

### Growth

| Call | What it does |
| --- | --- |
| `growTree(params)` | Grows a tree. Returns the branch skeleton, the leafy shoots, yearly heights, and bounds in flat typed arrays. |
| `sampleGrowth(result, year)` | Node positions, radii, and height at any point during growth. `year` can be a fraction. |
| `defaultParams(species)` | Preset for a species. `SPECIES_IDS` lists all of them. |
| `paramApplies(species, key)` | Whether a growth parameter has an effect on a species. |

The growth model is an extended Borchert-Honda model based on Palubicki et al. (2009). Crown shape, clumps of foliage, and bare inner limbs come from the competition for light, not from a fitted outline.

### Tree

| Call | What it does |
| --- | --- |
| `createTree(options)` | Grows a tree and returns a `Tree`. Accepts `species`, `quality`, `bark`, and any growth parameter, such as `age` or `seed`. |
| `Tree.fromResult(result, options)` | Builds a `Tree` from a result grown elsewhere, for example in a worker. |
| `tree.object` | The `THREE.Group` to add to your scene. |
| `tree.update(dt, time)` | Advances growth, wind, and leaves. Call it once per frame, in seconds. |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | Plays growth from the start, or shows the tree at a given age. |
| `tree.setWind({ direction, strength, curve, time, enabled })` | Sets the wind direction and a steady speed in m/s, or plays a gust curve. `defaultWindClip()` returns an example curve. |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | Simple autumn without a calendar: tints the leaves and controls how they fall. `mode` is `"occasional"` or `"autumn"`. |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | Puts all leaves back, or drops leaves at once to match the current season. |
| `tree.setDisplay("leafy" \| "skeleton")` | Shows the tree with leaves or as a bare skeleton. |
| `tree.nodePositions()`<br>`tree.getStats()` | Branch positions as the wind currently bends them; age, height, and triangle and leaf counts. |
| `tree.ready` | Promise that resolves once the bark images are loaded. The tree can be drawn before that. |
| `tree.releasePlayback()` | Frees the memory that only growth playback needs. Earlier ages can no longer be shown. |
| `tree.dispose()` | Frees geometry, materials, and textures. |

### Seasons

| Call | What it does |
| --- | --- |
| `tree.setYear(0..1)` | Shows the tree at a time of year. `null` turns the mode off and restores the summer leaves. |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | Lets the year run, or holds it. `seconds` is the length of one year. |
| `tree.getYear()`<br>`tree.isYearPlaying` | Current time of year, and whether it is running. |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | Typical rain, snow, and wind, and the temperature in °C, for a time of year. |

While a time of year is set, `setSeason` and `setLeafFall` have no effect.

### Weather

| Call | What it does |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | Returns a `Weather`. Add `weather.object` to the scene. |
| `weather.add(tree)`<br>`weather.remove(tree)` | Lets the weather act on a tree, or stops it. |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | Lets a standard Three.js material get wet, hold puddles, and gather snow. The ground should be level and at height 0. `weather.removeGround(material)` gives it its dry look back. |
| `weather.set({ rain, snow, temperature, pace })` | Rain and snow from 0 to 1. `temperature` in °C controls melting; `pace` speeds everything up. |
| `weather.update(dt, camera)` | Advances the weather. Call it before `tree.update`. |
| `weather.renderReflections(renderer, scene, camera)` | Draws the reflections in the puddles. Call it just before you draw the scene. Without it, puddles show the sky and a rough outline of the trees. |
| `weather.state`<br>`weather.light` | Current rain, snow, wetness, puddles, and snow cover; the sky colours used for reflections and flakes. |
| `weather.reset(state)` | Jumps to a state, for example `{ snowCover: 0.8 }`. |
| `weather.setQuality(quality)`<br>`weather.dispose()` | Changes how many flakes and drops are drawn; frees everything. |

The weather changes gradually and switches itself off once everything is dry and clear. It does not change your lights or background; use `weather.state` to dim them.

### Forest

| Call | What it does |
| --- | --- |
| `createForest(options)` | Returns a `Forest`. Accepts `count`, `area`, `spacing`, `species`, `variants`, `scale`, `seed`, `quality`, `height(x, z)` for uneven ground, `keep(x, z)` and `clearings` for paths and gaps, `placements` for exact positions, and `results`. An entry of `species` can also set `age`, `variants`, `scale`, and `params`. |
| `forest.object`<br>`forest.update(dt, camera, time)` | The `THREE.Group` to add to your scene. `update` culls, picks the detail, and advances wind and seasons. Call it once per frame. |
| `forest.scatter(options)` | Places the trees again, with another count or area for example. Nothing is grown, so it is quick. |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | Work as on a `Tree`. Gusts travel through the forest, and each tree is a few days early or late. Leaves fall only while a time of year is set. |
| `forest.aimShadow(light, camera)` | Moves the shadow of a directional light along with the camera. Trees farther away keep a soft shadow on the ground. Call it before `update`. |
| `forest.prepare(renderer)` | Draws the pictures for far trees right away instead of one per frame at the start. |
| `forestTrees(options, quality)` | The trees to grow for these options, as `{ params }`. Also in `canopyforge/core`. |
| `forest.getStats()`<br>`forest.dispose()` | Trees in view, meshes, pictures, triangles, and draw calls; frees everything. |

`weather.add(forest)` works as for a tree and needs level ground at height 0.

### Interaction and export

| Call | What it does |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | Spheres `{ center, radius }` and capsules `{ start, end, radius }` that push branches and leaves aside. They are read on every `update`. Also on a `Forest`. |
| `tree.push(point, impulse, radius)` | Knocks everything near a place aside. `impulse` is in newton seconds. Also on a `Forest`. |
| `createWind({ direction, strength, gustiness, curve })` | One wind for a whole scene. Pass it to `setWind`, and call `wind.update(dt)` before the trees. |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | Changes direction, strength, and gustiness; sends one gust through the scene. |
| `wind.sample(position, time)` | Wind velocity in m/s at a place and time. `tree.sampleWind` and `forest.sampleWind` do the same for the wind of their own. |
| `windShader(wind)` | The same wind as GLSL, for materials of your own. |
| `exportTreeGlb(result, options)` | Returns the bytes of an animated `.glb` file. Options are `quality`, `sway`, `growth`, `year`, `variants`, `bones`, and `bark`. |

## Quality levels

Triangles and leaves are for the default 40-year-old sycamore. The other columns are upper limits.

| Quality | Triangles | Leaves | Leaves in the air | Snowflakes | Raindrops | Reflection size | Meant for |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 0.76 M | 259 k | 1,000 | 2,600 | 2,200 | 320 px | Phones |
| `low` | 1.5 M | 432 k | 3,500 | 6,500 | 5,500 | 448 px | Tablets and weaker GPUs |
| `medium` | 2.8 M | 778 k | 6,800 | 13,000 | 12,000 | 640 px | Desktop (default) |
| `high` | 8.5 M | 1.56 M | 12,000 | 24,000 | 22,000 | 1024 px | Stills, close-ups, strong GPUs |

`QUALITY_BUDGET[quality].shadowMap` gives a suggested shadow map size. The library does not set up lights or shadows for you.

Forests have their own limits, in `FOREST_BUDGET`. The triangles are for all tree meshes in view, without shadows:

| Quality | Triangles | Different trees | Range of sharp shadows |
| --- | --- | --- | --- |
| `mobile` | 170 k | 3 | 26 m |
| `low` | 420 k | 4 | 36 m |
| `medium` | 1.2 M | 5 | 48 m |
| `high` | 3 M | 6 | 64 m |

## Demo

The [live demo](https://dodosann2024.github.io/canopyforge/) is a small tree editor with species presets, growth playback, a searchable parameter panel, a wind timeline, seasons, and weather. The interface starts in Simplified Chinese and can be switched to English.

- **Weather** has the four seasons, a time-of-year slider, rain, and snow. Open it directly with [`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather).
- **Forest**, the switch above the picture, shows 50 to 1,000 trees with frame rate, triangles, and draw calls. Open it directly with [`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500).
- **Touch** brings in a ball to drag or walk through the leaves with W, A, S, and D. A click or tap on a branch pushes it. The file menu exports the animated GLB.
- On touch screens, one finger orbits and two fingers zoom and pan. Phones start at `mobile`, tablets at `low`, and other devices at `medium`. Add `?quality=high`, for example, to override this.
- The demo saves settings as `.canopy` files and exports the resting tree as GLB. Both belong to the demo and are not part of the library API.

## Development

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # start the demo locally
npm test           # run the tests
npm run build      # build the library and the demo
npm run pack:check # install the packed library into an empty project
npm run examples:check # build the examples with the current library
npm --prefix website ci && npm run docs:dev # start the documentation site
```

Use Node.js 22 or newer. Every push to `main` deploys the demo and the documentation to GitHub Pages.

`node scripts/previews.mjs` redraws the images in `docs/preview`. It needs Chrome, ffmpeg, and `playwright-core`. Release steps are in [docs/publishing.md](docs/publishing.md).

## License

[MIT](LICENSE). The bundled bark texture is from Poly Haven (CC0). Leaf textures are generated in code. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
