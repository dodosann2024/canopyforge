# 快速上手

## 安装

```bash
npm install canopyforge three
```

`three` 需为 0.160 或更高版本。本包仅提供 ESM，并自带 TypeScript 类型声明。

::: tip 0.2.0 版
本文档介绍的是 0.2.0 版。如果 [npm](https://www.npmjs.com/package/canopyforge) 上仍是较旧的版本，请从 GitHub 安装，安装过程中会自动构建：

```bash
npm install github:dodosann2024/canopyforge three
```

各版本的变化见[更新日志](https://github.com/dodosann2024/canopyforge/blob/main/CHANGELOG.md)（英文）。
:::

| 导入 | 内容 | 依赖 |
| --- | --- | --- |
| `canopyforge` | 用于 Three.js 的树、森林和天气 | `three` |
| `canopyforge/core` | 以纯数据形式提供的生长、风和季节，可用于 Worker 和 Node.js | 无 |
| `canopyforge/glb` | 供 Unity、Godot 和 Blender 使用的[动画 GLB 文件](./export) | `three` |
| `canopyforge/r3f` | [React 组件和 Hook](./react) | `three`、`react`、`@react-three/fiber` |

## 第一棵树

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
  tree.update((ms - last) / 1000); // 距上一帧的秒数
  last = ms;
  renderer.render(scene, camera);
});
```

[在 StackBlitz 中打开此示例](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js)

需要了解三点：

- `tree.object` 是一个 `THREE.Group`，可以像其他对象一样移动、旋转或缩放。单位为米。
- `tree.update(dt)` 驱动所有运动，每帧调用一次。
- 不再需要这棵树时，用 `tree.dispose()` 释放显存。

## 风与生长

```js
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // 米/秒
tree.playGrowth(8); // 每秒生长的年数
tree.setGrowthTime(12.5); // 或显示某个时刻
```

需要阵风时传入一条曲线，可以从 `defaultWindClip()` 开始：

```js
import { defaultWindClip } from "canopyforge";

tree.setWind({ curve: defaultWindClip() });
```

## 光照与阴影

本库不会添加光源。只要渲染器和光源启用了阴影，树就会投射和接收阴影。`QUALITY_BUDGET[quality].shadowMap` 给出建议的阴影贴图大小。

## 接下来

- [其他树种，以及如何塑造一棵树](./species)
- [整片森林](./forests)
- [季节、雨和雪](./seasons-weather)
