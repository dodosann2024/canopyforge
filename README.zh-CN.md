[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge 冠层工坊

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

用于 Three.js 的程序化树木：逐年生长，随风弯曲，经历四季与雨雪。

![同一棵树的春、夏、秋、冬](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[打开在线演示](https://dodosann2024.github.io/canopyforge/)** · **[文档](https://dodosann2024.github.io/canopyforge/docs/zh/)**

CanopyForge 是一个采用 MIT 许可证的 JavaScript 库。它先模拟树木的生长过程，再把结果绘制成普通的 Three.js 对象，供你加入自己的场景。生长模拟也可以脱离渲染器单独运行，例如在 Worker 或 Node.js 中。本仓库里的编辑器是基于该库制作的演示。

## 功能特性

- **生长。** 芽争夺光照，被遮蔽的枝条逐渐枯落，枝干逐年增粗。种子和参数相同，长出的树就完全相同。内置 16 种树木预设，从橡树、枫树到樱花树、棕榈、云杉和灌木。
- **风力。** 主干、大枝和分枝由弹簧关节带动摇摆，细枝沿弧线弯曲，每片叶子绕自己的叶柄抖动。可以设定稳定风速，也可以播放由多次阵风组成的时间轴。
- **四季与叶片生命周期。** 每片叶子都有自己的时间表：萌芽、展开、长大，变黄、变橙或变红，再干枯、脱落。可以停在一年中的任意时刻，也可以连续播放一整年。常绿树种四季常青。
- **落叶。** 叶片从原本生长的位置脱落，随风翻飞飘移，最后落到地面。强阵风会让叶子提前掉落。
- **雪。** 雪花随风飘移。积雪压弯枝条，直到被阵风抖落；地面积雪有真实的厚度，并会慢慢融化。
- **雨与水洼。** 雨势可从毛毛雨一直调到暴雨。雨水使树皮、树叶和泥土颜色变深，在低洼处积成水洼。水洼会倒映树木和天空、泛起涟漪，雨停后逐渐干涸。
- **森林。** 用少数几棵长成的树，在同一场景中绘制数百棵树。近处的树是带多个细节层级的网格，远处的树是平面图片，风、四季和天气对它们全部有效。
- **游戏互动。** 角色、球或任何移动的球体和胶囊体都能拨开枝叶，随后树会弹回。树木、草、粒子和物理效果可以共用同一个风场。
- **导出动画 GLB。** 把树导出到 Unity、Godot 或 Blender，文件包含骨骼、风动循环、生长过程和四季。
- **画质等级。** `mobile`、`low`、`medium`、`high` 只改变绘制的精细程度，不改变树的形状。
- **移动端。** `mobile` 等级面向手机；演示页面为手机和平板提供了专门的触控布局。
- **TypeScript 与 React。** 所有类型和选项都有声明和说明。React Three Fiber 组件可按需导入。

## 效果展示

以下画面均由本仓库中的库和演示绘制。动画经过加速或截短。

| 生长 | 风 |
| --- | --- |
| ![生长](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![风](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **叶片的一年** | **秋日落叶** |
| ![叶片的一年](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![秋日落叶](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **积雪渐厚，随后被阵风抖落** | **下雨、水洼与变干** |
| ![积雪渐厚，随后被阵风抖落](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![下雨、水洼与变干](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| 40 年树龄的悬铃木 | 骨架视图 | 30 m/s 的风暴 |
| --- | --- | --- |
| ![40 年树龄的悬铃木](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![骨架视图](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![30 m/s 的风暴](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **新芽萌发** | **十月** | **枝头与地面的积雪** |
| ![新芽萌发](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![十月](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![枝头与地面的积雪](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **暴雨** | **水洼中的树影** | **桌面端演示** |
| ![暴雨](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![水洼中的树影](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![桌面端演示](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

手机屏幕尺寸下的演示：

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="手机上的演示">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="手机上的天气面板">
</p>

## 安装

```bash
npm install canopyforge three
```

也可以从 GitHub 安装 `main` 分支的最新版本，安装过程中会自动构建该库：

```bash
npm install github:dodosann2024/canopyforge three
```

`three` 是对等依赖（peer dependency），要求 0.160 或更高版本，开发时使用 0.188。本包仅提供 ESM 格式，并附带 TypeScript 类型声明。

本页介绍的是 0.2.0 版。如果页首的徽章仍显示较旧的版本，请从 GitHub 安装。各版本的变化见[更新日志](CHANGELOG.md)（英文）。

## 快速上手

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
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // 风速，单位 m/s
tree.playGrowth(8); // 每秒生长的年数
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object` 是一个 `THREE.Group`，可以移动、旋转或缩放。同一场景中可以放置多棵树，每棵树的风力和叶片互不影响。不再需要时请调用 `tree.dispose()`。

### 四季与天气

这两项功能默认关闭，使用时才会启用。接着上面的示例：

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // 一分钟播放一年
tree.setYear(0.82); // 或停在某一时刻：0 为 1 月 1 日，0.82 为 10 月下旬

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // 可选：地面水洼和积雪
weather.set({ rain: 0.8 }); // 或 { snow: 0.8, temperature: -3 }

// 在动画循环中：
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // 可选：让水洼倒映场景
renderer.render(scene, camera);
```

### 树种

![各树种预设](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

十六种预设在 `createTree` 和 `createForest` 中都能使用，并支持风、四季、积雪和所有细节层级：

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // 盛花期，约 4 月 13 日
```

| `species` | 树种 | 特点 |
| --- | --- | --- |
| `"cherry"` | 樱花树 | 四月先开花后长叶，花为粉色，随后花瓣飘落。秋季变为橙色。 |
| `"maple"` | 枫树 | 树冠宽大浓密。十月呈鲜明的橙红色，可用 `setYear(0.79)` 查看。 |
| `"silverBirch"` | 白桦 | 树形修长，树皮洁白，细枝纤柔。秋季变黄。 |
| `"weepingWillow"` | 垂柳 | 长长的枝条几乎垂到地面，随风摆动。 |
| `"spruce"` | 云杉 | 针叶树，圆锥形树冠一直长到地面。四季常绿。 |
| `"palm"` | 棕榈 | 一根光秃的树干，顶端长着羽状大叶。四季常绿。 |
| `"shrub"` | 灌木 | 松散的灌丛，高约 2 米。冬季落叶。 |
| `"boxwood"` | 黄杨 | 低矮浓密的灌丛，高约 1 米。四季常绿。 |
| `"grandSakura"` | 巨型樱花树 | 雄伟的古樱，高约 18 米，冠幅约 37 米。深色长枝低低地伸向四方，上方是匀称的花穹。 |
| `"ancientSakura"` | 不对称古樱 | 刻意不对称的古樱：一侧是高而圆的花冠，另一侧是贴近地面、远远伸出的花枝。 |
| `"worldTree"` | 世界树 | 高约 44 米、冠幅约 90 米的巨树，有沟壑纵横的树干、板状根和随风摆动的藤蔓。四季常绿。 |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | 悬铃木、橡树、松树、桦树、柳树 | 最早的五种预设。其中桦树和柳树的树冠较宽；想要修长或垂枝的经典树形，请用 `silverBirch` 和 `weepingWillow`。 |

云杉、棕榈等部分树种有自己的生长规则，会忽略部分参数。可以用 `paramApplies(species, key)` 查询某个参数是否有效。

三种巨树需要足够的空间：相机要放得够远，观看世界树时还要把 `camera.far` 设为几百米。在相同画质下，它们的三角形数量少于悬铃木。

### 森林

![500 棵树的森林](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest` 先生成几棵不同的树，再把每棵重复绘制多次，每一份都有自己的大小、朝向、色调和摆动。接着上面的示例：

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // 正方形边长（米），也可以是 [宽, 深] 或 { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // 可选
weather.add(forest); // 可选

// 在动画循环中，移动相机之后：
forest.aimShadow(sun, camera); // 可选：相机附近的清晰阴影
forest.update(dt, camera, time);
```

细节随距离降低，并保持在三角形预算之内，因此绘制 1,000 棵树的开销与 200 棵相近。生成树木需要几秒钟。若不想让页面卡住，可以在 Worker 中生成 `forestTrees(options, quality)` 列出的树，再按相同顺序通过 `results` 传给 `createForest`。

### 角色互动与风场

![一个球滚过灌木，枝叶在它身后合拢](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

把会碰到树的物体交给树或森林，并让场景中的一切共用同一个风场：

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // 由你的游戏移动
const ball = { center: mesh.position, radius: 0.4 }; // 跟随网格
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // 撞击：位置和冲量，单位 N·s

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // 随时可以调用

// 在动画循环中：
wind.update(dt); // 在树之前
const { x, z } = wind.sample(mesh.position); // 该处的风，单位 m/s
```

灌木和细枝会立刻让开，粗枝能顶住。`wind.sample` 返回的阵风和涡流与吹弯该处树木的完全相同，可以查询现在或几秒之后。`windShader(wind)` 在着色器中提供同样的风，适合草和旗帜。在森林中，只有近到以网格绘制的树才有反应。本库不会阻挡你的角色，碰撞请交给物理引擎处理。在 React 中使用 `<Collider>` 和 `useWind`。详见[互动指南](https://dodosann2024.github.io/canopyforge/docs/zh/guide/interaction)。

### Unity、Godot 与 Blender

![同一棵枫树按季节各导出一次，显示在 Godot 中](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb` 把带有骨架和动画片段的树写入单个文件：

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway、Grow 和四季
```

风动片段 `Sway` 可无缝循环，`Grow` 从幼苗长到完整大小。四季保存为材质变体，而 Godot 不读取变体，因此请用 `year: SEASONS.autumn` 为它按季节各导出一个文件。导出的文件通过了 Khronos glTF 验证器，并在 Three.js、Godot 4.8 和 Blender 5.2 中实际测试过，但没有在 Unity 中测试。各软件的导入方法见[导出指南](https://dodosann2024.github.io/canopyforge/docs/zh/guide/export)。

### React Three Fiber

`canopyforge/r3f` 为 React Three Fiber 8 和 9 提供组件，更新和清理都会自动完成：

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

React 和 Fiber 是可选的对等依赖，核心库不使用它们。另有 `useTree`、`useForest` 和 `useWeather` 三个 Hook。详见 [React 指南](https://dodosann2024.github.io/canopyforge/docs/zh/guide/react)。

### 示例

可以直接在浏览器中运行的小项目，修改代码即可看到效果：

| 示例 | 内容 | 打开 |
| --- | --- | --- |
| 单棵树 | 树种、风、生长回放 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [源码](examples/basic-tree) |
| 森林 | 混合树种、一年中的时刻、阴影 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [源码](examples/forest) |
| 四季与天气 | 播放一年、雨、水洼、雪 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [源码](examples/weather-seasons) |
| 角色与风 | 灌木丛中的角色，由同一个风场吹动的草和飘飞的种子，阵风 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [源码](examples/interaction) |
| 动画 GLB | 导出、四季、生长、下载 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [源码](examples/animated-glb) |
| React Three Fiber | 以组件形式使用树、森林和天气 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [源码](examples/react-three-fiber) |

如果 StackBlitz 停在 “Cloning repo from GitHub”，请刷新页面。

### 仅运行模拟

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core` 不会导入 Three.js。

## API

[API 参考](https://dodosann2024.github.io/canopyforge/docs/zh/api/tree)列出了全部类型、选项和方法，下面是最常用的调用。

### 生长

| 调用 | 作用 |
| --- | --- |
| `growTree(params)` | 生成一棵树，以扁平的类型化数组返回枝干骨架、带叶枝梢、历年高度和包围范围。 |
| `sampleGrowth(result, year)` | 返回生长过程中任意时刻的节点位置、半径和树高。`year` 可以是小数。 |
| `defaultParams(species)` | 返回某个树种的预设参数。`SPECIES_IDS` 列出全部树种。 |
| `paramApplies(species, key)` | 返回某个生长参数对该树种是否有效。 |

生长模型是扩展的 Borchert-Honda 模型，参考了 Palubicki 等人 2009 年的论文。树冠形状、叶团和光秃的内膛枝都来自对光照的竞争，而不是套用预设轮廓。

### 树木

| 调用 | 作用 |
| --- | --- |
| `createTree(options)` | 生成一棵树并返回 `Tree`。可传入 `species`、`quality`、`bark`，以及 `age`、`seed` 等任意生长参数。 |
| `Tree.fromResult(result, options)` | 用在别处（例如 Worker 中）得到的生长结果创建 `Tree`。 |
| `tree.object` | 要加入场景的 `THREE.Group`。 |
| `tree.update(dt, time)` | 更新生长、风力和叶片动画。每帧调用一次，单位为秒。 |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | 从头播放生长过程，或显示指定树龄时的样子。 |
| `tree.setWind({ direction, strength, curve, time, enabled })` | 设置风向和稳定风速（m/s），或播放阵风曲线。`defaultWindClip()` 返回一条示例曲线。 |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | 不依赖日期的简易秋季效果：为叶片着色，并控制落叶方式。`mode` 可取 `"occasional"`（零星飘落）或 `"autumn"`（秋季落叶）。 |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | 恢复全部叶片，或立即落叶到与当前季节相符的程度。 |
| `tree.setDisplay("leafy" \| "skeleton")` | 显示带叶的树，或只显示骨架。 |
| `tree.nodePositions()`<br>`tree.getStats()` | 返回枝条受风弯曲后的当前位置；返回树龄、高度以及三角形和叶片数量。 |
| `tree.ready` | 树皮图片加载完成后兑现的 Promise。在此之前也可以绘制树木。 |
| `tree.releasePlayback()` | 释放仅供生长回放使用的内存。之后无法再显示更早的树龄。 |
| `tree.dispose()` | 释放几何体、材质和纹理。 |

### 四季

| 调用 | 作用 |
| --- | --- |
| `tree.setYear(0..1)` | 显示一年中某一时刻的树。传入 `null` 会关闭该模式并恢复夏季的叶片。 |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | 播放或暂停一年的变化。`seconds` 为一年的播放时长。 |
| `tree.getYear()`<br>`tree.isYearPlaying` | 当前处于一年中的哪个时刻，以及是否正在播放。 |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | 返回某一时节的典型雨、雪、风数据，以及气温（°C）。 |

设定了一年中的时刻之后，`setSeason` 和 `setLeafFall` 不起作用。

### 天气

| 调用 | 作用 |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | 返回 `Weather`。请把 `weather.object` 加入场景。 |
| `weather.add(tree)`<br>`weather.remove(tree)` | 让天气作用于某棵树，或取消作用。 |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | 让标准的 Three.js 材质可以变湿、积水和积雪。地面应水平且高度为 0。`weather.removeGround(material)` 可恢复干燥的外观。 |
| `weather.set({ rain, snow, temperature, pace })` | 雨和雪的取值为 0 到 1。`temperature`（°C）控制融雪速度，`pace` 加快整体变化。 |
| `weather.update(dt, camera)` | 更新天气。请在 `tree.update` 之前调用。 |
| `weather.renderReflections(renderer, scene, camera)` | 绘制水洼中的倒影，请在绘制场景之前调用。不调用时，水洼只显示天空和树木的大致轮廓。 |
| `weather.state`<br>`weather.light` | 当前的雨、雪、湿润度、水洼和积雪状态；用于倒影和雪花的天空颜色。 |
| `weather.reset(state)` | 直接跳到某个状态，例如 `{ snowCover: 0.8 }`。 |
| `weather.setQuality(quality)`<br>`weather.dispose()` | 改变雪花和雨滴的绘制数量；释放全部资源。 |

天气会逐渐变化，等一切变干、放晴后自动关闭。它不会改动你的灯光或背景，可根据 `weather.state` 自行调暗。

### 森林

| 调用 | 作用 |
| --- | --- |
| `createForest(options)` | 返回 `Forest`。可传入 `count`、`area`、`spacing`、`species`、`variants`、`scale`、`seed`、`quality`；用 `height(x, z)` 适应起伏的地面，用 `keep(x, z)` 和 `clearings` 留出道路和空地，用 `placements` 指定准确位置，以及 `results`。`species` 中的每一项还可以设置 `age`、`variants`、`scale` 和 `params`。 |
| `forest.object`<br>`forest.update(dt, camera, time)` | 要加入场景的 `THREE.Group`。`update` 负责剔除视野外的树、选择细节层级，并更新风和四季。每帧调用一次。 |
| `forest.scatter(options)` | 重新布置树木，例如改变数量或面积。不会重新生成树，所以很快。 |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | 用法与 `Tree` 相同。阵风会依次吹过森林，每棵树的时节略有早晚。只有设定了一年中的时刻，树叶才会飘落。 |
| `forest.aimShadow(light, camera)` | 让平行光的阴影跟随相机移动。更远的树在地面上仍有柔和的阴影。请在 `update` 之前调用。 |
| `forest.prepare(renderer)` | 立即绘制远处树木所用的图片，而不是在开始时每帧绘制一张。 |
| `forestTrees(options, quality)` | 这些选项需要生成的树，形式为 `{ params }`。`canopyforge/core` 中也有。 |
| `forest.getStats()`<br>`forest.dispose()` | 返回视野内的树、网格、图片、三角形和绘制调用的数量；释放全部资源。 |

`weather.add(forest)` 的用法与单棵树相同，要求地面水平且高度为 0。

### 互动与导出

| 调用 | 作用 |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | 拨开枝叶的球体 `{ center, radius }` 和胶囊体 `{ start, end, radius }`，每次 `update` 时读取。`Forest` 也有此方法。 |
| `tree.push(point, impulse, radius)` | 把某处附近的一切撞开。`impulse` 的单位是牛顿·秒。`Forest` 也有此方法。 |
| `createWind({ direction, strength, gustiness, curve })` | 创建供整个场景共用的风场。把它传给 `setWind`，并在更新树之前调用 `wind.update(dt)`。 |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | 更改风向、强度和阵风程度；触发一次穿过场景的阵风。 |
| `wind.sample(position, time)` | 返回某一地点和时刻的风速向量（m/s）。`tree.sampleWind` 和 `forest.sampleWind` 则查询它们各自的风。 |
| `windShader(wind)` | 同一个风场的 GLSL 代码，供你自己的材质使用。 |
| `exportTreeGlb(result, options)` | 返回动画 `.glb` 文件的字节。选项有 `quality`、`sway`、`growth`、`year`、`variants`、`bones` 和 `bark`。 |

## 画质等级

三角形和叶片数量以默认的 40 年树龄悬铃木为准，其余各列为上限。

| 画质 | 三角形 | 叶片 | 空中落叶 | 雪花 | 雨滴 | 倒影尺寸 | 适用场景 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 76 万 | 25.9 万 | 1,000 | 2,600 | 2,200 | 320 px | 手机 |
| `low` | 150 万 | 43.2 万 | 3,500 | 6,500 | 5,500 | 448 px | 平板和性能较弱的 GPU |
| `medium` | 280 万 | 77.8 万 | 6,800 | 13,000 | 12,000 | 640 px | 桌面端（默认） |
| `high` | 850 万 | 156 万 | 12,000 | 24,000 | 22,000 | 1024 px | 静态图、特写、高性能 GPU |

`QUALITY_BUDGET[quality].shadowMap` 给出建议的阴影贴图尺寸。灯光和阴影需要你自行设置。

森林有单独的上限，见 `FOREST_BUDGET`。三角形数量指视野内所有树木网格的总和，不含阴影：

| 画质 | 三角形 | 不同的树 | 清晰阴影范围 |
| --- | --- | --- | --- |
| `mobile` | 17 万 | 3 | 26 m |
| `low` | 42 万 | 4 | 37 m |
| `medium` | 120 万 | 5 | 48 m |
| `high` | 300 万 | 6 | 64 m |

## 演示

[在线演示](https://dodosann2024.github.io/canopyforge/)是一个小型树木编辑器，提供树种预设、生长回放、可搜索的参数面板、风力时间轴、四季和天气。界面默认使用简体中文，可切换为英文。

- **天气**面板包含四季按钮、用来选择一年中时刻的滑块，以及雨和雪。可通过 [`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather) 直接打开。
- 画面上方的**森林**开关可以显示 50 到 1,000 棵树，以及帧率、三角形和绘制调用数量。可通过 [`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500) 直接打开。
- **触碰**会放入一个小球，可以拖动，也可以用 W、A、S、D 键让它穿过枝叶。点击或点按枝条会推它一下。文件菜单可以导出动画 GLB。
- 在触摸屏上，单指旋转，双指缩放和平移。手机默认使用 `mobile`，平板默认使用 `low`，其他设备默认使用 `medium`。可以在网址后添加参数来指定，例如 `?quality=high`。
- 演示可以把设置保存为 `.canopy` 文件，并把静止状态的树导出为 GLB。这两项功能属于演示，不在库的 API 之内。

## 开发

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # 在本地启动演示
npm test           # 运行测试
npm run build      # 构建库和演示
npm run pack:check # 把打包后的库安装到空项目中验证
npm run examples:check # 用当前的库构建各个示例
npm --prefix website ci && npm run docs:dev # 在本地启动文档站点
```

请使用 Node.js 22 或更高版本。每次推送到 `main` 分支，演示和文档都会自动部署到 GitHub Pages。

`node scripts/previews.mjs` 会重新生成 `docs/preview` 中的图片，需要 Chrome、ffmpeg 和 `playwright-core`。发布步骤见 [docs/publishing.md](docs/publishing.md)（英文）。

## 许可证

[MIT](LICENSE)。内置的树皮纹理来自 Poly Haven（CC0），叶片纹理由代码生成。详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
