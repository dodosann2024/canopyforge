import * as THREE from "three";
import { addVelocity, type VelocityUniforms } from "../three/shaders";

export type EnvironmentId = "studio" | "outdoor";

interface Look {
  zenith: number;
  horizon: number;
  below: number;
  fog: [number, number];
  sun: [number, number];
  sky: [number, number, number];
  exposure: number;
  ground: number;
  line: number;
  lineStrength: number;
}

/** Colours are display colours; intensities are tuned for ACES. */
export const LOOKS: Record<EnvironmentId, Look> = {
  studio: {
    zenith: 0x323438,
    horizon: 0x3c3e42,
    below: 0x3c3e42,
    fog: [45, 150],
    sun: [0xfff3e2, 9.4],
    sky: [0xc4d8ea, 0x5c5a52, 2.7],
    exposure: 1.0,
    ground: 0x26282b,
    line: 0x8a8e92,
    lineStrength: 1,
  },
  outdoor: {
    zenith: 0x2a62b6,
    horizon: 0xa4b6d2,
    below: 0xa4b6d2,
    fog: [40, 190],
    sun: [0xffdf9a, 14],
    sky: [0xe6e6d2, 0xa08a4c, 3.4],
    exposure: 0.85,
    ground: 0x44474d,
    line: 0xc4bca6,
    lineStrength: 0.8,
  },
};

/**
 * Three.js mixes fog in after tone mapping when it draws straight to the screen.
 * This is the fog colour that then meets a tone-mapped sky without a seam.
 */
export function toneMapped(color: THREE.Color, exposure: number): THREE.Color {
  const k = exposure / 0.6;
  const { r, g, b } = color;
  const fit = (v: number): number => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const x = fit(k * (0.59719 * r + 0.35458 * g + 0.04823 * b));
  const y = fit(k * (0.076 * r + 0.90834 * g + 0.01566 * b));
  const z = fit(k * (0.0284 * r + 0.13383 * g + 0.83777 * b));
  const clamp = (v: number): number => Math.min(1, Math.max(0, v));
  return new THREE.Color(clamp(1.60475 * x - 0.53108 * y - 0.07367 * z), clamp(-0.10208 * x + 1.10813 * y - 0.00605 * z), clamp(-0.00327 * x - 0.07276 * y + 1.07602 * z));
}

/** Gradient sky. With `velocity` it also writes zero motion, so the background never smears. */
export function makeSky(velocity: boolean): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uBelow: { value: new THREE.Color() },
      uClouds: { value: new THREE.Vector4() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${velocity ? "layout(location = 1) out highp vec4 cfVelocity;" : ""}
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uBelow;
      varying vec3 vDir;
      #ifdef CF_CLOUDS
      uniform vec4 uClouds; // amount, drift xz
      float cfHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float cfNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(cfHash(i), cfHash(i + vec2(1.0, 0.0)), f.x), mix(cfHash(i + vec2(0.0, 1.0)), cfHash(i + 1.0), f.x), f.y);
      }
      float cfCloud(vec2 p) {
        float n = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          n += a * cfNoise(p);
          p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
          a *= 0.5;
        }
        return n;
      }
      #endif
      void main() {
        float h = normalize(vDir).y;
        vec3 c = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.75, h), 0.65));
        #ifdef CF_CLOUDS
        {
          vec3 d = normalize(vDir);
          vec2 p = d.xz / max(0.08, d.y + 0.12) * 0.75 + uClouds.yz;
          float n = cfCloud(p + 0.35 * cfCloud(p * 1.7));
          float body = smoothstep(0.25, 0.75, n);
          // Low clouds: darker bellies, lighter gaps, dissolving into haze at the horizon.
          c *= 1.0 + uClouds.x * (0.42 - body * 0.72) * smoothstep(0.02, 0.35, h);
        }
        #endif
        c = mix(c, uBelow, smoothstep(0.0, -0.05, h));
        gl_FragColor = vec4(c, 1.0);
        ${velocity ? "cfVelocity = vec4(0.0, 0.0, 1000.0, 1.0);" : ""}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

export interface Ground {
  mesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshLambertMaterial>;
  line: { value: THREE.Color };
  strength: { value: number };
}

/** Ground disc with a one-metre grid drawn unlit in the shader, so it shows through the shadow and distant lines fade instead of aliasing. */
export function makeGround(view: VelocityUniforms | null): Ground {
  const line = { value: new THREE.Color() };
  const strength = { value: 0 };
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLine = line;
    shader.uniforms.uStrength = strength;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec2 vPlace;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying vec2 vPlace;\nuniform vec3 uLine;\nuniform float uStrength;\nvoid main() {")
      .replace(
        "#include <opaque_fragment>",
        `{
          vec2 w = max(fwidth(vPlace), 1e-4);
          vec2 d = abs(fract(vPlace - 0.5) - 0.5);
          vec2 cover = clamp((0.014 + w * 0.5 - d) / w, 0.0, 1.0) * clamp(0.03 / w, 0.0, 1.0);
          vec2 fade = clamp(1.6 - w * 5.0, 0.0, 1.0);
          float grid = max(cover.x * fade.x, cover.y * fade.y);
          outgoingLight = mix(outgoingLight, uLine, grid * uStrength);
        }
        #include <opaque_fragment>`,
      );
  };
  if (view) addVelocity(material, view);
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(260, 96), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return { mesh, line, strength };
}
