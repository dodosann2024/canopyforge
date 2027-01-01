# React Three Fiber

`canopyforge/r3f` has components and hooks for [React Three Fiber](https://r3f.docs.pmnd.rs/) 8 (React 18) and 9 (React 19).

```bash
npm install canopyforge three react react-dom @react-three/fiber
```

React and Fiber are optional peer dependencies. Without this import, nothing of them ends up in your bundle.

## A scene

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

[Open the React example on StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx)

The components call `update` and `dispose` for you, also in strict mode.

## What props cost

| Change | Effect |
| --- | --- |
| `wind`, `year`, `playYear`, `season`, `leafFall`, `display`, `position` | Immediate |
| `count`, `area`, `clearings` and other places of a forest | Quick, nothing is grown |
| `quality`, `bark` | Builds the meshes again. A tree is not grown again; a forest is when the level grows a different number of trees. |
| `species`, `age`, `seed`, other growth parameters | Grows again. This can block the page for a moment. |

Pass `height`, `keep`, `bark` and `results` as values that stay the same between renders: define them outside the component, or use `useMemo` and `useCallback`.

## Touch and wind {#touch-and-wind}

A `<Collider>` pushes the branches of every `<Tree>` and `<Forest>` in the scene aside. Put it inside whatever moves. With `height` it is a capsule, without it a ball. `useWind` makes one [wind for the whole scene](./interaction#one-wind):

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

Use the ref for the rest: `forest.current.push(point, impulse)`, `wind.gust()`.

## Refs

A ref gives the object of the core library, for everything without a prop:

```jsx
const tree = useRef(null);

<Tree ref={tree} species="oak" />
<button onClick={() => tree.current.playGrowth(8)}>Grow</button>
```

A prop that you never set does not overwrite what you do through the ref. For values that change every frame, the ref is also cheaper than state. The ref is null until the tree is there, after the first render.

## Hooks

`useTree(options)` and `useForest(options)` do the same as the components and return the instance. `useWeather()` returns the `Weather` around a component:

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

## Order within a frame

The shared wind runs at priority -0.35, the weather at -0.3, colliders at -0.25, plants at -0.2 and reflections at -0.1. Code that moves the camera or a character should run before them, so give its `useFrame` a priority of -1. The controls from Drei already do that.

With `frameloop="demand"`, a change of props draws one frame, but wind, weather and the pictures for far trees need frames of their own. Keep the default `always` while anything should move.

## Grow in a worker

Pass a grown tree as `result`, or an array as `results` to `<Forest>`. The [performance guide](./performance#grow-in-a-worker) shows the worker.

```jsx
{result && <Tree result={result} quality="medium" />}
```
