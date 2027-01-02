import * as THREE from "three";
import { AUTUMN, BLOSSOM, LEAF_YEAR, isEvergreen, type Rgb } from "../core/season";
import { SPECIES } from "../core/species";
import { PART } from "../core/contact";
import { TWIG } from "../core/sway";
import type { SpeciesId } from "../core/types";
import { PART_PARS, type BodyUniforms } from "./touch";

/** Texels per row in the joint and twig textures. */
export const RIG_TEXTURE_WIDTH = 512;

export const float = (x: number): string => x.toFixed(5);
export const rgb = (c: Rgb): string => `vec3(${c.map(float).join(", ")})`;

/**
 * Optional features, compiled in only once they are used. Without them the
 * programs are the same as if the features did not exist.
 */
export type ShaderFeature = "CF_YEAR" | "CF_WEATHER" | "CF_TOUCH";

/**
 * Colours that a species brings along. The defaults are spelled out in the
 * shaders, so a species without its own compiles to the same program as ever.
 */
export const SPECIES_PARS = /* glsl */ `
#ifndef CF_TWIG
#define CF_TWIG vec3(0.080, 0.063, 0.048)
#endif
#ifndef CF_TWIG_SIZE
#define CF_TWIG_SIZE 0.05
#endif
#ifndef CF_STALK
#define CF_STALK vec3(0.115, 0.095, 0.045)
#endif
#ifndef CF_YELLOW
#define CF_YELLOW ${rgb(AUTUMN.yellow)}
#define CF_ORANGE ${rgb(AUTUMN.orange)}
#define CF_RED ${rgb(AUTUMN.red)}
#define CF_GOLD vec3(0.56, 0.34, 0.045)
#define CF_RUST vec3(0.36, 0.105, 0.022)
#endif
`;

/** Both colours the simple autumn of `setSeason` passes through. */
export function seasonTints(species: SpeciesId): [Rgb, Rgb] | null {
  const autumn = SPECIES[species].autumn;
  if (!autumn) return null;
  const { orange, red, lean } = autumn;
  const t = Math.min(1, Math.max(0, 0.4 + lean * 1.6));
  return [lean > 0.2 ? orange : autumn.yellow, [0, 1, 2].map((c) => orange[c] + (red[c] - orange[c]) * t) as Rgb];
}

/** Defines for materials of a species. Empty for those that use the defaults. */
export function lookDefines(species: SpeciesId): Record<string, string> {
  const { look, autumn, blossom } = SPECIES[species];
  const out: Record<string, string> = {};
  if (look.twig) {
    out.CF_TWIG = rgb(look.twig);
    out.CF_STALK = rgb(look.twig);
    out.CF_OWN_TWIGS = "";
  }
  if (look.needle) out.CF_NEEDLE = "";
  if (look.twigSize) out.CF_TWIG_SIZE = float(look.twigSize);
  if (autumn) {
    const [gold, rust] = seasonTints(species)!;
    Object.assign(out, { CF_YELLOW: rgb(autumn.yellow), CF_ORANGE: rgb(autumn.orange), CF_RED: rgb(autumn.red), CF_GOLD: rgb(gold), CF_RUST: rgb(rust) });
  }
  if (blossom) out.CF_BLOSSOM = float(look.leafAspect);
  if (look.flower) out.CF_FLOWER = rgb(look.flower.tint);
  return out;
}

/** Evergreens that no kind of autumn touches. The original pine does turn brown with `setSeason`. */
export function isHardy(species: SpeciesId): boolean {
  return isEvergreen(species) && species !== "pine";
}

/** Shared by wood, leaves and their shadow passes. Mirrors SwaySolver.pointAt. */
const RIG_PARS = /* glsl */ `
uniform highp sampler2D cfJoints;
uniform highp sampler2D cfJointsBefore;
uniform highp sampler2D cfTwigs;
uniform vec4 cfClock; // flow, previous flow, year, age
uniform vec3 cfWind;
#ifdef CF_WEATHER
uniform highp sampler2D cfCover; // per joint: snow load, twig droop
uniform vec4 cfRain;             // time, previous time, rain, wetness
varying float cfSnow;
float cfHang = 0.0;
#endif
#ifdef CF_TOUCH
uniform highp sampler2D cfTouch; // per twig: rotation by contact, now and one frame ago
bool cfThen = false;
#endif
${PART_PARS}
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
#ifdef CF_TOUCH
  float free = 0.0;
#endif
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
#ifdef CF_WEATHER
    // Loaded twigs hang lower.
    vec3 over = cross(b.xyz, cfTurn(vec4(-pose.q.xyz, pose.q.w), vec3(0.0, -1.0, 0.0)));
    float lever = length(over);
    if (cfHang != 0.0 && lever > 1e-3) {
      over /= lever;
      float hang = cfHang * s * lever;
      p = a.xyz + cfSpin(p - a.xyz, over, hang);
      n = cfSpin(n, over, hang);
    }
#endif
#ifdef CF_TOUCH
    vec3 aside = texelFetch(cfTouch, cfTexel(twig * 2 + (cfThen ? 1 : 0)), 0).xyz;
    float by = length(aside);
    if (by > 1e-5) {
      aside /= by;
      p = a.xyz + cfSpin(p - a.xyz, aside, by * s);
      n = cfSpin(n, aside, by * s);
    }
    free = min(1.0, s / ${float(PART.root)});
#endif
  }
  p = cfTurn(pose.q, p) + pose.t.xyz;
#ifdef CF_TOUCH
  if (free > 0.0) cfPart(cfThen, free, p);
#endif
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
#ifdef CF_WEATHER
  vec4 cover = texelFetch(cfCover, cfTexel(joint), 0);
  cfHang = cover.y;
#endif
#ifdef CF_TOUCH
  cfThen = before;
#endif
  cfBend(pose, int(cfMeta.y + 0.5), centre, p, n, o);
#ifdef CF_WEATHER
  // Snow piles up on whatever faces the sky. Twigs of one branch fill unevenly.
  float radius = length(position - cfCentre.xyz);
  cfSnow = clamp(cover.x * 1.3 - 0.3 * fract(cfMeta.y * 0.618 + cfCentre.y * 0.7), 0.0, 1.0);
  // A thick, level limb carries a rounded ridge that bulges over its sides; steep wood holds little.
  vec3 run = cfCentre.xyz - cfFrom.xyz;
  float level = 1.0 - abs(run.y) / max(length(run), 1e-3);
  // It gathers in soft pillows, not in one even strip.
  float lumps = 0.8 + 0.3 * sin(cfCentre.x * 2.9 + cfCentre.z * 2.3) * sin(cfCentre.z * 1.7 - cfCentre.x * 1.1 + 0.8) + 0.16 * sin(cfCentre.x * 6.1 - cfCentre.z * 5.3);
  float ridge = min(0.008 + radius * 1.1, 0.2) * lumps * smoothstep(0.15, 0.75, level);
  // The roots at the foot of a trunk stand in the snow on the ground. They carry no ridge of their own.
  ridge *= mix(1.0, smoothstep(0.4, 0.9, cfCentre.y), smoothstep(0.04, 0.08, radius));
  float facing = smoothstep(-0.05, 0.75, n.y);
  p.y += cfSnow * thick * ridge * facing;
  p.xz += n.xz * cfSnow * thick * min(0.004 + radius * 0.18, 0.035) * smoothstep(-0.25, 0.35, n.y) * smoothstep(0.15, 0.75, level);
#endif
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
#ifdef CF_YEAR
uniform vec4 cfYear;     // time of year, evergreen, lean toward red
varying vec4 cfLife;     // grown, turned, dried, hue

/** Same calendar as leafTraits and leafStage in core/season.ts. Returns bud size. */
float cfLeafLife(float phase, float seed, float light, vec3 at) {
  float other = fract(seed * 7.31 + phase);
  float patchy = 0.5 + 0.25 * (sin(at.x * 0.83 + at.y * 0.41 + 1.7) + sin(at.z * 0.77 - at.y * 0.53 + 0.4));
  float early = clamp(other * 0.36 + phase * 0.22 + patchy * 0.42 + (0.5 - light) * 0.16, 0.0, 1.0);
  float hue = clamp(fract(seed * 5.17 + phase * 3.1) * 0.62 + (1.0 - patchy) * 0.5 - 0.06, 0.0, 1.0);
  float t = cfYear.x;
#ifdef CF_BLOSSOM
  float opens = ${float(BLOSSOM.fall)} + ${float(BLOSSOM.fallSpread)} * (seed * 0.7 + early * 0.3);
  float flowers = ${float(BLOSSOM.open)} + ${float(BLOSSOM.openSpread)} * early;
#else
  float opens = ${float(LEAF_YEAR.bud)} + ${float(LEAF_YEAR.budSpread)} * seed;
#endif
  float turns = ${float(LEAF_YEAR.turn)} + ${float(LEAF_YEAR.turnSpread)} * early;
  float dries = turns + ${float(LEAF_YEAR.dry)};
  cfLife = vec4(
    max(cfYear.y, smoothstep(opens, opens + ${float(LEAF_YEAR.grow)}, t)),
    (1.0 - cfYear.y) * smoothstep(turns, turns + ${float(LEAF_YEAR.colour)}, t),
    (1.0 - cfYear.y) * smoothstep(dries, dries + ${float(LEAF_YEAR.dryTime)}, t),
    clamp(hue + cfYear.z, 0.0, 1.0));
#ifdef CF_BLOSSOM
  // Each leaf opens where a flower has been. A flower is kept as a negative amount of autumn colour.
  cfLife.x = smoothstep(opens, opens + ${float(BLOSSOM.leaf)}, t);
  float flower = t < opens ? smoothstep(flowers, flowers + ${float(BLOSSOM.grow)}, t) : 0.0;
  if (flower > 0.0) cfLife.xy = vec2(flower, -flower);
  return smoothstep(${float(LEAF_YEAR.swell)}, flowers, t);
#endif
  return max(cfYear.y, smoothstep(${float(LEAF_YEAR.swell)}, opens, t));
}
#endif

void cfVertex(bool before, out vec3 p, out vec3 n, out vec3 o) {
  float year = cfClock.z;
  float id = cfHinge.w;
  float seed = fract(iRef.z * 0.731 + max(id, 0.0) * 0.6180);
  float open = smoothstep(iLife.x, iLife.x + 0.8, year) * (1.0 - smoothstep(iLife.y, iLife.y + 0.6, year));
  float size = iPlace.w * open;
  bool leaf = id >= 0.0;
  bool kept = !leaf || mod(floor(iLife.z / exp2(id)), 2.0) > 0.5;
  vec3 hinge = iPlace.xyz + cfTurn(iTurn, cfHinge.xyz * size);
#ifdef CF_YEAR
  cfLife = vec4(1.0, 0.0, 0.0, 0.0);
  float bud = cfLeafLife(iRef.z, seed, iRef.w, iPlace.xyz);
  vec3 shape = position;
  vec3 face = normal;
  vec3 midrib = cfBlade;
  float grown = cfLife.x;
  if (leaf) {
    vec3 d = position - cfHinge.xyz;
    float along = dot(d, cfBlade);
    vec3 across = d - cfBlade * along;
    float furl = 1.0 - smoothstep(0.1, 0.9, grown);
    float wither = cfLife.z * (0.55 + 0.75 * seed);
    // A closed leaf is folded along its midrib; a dry one rolls up and twists.
    float narrow = mix(1.0, 0.34, furl) * (1.0 - 0.42 * wither);
#ifdef CF_BLOSSOM
    if (cfLife.y < 0.0) narrow *= CF_BLOSSOM;
#endif
    float curl = length(across) * (furl * 0.4 + wither * 1.15);
    float corner = sign(uv.x - 0.5) * sign(uv.y - 0.5);
    d = cfBlade * along * (1.0 - 0.14 * wither) + across * narrow + normal * curl * (0.45 + 0.75 * corner);
    // Young leaves point along the shoot and lean out as they unfold.
    vec3 lean = cross(cfBlade, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0);
    float close = acos(clamp(cfBlade.y, -1.0, 1.0)) * furl * 0.8;
    lean = normalize(lean);
    float scale = mix(0.15 * bud, 1.0, grown);
    shape = cfHinge.xyz + cfSpin(d, lean, close) * scale;
    face = cfSpin(normal, lean, close);
    midrib = cfSpin(cfBlade, lean, close);
  }
  p = iPlace.xyz + cfTurn(iTurn, shape * size);
  n = cfTurn(iTurn, face);
#else
  p = iPlace.xyz + cfTurn(iTurn, position * size);
  n = cfTurn(iTurn, normal);
#endif
  o = iOut;
  if (!kept) p = hinge;
  int joint = int(iRef.x + 0.5);
  CfPose pose;
  if (before) pose = cfPoseBefore(joint); else pose = cfPoseNow(joint);
#ifdef CF_WEATHER
  vec4 cover = texelFetch(cfCover, cfTexel(joint), 0);
  cfHang = cover.y;
  cfSnow = leaf ? clamp(cover.x * 1.4 - 0.4 * seed, 0.0, 1.0) : clamp(cover.x * 1.25 - 0.25 * iRef.z, 0.0, 1.0);
#endif
  if (leaf && kept) {
#ifdef CF_YEAR
    vec3 blade = cfTurn(iTurn, midrib);
#else
    vec3 blade = cfTurn(iTurn, cfBlade);
#endif
#if defined(CF_YEAR) || defined(CF_WEATHER)
    float sag = 0.0;
#ifdef CF_YEAR
    // Soft new leaves and dry old ones hang from their stalks.
    sag += 0.45 * smoothstep(0.1, 0.45, grown) * (1.0 - smoothstep(0.55, 1.0, grown)) + cfLife.z * (0.35 + 0.6 * seed);
#endif
#ifdef CF_WEATHER
    sag += cfRain.w * 0.16 + cfSnow * 0.4;
    // Drops knock single leaves down; each springs back on its own.
    for (int k = 0; k < 2; k++) {
      float clock = (before ? cfRain.y : cfRain.x) * (1.55 + float(k) * 0.7) + fract(seed * 13.7 + iRef.z * 5.3 + float(k) * 0.37);
      float since = fract(clock);
      float hit = step(fract(sin(floor(clock) * 12.9898 + iRef.z * 78.233 + id * 3.7) * 43758.5453), cfRain.z * 0.8);
      sag += hit * exp(-since * 5.5) * sin(since * 19.0) * (0.35 + 0.35 * cfRain.z);
    }
#endif
    vec3 pull = cross(blade, vec3(0.0, -1.0, 0.0));
    float turnable = length(pull);
    if (turnable > 1e-3) {
      pull /= turnable;
      sag *= turnable;
      p = hinge + cfSpin(p - hinge, pull, sag);
      n = cfSpin(n, pull, sag);
      blade = cfSpin(blade, pull, sag);
    }
#endif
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
#ifdef CF_TOUCH
  cfThen = before;
#endif
  cfBend(pose, int(iRef.y + 0.5), hinge, p, n, o);
  cfVar = vec4(iRef.w, seed, leaf ? 1.0 : 0.0, fract(seed * 7.31 + iRef.z));
}
`;

export interface RigUniforms extends BodyUniforms {
  cfJoints: THREE.IUniform<THREE.Texture>;
  cfJointsBefore: THREE.IUniform<THREE.Texture>;
  cfTwigs: THREE.IUniform<THREE.Texture>;
  cfClock: THREE.IUniform<THREE.Vector4>;
  cfWind: THREE.IUniform<THREE.Vector3>;
  /** Read only while a feature that needs them is compiled in. */
  cfYear: THREE.IUniform<THREE.Vector4>;
  cfCover: THREE.IUniform<THREE.Texture | null>;
  cfRain: THREE.IUniform<THREE.Vector4>;
  cfBlossom: THREE.IUniform<THREE.Texture | null>;
  cfTouch: THREE.IUniform<THREE.Texture | null>;
}

export interface LookUniforms {
  /** 0 summer, 1 late autumn. */
  cfSeason: THREE.IUniform<number>;
  cfLeafColor: THREE.IUniform<THREE.Color>;
  cfLeafThrough: THREE.IUniform<THREE.Color>;
  /** 1 shows bare wood in a plain tone. */
  cfPlain: THREE.IUniform<number>;
  /** Mean sky light, reflected by wet surfaces. */
  cfSky: THREE.IUniform<THREE.Color>;
}

/** Camera data for screen-space velocity. Shared with whatever blurs the frame. */
export interface VelocityUniforms {
  /** View-projection matrix of the previous frame. */
  cfViewBefore: THREE.IUniform<THREE.Matrix4>;
}

export type Shader = THREE.WebGLProgramParametersWithUniforms;

export function replace(source: string, find: string, put: string): string {
  if (!source.includes(find)) throw new Error(`CanopyForge: shader chunk ${find} not found in this three.js version`);
  return source.replace(find, put);
}

export const VELOCITY_VERTEX_PARS = /* glsl */ `
uniform mat4 cfViewBefore;
varying vec4 cfClipNow;
varying vec4 cfClipBefore;
`;

export const VELOCITY_FRAGMENT_PARS = /* glsl */ `
layout(location = 1) out highp vec4 cfVelocity;
varying vec4 cfClipNow;
varying vec4 cfClipBefore;
`;

export const VELOCITY_FRAGMENT = /* glsl */ `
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
      f = replace(f, "#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${WOOD_WEATHER}`);
      f = replace(f, "#include <aomap_fragment>", `reflectedLight.indirectDiffuse *= cfOcclusion;\nreflectedLight.directSpecular *= 0.6;\n#define CF_SHEEN 1.0\n${WET_SHEEN}`);
    } else {
      f = replace(f, "#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}`);
      f = replace(f, "#include <map_fragment>", LEAF_MAP);
      f = replace(f, "#include <color_fragment>", LEAF_COLOR);
      f = replace(f, "#include <normal_fragment_maps>", LEAF_NORMAL);
      f = replace(f, "#include <aomap_fragment>", `${LEAF_OCCLUSION}\n#define CF_SHEEN 0.35\n${WET_SHEEN}`);
    }
    if (view) f = f.replace(/}\s*$/, `${VELOCITY_FRAGMENT}\n}`);
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `cf-${kind}-${view ? 1 : 0}`;
  material.needsUpdate = true;
}

/** Compile a feature into a material made by `setupMaterial` or `makeDepthMaterial`, or take it out again. */
export function setFeature(material: THREE.Material, feature: ShaderFeature, on: boolean): void {
  if (on === (feature in (material.defines ?? {}))) return;
  const defines = { ...material.defines };
  if (on) defines[feature] = "";
  else delete defines[feature];
  material.defines = defines;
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
      const flower = "#if defined(CF_BLOSSOM) && defined(CF_YEAR)";
      shader.fragmentShader = replace(shader.fragmentShader, "void main() {", `varying vec4 cfVar;\n${flower}\nvarying vec4 cfLife;\nuniform sampler2D cfBlossom;\n#endif\nvoid main() {`);
      shader.fragmentShader = replace(shader.fragmentShader, "#include <map_fragment>", `diffuseColor.a = cfVar.z > 0.5 ? texture2D(map, vMapUv).a : 1.0;\n${flower}\nif (cfVar.z > 0.5 && cfLife.y < 0.0) diffuseColor.a = texture2D(cfBlossom, vMapUv).a;\n#endif`);
    }
  };
  material.customProgramCacheKey = () => `cf-depth-${kind}`;
  return material;
}

export const WEATHER_FRAGMENT_PARS = /* glsl */ `
#ifdef CF_WEATHER
varying float cfSnow;
uniform vec4 cfRain;
uniform vec3 cfSky;
float cfWhite = 0.0;
float cfSkyward(vec3 v) { return dot(v, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); }
#endif
`;

export const WOOD_WEATHER = /* glsl */ `
#ifdef CF_WEATHER
{
  // Rain runs down the bark and soaks the upper sides first.
  float up = cfSkyward(nonPerturbedNormal);
  float grain = sampledDiffuseColor.g;
  float soaked = cfRain.w * smoothstep(-1.1, 0.1, up + cfRain.w * 0.9 - grain * 0.5);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.33, 0.32), soaked);
  roughnessFactor = mix(roughnessFactor, 0.3, soaked);
  // Thin twigs have too few sides to tell up from down, so they get a softer edge.
  float thin = 1.0 - smoothstep(0.004, 0.03, cfVar.y);
  // Nothing sticks to the upright trunk, however uneven its bark is.
  float edge = mix(0.42 + 0.26 * smoothstep(0.12, 0.3, cfVar.y), 0.3, thin) + (grain - 0.35) * 0.55 * (1.0 - thin);
  // Bark shows where a root leaves the trunk, and the snow frays out there.
  float foot = smoothstep(0.04, 0.08, cfVar.y) * smoothstep(0.03, 0.2, cfVar.z) * smoothstep(0.9, 0.5, cfVar.z);
  edge += foot * (0.34 + (grain - 0.35) * 0.9);
  cfWhite = smoothstep(edge - 0.12, edge + 0.14, up + (cfSnow - 0.6) * 0.5) * smoothstep(0.02, 0.3, cfSnow);
  // Where a root dips into the snow on the ground, both run into each other.
  cfWhite = max(cfWhite, smoothstep(0.05, 0.35, cfSnow) * smoothstep(0.2, 0.09, cfVar.y) * smoothstep(0.15, 0.03, cfVar.z + (grain - 0.35) * 0.12));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93), cfWhite);
  roughnessFactor = mix(roughnessFactor, 0.75, cfWhite);
  normal = normalize(mix(normal, nonPerturbedNormal, cfWhite * 0.85));
}
#endif
`;

/** Water film: sky light mirrored at grazing angles, on top of the sharper sun highlight. */
export const WET_SHEEN = /* glsl */ `
#ifdef CF_WEATHER
{
  vec3 toEye = normalize(vViewPosition);
  float facing = saturate(dot(normal, toEye));
  float fresnel = 0.03 + 0.42 * pow(1.0 - facing, 4.0);
  float open = smoothstep(-0.15, 0.65, cfSkyward(reflect(-toEye, normal)));
  // Three mirrors the hemisphere light in smooth surfaces, also deep inside the crown. The film replaces that.
  reflectedLight.indirectSpecular *= mix(1.0, 0.2 * cfVar.x, cfRain.w);
  reflectedLight.indirectSpecular += cfSky * (fresnel * open * cfRain.w * (1.0 - cfWhite) * mix(0.35, 1.0, cfVar.x) * CF_SHEEN);
  // Behind rain clouds the sun is too soft for sparkles.
  reflectedLight.directSpecular *= 1.0 - 0.75 * cfRain.z;
}
#endif
`;

export const WOOD_FRAGMENT_PARS = /* glsl */ `
${SPECIES_PARS}
varying vec4 cfVar;
uniform float cfPlain;
float cfOcclusion = 1.0;
${WEATHER_FRAGMENT_PARS}
`;

export const WOOD_COLOR = /* glsl */ `
#include <color_fragment>
{
  float thin = 1.0 - smoothstep(0.004, CF_TWIG_SIZE, cfVar.y);
  // Young wood is smooth and browner than the furrowed trunk.
  diffuseColor.rgb = mix(diffuseColor.rgb, CF_TWIG, thin * 0.82);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.042, 0.045, 0.052), cfPlain * 0.9);
  cfOcclusion = mix(0.5, 1.1, cfVar.x) * mix(0.45, 1.0, smoothstep(-0.05, 0.5, cfVar.z));
}
`;

const LEAF_FRAGMENT_PARS = /* glsl */ `
${SPECIES_PARS}
varying vec4 cfVar;
varying vec3 cfOut;
uniform float cfSeason;
uniform float cfPlain;
uniform vec3 cfLeafColor;
uniform vec3 cfLeafThrough;
vec3 cfThrough = vec3(0.0);
${WEATHER_FRAGMENT_PARS}
#ifdef CF_YEAR
varying vec4 cfLife;
#ifdef CF_BLOSSOM
uniform sampler2D cfBlossom;
#endif
#endif

vec3 cfAutumn(float t) {
  vec3 gold = CF_GOLD;
  vec3 rust = CF_RUST;
  vec3 brown = vec3(0.125, 0.052, 0.021);
  return t < 0.6 ? mix(gold, rust, t / 0.6) : mix(rust, brown, (t - 0.6) / 0.4);
}
`;

const LEAF_MAP = /* glsl */ `
vec4 cfTexel = texture2D(map, vMapUv);
#ifdef CF_YEAR
if (cfVar.z > 0.5) {
  // Closed buds are small ovals; dry leaves crumble at the rim.
  float oval = 1.4 - 1.4 * length((vMapUv - 0.5) * vec2(2.4, 2.0));
  float worn = cfTexel.a - cfLife.z * 0.35 * smoothstep(0.25, 0.75, length((vMapUv - vec2(0.5, 0.6)) * vec2(1.0, 1.1)) * (0.75 + 0.5 * fract(cfTexel.g * 17.0 + cfVar.w)));
  diffuseColor.a *= mix(oval, worn, smoothstep(0.05, 0.16, cfLife.x));
#ifdef CF_BLOSSOM
  if (cfLife.y < 0.0) {
    cfTexel = texture2D(cfBlossom, vMapUv);
    diffuseColor.a = cfTexel.a;
  }
#endif
}
#else
if (cfVar.z > 0.5) diffuseColor.a *= cfTexel.a;
#endif
`;

const LEAF_COLOR = /* glsl */ `
if (cfVar.z > 0.5) {
  // Every leaf gets its own age and tone; the crown reads as many leaves, not one surface.
#ifdef CF_NEEDLE
  // Needles of one twig are alike. Their own pattern tells them apart.
  float tone = 0.86 + 0.28 * cfVar.y;
  vec3 green = cfLeafColor * tone;
  green = mix(green, green * vec3(1.35, 1.12, 0.7), smoothstep(0.72, 1.0, cfVar.w) * 0.4);
#else
  float tone = 0.72 + 0.56 * cfVar.y;
  vec3 green = cfLeafColor * tone;
  green = mix(green, green * vec3(1.55, 1.18, 0.62), smoothstep(0.72, 1.0, cfVar.w) * 0.75);
#endif
  green = mix(green, green * vec3(0.72, 0.92, 1.12), smoothstep(0.35, 0.0, cfVar.w) * 0.55);
#ifdef CF_YEAR
  {
    float grown = cfLife.x;
    float rim = length((vMapUv - vec2(0.5, 0.55)) * vec2(2.0, 1.7));
    // Fresh leaves are thin and yellow-green, late summer leaves darker.
    vec3 fresh = vec3(0.150, 0.205, 0.034) * tone;
    vec3 now = mix(fresh, green, smoothstep(0.45, 1.0, grown));
    vec3 through = mix(fresh * 1.5, cfLeafThrough * tone, smoothstep(0.45, 1.0, grown));
    now = mix(vec3(0.125, 0.058, 0.030), now, smoothstep(0.0, 0.2, grown));
    // Colour creeps in from the rim, green holds out longest along the veins.
    float t = clamp(cfLife.y * 1.55 - 0.55 * (1.0 - min(rim, 1.0)), 0.0, 1.0);
    vec3 full = cfLife.w < 0.5 ? mix(CF_YELLOW, CF_ORANGE, cfLife.w * 2.0) : mix(CF_ORANGE, CF_RED, cfLife.w * 2.0 - 1.0);
    vec3 turning = mix(CF_YELLOW, full, smoothstep(0.4, 1.0, t)) * tone;
    now = mix(now, turning, smoothstep(0.0, 0.55, t));
    through = mix(through, turning * 1.45, smoothstep(0.0, 0.55, t));
    float d = clamp(cfLife.z * 1.6 - 0.6 * (1.0 - min(rim, 1.0)) + (fract(cfTexel.g * 9.0) - 0.5) * 0.3 * cfLife.z, 0.0, 1.0);
    now = mix(now, ${rgb(AUTUMN.brown)} * tone, d * 0.9);
    through = mix(through, ${rgb(AUTUMN.brown)} * tone * 0.8, d * 0.9);
#ifdef CF_BLOSSOM
    if (cfLife.y < 0.0) {
      // Closed buds are a deeper pink.
      now = mix(vec3(0.70, 0.16, 0.32), vec3(0.95, 0.96, 1.05), smoothstep(0.3, 1.0, grown)) * (0.82 + 0.22 * cfVar.y);
#ifdef CF_FLOWER
      now *= CF_FLOWER;
#endif
      through = now * vec3(0.20, 0.25, 0.46);
    }
#endif
    diffuseColor.rgb = now * cfTexel.rgb;
    cfThrough = through * cfTexel.rgb;
  }
#else
  float turned = clamp(cfSeason * 1.35 - 0.05 + (cfVar.w - 0.5) * 0.5, 0.0, 1.0);
  vec3 autumn = cfAutumn(clamp(cfSeason * 1.2 - 0.2 + (cfVar.y - 0.5) * 0.5, 0.0, 1.0)) * tone;
  float change = smoothstep(0.05, 0.5, turned) * step(0.001, cfSeason);
  diffuseColor.rgb = mix(green, autumn, change) * cfTexel.rgb;
  cfThrough = mix(cfLeafThrough * tone, autumn * 1.5, change) * cfTexel.rgb;
#endif
  // Undersides are paler, which is what flashes when wind turns the crown.
#ifndef CF_NEEDLE
#if defined(CF_BLOSSOM) && defined(CF_YEAR)
  if (cfLife.y >= 0.0)
#endif
  if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(1.5, 1.8, 1.3), 0.45);
#endif
} else {
  diffuseColor.rgb = mix(CF_STALK, vec3(0.042, 0.045, 0.052), cfPlain);
}
`;

const LEAF_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
// Lean the shading normal toward the clump's own surface so masses read as volumes.
vec3 cfFlat = normal;
normal = normalize(mix(normal, normalize(cfOut), 0.42));
#ifdef CF_YEAR
{
  // Round the shading of furled and curled leaves across the blade.
  vec3 q0 = dFdx(vViewPosition);
  vec3 q1 = dFdy(vViewPosition);
  vec3 side = q0 * dFdy(vMapUv.y) - q1 * dFdx(vMapUv.y);
  float bent = (1.0 - smoothstep(0.1, 0.9, cfLife.x)) * 0.8 + cfLife.z * 0.9;
  normal = normalize(normal + side / max(length(side), 1e-6) * (vMapUv.x - 0.5) * 2.0 * bent * cfVar.z);
}
#endif
#ifdef CF_WEATHER
{
  float up = cfSkyward(cfFlat);
#ifdef CF_NEEDLE
  // Snow lies on a twig of needles as a whole, on both of its crossing pictures. The tips of the needles stay free.
  up = mix(up, cfSkyward(normalize(cfOut)), 0.75) + 0.3 - 0.9 * smoothstep(0.12, 0.5, abs(vMapUv.x - 0.5));
#endif
  float wetLeaf = cfRain.w * mix(0.55, 1.0, cfVar.x);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.70, 0.76, 0.64), wetLeaf);
  cfThrough *= mix(1.0, 0.7, wetLeaf);
  roughnessFactor = mix(roughnessFactor, 0.36, wetLeaf);
  cfWhite = smoothstep(0.1, 0.45, up + (cfSnow - 0.7) * 0.5) * smoothstep(0.03, 0.3, cfSnow);
  if (cfVar.z < 0.5) cfWhite = smoothstep(-0.35, 0.25, up) * smoothstep(0.03, 0.3, cfSnow);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93), cfWhite);
  cfThrough *= 1.0 - cfWhite * 0.9;
  roughnessFactor = mix(roughnessFactor, 0.75, cfWhite);
}
#endif
`;

/** Direct light plus light that passes through the blade from behind. */
export const LEAF_LIGHT = /* glsl */ `
void cfLeafDirect(const in IncidentLight light, const in vec3 position, const in vec3 nrm, const in vec3 view, const in vec3 clearcoat, const in PhysicalMaterial material, inout ReflectedLight reflected) {
  RE_Direct_Physical(light, position, nrm, view, clearcoat, material, reflected);
  float behind = saturate(-dot(nrm, light.direction) * 0.8 + 0.2);
  float glow = pow(saturate(dot(view, -light.direction)), 3.0);
  reflected.directDiffuse += light.color * cfThrough * RECIPROCAL_PI * behind * (0.75 + 1.1 * glow);
}
#undef RE_Direct
#define RE_Direct cfLeafDirect
`;

export const LEAF_OCCLUSION = /* glsl */ `
{
  float open = cfVar.x;
  reflectedLight.indirectDiffuse *= mix(0.32, 1.05, pow(open, 0.75));
  // Skylight filtered through the canopy picks up a little green.
  reflectedLight.indirectDiffuse += cfThrough * reflectedLight.indirectDiffuse * mix(2.4, 0.6, open);
  reflectedLight.directSpecular *= mix(0.35, 1.0, open);
}
`;
