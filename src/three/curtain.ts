import * as THREE from "three";
import type { Fall } from "./precipitation";

/**
 * Rain or snow too far away to draw drop by drop: two upright walls around the
 * camera, one in front of the scene and one behind it, that carry fine falling
 * streaks or specks and drifting veils of haze.
 */
export class Curtain {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private fallen = 0;
  private readonly kind: Fall;

  constructor(kind: Fall, layers: number, velocity: boolean) {
    this.kind = kind;
    const position: number[] = [];
    const index: number[] = [];
    const SIDES = 40;
    // The far wall comes first, so the near one blends over it.
    for (const shell of [1, 0]) {
      const base = position.length / 3;
      for (let i = 0; i <= SIDES; i++) for (const y of [0, 1]) position.push((i / SIDES) * Math.PI * 2, y, shell);
      for (let i = 0; i < SIDES; i++) {
        const a = base + i * 2;
        index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    const material = new THREE.ShaderMaterial({
      defines: { CF_LAYERS: layers, ...(kind === "rain" ? { CF_RAIN: "" } : {}), ...(velocity ? { CF_VELOCITY: "" } : {}) },
      uniforms: {
        uEye: { value: new THREE.Vector3() },
        uRadii: { value: new THREE.Vector2(20, 70) },
        uSlant: { value: new THREE.Vector2() },
        uFallen: { value: 0 },
        uAmount: { value: 0 },
        uLight: { value: new THREE.Color(1, 1, 1) },
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform vec3 uEye;
        uniform vec2 uRadii;
        varying vec3 vAt;
        varying float vShell;
        void main() {
          float r = mix(uRadii.x, uRadii.y, position.z);
          vAt = vec3(cos(position.x) * r + uEye.x, position.y * r * 0.9, sin(position.x) * r + uEye.z);
          vShell = position.z;
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        #ifdef CF_VELOCITY
        layout(location = 1) out highp vec4 cfVelocity;
        #endif
        uniform vec3 uEye;
        uniform vec2 uRadii;
        uniform vec2 uSlant;
        uniform float uFallen;
        uniform float uAmount;
        uniform vec3 uLight;
        varying vec3 vAt;
        varying float vShell;
        float cfHash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float cfNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(cfHash(i), cfHash(i + vec2(1.0, 0.0)), f.x), mix(cfHash(i + vec2(0.0, 1.0)), cfHash(i + 1.0), f.x), f.y);
        }
        void main() {
          float radius = vShell > 0.5 ? uRadii.y : uRadii.x;
          vec2 out2 = normalize(vAt.xz - uEye.xz);
          float shear = dot(uSlant, vec2(-out2.y, out2.x));
          float around = 6.2832 * radius;
          float u = atan(out2.y, out2.x) * radius + shear * vAt.y;
          float marks = 0.0;
          for (int k = 0; k < CF_LAYERS; k++) {
            #ifdef CF_RAIN
              float wide = (0.0045 + 0.002 * float(k)) * radius;
              float tall = 0.10 * radius * (1.0 + float(k) * 0.4);
            #else
              float wide = (0.016 + 0.007 * float(k)) * radius;
              float tall = wide;
            #endif
            float columns = floor(around / wide);
            float c = (u / around + 0.5) * columns;
            float column = mod(floor(c), columns) + float(k) * 531.0;
            float v = (vAt.y + uFallen * (0.85 + 0.3 * cfHash(vec2(column, 3.0)))) / tall + cfHash(vec2(column, 7.0)) * 37.0;
            vec2 cell = vec2(column, mod(floor(v), 4093.0));
            float r = cfHash(cell);
            float on = step(cfHash(cell + 0.5), 0.25 + 0.6 * uAmount);
            #ifdef CF_RAIN
              float s = (fract(v) - r * 0.5) / (0.16 + 0.34 * r * uAmount);
              float across = 2.0 * fract(c) - 1.0;
              marks += on * max(0.0, 1.0 - across * across) * max(0.0, 4.0 * s * (1.0 - s)) * step(0.0, s) * (0.4 + 0.6 * r);
            #else
              vec2 d = vec2(fract(c), fract(v)) - (0.3 + 0.4 * vec2(r, cfHash(cell + 1.5)));
              // The columns lean with the wind, the flakes in them do not.
              d.x -= clamp(shear, -2.2, 2.2) * d.y;
              // Many fine specks, few large ones.
              float size = 0.022 + 0.062 * r * r * r;
              marks += on * (1.0 - smoothstep(size * 0.3, size, length(d))) * (0.35 + 0.65 * cfHash(cell + 2.5));
            #endif
          }
          // Squalls: denser sheets that wander past.
          float veil = cfNoise(out2 * 5.0 + vec2(shear * vAt.y * 1.4 / radius - uFallen * 0.012, vAt.y / radius * 1.3 + vShell * 9.0));
          veil = smoothstep(0.25, 0.85, veil);
          #ifdef CF_RAIN
            float haze = uAmount * uAmount * (0.05 + 0.20 * veil) * mix(0.22, 1.0, vShell);
            float a = haze + marks * (0.45 + 0.55 * veil) * mix(0.02, 0.13, uAmount);
          #else
            float a = uAmount * (0.02 + 0.07 * veil) * mix(0.4, 1.0, vShell) + marks * 0.5 * uAmount;
          #endif
          float h = vAt.y / radius;
          a *= smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.45, 0.85, h));
          if (a < 0.003) discard;
          gl_FragColor = vec4(uLight, a);
          #ifdef CF_VELOCITY
          cfVelocity = vec4(0.0);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = kind === "rain" ? "RainCurtain" : "SnowCurtain";
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  /** @param velocity how the drops or flakes near the camera move, m/s */
  step(dt: number, amount: number, velocity: THREE.Vector3, focus: THREE.Vector3, camera: THREE.Camera, light: THREE.Color): void {
    const { mesh } = this;
    mesh.visible = amount > (this.kind === "rain" ? 0.12 : 0.02);
    if (!mesh.visible) return;
    const u = mesh.material.uniforms;
    this.fallen = (this.fallen - velocity.y * dt) % 100000;
    const eye = camera.getWorldPosition(u.uEye.value as THREE.Vector3);
    const away = Math.min(90, Math.max(8, Math.hypot(eye.x - focus.x, eye.z - focus.z)));
    u.uRadii.value.set(away * 0.55, away * 1.7);
    u.uSlant.value.set(velocity.x, velocity.z).divideScalar(Math.max(0.1, -velocity.y));
    u.uFallen.value = this.fallen;
    u.uAmount.value = amount;
    u.uLight.value.copy(light);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
