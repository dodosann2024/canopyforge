import * as THREE from "three";
import { SHELTER_GLSL, type PrecipitationUniforms } from "./precipitation";

export interface GroundUniforms extends PrecipitationUniforms {
  /** Wetness, puddles, snow cover, rain. */
  uGround: THREE.IUniform<THREE.Vector4>;
  uSlant: THREE.IUniform<THREE.Vector2>;
  uSkyLow: THREE.IUniform<THREE.Color>;
  uSkyHigh: THREE.IUniform<THREE.Color>;
  /** Colour of a crown as a puddle mirrors it. */
  uCrown: THREE.IUniform<THREE.Color>;
}

const PARS = /* glsl */ `
varying vec3 cfWorld;
uniform vec4 uGround;
uniform vec2 uSlant;
uniform float uTime;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uCrown;
${SHELTER_GLSL}
float cfGroundHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cfGroundNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cfGroundHash(i), cfGroundHash(i + vec2(1.0, 0.0)), f.x), mix(cfGroundHash(i + vec2(0.0, 1.0)), cfGroundHash(i + 1.0), f.x), f.y);
}
float cfGroundRough(vec2 p) {
  return cfGroundNoise(p) * 0.5 + cfGroundNoise(p * 2.3 + 7.1) * 0.27 + cfGroundNoise(p * 5.1 + 3.3) * 0.15 + cfGroundNoise(p * 11.7) * 0.08;
}
/** Slope of the rings that drops leave on standing water. */
vec2 cfRipples(vec2 p, float rain) {
  vec2 slope = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    vec2 q = p * (layer == 0 ? 2.6 : 4.1) + float(layer) * 17.3;
    vec2 cell = floor(q);
    float clock = uTime * (1.1 + 0.3 * float(layer)) + cfGroundHash(cell);
    float turn = mod(floor(clock), 311.0);
    float t = fract(clock);
    vec2 at = 0.25 + 0.5 * vec2(cfGroundHash(cell + turn), cfGroundHash(cell + turn * 1.7 + 9.0));
    vec2 d = fract(q) - at;
    float r = length(d);
    float ring = sin((r - t * 0.5) * 55.0) * (1.0 - smoothstep(0.0, 0.10, abs(r - t * 0.5))) * (1.0 - t);
    slope += d / max(r, 1e-3) * ring * step(cfGroundHash(cell + turn * 0.37), rain * 1.2);
  }
  return slope;
}
/** Sky as a puddle sees it, with the trees standing in it. */
vec3 cfMirror(vec3 from, vec3 dir) {
  vec3 c = mix(uSkyLow, uSkyHigh, smoothstep(0.0, 0.7, dir.y));
  for (int i = 0; i < 4; i++) {
    vec4 s = uShelter[i];
    vec3 squash = vec3(1.0, s.w / uShelterHalf[i].x, 1.0);
    vec3 o = (from - s.xyz) * squash;
    vec3 d = normalize(dir * squash);
    float b = dot(o, d);
    float miss = sqrt(max(0.0, dot(o, o) - b * b)) / s.w;
    float ragged = miss + (cfGroundRough(dir.xz * 14.0 + dir.y * 9.0) - 0.5) * 0.7;
    float trunk = 1.0 - smoothstep(0.02, 0.05, length(cross(vec3(from.x - s.x, 0.0, from.z - s.z), normalize(vec3(dir.x, 0.0, dir.z)))) / s.w);
    c = mix(c, uCrown, step(b, 0.0) * max((1.0 - smoothstep(0.78, 1.0, ragged)) * 0.85 * (0.3 + 0.7 * uShelterHalf[i].y), trunk * step(dir.y, 0.5)));
  }
  return c;
}
float cfPool = 0.0;
float cfLying = 0.0;
`;

const SURFACE = /* glsl */ `
{
  vec2 at = cfWorld.xz;
  float dist = length(vViewPosition);
  float rough = cfGroundRough(at * 0.42);
  float grain = cfGroundRough(at * 2.7 + 11.0);
  float exposed = cfExposed(cfWorld + vec3(0.0, 0.01, 0.0), uSlant);
  // It takes longer to get wet under the crown, and the first drops leave spots.
  float need = (1.0 - exposed) * 0.35 + grain * 0.3;
  float wet = smoothstep(need, need + 0.32, uGround.x * 1.3);
  cfPool = smoothstep(0.0, 0.13, uGround.y * 0.56 * mix(0.8, 1.0, exposed) - rough + 0.02) * (1.0 - smoothstep(30.0, 90.0, dist));
  float depthOf = uGround.z * mix(0.62, 1.0, exposed);
  float line = rough * 0.6 + grain * 0.4;
  cfLying = smoothstep(line - 0.10, line + 0.14, depthOf * 1.5 - 0.08) * smoothstep(0.0, 0.08, uGround.z);
  diffuseColor.rgb *= mix(1.0, 0.6, wet);
  diffuseColor.rgb *= mix(1.0, 0.55, cfPool);
  vec3 snow = vec3(0.79, 0.84, 0.92) * (0.93 + 0.12 * grain);
  diffuseColor.rgb = mix(diffuseColor.rgb, snow, cfLying);
}
`;

const BUMPS = /* glsl */ `
#include <normal_fragment_maps>
{
  // Snow lies in soft swells, thicker where it settled first.
  vec2 at = cfWorld.xz;
  float e = 0.06;
  float h0 = cfGroundRough(at * 0.9);
  vec2 slope = vec2(cfGroundRough((at + vec2(e, 0.0)) * 0.9) - h0, cfGroundRough((at + vec2(0.0, e)) * 0.9) - h0) / e;
  vec3 bumped = normalize((viewMatrix * vec4(-slope.x * 0.55, 1.0, -slope.y * 0.55, 0.0)).xyz);
  normal = normalize(mix(normal, bumped, cfLying * (1.0 - smoothstep(12.0, 50.0, length(vViewPosition)))));
}
`;

const MIRROR = /* glsl */ `
{
  float dist = length(vViewPosition);
  vec3 toEye = normalize(cameraPosition - cfWorld);
  float calm = 1.0 - smoothstep(8.0, 34.0, dist);
  vec2 slope = cfRipples(cfWorld.xz, uGround.w) * 0.16 * calm;
  slope += (vec2(cfGroundNoise(cfWorld.xz * 3.0 + uTime * 1.3), cfGroundNoise(cfWorld.zx * 3.0 - uTime * 1.1)) - 0.5) * 0.02;
  vec3 up = normalize(vec3(slope.x, 1.0, slope.y));
  float fresnel = 0.03 + 0.97 * pow(1.0 - saturate(dot(up, toEye)), 5.0);
  vec3 dir = reflect(-toEye, up);
  dir.y = abs(dir.y);
  vec3 seen = cfMirror(cfWorld, normalize(dir));
  outgoingLight = mix(outgoingLight, seen, cfPool * (1.0 - cfLying) * min(1.0, fresnel * 1.5 + 0.10));
  // Damp ground only catches a dull sheen at grazing angles.
  outgoingLight += uSkyLow * uGround.x * (1.0 - cfPool) * (1.0 - cfLying) * pow(1.0 - saturate(toEye.y), 6.0) * 0.16;
}
#include <opaque_fragment>
`;

/**
 * Add rain, puddles and snow to the material of a ground plane. Works with any
 * lit built-in material; the ground should be roughly level.
 */
export function dressGround(material: THREE.Material, uniforms: GroundUniforms): void {
  if (material.defines && "CF_GROUND" in material.defines) return;
  const inner = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 cfWorld;\nvoid main() {")
      .replace("#include <project_vertex>", "#include <project_vertex>\ncfWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${PARS}\nvoid main() {`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${SURFACE}`)
      .replace("#include <normal_fragment_maps>", BUMPS)
      .replace("#include <opaque_fragment>", MIRROR);
  };
  material.customProgramCacheKey = () => `${key}-cf-ground`;
  material.defines = { ...material.defines, CF_GROUND: "" };
  material.needsUpdate = true;
}
