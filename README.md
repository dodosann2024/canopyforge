# CanopyForge

**Live demo:** [https://dodosann2024.github.io/canopyforge/](https://dodosann2024.github.io/canopyforge/)

![Tree growth](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.gif)

CanopyForge is an MIT library for procedural tree growth, hierarchical wind, and falling leaves in Three.js. The growth simulation runs without a renderer. The editor in this repository is a demo built on the public API.

冠层工坊是一个 MIT 许可的程序化树木库，用于 Three.js 中的逐年生长、层级风力和落叶。生长模拟可以脱离渲染单独使用。本仓库中的编辑器是基于公开 API 的演示。

## Quick start

```bash
npm install canopyforge three
```

```bash
npm install
npm run build
npm run dev
```

The first command installs the published library. The second block runs this repository: the demo opens at the local Vite URL. `npm test` checks deterministic growth, crown shape, continuous playback, wind bending, and leaf fall. `npm run pack:check` installs the packed library into a separate project and imports it.

You can also install directly from GitHub:

```bash
npm install github:dodosann2024/canopyforge three
```

## Preview

These images are rendered by this repository.

![Tree growth](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.gif)

![Wind](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.gif)

![Autumn leaf fall](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/autumn.gif)

![Mature sycamore](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.png)

![Skeleton](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.png)

![Mid growth](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/midgrowth.png)

![Strong wind](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.png)

![Autumn leaf fall](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/autumn.png)

A short preview of staged growth, strong wind, and autumn leaf fall is in [`docs/preview/growth_wind_leaf_fall.mp4`](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth_wind_leaf_fall.mp4).

```js
import * as THREE from "three";
import { createTree, growTree, defaultParams } from "canopyforge";

// Simulation only. No renderer required.
const grown = growTree(defaultParams("sycamore"));

// Render into an existing scene.
const tree = createTree({ species: "sycamore", quality: "medium" });
scene.add(tree.object);
tree.setWind({ direction: [1, 0, 0.25], strength: 8 });

// Optional: turn the leaves and let them fall.
tree.setSeason(0.7);
tree.setLeafFall({ enabled: true, mode: "autumn", rate: 1.2 });

function frame(dt, time) {
  tree.update(dt, time);
}
```

`three` is a peer dependency. The published build is ESM.

## API

### Simulation

- `growTree(params)` returns the branch graph (`skeleton`), the leafy shoots (`shoots`, `pastShoots`), yearly heights and node counts, bounds, and timing. All data is in flat typed arrays, so a result can be transferred from a worker.
- `sampleGrowth(result, year)` gives node positions, radii, and height at a fractional year.
- `defaultParams(species)` returns a preset for `sycamore`, `oak`, `pine`, `birch`, or `willow`.
- `buildWindRig(result, joints)` and `SwaySolver` run the wind without a renderer.

Growth is deterministic for a given seed and parameter set. Each year the crown casts shade into a light volume, the light that buds collect is passed to the root and handed back as vigour (the extended Borchert-Honda model from Palubicki et al. 2009), shaded limbs are shed, and the pipe model thickens the wood. The crown shape, foliage clumps, and bare inner limbs come from that competition; no envelope is fitted.

### Wind

Wind bends the tree in levels. A spring solver on the CPU sways the trunk, limbs, and branches as a chain of rotating joints, so everything downwind of a joint follows it. The vertex shader then bends twigs along arcs that keep their length, and flutters each leaf around its own hinge. Leaves share the joint and twig of the wood they grow from, so they cannot come loose.

### Quality

Quality changes how a tree is drawn, never its shape. For the default 40-year sycamore:

| Quality | Triangles | Leaves | Simulated joints | Suggested shadow map |
| --- | --- | --- | --- | --- |
| `mobile` | 0.76 M | 259 k | 1200 | 1024 |
| `low` | 1.5 M | 432 k | 2000 | 1024 |
| `medium` (default) | 2.8 M | 778 k | 4500 | 2048 |
| `high` | 8.5 M | 1.56 M | 8000 | 4096 |

`mobile` draws fewer, larger leaves and simpler twigs, and only the outer half of the foliage casts shadows. `high` is meant for stills, close-ups, and strong GPUs.

### Tree

`createTree(options)` grows a tree and returns a `Tree`.

- `tree.object` is a `THREE.Group` you add to your scene.
- `tree.update(dt, time)` advances growth playback, wind, and falling leaves.
- `tree.setGrowthTime(year)` shows the skeleton and foliage at a fractional age.
- `tree.playGrowth(yearsPerSecond)` animates extension, thickening, and leaf unfurling.
- `tree.setWind({ direction, strength, curve, time, enabled })` sets direction, steady speed, or a gust curve.
- `tree.setSeason(0..1)` shifts foliage from summer green toward autumn color.
- `tree.setLeafFall({ enabled, mode, rate, gustThreshold, maxAirborne })` controls shedding. `occasional` drops a few leaves; `autumn` defoliates as the season advances. Stronger gusts detach more leaves. Fallen leaves flutter, drift, and settle.
- `tree.regrowFoliage()` restores attached leaves and clears fallen ones.
- `tree.defoliateToSeason()` detaches leaves immediately until the attached fraction matches the current autumn season.
- `tree.setDisplay("leafy" | "skeleton")` switches the view.
- `tree.nodePositions()` returns the skeleton as the wind currently bends it.
- `tree.ready` resolves once the bark images are decoded.
- `tree.getStats()` reports age, height, nodes, and triangle counts.
- `tree.releasePlayback()` frees the shed branches and earlier foliage that only growth playback draws, roughly 30% of the geometry memory. The finished tree is unaffected, but earlier years can no longer be shown.
- `tree.dispose()` releases geometries, materials, and textures. Remove `tree.object` from the scene if you still hold it.

Several `Tree` instances can share one scene. Each keeps its own wind and leaf-fall state.

### Files

The demo saves settings as `.canopy` JSON (`format: "canopyforge"`) and can export a GLB. Leaf and ground textures are generated procedurally. The bark is a scanned CC0 texture bundled with the library; pass `bark: { map, normalMap }` to `createTree` to use your own.

## Demo

The live editor is at [https://dodosann2024.github.io/canopyforge/](https://dodosann2024.github.io/canopyforge/). `npm run dev` starts the same demo locally: species presets, growth playback, a searchable parameter panel, wind timeline, autumn leaf fall, and GLB export. The interface defaults to Simplified Chinese and can switch to English.

Phones and tablets get their own layout, in portrait and landscape. One finger orbits, two fingers zoom and pan. On the wind timeline, drag a dot to move a gust or change its strength, and drag the ends of the highlighted band to change its length. **Details** opens the parameter panel. Phones start at `mobile` quality and tablets at `low`; add `?quality=mobile|low|medium|high` to the address to override it.

Pushes to `main` rebuild the demo with `npm run build:demo` and deploy it to GitHub Pages.

## Rendering previews

`scripts/capture.mjs` steps the viewport with a fixed timestep in headless Chrome and writes stills or mp4 files, so the result does not depend on how fast the machine draws. `scripts/capture/previews.json` lists the shots behind `docs/preview`.

```bash
npm i --no-save playwright-core
node scripts/capture.mjs scripts/capture/previews.json out
```

## npm publish

The package name is `canopyforge`. The npm owner is `dodosann2024`. The first publish is done manually from the packed tarball. Later releases use npm trusted publishing (OIDC) from GitHub Actions. The workflow does not use an `NPM_TOKEN`, and it does not run on ordinary pushes.

First publish:

1. Sign in to npm as `dodosann2024`.
2. Run the **Publish to npm** workflow with **Run workflow**, or download the `canopyforge-tgz` artifact from a release run.
3. Publish that tarball:

```bash
npm publish ./canopyforge-0.1.0.tgz --access public
```

Later releases:

1. On npmjs.com, open the `canopyforge` package settings and add a GitHub Actions trusted publisher:
   - Organization or user: `dodosann2024`
   - Repository: `canopyforge`
   - Workflow filename: `publish.yml`
   - Allow `npm publish`
2. Publish a GitHub Release whose tag matches the version in `package.json`.

The workflow runs on GitHub-hosted runners with Node 22.14 and npm 11.6.2, requests `id-token: write`, packs the library, uploads `canopyforge-*.tgz`, and publishes that tarball with provenance. `npm pack` / `npm publish` build the library first. The tarball contains `dist`, `README.md`, `LICENSE`, and `THIRD_PARTY_NOTICES.md`.

## 中文说明

**在线演示：** [https://dodosann2024.github.io/canopyforge/](https://dodosann2024.github.io/canopyforge/)

```bash
npm install canopyforge three
```

```bash
npm install
npm run build
npm run dev
```

- `growTree` 只做生长模拟，不依赖渲染。
- `createTree` 生成可加入现有 Three.js 场景的树木。
- `setWind` 控制风向、风速或阵风曲线。
- `setSeason` 与 `setLeafFall` 控制秋色和落叶，`regrowFoliage` 重新长叶。
- `quality` 可选 `mobile`、`low`、`medium`、`high`，只影响绘制精度，不改变树形。
- 风力分层计算：主干和枝条由弹簧关节带动，细枝保持长度弯曲，叶片绕叶柄抖动且不会脱离枝条。
- 同一场景可以放置多棵树。用完后调用 `dispose()`。

演示支持参数修改后重新生长、骨架与叶片切换、风力时间轴、保存 `.canopy` 和导出 GLB。手机和平板有专门的横竖屏布局与触控操作：单指旋转，双指缩放和平移，手机默认使用 `mobile` 画质。在线演示见上方链接。

预览包括生长、风力和秋日落叶动画，以及成熟树、骨架、生长中、强风和秋日落叶截图，见上方 Preview。也可从 GitHub 安装：`npm install github:dodosann2024/canopyforge three`。

## License

MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
