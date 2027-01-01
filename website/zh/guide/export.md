# 导出到 Unity、Godot 和 Blender

`canopyforge/glb` 把一棵树保存为单个 `.glb` 文件，其中包含骨架和风动循环，还可以加入生长过程和四季。

![同一棵枫树按季节各导出一次，显示在 Godot 中](../../../docs/preview/godot.jpg)

```js
import { defaultParams, growTree } from "canopyforge/core";
import { exportTreeGlb } from "canopyforge/glb";

const maple = growTree({ ...defaultParams("maple"), age: 30 });
const file = await exportTreeGlb(maple, { quality: "medium", growth: true });

const link = document.createElement("a");
link.href = URL.createObjectURL(new Blob([file], { type: "model/gltf-binary" }));
link.download = "maple.glb";
link.click();
```

`exportTreeGlb(tree.result)` 可导出已经显示在画面中的树。也可以不写代码：在[在线演示](https://dodosann2024.github.io/canopyforge/)中打开文件菜单，选择“导出动画 GLB”。

[在 StackBlitz 中打开导出示例](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js)

## 文件内容

| 部分 | 名称 | 说明 |
| --- | --- | --- |
| 网格 | `Wood`、`Leaves` | 蒙皮，每个顶点四根骨骼，单位为米，y 轴向上 |
| 骨骼 | `Root`、`Trunk…`、`Limb…`、`Branch…` | 48 到 200 根，取决于 `quality` |
| 片段 | `Sway` | 风，6 秒，无缝循环 |
| 片段 | `Grow` | 从幼苗长到完整大小，仅在设置 `growth` 时包含 |
| 变形目标 | `FlutterA`、`FlutterB` | 颤动的叶子，由 `Sway` 驱动 |

叶子是印有细枝图片的卡片，因此文件比实时的树轻得多：

| 画质 | 三角形，最多约 | 骨骼 |
| --- | --- | --- |
| `mobile` | 7,800 | 48 |
| `low` | 17,600 | 80 |
| `medium` | 43,000 | 128 |
| `high` | 87,000 | 200 |

```js
await exportTreeGlb(maple, {
  sway: { strength: 10, gustiness: 0.5, direction: [0, 1], seconds: 8 },
  growth: { seconds: 12 },
  bones: 64,
});
```

`sway: false` 表示不包含风，在 `sway` 中设置 `flutter: false` 则不包含变形目标。

## 季节 {#seasons}

文件可以只呈现一年中的一个时刻，也可以用材质变体（`KHR_materials_variants`）携带多个时刻：

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const autumn = await exportTreeGlb(maple, { year: SEASONS.autumn }); // 一个季节
const all = await exportTreeGlb(maple, { variants: SEASONS }); // 春、夏、秋、冬
```

Unity 和 Blender 能读取变体，Godot 不能。用于 Godot 时，请为每个季节各导出一个文件，它们的骨架和片段完全相同。

## Unity

1. 在 Package Manager 中选择 *Add package by name*，输入 `com.unity.cloud.gltfast`，这是 Unity 官方的 glTF 导入器。
2. 把 `.glb` 文件拖入 `Assets`，它会成为一个预制体；如果文件含有变体，每个季节还会多出一个。
3. 展开该文件，把片段 `Sway` 拖到场景中的树上。Unity 会创建播放它的 Animator Controller。

片段默认以 Mecanim 方式导入并循环播放。对于 `Grow`，请复制该片段并关闭 *Loop Time*。如需在游戏运行时加载文件，请使用 glTFast 添加的旧版动画组件：

```csharp
var gltf = new GLTFast.GltfImport();
await gltf.Load(url);
var instantiator = new GLTFast.GameObjectInstantiator(gltf, transform);
await gltf.InstantiateMainSceneAsync(instantiator);

var tree = instantiator.SceneInstance;
tree.LegacyAnimation.Play("Sway");
await tree.MaterialsVariantsControl.ApplyMaterialsVariantAsync(2); // 秋
```

::: info 尚未在 Unity 中实际测试
以上步骤依据 glTFast 6.20 的文档和源代码编写。导出的文件通过了 Khronos 验证器，并在 Three.js、Godot 4.8 和 Blender 5.2 中实际测试过，但没有在 Unity 编辑器中测试。如有出入，请[提交 issue](https://github.com/dodosann2024/canopyforge/issues)。
:::

## Godot

1. 把 `.glb` 文件复制到项目中，Godot 会把它导入为场景。
2. 双击该文件，在导入窗口中选中 `Sway`，把 *Loop Mode* 设为 *Linear*，然后点击 *Reimport*。
3. 把该场景放进你的场景并播放片段：

```gdscript
var player: AnimationPlayer = $maple.find_child("AnimationPlayer")
player.get_animation("Sway").loop_mode = Animation.LOOP_LINEAR # instead of step 2
player.play("Sway")
player.seek(randf() * 6.0) # so that not all trees move alike
```

第二行可代替第 2 步；最后一行让各棵树的摆动互不相同。如果想先播放生长，请调用 `player.play("Grow")`，再调用 `player.queue("Sway")`。

## Blender

选择 *File → Import → glTF 2.0*。`Sway` 和 `Grow` 会成为骨架的动作以及叶子的形态键动画。可在动作编辑器中选择其中一个，或在非线性动画编辑器中取消静音对应的轨道。文件含有变体时，所有季节都会成为叶子的材质。

## Three.js

```js
const gltf = await new GLTFLoader().loadAsync("maple.glb");
const mixer = new THREE.AnimationMixer(gltf.scene);
mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, "Sway")).play();
gltf.scene.traverse((item) => (item.frustumCulled = false)); // 骨骼会把它移出静止时的包围范围
```

在 Three.js 中，通常更适合使用 `createTree`：它有单片的叶子、实时的风和完整的一年。

## Worker 与 Node.js {#node}

导出需要一到五秒，期间会阻塞页面。它也可以在 [Worker](./performance#grow-in-a-worker) 中运行。

Node.js 没有画布，需要自行提供。部分树种的树皮照片在那里也无法读取；不提供 `bark` 时，它们的木质部分为纯色：

```js
import { createCanvas } from "@napi-rs/canvas";
import { readFile, writeFile } from "node:fs/promises";

globalThis.OffscreenCanvas = class {
  constructor(width, height) {
    return createCanvas(width, height);
  }
};

const bark = { map: await readFile("bark.jpg") };
await writeFile("maple.glb", new Uint8Array(await exportTreeGlb(maple, { bark })));
```
