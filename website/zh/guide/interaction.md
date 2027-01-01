# 角色互动与风场

枝叶会避开移动的物体，然后弹回。整个场景可以共用一个风场，从树木到空中的尘埃都由它驱动。

![一个球滚过灌木，枝叶在它身后合拢](../../../docs/preview/contact.webp)

[在 StackBlitz 中打开互动示例](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js)

## 拨开枝叶

把会碰到树的球体和胶囊体交给树或森林。每次 `update` 时都会读取它们，因此你只需要移动它们：

```js
const body = {
  start: new THREE.Vector3(0, 0.35, 0), // 下端球心
  end: new THREE.Vector3(0, 1.45, 0), // 上端球心
  radius: 0.35,
};
const ball = { center: mesh.position, radius: 0.4 };

forest.addColliders([body, ball]);
tree.addColliders([ball]);

// 在动画循环中，更新树木之前：
body.start.copy(player.position).setY(0.35);
body.end.copy(player.position).setY(1.45);
```

`THREE.Sphere` 和 `three/addons/math/Capsule.js` 的 `Capsule` 可以直接传入。`removeColliders(list)` 移除其中一些，`removeColliders()` 移除全部。

- 灌木和细枝会立刻让开。粗枝能顶住最大 `force` 牛顿的推力（默认 250），树干几乎不动。
- 本库不会阻挡你的角色，碰撞请交给物理引擎处理；`forest.placement` 中有每根树干的位置。
- 在森林中，只有近到以网格绘制的树才有反应，远处的树是平面图片。
- 一棵树的叶子同一时刻最多被 8 个物体拨开，枝条则会感受到全部物体。
- 第一个碰撞体需要短暂的准备时间。可以在加载画面期间调用 `addColliders([])` 提前完成。

## 撞击树木

```js
tree.push(hit.point, new THREE.Vector3(0, 0, -40));
forest.push([12, 1, 5], [60, 0, 0], 1.5);
```

冲量的单位是牛顿·秒：抛出的球约为 10，冲撞约为 300。最后一个值是作用范围，即到该点的距离，单位为米。范围内的一切会被撞开一次，然后弹回。

## 整个场景共用一个风场 {#one-wind}

```js
import { createWind } from "canopyforge";

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);

wind.set({ strength: 12 }); // 随时可以更改
wind.gust({ peak: 20, length: 3 }); // 触发一次穿过场景的阵风

// 在动画循环中：
wind.update(dt); // 在树之前
tree.update(dt);
forest.update(dt, camera);
```

阵风从 `origin` 进入，以 `gustSpeed` 的速度穿过场景。如需播放固定的序列，请像 `tree.setWind` 那样传入 `curve`。

## 查询任意位置的风 {#sample}

`wind.sample(position, time)` 返回世界空间中某处的风速向量，单位为米/秒。它与吹弯该处树木的风完全相同，包括阵风和涡流：

```js
const air = new THREE.Vector3();

for (const leaf of leaves) {
  wind.sample(leaf.position, wind.time, air); // 第三个参数可避免新建对象
  leaf.velocity.lerp(air, 1 - Math.exp(-3 * dt));
}

const soon = wind.sample(flag.position, wind.time + 2); // 预测
```

时间以 `wind.time` 的秒数表示，范围从 30 秒之前到 20 秒之后。只要风场的设置不变，预测就成立。其中不使用随机数，因此在多人游戏中，只要各客户端在相同的 `wind.time` 设置相同的选项和阵风，就会得到相同的风。

没有共用风场时，`tree.sampleWind(position)` 和 `forest.sampleWind(position)` 会给出它们自己的风此刻的状态。

## 在着色器中使用同一个风场 {#shader}

对于成千上万的草叶，可以交给显卡计算：

```js
import { windShader } from "canopyforge";

const breeze = windShader(wind);
grass.material.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, breeze.uniforms);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${breeze.glsl}`)
    .replace("#include <project_vertex>", `
      vec4 spot = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      spot.xyz += windAt(spot.xyz, 0.0) * 0.2 * position.y * position.y;
      vec4 mvPosition = viewMatrix * spot;
      gl_Position = projectionMatrix * mvPosition;`);
};

breeze.update(); // 每帧一次，在 wind.update 之后
```

`windAt(position, ground)` 返回世界空间中的速度向量；`ground` 是下方地面的高度。此示例适用于 `InstancedMesh`。

## 在 React 中

把 `<Collider>` 放进会移动的对象，用 `useWind` 创建共用风场。参见 [React 指南](./react#touch-and-wind)。
