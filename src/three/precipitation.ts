import * as THREE from "three";
import { Rng, hashSeed } from "../core/rng";

/** Crown that keeps rain and snow off the ground. */
export interface Shelter {
  /** Middle of the crown in world space. */
  centre: THREE.Vector3;
  /** Radius of the crown in metres. */
  radius: number;
  /** Half its height. */
  half: number;
  /** 0 lets everything through, 1 nothing. */
  density: number;
  /** Trunk x and z at the ground, and its radius there. */
  foot?: THREE.Vector3;
}

const MAX_SHELTERS = 4;

export interface PrecipitationUniforms {
  /** Seconds, and the seconds the previous frame lasted. */
  uTime: THREE.IUniform<number>;
  uShelter: THREE.IUniform<THREE.Vector4[]>;
  uShelterHalf: THREE.IUniform<THREE.Vector2[]>;
  /** Trunk x, trunk z, trunk radius. */
  uFoot: THREE.IUniform<THREE.Vector3[]>;
}

export function precipitationUniforms(): PrecipitationUniforms {
  return {
    uTime: { value: 0 },
    uShelter: { value: Array.from({ length: MAX_SHELTERS }, () => new THREE.Vector4(0, -100, 0, 0.001)) },
    uShelterHalf: { value: Array.from({ length: MAX_SHELTERS }, () => new THREE.Vector2(1, 0)) },
    uFoot: { value: Array.from({ length: MAX_SHELTERS }, () => new THREE.Vector3(1e4, 1e4, 0)) },
  };
}

export function setShelters(uniforms: PrecipitationUniforms, shelters: Shelter[]): void {
  for (let i = 0; i < MAX_SHELTERS; i++) {
    const s = shelters[i];
    if (s) uniforms.uShelter.value[i].set(s.centre.x, s.centre.y, s.centre.z, s.radius);
    else uniforms.uShelter.value[i].set(0, -100, 0, 0.001);
    uniforms.uShelterHalf.value[i].set(s?.half ?? 1, s?.density ?? 0);
    if (s?.foot) uniforms.uFoot.value[i].copy(s.foot);
    else uniforms.uFoot.value[i].set(1e4, 1e4, 0);
  }
}

/** How exposed a point is: 1 under open sky, near 0 below a crown. Drops blow in from the windward side. */
export const SHELTER_GLSL = /* glsl */ `
#define CF_SHELTERS ${MAX_SHELTERS}
uniform vec3 uFoot[${MAX_SHELTERS}]; // trunk xz, radius
uniform vec4 uShelter[${MAX_SHELTERS}];
uniform vec2 uShelterHalf[${MAX_SHELTERS}]; // half height, density
float cfExposed(vec3 p, vec2 slant) {
  float open = 1.0;
  for (int i = 0; i < ${MAX_SHELTERS}; i++) {
    vec4 s = uShelter[i];
    vec2 d = p.xz - s.xz - slant * max(0.0, s.y - p.y);
    float under = 1.0 - smoothstep(0.75, 1.05, length(d) / s.w);
    open = min(open, 1.0 - uShelterHalf[i].y * under * (1.0 - smoothstep(s.y - uShelterHalf[i].x * 0.3, s.y + uShelterHalf[i].x, p.y)));
  }
  return open;
}
`;

const HASH_GLSL = /* glsl */ `
float cfHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;

export type Fall = "snow" | "rain";

/**
 * Snowflakes or raindrops. Each one is a point in a box that repeats in all
 * directions, so nothing has to be simulated: half of the boxes follow the
 * camera and half surround the scene.
 */
export class Precipitation {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly count: number;
  private readonly kind: Fall;
  private readonly drift = new THREE.Vector3();

  constructor(kind: Fall, count: number, shared: PrecipitationUniforms, velocity: boolean, seed = 1) {
    this.kind = kind;
    this.count = count;
    const rng = new Rng(hashSeed(seed, kind === "snow" ? 71 : 73));
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const place = new Float32Array(count * 4);
    for (let i = 0; i < place.length; i++) place[i] = rng.next();
    geometry.setAttribute("aPlace", new THREE.InstancedBufferAttribute(place, 4));
    const near = new Float32Array(count);
    for (let i = 0; i < count; i++) near[i] = i % 2;
    geometry.setAttribute("aNear", new THREE.InstancedBufferAttribute(near, 1));
    const material = new THREE.ShaderMaterial({
      defines: { ...(kind === "rain" ? { CF_RAIN: "" } : {}), ...(velocity ? { CF_VELOCITY: "" } : {}) },
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...shared,
        uDrift: { value: this.drift },
        uVelocity: { value: new THREE.Vector3(0, -1, 0) },
        uFocus: { value: new THREE.Vector3() },
        uAhead: { value: new THREE.Vector3() },
        uSpan: { value: new THREE.Vector2(16, 40) },
        uLight: { value: new THREE.Color(1, 1, 1) },
        uAmount: { value: 0 },
      },
      fog: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace;
        attribute float aNear;
        uniform vec3 uDrift;
        uniform vec3 uVelocity;
        uniform vec3 uFocus; // middle of the scene
        uniform vec3 uAhead; // point in front of the camera
        uniform vec2 uSpan;  // box sizes
        uniform float uTime;
        uniform float uAmount;
        centroid varying vec2 vUv;
        varying float vShow;
        varying float vSeed;
        #include <fog_pars_vertex>
        ${SHELTER_GLSL}
        void main() {
          vUv = position.xy;
          float span = aNear > 0.5 ? uSpan.x : uSpan.y;
          vec3 middle = aNear > 0.5 ? uAhead : uFocus;
          float own = 0.8 + 0.4 * aPlace.w;
          vec3 at = aPlace.xyz * span + uDrift * vec3(1.0, own, 1.0);
          #ifndef CF_RAIN
            // Every flake swings in its own way on the way down.
            float w = uTime * (0.7 + aPlace.w * 1.1);
            at.xz += vec2(sin(w + aPlace.x * 40.0), cos(w * 0.83 + aPlace.y * 40.0)) * (0.12 + 0.3 * aPlace.z);
          #endif
          at = middle + (fract((at - middle) / span) - 0.5) * span;
          // Fade at the sides of the box, so nothing pops in or out.
          vec3 edge = abs(at - middle) / span * 2.0;
          vShow = 1.0 - smoothstep(0.75, 1.0, max(edge.x, max(edge.y, edge.z)));
          vShow *= step(0.0, at.y);
          vec2 slant = uVelocity.xz / max(0.1, -uVelocity.y);
          vShow *= mix(0.12, 1.0, cfExposed(at, slant));
          vec4 mvPosition = viewMatrix * vec4(at, 1.0);
          float depth = max(0.1, -mvPosition.z);
          vShow *= smoothstep(0.9, 2.6, depth);
          vSeed = 0.0;
          #ifdef CF_RAIN
            // Drops are about two millimetres thick. Close ones are out of focus, and distant
            // ones are drawn a pixel wide but fainter by as much as they had to be widened.
            float own2 = fract(aPlace.w * 7.31 + aPlace.x);
            float thick = mix(0.0006, 0.0014, own2 * own2) * mix(0.75, 1.0, uAmount);
            float width = max(thick + 0.0042 * (1.0 - smoothstep(1.5, 8.0, depth)), 0.00042 * depth);
            vec2 along = (viewMatrix * vec4(uVelocity, 0.0)).xy;
            float run = max(length(along), 1e-3);
            along /= run;
            mvPosition.xy += vec2(-along.y, along.x) * position.x * width + along * position.y * run * mix(0.006, 0.019, own2) * mix(0.5, 1.0, uAmount);
            vShow *= pow(thick / width, 0.65) * mix(0.16, 0.42, uAmount);
          #else
            float size = mix(0.0022, 0.0062, pow(aPlace.w, 3.0));
            float radius = max(size + 0.0045 * (1.0 - smoothstep(1.2, 6.5, depth)), 0.00062 * depth);
            vShow *= clamp(pow(size / radius, 0.7) * 1.25, 0.0, 0.9);
            // Flakes are thin: they turn as they sink and show their edge now and then.
            float spin = uTime * (0.8 + 1.7 * aPlace.y) * (aPlace.x < 0.5 ? -1.0 : 1.0) + aPlace.z * 40.0;
            vec2 shape = position.xy * vec2(1.0, mix(0.45, 1.0, abs(cos(spin * 0.73 + aPlace.x * 9.0))));
            shape = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * shape * radius;
            vec2 along = (viewMatrix * vec4(uVelocity, 0.0)).xy;
            float run = length(along);
            if (run > 1e-3) shape += along / run * dot(shape / radius, along / run) * run * 0.0022;
            mvPosition.xy += shape;
            vSeed = aPlace.y * 6.28;
          #endif
          gl_Position = projectionMatrix * mvPosition;
          if (vShow < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #ifdef CF_VELOCITY
        layout(location = 1) out highp vec4 cfVelocity;
        #endif
        centroid varying vec2 vUv;
        varying float vShow;
        varying float vSeed;
        uniform vec3 uLight;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          #ifdef CF_RAIN
            // Multisampling evaluates pixels just outside these thin quads.
            vec2 uv = clamp(vUv, -1.0, 1.0);
            float a = (1.0 - uv.x * uv.x) * (1.0 - uv.y * uv.y);
          #else
            // A loose clump of crystals, not a disc.
            float angle = atan(vUv.y, vUv.x);
            float a = 1.0 - smoothstep(0.15, 1.0, length(vUv) * (1.12 + 0.16 * sin(angle * 3.0 + vSeed) + 0.1 * sin(angle * 5.0 - vSeed * 2.0)));
          #endif
          gl_FragColor = vec4(uLight, a * vShow);
          #ifdef CF_VELOCITY
          cfVelocity = vec4(0.0);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = kind === "snow" ? "Snowfall" : "Rainfall";
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  get velocity(): THREE.Vector3 {
    return this.mesh.material.uniforms.uVelocity.value as THREE.Vector3;
  }

  /** @param wind world-space wind in m/s */
  step(dt: number, amount: number, wind: THREE.Vector3, focus: THREE.Vector3, camera: THREE.Camera, light: THREE.Color): void {
    const { mesh, kind, drift } = this;
    const u = mesh.material.uniforms;
    // Even a light shower has some drops; they get larger and faster as it picks up.
    mesh.geometry.instanceCount = Math.round(this.count * (kind === "rain" ? Math.pow(amount, 1.25) : amount));
    mesh.visible = mesh.geometry.instanceCount > 0;
    const v = this.velocity;
    if (kind === "rain") v.set(wind.x * 0.62, -(5.5 + 3.5 * amount), wind.z * 0.62);
    else v.set(wind.x * 0.7, -(1.05 + 0.35 * amount), wind.z * 0.7);
    drift.addScaledVector(v, dt);
    // Keep the numbers small; the boxes repeat, so nothing moves.
    if (!mesh.visible) drift.set(0, 0, 0);
    u.uAmount.value = amount;
    u.uFocus.value.copy(focus);
    camera.getWorldDirection(u.uAhead.value);
    u.uAhead.value.multiplyScalar(7).add(camera.getWorldPosition(new THREE.Vector3()));
    u.uLight.value.copy(light);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Little crowns of water where drops hit the ground. */
export class Splashes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly count: number;

  constructor(count: number, shared: PrecipitationUniforms, velocity: boolean) {
    this.count = count;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const id = new Float32Array(count);
    for (let i = 0; i < count; i++) id[i] = i;
    geometry.setAttribute("aId", new THREE.InstancedBufferAttribute(id, 1));
    const material = new THREE.ShaderMaterial({
      defines: velocity ? { CF_VELOCITY: "" } : {},
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...shared,
        uFocus: { value: new THREE.Vector3() },
        uReach: { value: 14 },
        uSlant: { value: new THREE.Vector2() },
        uLight: { value: new THREE.Color(1, 1, 1) },
      },
      fog: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aId;
        uniform float uTime;
        uniform vec3 uFocus;
        uniform float uReach;
        uniform vec2 uSlant;
        varying vec2 vUv;
        varying vec3 vInfo; // age, seed, visibility
        #include <fog_pars_vertex>
        ${HASH_GLSL}
        ${SHELTER_GLSL}
        void main() {
          vUv = position.xy;
          float clock = uTime * 3.4 + cfHash(vec2(aId, 3.0));
          float turn = mod(floor(clock), 977.0);
          vec2 r = vec2(cfHash(vec2(aId * 0.137, turn)), cfHash(vec2(turn * 0.731, aId * 0.371)));
          vec3 at = vec3(uFocus.x + (r.x - 0.5) * 2.0 * uReach, 0.0, uFocus.z + (r.y - 0.5) * 2.0 * uReach);
          vInfo = vec3(fract(clock), r.x, step(cfHash(r * 91.0), mix(0.05, 1.0, cfExposed(at, uSlant))));
          vec4 mvPosition = viewMatrix * vec4(at, 1.0);
          float full = 0.016 + 0.030 * r.y * r.y;
          float size = max(full, 0.0014 * -mvPosition.z);
          vInfo.z *= clamp(full / size, 0.12, 1.0);
          mvPosition.xy += position.xy * vec2(size, size * 1.25);
          gl_Position = projectionMatrix * mvPosition;
          if (vInfo.z < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #ifdef CF_VELOCITY
        layout(location = 1) out highp vec4 cfVelocity;
        #endif
        varying vec2 vUv;
        varying vec3 vInfo;
        uniform vec3 uLight;
        ${HASH_GLSL}
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          float t = vInfo.x;
          float a = 0.0;
          for (int i = 0; i < 6; i++) {
            float k = float(i);
            float s = cfHash(vec2(vInfo.y * 57.0, k));
            float side = (k - 2.5) / 2.5 * (0.6 + 0.5 * s);
            vec2 at = vec2(side * t * 1.1, (1.5 + s) * t - 2.7 * t * t);
            a = max(a, 1.0 - smoothstep(0.02, 0.11, length(vUv - at)));
          }
          a = max(a, (1.0 - smoothstep(0.0, 0.10, abs(length(vUv * vec2(1.0, 5.0)) - t * 0.9))) * 0.6);
          a *= (1.0 - t) * vInfo.z * 0.38;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uLight, a);
          #ifdef CF_VELOCITY
          cfVelocity = vec4(0.0);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = "Splashes";
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  step(rain: number, focus: THREE.Vector3, reach: number, slant: THREE.Vector2, light: THREE.Color): void {
    const u = this.mesh.material.uniforms;
    this.mesh.geometry.instanceCount = Math.round(this.count * Math.pow(rain, 1.2));
    this.mesh.visible = this.mesh.geometry.instanceCount > 0;
    u.uFocus.value.copy(focus);
    u.uReach.value = reach;
    u.uSlant.value.copy(slant);
    u.uLight.value.copy(light);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
