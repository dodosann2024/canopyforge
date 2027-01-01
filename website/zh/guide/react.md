# React Three Fiber

`canopyforge/r3f` 为 [React Three Fiber](https://r3f.docs.pmnd.rs/) 8（React 18）和 9（React 19）提供组件和 Hook。

```bash
npm install canopyforge three react react-dom @react-three/fiber
```

React 和 Fiber 是可选的对等依赖。不使用此导入时，打包结果中不会包含它们。

## 一个场景

```jsx
import { Canvas } from "@react-three/fiber";
import { Forest, Tree, Weather } from "canopyforge/r3f";
import { useRef } from "react";

function Scene() {
  const sun = useRef(null);
  const ground = useRef(null);
  return (
    <>
      <hemisphereLight args={["#cfe0f5", "#6b5d48", 1.5]} />
      <directionalLight ref={sun} position={[15, 30, 20]} intensity={3} castShadow />

      <Weather rain={0.6} ground={ground}>
        <Tree species="cherry" year={0.28} wind={5} />
        <Forest species={["spruce", "silverBirch"]} count={200} clearings={CLEARING} sun={sun} />
      </Weather>

      <mesh ref={ground} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#6b6152" />
      </mesh>
    </>
  );
}

const CLEARING = [{ x: 0, z: 0, radius: 15 }];

export default function App() {
  return (
    <Canvas shadows camera={{ position: [0, 4, 25] }}>
      <Scene />
    </Canvas>
  );
}
```

[在 StackBlitz 中打开 React 示例](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx)

组件会自动调用 `update` 和 `dispose`，在严格模式下同样如此。

## 更改属性的开销

| 更改 | 效果 |
| --- | --- |
| `wind`、`year`、`playYear`、`season`、`leafFall`、`display`、`position` | 立即生效 |
| `count`、`area`、`clearings` 等森林的位置设置 | 很快，不会重新生成树 |
| `quality`、`bark` | 重新构建网格。单棵树不会重新生成；如果新的画质等级需要生成不同数量的树，森林会重新生成。 |
| `species`、`age`、`seed` 及其他生长参数 | 重新生成，可能短暂阻塞页面 |

传给 `height`、`keep`、`bark` 和 `results` 的值应在各次渲染之间保持不变：在组件外定义，或使用 `useMemo` 和 `useCallback`。

## 接触与风 {#touch-and-wind}

`<Collider>` 会推开场景中每个 `<Tree>` 和 `<Forest>` 的枝叶。把它放进会移动的对象即可。设置 `height` 时为胶囊体，否则为球。`useWind` 创建[整个场景共用的风场](./interaction#one-wind)：

```jsx
import { Collider, Forest, useWind } from "canopyforge/r3f";

function Meadow() {
  const wind = useWind({ strength: 5, gustiness: 0.4 });
  const hero = useRef(null);
  const flag = useRef(null);
  useFrame(() => {
    const { x, z } = wind.sample(flag.current.position);
    flag.current.rotation.y = Math.atan2(x, z);
  });
  return (
    <>
      <Forest species="shrub" count={80} area={40} wind={wind} />
      <group ref={hero}>
        <Collider radius={0.35} height={1.8} position={[0, 0.9, 0]} />
      </group>
      <mesh ref={flag} position={[0, 3, 0]}><boxGeometry args={[0.05, 0.6, 1]} /></mesh>
    </>
  );
}
```

其他操作通过 ref 完成：`forest.current.push(point, impulse)`、`wind.gust()`。

## Ref

ref 得到核心库的对象，可用来完成没有对应属性的操作：

```jsx
const tree = useRef(null);

<Tree ref={tree} species="oak" />
<button onClick={() => tree.current.playGrowth(8)}>生长</button>
```

从未设置过的属性不会覆盖你通过 ref 所做的更改。对于每帧都变化的数值，使用 ref 也比 state 开销更小。树在首次渲染之后才存在，在此之前 ref 为 null。

## Hook

`useTree(options)` 和 `useForest(options)` 与组件功能相同，并返回实例。`useWeather()` 返回组件外层的 `Weather`：

```jsx
function Sky() {
  const weather = useWeather();
  const sun = useRef(null);
  useFrame(() => {
    if (weather) sun.current.intensity = 3 * (1 - 0.85 * weather.state.overcast);
  });
  return <directionalLight ref={sun} position={[15, 30, 20]} />;
}
```

## 一帧内的顺序

共用风场的优先级为 -0.35，天气为 -0.3，碰撞体为 -0.25，植物为 -0.2，倒影为 -0.1。移动相机或角色的代码应在它们之前运行，因此请给对应的 `useFrame` 设置优先级 -1。Drei 的控制器已经这样做了。

使用 `frameloop="demand"` 时，更改属性会绘制一帧，但风、天气和远处树木的图片都需要持续的帧。只要画面需要运动，请保留默认的 `always`。

## 在 Worker 中生成

把长成的树作为 `result` 传入，或把数组作为 `results` 传给 `<Forest>`。Worker 的写法见[性能指南](./performance#grow-in-a-worker)。

```jsx
{result && <Tree result={result} quality="medium" />}
```
