import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Forest, Tree, Weather } from "canopyforge/r3f";
import { useRef, useState } from "react";

const SKIES = {
  clear: {},
  rain: { rain: 0.8, temperature: 10 },
  snow: { snow: 0.9, temperature: -6 },
};
const CLEARING = [{ x: 0, z: 0, radius: 17 }];
const WOODS = ["maple", "silverBirch", "spruce"];

function Scene({ year, sky, wind }) {
  const sun = useRef(null);
  const ground = useRef(null);
  const colour = sky === "clear" ? "#b9c7d4" : "#929ca4";
  return (
    <>
      <color attach="background" args={[colour]} />
      <fog attach="fog" args={[colour, 50, 220]} />
      <hemisphereLight args={["#dbe8f7", "#7a6b52", 2.2]} />
      <directionalLight ref={sun} position={[14, 30, 18]} intensity={sky === "clear" ? 3.2 : 0.7} color="#fff0d8" castShadow shadow-normalBias={0.03} />

      <Weather {...SKIES[sky]} ground={ground} light={{ low: colour }} quality="low">
        <Tree species="cherry" quality="medium" year={year} wind={wind} />
        <Forest species={WOODS} count={140} area={130} clearings={CLEARING} quality="low" year={year} wind={wind} sun={sun} />
      </Weather>

      <mesh ref={ground} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[800, 800]} />
        <meshStandardMaterial color="#6f6a4f" />
      </mesh>
      <OrbitControls target={[0, 3.5, 0]} maxPolarAngle={1.55} minDistance={6} maxDistance={60} />
    </>
  );
}

export default function App() {
  const [year, setYear] = useState(0.28);
  const [sky, setSky] = useState("clear");
  const [wind, setWind] = useState(5);
  return (
    <>
      <Canvas shadows camera={{ position: [0, 3.2, 21], fov: 42, near: 0.1, far: 500 }}>
        <Scene year={year} sky={sky} wind={wind} />
      </Canvas>
      <form className="panel">
        <label>
          Time of year
          <input type="range" min="0" max="0.999" step="0.001" value={year} onChange={(event) => setYear(Number(event.target.value))} />
        </label>
        <label>
          Wind
          <input type="range" min="0" max="25" step="0.5" value={wind} onChange={(event) => setWind(Number(event.target.value))} />
        </label>
        {Object.keys(SKIES).map((name) => (
          <button key={name} type="button" aria-pressed={sky === name} onClick={() => setSky(name)}>
            {name[0].toUpperCase() + name.slice(1)}
          </button>
        ))}
      </form>
    </>
  );
}
