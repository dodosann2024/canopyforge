import * as THREE from "three";
import { AIR, AIR_HISTORY, AIR_RATE, EDDIES, type Wind } from "../core/wind";
import { float } from "./shaders";

/** A `Wind` for shaders of your own, such as grass. */
export interface WindShader {
  /** Add these to the uniforms of your material. */
  readonly uniforms: {
    /** Speed history of the wind. */
    windHistory: THREE.IUniform<THREE.DataTexture>;
    /** Position of the present in that history, and seconds per metre that gusts need. */
    windClock: THREE.IUniform<THREE.Vector2>;
    /** Direction x and z, and the place where gusts come in. */
    windFrame: THREE.IUniform<THREE.Vector4>;
    /** Phase of each eddy. */
    windEddies: THREE.IUniform<THREE.Vector3>;
  };
  /**
   * Put this in front of your shader. It declares the uniforms and `vec3 windAt(vec3 position, float ground)`,
   * which returns the velocity in m/s at a place in world space above ground of that height.
   */
  readonly glsl: string;
  /** Call it once per frame after `wind.update`. */
  update(): void;
  /** Free the texture. */
  dispose(): void;
}

const WIDTH = AIR_HISTORY;
const TURN = Math.PI * 2;

/** The same wind as `wind.sample`, on the graphics card. Differences are below 1 mm/s per m/s. */
export function windShader(wind: Wind): WindShader {
  const texture = new THREE.DataTexture(new Float32Array(WIDTH), WIDTH, 1, THREE.RedFormat, THREE.FloatType);
  const uniforms: WindShader["uniforms"] = {
    windHistory: { value: texture },
    windClock: { value: new THREE.Vector2() },
    windFrame: { value: new THREE.Vector4() },
    windEddies: { value: new THREE.Vector3() },
  };
  const update = (): void => {
    const data = texture.image.data as unknown as Float32Array;
    const stride = wind.history.length / WIDTH;
    for (let i = 0; i < WIDTH; i++) data[i] = wind.history[i * stride];
    texture.needsUpdate = true;
    uniforms.windClock.value.set(wind.head - (wind.headTime - wind.time) * AIR_RATE, AIR_RATE / wind.gustSpeed);
    uniforms.windFrame.value.set(wind.direction.x, wind.direction.z, wind.origin.x, wind.origin.z);
    const [driftX, driftZ] = wind.drift;
    // Eddies have drifted a long way after an hour. Whole turns are dropped here, where numbers are precise enough.
    uniforms.windEddies.value.fromArray(EDDIES.map(([x, , z, phase]) => (phase - driftX * x - driftZ * z) % TURN));
  };
  update();
  const wave = ([x, y, z, , size]: readonly number[], i: number): string => `sin(dot(position, vec3(${float(x)}, ${float(y)}, ${float(z)})) + windEddies[${i}]) * ${float(size)}`;
  const glsl = /* glsl */ `
uniform highp sampler2D windHistory;
uniform highp vec2 windClock;
uniform highp vec4 windFrame;
uniform highp vec3 windEddies;
vec3 windAt(vec3 position, float ground) {
  float along = max(0.0, dot(position.xz - windFrame.zw, windFrame.xy));
  float back = min(windClock.y * along, ${float(WIDTH - 3)});
  float at = windClock.x - back + ${float(WIDTH)};
  int i = int(floor(at));
  float speed = mix(texelFetch(windHistory, ivec2(i % ${WIDTH}, 0), 0).r, texelFetch(windHistory, ivec2((i + 1) % ${WIDTH}, 0), 0).r, at - floor(at));
  float eddy = ${EDDIES.map(wave).join(" + ")};
  float up = clamp((position.y - ground) / ${float(AIR.full)}, 0.0, 1.0);
  speed *= ${float(AIR.ground)} + ${float(1 - AIR.ground)} * up;
  return vec3(windFrame.x, 0.0, windFrame.y) * max(0.0, speed * (1.0 + eddy * ${float(AIR.eddy)}));
}
`;
  return { uniforms, glsl, update, dispose: () => texture.dispose() };
}
