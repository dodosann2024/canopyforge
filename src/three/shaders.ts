import * as THREE from "three";
import { TWIG } from "../core/sway";

/** Texels per row in the joint and twig textures. */
export const RIG_TEXTURE_WIDTH = 512;

const float = (x: number): string => x.toFixed(5);

/** Shared by wood, leaves and their shadow passes. Mirrors SwaySolver.pointAt. */
const RIG_PARS = /* glsl */ `
uniform highp sampler2D cfJoints;
uniform highp sampler2D cfJointsBefore;
uniform highp sampler2D cfTwigs;
uniform vec4 cfClock; // flow, previous flow, year, age
uniform vec3 cfWind;

ivec2 cfTexel(int i) { return ivec2(i % ${RIG_TEXTURE_WIDTH}, i / ${RIG_TEXTURE_WIDTH}); }

vec3 cfTurn(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

vec3 cfSpin(vec3 v, vec3 k, float a) {
  float c = cos(a);
  return v * c + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - c);
}

struct CfPose { vec4 q; vec4 t; float flow; };

CfPose cfPoseNow(int joint) {
  return CfPose(texelFetch(cfJoints, cfTexel(joint * 2), 0), texelFetch(cfJoints, cfTexel(joint * 2 + 1), 0), cfClock.x);
}
CfPose cfPoseBefore(int joint) {
  return CfPose(texelFetch(cfJointsBefore, cfTexel(joint * 2), 0), texelFetch(cfJointsBefore, cfTexel(joint * 2 + 1), 0), cfClock.y);
}

/**
 * Rest space to tree space. The centre decides how far along the twig a vertex
 * sits, so a ring of bark or a whole leaf turns as one rigid piece.
 */
void cfBend(CfPose pose, int twig, vec3 centre, inout vec3 p, inout vec3 n, inout vec3 o) {
  if (twig > 0) {
    vec4 a = texelFetch(cfTwigs, cfTexel(twig * 2), 0);
    vec4 b = texelFetch(cfTwigs, cfTexel(twig * 2 + 1), 0);
    float u = pose.t.w;
    vec3 wind = cfTurn(vec4(-pose.q.xyz, pose.q.w), cfWind);
    vec3 axis = normalize(cross(b.xyz, wind) + vec3(1e-4, 0.0, 0.0));
    float open = acos(clamp(dot(b.xyz, wind), -1.0, 1.0));
    float load = 1.0 - exp(-u * u * ${float(TWIG.flex)});
    float amp = min(${float(TWIG.whipMax)}, u * ${float(TWIG.whip)});
    float beat = pose.flow * 9.0;
    float s = min(1.0, distance(centre, a.xyz) / a.w);
    float angle = s * (open * load * ${float(TWIG.stream)} + amp * (sin(beat + b.w) + 0.45 * sin(beat * 1.83 + b.w * 2.7)));
    float sway = s * amp * 0.7 * sin(beat * 0.77 + b.w * 1.9);
    vec3 side = cross(axis, b.xyz);
    // A rod bent to constant curvature: its points lie on a chord at half the bend,
    // shortened by sinc, while the piece itself turns by the whole bend. Keeps lengths.
    float h = angle * 0.5;
    float chord = abs(h) < 1e-3 ? 1.0 : sin(h) / h;
    p = a.xyz + cfSpin(cfSpin(centre - a.xyz, axis, h), side, sway * 0.5) * chord + cfSpin(cfSpin(p - centre, axis, angle), side, sway);
    n = cfSpin(cfSpin(n, axis, angle), side, sway);
    o = cfSpin(o, axis, angle * 0.5);
  }
  p = cfTurn(pose.q, p) + pose.t.xyz;
  n = cfTurn(pose.q, n);
  o = cfTurn(pose.q, o);
}
`;

const WOOD_PARS = /* glsl */ `
attribute vec4 cfCentre; // ring centre, joint
attribute vec4 cfFrom;   // previous ring centre, birth
attribute vec4 cfMeta;   // previous ring birth, twig, death, light
varying vec4 cfVar;      // light, radius, height, unused

void cfVertex(bool before, out vec3 p, out vec3 n, out vec3 o) {
  float year = cfClock.z;
  float grown = clamp((year - cfMeta.x) / max(cfFrom.w - cfMeta.x, 1e-3), 0.0, 1.0);
  float thick = year <= cfFrom.w ? 0.0 : pow(min(1.0, (year - cfFrom.w) / max(0.5, cfClock.w - cfFrom.w)), 1.15);
  thick *= 1.0 - smoothstep(cfMeta.z, cfMeta.z + 0.7, year);
  vec3 centre = mix(cfFrom.xyz, cfCentre.xyz, grown);
  p = centre + (position - cfCentre.xyz) * thick;
  n = normal;
  o = normal;
  int joint = int(cfCentre.w + 0.5);
  CfPose pose;
  if (before) pose = cfPoseBefore(joint); else pose = cfPoseNow(joint);
  cfBend(pose, int(cfMeta.y + 0.5), centre, p, n, o);
  cfVar = vec4(cfMeta.w, length(position - cfCentre.xyz), cfCentre.y, 0.0);
}
`;

const LEAF_PARS = /* glsl */ `
attribute vec4 cfHinge;  // where the leaf joins its stalk, leaf index (-1 for the stalk itself)
attribute vec3 cfBlade;  // direction of the midrib
attribute vec4 iPlace;   // shoot position, scale
attribute vec4 iTurn;    // shoot orientation
attribute vec4 iRef;     // joint, twig, phase, light
attribute vec4 iLife;    // birth, death, attached-leaf bits, unused
attribute vec3 iOut;     // outward normal of the foliage mass
varying vec4 cfVar;      // light, random, is leaf, random 2
varying vec3 cfOut;

void cfVertex(bool before, out vec3 p, out vec3 n, out vec3 o) {
  float year = cfClock.z;
  float id = cfHinge.w;
  float seed = fract(iRef.z * 0.731 + max(id, 0.0) * 0.6180);
  float open = smoothstep(iLife.x, iLife.x + 0.8, year) * (1.0 - smoothstep(iLife.y, iLife.y + 0.6, year));
  float size = iPlace.w * open;
  bool leaf = id >= 0.0;
  bool kept = !leaf || mod(floor(iLife.z / exp2(id)), 2.0) > 0.5;
  vec3 hinge = iPlace.xyz + cfTurn(iTurn, cfHinge.xyz * size);
  p = iPlace.xyz + cfTurn(iTurn, position * size);
  n = cfTurn(iTurn, normal);
  o = iOut;
  if (!kept) p = hinge;
  int joint = int(iRef.x + 0.5);
  CfPose pose;
  if (before) pose = cfPoseBefore(joint); else pose = cfPoseNow(joint);
  if (leaf && kept) {
    vec3 blade = cfTurn(iTurn, cfBlade);
    vec3 wind = cfTurn(vec4(-pose.q.xyz, pose.q.w), cfWind);
    float u = pose.t.w;
    vec3 side = normalize(cross(blade, wind) + vec3(0.0, 1e-4, 0.0));
    float phase = iRef.z * 6.2832 + id * 2.4;
    float beat = pose.flow * (15.0 + seed * 9.0);
    float amp = min(0.62, 0.035 * min(1.0, u) + u * 0.03);
    float load = 1.0 - exp(-u * u * 0.0045);
    float fold = acos(clamp(dot(blade, wind), -1.0, 1.0)) * load * 0.72;
    float flap = fold + amp * 0.55 * sin(beat + phase);
    float roll = amp * (sin(beat * 1.31 + phase * 1.7) + 0.4 * sin(beat * 2.3 + phase));
    vec3 d = cfSpin(cfSpin(p - hinge, blade, roll), side, flap);
    p = hinge + d;
    n = cfSpin(cfSpin(n, blade, roll), side, flap);
  }
  cfBend(pose, int(iRef.y + 0.5), hinge, p, n, o);
  cfVar = vec4(iRef.w, seed, leaf ? 1.0 : 0.0, fract(seed * 7.31 + iRef.z));
}
`;

export interface RigUniforms {
  cfJoints: THREE.IUniform<THREE.Texture>;
  cfJointsBefore: THREE.IUniform<THREE.Texture>;
  cfTwigs: THREE.IUniform<THREE.Texture>;
  cfClock: THREE.IUniform<THREE.Vector4>;
  cfWind: THREE.IUniform<THREE.Vector3>;
}

export interface LookUniforms {
  /** 0 summer, 1 late autumn. */
  cfSeason: THREE.IUniform<number>;
  cfLeafColor: THREE.IUniform<THREE.Color>;
  cfLeafThrough: THREE.IUniform<THREE.Color>;
  /** 1 shows bare wood in a plain tone. */
  cfPlain: THREE.IUniform<number>;
}

/** Camera data for screen-space velocity. Shared with whatever blurs the frame. */
export interface VelocityUniforms {
  cfViewBefore: THREE.IUniform<THREE.Matrix4>;
}

type Shader = THREE.WebGLProgramParametersWithUniforms;

function replace(source: string, find: string, put: string): string {
  if (!source.includes(find)) throw new Error(`CanopyForge: shader chunk ${find} not found in this three.js version`);
  return source.replace(find, put);
}

const VELOCITY_VERTEX_PARS = /* glsl */ `
uniform mat4 cfViewBefore;
varying vec4 cfClipNow;
varying vec4 cfClipBefore;
`;

const VELOCITY_FRAGMENT_PARS = /* glsl */ `
layout(location = 1) out highp vec4 cfVelocity;
varying vec4 cfClipNow;
varying vec4 cfClipBefore;
`;

const VELOCITY_FRAGMENT = /* glsl */ `
cfVelocity = vec4((cfClipNow.xy / cfClipNow.w - cfClipBefore.xy / cfClipBefore.w) * 0.5, cfClipNow.w, 1.0);
`;

/** Add a velocity output to any built-in material that moves rigidly. */
export function addVelocity(material: THREE.Material, view: VelocityUniforms): void {
  const inner = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    Object.assign(shader.uniforms, view);
    shader.vertexShader = replace(shader.vertexShader, "void main() {", `${VELOCITY_VERTEX_PARS}\nvoid main() {`);
    shader.vertexShader = shader.vertexShader.replace(/}\s*$/, "vec4 cfAt = vec4(position, 1.0);\n#ifdef USE_INSTANCING\ncfAt = instanceMatrix * cfAt;\n#endif\ncfClipNow = gl_Position; cfClipBefore = cfViewBefore * modelMatrix * cfAt;\n}");
    shader.fragmentShader = replace(shader.fragmentShader, "void main() {", `${VELOCITY_FRAGMENT_PARS}\nvoid main() {`);
    shader.fragmentShader = shader.fragmentShader.replace(/}\s*$/, `${VELOCITY_FRAGMENT}\n}`);
  };
  material.customProgramCacheKey = () => "cf-velocity";
  material.needsUpdate = true;
}

/** Install rig animation and foliage or bark shading on a standard material. */
export function setupMaterial(
  material: THREE.MeshStandardMaterial,
  kind: "wood" | "leaf",
  rig: RigUniforms,
  look: LookUniforms,
  view: VelocityUniforms | null,
): void {
  material.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, rig, look, view ?? {});
    const pars = `${RIG_PARS}\n${kind === "wood" ? WOOD_PARS : LEAF_PARS}\n${view ? VELOCITY_VERTEX_PARS : ""}`;
    let v = replace(shader.vertexShader, "void main() {", `${pars}\nvoid main() {\nvec3 cfP; vec3 cfN; vec3 cfO;\ncfVertex(false, cfP, cfN, cfO);`);
    v = replace(v, "#include <beginnormal_vertex>", "vec3 objectNormal = cfN;");
    v = replace(v, "#include <begin_vertex>", "vec3 transformed = cfP;");
    if (kind === "leaf") v = replace(v, "#include <fog_vertex>", "#include <fog_vertex>\ncfOut = normalize(normalMatrix * cfO);");
    if (view) {
      v = replace(
        v,
        "#include <project_vertex>",
        `#include <project_vertex>
        vec3 cfPb; vec3 cfNb; vec3 cfOb; vec4 cfKeep = cfVar;
        cfVertex(true, cfPb, cfNb, cfOb);
        cfVar = cfKeep;
        cfClipNow = gl_Position;
        cfClipBefore = cfViewBefore * modelMatrix * vec4(cfPb, 1.0);`,
      );
    }
    shader.vertexShader = v;

    let f = shader.fragmentShader;
    f = replace(f, "#include <common>", `#include <common>\n${kind === "wood" ? WOOD_FRAGMENT_PARS : LEAF_FRAGMENT_PARS}\n${view ? VELOCITY_FRAGMENT_PARS : ""}`);
    if (kind === "wood") {
      f = replace(f, "#include <color_fragment>", WOOD_COLOR);
      f = replace(f, "#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= cfOcclusion;\nreflectedLight.directSpecular *= 0.6;");
    } else {
      f = replace(f, "#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`);
      f = replace(f, "#include <map_fragment>", LEAF_MAP);
      f = replace(f, "#include <color_fragment>", LEAF_COLOR);
      f = replace(f, "#include <normal_fragment_maps>", LEAF_NORMAL);
      f = replace(f, "#include <aomap_fragment>", LEAF_OCCLUSION);
    }
    if (view) f = f.replace(/}\s*$/, `${VELOCITY_FRAGMENT}\n}`);
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `cf-${kind}-${view ? 1 : 0}`;
  material.needsUpdate = true;
}

/** Shadow pass with the same animation as the visible mesh. */
export function makeDepthMaterial(kind: "wood" | "leaf", rig: RigUniforms, map: THREE.Texture | null): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  if (map) {
    material.map = map;
    material.alphaTest = 0.5;
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, rig);
    let v = replace(
      shader.vertexShader,
      "void main() {",
      `${RIG_PARS}\n${kind === "wood" ? WOOD_PARS : LEAF_PARS}\nvoid main() {\nvec3 cfP; vec3 cfN; vec3 cfO;\ncfVertex(false, cfP, cfN, cfO);`,
    );
    v = replace(v, "#include <begin_vertex>", "vec3 transformed = cfP;");
    shader.vertexShader = v;
    if (kind === "leaf") {
      shader.fragmentShader = replace(shader.fragmentShader, "void main() {", "varying vec4 cfVar;\nvoid main() {");
      shader.fragmentShader = replace(shader.fragmentShader, "#include <map_fragment>", "diffuseColor.a = cfVar.z > 0.5 ? texture2D(map, vMapUv).a : 1.0;");
    }
  };
  material.customProgramCacheKey = () => `cf-depth-${kind}`;
  return material;
}

const WOOD_FRAGMENT_PARS = /* glsl */ `
varying vec4 cfVar;
uniform float cfPlain;
float cfOcclusion = 1.0;
`;

const WOOD_COLOR = /* glsl */ `
#include <color_fragment>
{
  float thin = 1.0 - smoothstep(0.004, 0.035, cfVar.y);
  // Young wood is smooth and browner than the furrowed trunk.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.112, 0.078), thin * 0.72);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.042, 0.045, 0.052), cfPlain * 0.9);
  cfOcclusion = mix(0.34, 1.0, cfVar.x) * mix(0.45, 1.0, smoothstep(-0.05, 0.5, cfVar.z));
}
`;

const LEAF_FRAGMENT_PARS = /* glsl */ `
varying vec4 cfVar;
varying vec3 cfOut;
uniform float cfSeason;
uniform float cfPlain;
uniform vec3 cfLeafColor;
uniform vec3 cfLeafThrough;
vec3 cfThrough = vec3(0.0);

vec3 cfAutumn(float t) {
  vec3 gold = vec3(0.56, 0.34, 0.045);
  vec3 rust = vec3(0.36, 0.105, 0.022);
  vec3 brown = vec3(0.125, 0.052, 0.021);
  return t < 0.6 ? mix(gold, rust, t / 0.6) : mix(rust, brown, (t - 0.6) / 0.4);
}
`;

const LEAF_MAP = /* glsl */ `
vec4 cfTexel = texture2D(map, vMapUv);
if (cfVar.z > 0.5) diffuseColor.a *= cfTexel.a;
`;

const LEAF_COLOR = /* glsl */ `
if (cfVar.z > 0.5) {
  // Every leaf gets its own age and tone; the crown reads as many leaves, not one surface.
  float tone = 0.72 + 0.56 * cfVar.y;
  vec3 green = cfLeafColor * tone;
  green = mix(green, green * vec3(1.55, 1.18, 0.62), smoothstep(0.72, 1.0, cfVar.w) * 0.75);
  green = mix(green, green * vec3(0.72, 0.92, 1.12), smoothstep(0.35, 0.0, cfVar.w) * 0.55);
  float turned = clamp(cfSeason * 1.35 - 0.05 + (cfVar.w - 0.5) * 0.5, 0.0, 1.0);
  vec3 autumn = cfAutumn(clamp(cfSeason * 1.2 - 0.2 + (cfVar.y - 0.5) * 0.5, 0.0, 1.0)) * tone;
  float change = smoothstep(0.05, 0.5, turned) * step(0.001, cfSeason);
  diffuseColor.rgb = mix(green, autumn, change) * cfTexel.rgb;
  cfThrough = mix(cfLeafThrough * tone, autumn * 1.5, change) * cfTexel.rgb;
  // Undersides are paler and duller, which is what flashes when wind turns the crown.
  if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(1.05, 1.25, 1.0), 0.3);
} else {
  diffuseColor.rgb = mix(vec3(0.115, 0.095, 0.045), vec3(0.042, 0.045, 0.052), cfPlain);
}
`;

const LEAF_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
// Lean the shading normal toward the clump's own surface so masses read as volumes.
vec3 cfFlat = normal;
normal = normalize(mix(normal, normalize(cfOut), 0.42));
`;

/** Direct light plus light that passes through the blade from behind. */
const LEAF_LIGHT = /* glsl */ `
void cfLeafDirect(const in IncidentLight light, const in vec3 position, const in vec3 nrm, const in vec3 view, const in vec3 clearcoat, const in PhysicalMaterial material, inout ReflectedLight reflected) {
  RE_Direct_Physical(light, position, nrm, view, clearcoat, material, reflected);
  float behind = saturate(-dot(nrm, light.direction) * 0.8 + 0.2);
  float glow = pow(saturate(dot(view, -light.direction)), 3.0);
  reflected.directDiffuse += light.color * cfThrough * RECIPROCAL_PI * behind * (0.75 + 1.1 * glow);
}
#undef RE_Direct
#define RE_Direct cfLeafDirect
`;

const LEAF_OCCLUSION = /* glsl */ `
{
  float open = cfVar.x;
  reflectedLight.indirectDiffuse *= mix(0.32, 1.05, pow(open, 0.75));
  // Skylight filtered through the canopy picks up a little green.
  reflectedLight.indirectDiffuse += cfThrough * reflectedLight.indirectDiffuse * mix(2.4, 0.6, open);
  reflectedLight.directSpecular *= mix(0.35, 1.0, open);
}
`;
