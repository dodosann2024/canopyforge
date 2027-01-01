// Compiled by types.test.mjs against the published declarations. Nothing in here runs.
import { Canvas } from "@react-three/fiber";
import { useRef } from "react";
import type * as THREE from "three";
import type { Wind, Forest as ForestInstance, GrowResult, Tree as TreeInstance, Weather as WeatherInstance } from "canopyforge";
import { Collider, Forest, Tree, useForest, useTree, useWeather, useWind, Weather, type ForestProps, type TreeProps, type WeatherProps } from "canopyforge/r3f";

const height = (x: number, z: number): number => x * z * 0.01;

function Own({ result }: { result: GrowResult }) {
  const tree: TreeInstance | null = useTree({ result, quality: "low", wind: 4 });
  const forest: ForestInstance | null = useForest({ count: 20, height });
  const weather: WeatherInstance | null = useWeather();
  const wind: Wind = useWind({ strength: 6, gustiness: 0.4, height });
  return (
    <>
      <Tree wind={wind} />
      <Forest wind={wind} />
      <Collider radius={0.35} height={1.8} force={400} position={[0, 0.9, 0]}>
        <mesh />
      </Collider>
      {tree && <primitive object={tree.object} visible={!weather?.idle} />}
      {forest && <primitive object={forest.object} />}
    </>
  );
}

const tree: TreeProps = { species: "cherry", age: 18, position: [4, 0, 2], year: 0.28, playYear: 60 };
const forest: ForestProps = { count: 200, species: ["spruce", "silverBirch"], scale: [0.8, 1.2] };
const sky: WeatherProps = { rain: 0.5, temperature: 8, light: { low: "#99a", high: 0x667788 } };

export function Scene({ result }: { result: GrowResult }) {
  const one = useRef<TreeInstance>(null);
  const many = useRef<ForestInstance>(null);
  const rain = useRef<WeatherInstance>(null);
  const ground = useRef<THREE.Mesh>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  return (
    <Canvas onClick={() => one.current?.playGrowth(6)}>
      <directionalLight ref={sun} />
      <mesh ref={ground} />
      <Weather ref={rain} ground={ground} reflections={false} {...sky}>
        <Tree ref={one} {...tree} wind={{ strength: 6, direction: [1, 0, 0] }} leafFall={{ enabled: true }}>
          <mesh />
        </Tree>
        <Forest ref={many} {...forest} sun={sun} height={height} year={null} />
        <Own result={result} />
      </Weather>
      {/* @ts-expect-error unknown species */}
      <Tree species="baobab" />
      {/* @ts-expect-error year is a number */}
      <Forest year="autumn" />
      {/* @ts-expect-error a collider has no width */}
      <Collider width={2} />
      {/* @ts-expect-error rain is a number */}
      <Weather rain />
    </Canvas>
  );
}
