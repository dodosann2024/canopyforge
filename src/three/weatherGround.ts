import * as THREE from "three";
import { SHELTER_GLSL, type PrecipitationUniforms } from "./precipitation";
import { RELIEF_TILE, SNOW_DEPTH } from "./relief";
import { addVelocity, type VelocityUniforms } from "./shaders";

export interface GroundUniforms extends PrecipitationUniforms {
  /** Wetness, puddles, snow cover, rain. */
  uGround: THREE.IUniform<THREE.Vector4>;
  uSlant: THREE.IUniform<THREE.Vector2>;
  uSkyLow: THREE.IUniform<THREE.Color>;
  uSkyHigh: THREE.IUniform<THREE.Color>;
  /** Colour of a crown as a puddle mirrors it when the scene is not drawn for reflections. */
  uCrown: THREE.IUniform<THREE.Color>;
  /** See `reliefData`. */
  uRelief: THREE.IUniform<THREE.Texture>;
  uMirror: THREE.IUniform<THREE.Texture | null>;
  uMirrorMatrix: THREE.IUniform<THREE.Matrix4>;
}

/** Height of the snow banked up against a tree, in radii of its foot. */
const BANK = "0.66";

/** Shared by the ground and the snow that rises from it, so both agree where snow lies. */
const DEPTH_GLSL = /* glsl */ `
uniform vec4 uGround;
uniform vec2 uSlant;
uniform highp sampler2D uRelief;
${SHELTER_GLSL}
/** Snow depth in metres. Below zero the ground is bare. */
float cfSnowDepth(vec2 p, float drift, float exposed) {
  float amount = uGround.z * mix(0.7, 1.0, exposed);
  // Only the very first and the very last snow lies in patches. After that it is one cover that drifts.
  float open = 1.0 - amount;
  float cover = amount - 0.3 * (1.0 - drift) * open * open * open * open - 0.015;
  float depth = cover * ${SNOW_DEPTH.toFixed(3)} * (0.45 + 1.1 * drift);
  // It banks up against the foot of a tree.
  for (int i = 0; i < CF_SHELTERS; i++) {
    float d = distance(p, uFoot[i].xy) / max(0.05, uFoot[i].z);
    depth += max(0.0, cover) * ${BANK} * uFoot[i].z * exp(-d * d * 0.16);
  }
  return depth;
}
`;

const PARS = /* glsl */ `
varying vec3 cfWorld;
uniform float uTime;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uCrown;
${DEPTH_GLSL}
float cfGroundHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 cfRelief(vec2 p) { return texture2D(uRelief, p / ${RELIEF_TILE.toFixed(1)}).rgb; }
/** Slope of the rings that drops leave on standing water. */
vec2 cfRipples(vec2 p, float rain) {
  vec2 slope = vec2(0.0);
  for (int layer = 0; layer < 3; layer++) {
    float k = float(layer);
    vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p * (2.0 + k * 0.8) + k * 17.3;
    vec2 cell = floor(q);
    float clock = uTime * (1.0 + 0.35 * k) + cfGroundHash(cell) * 7.0;
    float turn = mod(floor(clock), 311.0);
    float t = fract(clock);
    vec2 at = 0.3 + 0.4 * vec2(cfGroundHash(cell + turn), cfGroundHash(cell + turn * 1.7 + 9.0));
    vec2 d = fract(q) - at;
    float r = length(d);
    float front = t * 0.34;
    // A short train of waves behind the front, fading as the ring widens.
    float train = smoothstep(front + 0.02, front, r) * smoothstep(front - 0.24, front - 0.02, r);
    slope += d / max(r, 1e-3) * sin((r - front) * 40.0) * train * (1.0 - t) * step(cfGroundHash(cell + turn * 0.37), rain * 1.1);
  }
  return slope;
}
#ifdef CF_MIRROR
uniform sampler2D uMirror;
uniform mat4 uMirrorMatrix;
/** What the water shows: the scene from below, pulled apart by the waves. */
vec3 cfMirror(vec2 slope, vec3 toEye, float rough) {
  vec4 at = uMirrorMatrix * vec4(cfWorld.x, 0.0, cfWorld.z, 1.0);
  vec2 uv = at.xy / at.w;
  vec2 away = normalize(-toEye.xz + 1e-5);
  vec2 shift = clamp(vec2(dot(slope, vec2(-away.y, away.x)) * 0.8, dot(slope, away) * 2.4), -0.16, 0.16);
  vec3 sum = vec3(0.0);
  // Small waves smear a reflection mostly up and down.
  for (int i = 0; i < 4; i++) {
    vec2 tap = uv + shift + vec2(0.0, (float(i) - 1.5) * 0.016 * rough);
    sum += textureLod(uMirror, clamp(tap, 0.002, 0.998), rough * 2.4).rgb;
  }
  return sum * 0.25;
}
#else
/** Sky as a puddle sees it, with rough shapes for the trees standing in it. */
vec3 cfMirror(vec2 slope, vec3 toEye, float rough) {
  vec3 dir = reflect(-toEye, normalize(vec3(slope.x, 1.0, slope.y)));
  dir = normalize(vec3(dir.x, abs(dir.y), dir.z));
  vec3 c = mix(uSkyLow, uSkyHigh, smoothstep(0.0, 0.7, dir.y));
  for (int i = 0; i < CF_SHELTERS; i++) {
    vec4 s = uShelter[i];
    vec3 squash = vec3(1.0, s.w / uShelterHalf[i].x, 1.0);
    vec3 o = (cfWorld - s.xyz) * squash;
    vec3 d = normalize(dir * squash);
    float b = dot(o, d);
    float miss = sqrt(max(0.0, dot(o, o) - b * b)) / s.w;
    float ragged = miss + (texture2D(uRelief, dir.xz * 0.9 + dir.y).g - 0.5) * 0.5;
    float trunk = 1.0 - smoothstep(0.02, 0.05, length(cross(vec3(cfWorld.x - s.x, 0.0, cfWorld.z - s.z), normalize(vec3(dir.x, 0.0, dir.z)))) / s.w);
    c = mix(c, uCrown, step(b, 0.0) * max((1.0 - smoothstep(0.78, 1.0, ragged)) * 0.85 * (0.3 + 0.7 * uShelterHalf[i].y), trunk * step(dir.y, 0.5)));
  }
  return c;
}
#endif
float cfPool = 0.0;
float cfFilm = 0.0;
float cfLying = 0.0;
`;

const SURFACE = /* glsl */ `
{
  vec2 at = cfWorld.xz;
  vec3 relief = cfRelief(at);
  float grain = relief.g;
  float exposed = cfExposed(vec3(at.x, 0.01, at.y), uSlant);
  float depth = cfSnowDepth(at, relief.b, exposed);
  // A thin cover lets what stands on the ground look through.
  cfLying = smoothstep(-0.01, 0.045, depth + (grain - 0.5) * 0.05) * step(1e-4, uGround.z);
#ifndef CF_DRIFT
  // It takes longer to get wet under the crown, and the first drops leave spots.
  float need = (1.0 - exposed) * 0.35 + grain * 0.3;
  float wet = smoothstep(need, need + 0.32, uGround.x * 1.3);
  // Water rises in the hollows. A second, wider look at the relief keeps the pattern from repeating.
  float level = uGround.y * 0.50 * mix(0.85, 1.0, exposed) - 0.22;
  float hollow = relief.r + (texture2D(uRelief, at.yx / 67.0).r - 0.5) * 0.36 + (texture2D(uRelief, at / 7.3).r - 0.5) * 0.10 + (grain - 0.5) * 0.09;
  float water = (level - hollow) * step(1e-4, uGround.y);
  float dist = length(vViewPosition);
  // Mud and pebbles stick out of the shallows, so the rim thins out instead of ending in a line.
  cfPool = smoothstep(0.0, 0.11, water + (texture2D(uRelief, at / 3.1).g - 0.5) * 0.05) * smoothstep(0.0, 0.02, water) * (1.0 - smoothstep(26.0, 85.0, dist));
  // Around a puddle the soil is soaked, dark and a little shiny.
  cfFilm = max(cfPool, smoothstep(-0.17, 0.0, water) * smoothstep(0.0, 0.12, uGround.y) * 0.9);
  diffuseColor.rgb *= mix(1.0, 0.62, wet);
  diffuseColor.rgb *= mix(1.0, 0.5, cfFilm);
  // Deep water swallows the ground below it.
  diffuseColor.rgb *= mix(1.0, 0.55, cfPool * smoothstep(0.0, 0.16, water));
#endif
  // Hollows between the drifts see less of the sky and are bluer.
  vec3 snow = mix(vec3(0.56, 0.64, 0.77), vec3(0.78, 0.82, 0.885), smoothstep(0.15, 0.7, relief.b)) * (0.95 + 0.07 * grain);
  diffuseColor.rgb = mix(diffuseColor.rgb, snow, cfLying);
}
`;

const BUMPS = /* glsl */ `
#include <normal_fragment_maps>
if (cfLying > 0.0) {
  vec2 at = cfWorld.xz;
  float dist = length(vViewPosition);
  float e = 0.12;
  vec3 h0 = cfRelief(at);
  vec3 hx = cfRelief(at + vec2(e, 0.0)) - h0;
  vec3 hz = cfRelief(at + vec2(0.0, e)) - h0;
  // Drifts, then a faint crust close up.
  vec2 slope = vec2(hx.b, hz.b) / e * 0.9 * min(1.0, uGround.z * 2.0) + vec2(hx.g, hz.g) / e * 0.028 * (1.0 - smoothstep(4.0, 22.0, dist));
  for (int i = 0; i < CF_SHELTERS; i++) {
    vec2 d = at - uFoot[i].xy;
    float r2 = dot(d, d) / max(0.0025, uFoot[i].z * uFoot[i].z);
    slope -= d / max(0.05, uFoot[i].z) * 0.32 * ${BANK} * exp(-r2 * 0.16) * uGround.z;
  }
  vec3 bumped = normalize((viewMatrix * vec4(-slope.x, 1.0, -slope.y, 0.0)).xyz);
  normal = normalize(mix(normal, bumped, cfLying));
}
`;

const MIRROR = /* glsl */ `
#ifndef CF_DRIFT
{
  float dist = length(vViewPosition);
  vec3 toEye = normalize(cameraPosition - cfWorld);
  float bare = 1.0 - cfLying;
  if (cfPool * bare > 0.003) {
    float near = 1.0 - smoothstep(9.0, 26.0, dist);
    vec2 slope = near > 0.0 ? cfRipples(cfWorld.xz, uGround.w) * 0.13 * near : vec2(0.0);
    // Wind and drops too small to draw keep the surface moving.
    vec2 fine = texture2D(uRelief, cfWorld.xz * 0.19 + uTime * vec2(0.021, 0.013)).rg - texture2D(uRelief, cfWorld.zx * 0.23 - uTime * vec2(0.017, 0.024)).rg;
    slope += fine * (0.006 + 0.016 * uGround.w);
    float facing = saturate(dot(normalize(vec3(slope.x, 1.0, slope.y)), toEye));
    float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
    vec3 seen = cfMirror(slope, toEye, 0.12 + 0.5 * uGround.w * mix(1.0, 0.55, near));
    // An overcast sky is brighter overhead, so the side of a wave that leans toward the eye mirrors more light.
    seen *= clamp(1.0 + dot(slope, normalize(toEye.xz + 1e-5)) * 5.0, 0.55, 1.6);
    // Far off, the waves are too small to see. They mix dark water and mud into the pale horizon.
    float far = smoothstep(10.0, 45.0, dist);
    outgoingLight = mix(outgoingLight, seen * mix(1.0, 0.72, far), cfPool * bare * min(mix(0.85, 0.42, far), fresnel * 0.92 + 0.03));
  }
  // Damp ground only catches a dull sheen at grazing angles.
  outgoingLight += uSkyLow * (uGround.x * 0.5 + cfFilm) * (1.0 - cfPool) * bare * pow(1.0 - saturate(toEye.y), 6.0) * 0.12;
}
#endif
#include <opaque_fragment>
`;

const undress = new WeakMap<THREE.Material, () => void>();
/** How often a material was dressed. */
const turns = new WeakMap<THREE.Material, number>();

/**
 * Add rain, puddles and snow to the material of a ground plane. Works with any
 * lit built-in material; the ground should be roughly level and at height 0.
 */
export function dressGround(material: THREE.Material, uniforms: GroundUniforms): void {
  if (material.defines && "CF_GROUND" in material.defines) return;
  const inner = material.onBeforeCompile;
  const innerKey = material.customProgramCacheKey;
  const key = material.customProgramCacheKey();
  // three.js keeps the uniforms of a program it already knows, so every further weather needs a program of its own.
  const turn = (turns.get(material) ?? 0) + 1;
  turns.set(material, turn);
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    const drift = "CF_DRIFT" in material.defines!;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `varying vec3 cfWorld;\n${drift ? DEPTH_GLSL : ""}\nvoid main() {`)
      .replace("#include <project_vertex>", `${drift ? RAISE : ""}\n#include <project_vertex>\ncfWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    if (drift) shader.vertexShader = shader.vertexShader.replace("vec4 cfAt = vec4(position, 1.0);", "vec4 cfAt = vec4(transformed, 1.0);");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${PARS}\nvoid main() {`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${SURFACE}`)
      .replace("#include <normal_fragment_maps>", BUMPS)
      .replace("#include <opaque_fragment>", MIRROR);
  };
  material.customProgramCacheKey = () => `${key}-cf-ground${turn > 1 ? turn : ""}`;
  material.defines = { ...material.defines, CF_GROUND: "" };
  material.needsUpdate = true;
  undress.set(material, () => {
    material.onBeforeCompile = inner;
    material.customProgramCacheKey = innerKey;
    const { CF_GROUND: _, CF_MIRROR: __, ...defines } = material.defines!;
    material.defines = defines;
    material.needsUpdate = true;
  });
}

/** Undo `dressGround`. */
export function undressGround(material: THREE.Material): void {
  undress.get(material)?.();
  undress.delete(material);
}

/** Lift the snow to its depth. Where there is none it stays hidden below the ground. */
const RAISE = /* glsl */ `
{
  vec2 at = (modelMatrix * vec4(transformed, 1.0)).xz;
  float depth = cfSnowDepth(at, textureLod(uRelief, at / ${RELIEF_TILE.toFixed(1)}, 1.0).b, cfExposed(vec3(at.x, 0.01, at.y), uSlant));
  transformed.y = depth * smoothstep(1.0, 0.7, length(position.xz) / CF_REACH) - 0.012;
}
`;

/** Radius of the raised snow in metres. Farther out only its colour shows. */
const REACH = 48;

/** Snow lying on the ground with real depth: a disc that is fine in the middle and coarse toward its rim. */
export function makeSnowBlanket(uniforms: GroundUniforms, rings: number, view: VelocityUniforms | null): THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  const sides = Math.round(rings * 1.5);
  const position: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    const radius = REACH * (0.22 * t + 0.78 * t * t * t);
    for (let s = 0; s < sides; s++) {
      const a = ((s + (r % 2) * 0.5) / sides) * Math.PI * 2;
      position.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      const here = 1 + (r - 1) * sides + s;
      const next = 1 + (r - 1) * sides + ((s + 1) % sides);
      if (r === 1) index.push(0, next, here);
      else {
        const inner = here - sides;
        const innerNext = next - sides;
        if (r % 2) index.push(inner, innerNext, here, innerNext, next, here);
        else index.push(inner, next, here, inner, innerNext, next);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(index);
  const material = new THREE.MeshLambertMaterial();
  material.defines = { CF_DRIFT: "", CF_REACH: REACH.toFixed(1) };
  if (view) addVelocity(material, view);
  dressGround(material, uniforms);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "SnowBlanket";
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.visible = false;
  return mesh;
}
