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
    sun: [0xfff3e2, 8.8],
    sky: [0xc4d8ea, 0x5c5a52, 2.5],
    exposure: 1.0,
    ground: 0x26282b,
    line: 0x8a8e92,
    lineStrength: 1,
  },
  outdoor: {
    zenith: 0x3d6fb4,
    horizon: 0xa3b1bd,
    below: 0xa3b1bd,
    fog: [40, 190],
    sun: [0xffe4b0, 10.5],
    sky: [0xdfe6e6, 0x8a7a55, 2.7],
    exposure: 0.85,
    ground: 0x56575a,
    line: 0xc4bca6,
    lineStrength: 0.8,
  },
};

/** Gradient sky. Writes zero velocity so the background never smears. */
export function makeSky(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uBelow: { value: new THREE.Color() },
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
      layout(location = 1) out highp vec4 cfVelocity;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uBelow;
      varying vec3 vDir;
      void main() {
        float h = normalize(vDir).y;
        vec3 c = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.75, h), 0.65));
        c = mix(c, uBelow, smoothstep(0.0, -0.05, h));
        gl_FragColor = vec4(c, 1.0);
        cfVelocity = vec4(0.0, 0.0, 1000.0, 1.0);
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
export function makeGround(view: VelocityUniforms): Ground {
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
  addVelocity(material, view);
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(260, 96), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return { mesh, line, strength };
}
