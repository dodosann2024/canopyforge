import * as THREE from "three";
import { AUTUMN, BLOSSOM, LEAF_YEAR } from "../core/season";
import { CARD_TILES } from "./forestCard";
import { FLEX_RANGE } from "./forestParts";
import {
  float,
  LEAF_LIGHT,
  LEAF_OCCLUSION,
  replace,
  rgb,
  SPECIES_PARS,
  VELOCITY_FRAGMENT,
  VELOCITY_FRAGMENT_PARS,
  VELOCITY_VERTEX_PARS,
  WEATHER_FRAGMENT_PARS,
  WET_SHEEN,
  WOOD_COLOR,
  WOOD_FRAGMENT_PARS,
  WOOD_WEATHER,
  type Shader,
  type VelocityUniforms,
} from "./shaders";
import { FIELD_PARS, PART_PARS, type BodyUniforms, type FieldUniforms } from "./touch";

/** Set once per frame for the whole forest. */
export interface ForestUniforms extends BodyUniforms, FieldUniforms {
  /** Flow, previous flow, time, previous time. */
  cfClock: THREE.IUniform<THREE.Vector4>;
  /** Unit wind direction in the space of the forest. */
  cfWind: THREE.IUniform<THREE.Vector3>;
  /** Unit direction toward the sun in the space of the forest. */
  cfSunward: THREE.IUniform<THREE.Vector3>;
  /** Middle and radius of the area with real shadows. Radius 0 without shadows. */
  cfShade: THREE.IUniform<THREE.Vector3>;
  /** Time of year, 1 to hold leaves on the tree. */
  cfTime: THREE.IUniform<THREE.Vector2>;
  /** Unused, unused, rain, wetness. The layout is the one of the detailed tree. */
  cfRain: THREE.IUniform<THREE.Vector4>;
  cfLoad: THREE.IUniform<number>;
  /** 1 while the picture has several samples per pixel. */
  cfSmooth: THREE.IUniform<number>;
  cfSky: THREE.IUniform<THREE.Color>;
}

/** Fixed for one kind of tree. */
export interface KindUniforms {
  cfLeafColor: THREE.IUniform<THREE.Color>;
  cfLeafThrough: THREE.IUniform<THREE.Color>;
  /** Evergreen, lean toward red. */
  cfHabit: THREE.IUniform<THREE.Vector2>;
  cfCards: THREE.IUniform<THREE.Texture>;
  cfSpan: THREE.IUniform<number>;
  cfPlain: THREE.IUniform<number>;
}

/** Fixed for one grown tree. */
export interface FormUniforms {
  /** Height of the middle and radius of the ball around the tree. */
  uBall: THREE.IUniform<THREE.Vector2>;
  /** Views along each side of the impostor, pixels per view. */
  uGrid: THREE.IUniform<THREE.Vector2>;
  /** The impostor: leaves, then normal and depth. See forestImpostor.ts. */
  uLeaves: THREE.IUniform<THREE.Texture | null>;
  uShape: THREE.IUniform<THREE.Texture | null>;
  /** How much light the crown stops. Drops when the leaves do. */
  uDense: THREE.IUniform<number>;
}

/** Free pixels around each view of an impostor, so that coarser mips do not mix neighbours. */
export const MARGIN = 3;

/** Upper half of an octahedron unfolded into a square. Neighbouring cells hold neighbouring directions. */
export const OCTAHEDRON = /* glsl */ `
vec2 cfFold(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); return vec2(d.x + d.z, d.x - d.z); }
vec3 cfUnfold(vec2 e) { float x = (e.x + e.y) * 0.5; float z = (e.x - e.y) * 0.5; return normalize(vec3(x, 1.0 - abs(x) - abs(z), z)); }
vec3 cfAcross(vec3 d) { return dot(d.xz, d.xz) < 1e-5 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(d.z, 0.0, -d.x)); }
`;

const INSTANCE_PARS = /* glsl */ `
attribute vec4 iPlace; // foot, scale
attribute vec4 iForm;  // cosine and sine of the heading, random number, share of leaves
attribute vec2 iWind;  // wind speed now and in the last frame
attribute float iFade; // how much of the tree the impostor shows
uniform vec4 cfClock;
uniform vec3 cfWind;

vec3 cfHead(vec3 v) { return vec3(v.x * iForm.x + v.z * iForm.y, v.y, v.z * iForm.x - v.x * iForm.y); }

/** Lean a tree in the wind. It bends like a rod, so nothing gets longer. */
void cfLean(bool before, inout vec3 p, inout vec3 n) {
  float u = before ? iWind.y : iWind.x;
  float time = before ? cfClock.w : cfClock.z;
  float own = iForm.z * 6.2832;
  float rate = 1.25 + 0.5 * fract(iForm.z * 7.7);
  float gust = 0.55 + 0.45 * sin(time * rate + own) + 0.14 * sin(time * rate * 2.3 + own * 3.0);
  float bend = 2.4e-5 * u * u * gust + 1e-5;
  float turn = max(p.y, 0.0) * bend;
  float s = sin(turn);
  float c = cos(turn);
  float along = dot(p.xz, cfWind.xz);
  vec2 aside = p.xz - along * cfWind.xz;
  float y = min(p.y, 0.0);
  p = vec3(aside + cfWind.xz * (along * c + (1.0 - c) / bend), y + s / bend - along * s).xzy;
  float lean = dot(n.xz, cfWind.xz);
  n = vec3(n.xz + cfWind.xz * (lean * (c - 1.0) + n.y * s), n.y * c - lean * s).xzy;
}
`;

/** Limbs move by the same rule for wood and leaves, so they stay together. */
const SWAY_PARS = /* glsl */ `
attribute vec2 aFlex;  // how far it gives, number of the limb
vec3 cfSway(bool before, float scale) {
  float u = before ? iWind.y : iWind.x;
  float flow = before ? cfClock.y : cfClock.x;
  float give = aFlex.x * ${float(FLEX_RANGE)} * scale;
  float own = (aFlex.y + iForm.z) * 6.2832;
  float beat = flow * (2.6 + 1.3 * fract(aFlex.y * 5.3));
  float push = u * u * 0.0011;
  float swing = u * 0.0125;
  vec3 side = vec3(-cfWind.z, 0.0, cfWind.x);
  vec3 away = cfWind * (push + swing * sin(beat + own)) + vec3(0.0, 1.0, 0.0) * swing * 0.75 * sin(beat * 0.83 + own * 1.7) + side * swing * 0.6 * sin(beat * 0.61 + own * 2.3);
  // Long thin branches give a lot at first and then hold.
  return away * give / (1.0 + length(away) * give * 0.55);
}
`;

/** What has been touched is out of place for a while, and nothing reaches into a body. */
const GIVE_PARS = /* glsl */ `
#ifdef CF_TOUCH
attribute float aGive; // share of a touch that this place follows
#endif
${FIELD_PARS}
${PART_PARS}
void cfYield(bool before, inout vec3 p) {
#ifdef CF_TOUCH
  if (aGive < 0.01) return;
  p += cfFieldAt(before, p) * aGive;
  cfPart(before, aGive, p);
#endif
}
`;

/**
 * Light that gets through the crown of the tree itself. The impostor holds a picture of
 * the tree from near the sun, and that picture has depth, so it serves as a shadow map.
 */
const SELF_SHADE = /* glsl */ `
uniform vec3 cfSunward;
uniform vec3 cfShade;
uniform float uDense;
/** @param p point in the space of the tree, before its heading and size @param heading cosine and sine */
float cfThroughCrown(vec3 p, vec2 heading, float lod) {
  vec3 l = vec3(cfSunward.x * heading.x - cfSunward.z * heading.y, max(cfSunward.y, 0.0), cfSunward.z * heading.x + cfSunward.x * heading.y);
  vec2 cell = floor((cfFold(normalize(l + vec3(0.0, 1e-3, 0.0))) * 0.5 + 0.5) * (uGrid.x - 1.0) + 0.5);
  vec3 d = cfUnfold(cell / (uGrid.x - 1.0) * 2.0 - 1.0);
  vec3 r = cfAcross(d);
  vec3 q = (p - vec3(0.0, uBall.x, 0.0)) / uBall.y;
  vec2 at = (cell + 0.5 + 0.5 * (1.0 - ${(MARGIN * 2).toFixed(1)} / uGrid.y) * clamp(vec2(dot(q, r), dot(q, cross(d, r))), -1.0, 1.0)) / uGrid.x;
  float cover = textureLod(uLeaves, at, lod).a;
  float top = textureLod(uShape, at, lod).a / max(cover, 0.05) * 2.0 - 1.0;
  // Leaves of the same twig shade each other as well, which is finer than the picture.
  return 1.0 - uDense * (0.12 + 0.88 * cover * smoothstep(0.02, 0.15, top - dot(q, d)));
}
/** 1 where shadow maps take over. */
float cfMapped(vec2 at) { return cfShade.z > 0.0 ? 1.0 - smoothstep(0.72, 0.96, distance(at, cfShade.xy) / cfShade.z) : 0.0; }
`;

const ATLAS_PARS = /* glsl */ `
uniform vec2 uBall;
uniform vec2 uGrid;
uniform sampler2D uLeaves;
uniform sampler2D uShape;
`;

const CARD_VERTEX = /* glsl */ `
${INSTANCE_PARS}
${SWAY_PARS}
${GIVE_PARS}
attribute vec4 aTurn; // orientation of the card
attribute vec4 aOut;  // outward normal of the crown, light
attribute vec4 aLeaf; // corner, random number, size, place in the order
uniform float cfSpan;
varying vec4 cfCard;  // texture coordinates, random number, impostor share
vec3 cfTurn(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}
void cfVertex(bool before, out vec3 p, out vec3 n) {
  float corner = floor(aLeaf.x * 3.0 + 0.5);
  vec2 uv = vec2(mod(corner, 2.0), floor(corner * 0.5));
  float keep = iForm.w;
  float full = keep * mix(1.0, 1.18, smoothstep(0.8, 1.0, keep));
  // Fewer cards are larger, so the crown stays as dense as it was.
  float open = clamp((full - aLeaf.w) / (0.15 * full), 0.0, 1.0);
#ifdef CF_WHOLE
  float grow = 1.0;
#else
  float grow = min(2.3, inversesqrt(max(keep, 0.01)));
#endif
  float size = cfSpan * aLeaf.z * 4.0 * open * grow;
  vec4 turn = normalize(aTurn);
#if defined(CF_CAMERA) && !defined(CF_WHOLE)
  // Seen from the side a card is only a line, so it draws in.
  vec3 middle = cfHead(position) * iPlace.w + iPlace.xyz;
  size *= smoothstep(0.02, 0.3, abs(dot(cfHead(cfTurn(turn, vec3(0.0, 0.0, 1.0))), normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - middle))));
#endif
  float u = before ? iWind.y : iWind.x;
  float flow = before ? cfClock.y : cfClock.x;
  float own = (aLeaf.y + iForm.z) * 6.2832;
  float shake = min(0.4, 0.012 * u + 0.05 * min(1.0, u));
  float roll = shake * sin(flow * (8.0 + 5.0 * aLeaf.y) + own * 3.0);
  float nod = shake * 0.7 * sin(flow * (6.0 + 4.0 * fract(aLeaf.y * 7.0)) + own * 5.0);
  vec3 local = vec3((uv.x - 0.5) * size, (uv.y - 0.42) * size, 0.0);
  vec3 face = normalize(vec3(roll, nod, 1.0));
  local.z -= dot(local.xy, face.xy);
  p = position + cfTurn(turn, local);
  n = cfTurn(turn, face);
  p = cfHead(p) * iPlace.w;
  n = cfHead(n);
  p += cfSway(before, iPlace.w);
  cfLean(before, p, n);
  p += iPlace.xyz;
  cfYield(before, p);
  if (!before) {
    float tile = floor(aLeaf.y * ${float(CARD_TILES * CARD_TILES)} * 0.9999);
    if (fract(aLeaf.y * 37.0) > 0.5) uv.x = 1.0 - uv.x;
    // A card that has grown shows several twigs instead of larger leaves.
    if (grow < 1.25 + 0.5 * fract(aLeaf.y * 53.0)) uv = (vec2(mod(tile, ${float(CARD_TILES)}), floor(tile / ${float(CARD_TILES)})) + uv) / ${float(CARD_TILES)};
    cfCard = vec4(uv, fract(aLeaf.y * 11.0 + iForm.z), iFade);
  }
}
`;

const BRANCH_VERTEX = /* glsl */ `
${INSTANCE_PARS}
${SWAY_PARS}
${GIVE_PARS}
attribute vec3 aBranch; // place in the order from thick to thin, radius, light
varying float cfFade;
void cfVertex(bool before, out vec3 p, out vec3 n) {
#ifdef CF_OWN_TWIGS
  float shown = 1.08;
#else
  float shown = min(1.0, 0.35 + 1.5 * iForm.w) * 1.08;
#endif
  float open = clamp((shown - aBranch.x) / 0.08, 0.0, 1.0);
  float more = -aBranch.y * (1.0 - open);
#if defined(CF_CAMERA) && defined(CF_OWN_TWIGS)
  // Limbs thinner than a pixel would vanish between the samples, and leave a slender tree a bare pole.
  float away = distance((modelMatrix * vec4(cfHead(position) * iPlace.w + iPlace.xyz, 1.0)).xyz, cameraPosition);
  more += open * clamp(away * 0.0016 / projectionMatrix[1][1] - aBranch.y, 0.0, aBranch.y * 2.0 + 0.008);
#endif
  p = cfHead(position + normal * more) * iPlace.w;
  n = cfHead(normal);
  p += cfSway(before, iPlace.w);
  cfLean(before, p, n);
  p += iPlace.xyz;
  cfYield(before, p);
  cfFade = iFade;
}
`;

/** Pattern that hands a pixel either to the mesh or to the impostor. */
const DITHER = /* glsl */ `
float cfNoise(vec2 at) { return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715)))); }
`;

/** Direct light dimmed by the crown. Goes after whatever defines RE_Direct for the surface. */
const SELF_SHADED_LIGHT = (inner: string): string => /* glsl */ `
void cfDimmedDirect(const in IncidentLight light, const in vec3 position, const in vec3 nrm, const in vec3 view, const in vec3 clearcoat, const in PhysicalMaterial material, inout ReflectedLight reflected) {
  IncidentLight dimmed = light;
  dimmed.color *= cfSun;
  ${inner}(dimmed, position, nrm, view, clearcoat, material, reflected);
}
#undef RE_Direct
#define RE_Direct cfDimmedDirect
`;

/** Flowers on forest cards, with the calendar of core/season.ts. Expects \`own\`, \`early\` and \`t\`. */
const FLOWER = /* glsl */ `
#ifdef CF_BLOSSOM
  float falls = ${float(BLOSSOM.fall)} + ${float(BLOSSOM.fallSpread)} * (own * 0.7 + early * 0.3);
  float buds = ${float(BLOSSOM.open)} + ${float(BLOSSOM.openSpread)} * early;
  float flower = t < falls ? smoothstep(buds, buds + ${float(BLOSSOM.grow)}, t) : 0.0;
  grown = flower > 0.0 ? flower : smoothstep(falls, falls + ${float(BLOSSOM.leaf)}, t);
#endif
`;

const LEAF_PARS = /* glsl */ `
${SPECIES_PARS}
varying vec4 cfTree;  // place in the tree at rest, random number of the tree
varying vec3 cfVar;   // light, sun through the crown, share of real shadow
uniform vec3 cfLeafColor;
uniform vec3 cfLeafThrough;
uniform vec2 cfHabit;
uniform vec2 cfTime;
float cfSun = 1.0;
vec3 cfThrough = vec3(0.0);
${WEATHER_FRAGMENT_PARS}
${DITHER}

/**
 * Colour of a leaf, with the calendar of core/season.ts.
 * @param own random number of the leaf
 * @param mid 1 along the midrib, 0 at the rim
 * @return false for a leaf that is not on the tree
 */
bool cfLeaf(float own, float mid, float detail, float light, vec3 at, out vec3 colour) {
  float other = fract(own * 7.31 + cfTree.w);
  float tone = (0.72 + 0.56 * own) * (0.88 + 0.24 * cfTree.w);
  vec3 green = cfLeafColor * tone;
  green = mix(green, green * vec3(1.55, 1.18, 0.62), smoothstep(0.72, 1.0, other) * 0.75);
  green = mix(green, green * vec3(0.72, 0.92, 1.12), smoothstep(0.35, 0.0, other) * 0.55);
  // Neighbours are never quite the same green.
  green *= mix(vec3(0.92, 1.0, 1.08), vec3(1.14, 1.02, 0.82), fract(cfTree.w * 5.7));
  vec3 through = cfLeafThrough * tone;
#ifdef CF_YEAR
  float patchy = 0.5 + 0.25 * (sin(at.x * 0.83 + at.y * 0.41 + 1.7) + sin(at.z * 0.77 - at.y * 0.53 + 0.4));
  float early = clamp(other * 0.58 + patchy * 0.42 + (0.5 - light) * 0.16, 0.0, 1.0);
  float hue = clamp(fract(own * 5.17) * 0.5 + (1.0 - patchy) * 0.35 + (fract(cfTree.w * 3.3) - 0.35) * 0.55 + cfHabit.y, 0.0, 1.0);
  float t = cfTime.x + (fract(cfTree.w * 9.1) - 0.5) * 0.035;
  float opens = ${float(LEAF_YEAR.bud)} + ${float(LEAF_YEAR.budSpread)} * own;
  float turns = ${float(LEAF_YEAR.turn)} + ${float(LEAF_YEAR.turnSpread)} * early;
  float dries = turns + ${float(LEAF_YEAR.dry)};
  float grown = max(cfHabit.x, smoothstep(opens, opens + ${float(LEAF_YEAR.grow)}, t));
  ${FLOWER}
  float turned = (1.0 - cfHabit.x) * smoothstep(turns, turns + ${float(LEAF_YEAR.colour)}, t);
  float dried = (1.0 - cfHabit.x) * smoothstep(dries, dries + ${float(LEAF_YEAR.dryTime)}, t);
  if (cfHabit.x < 0.5) {
    if (mid < 1.0 - grown * 1.1) return false;
    if (cfTime.y < 0.5 && t > turns + ${float(LEAF_YEAR.fall)} + ${float(LEAF_YEAR.fallSpread)} * own) return false;
  }
  vec3 fresh = vec3(0.150, 0.205, 0.034) * tone;
  green = mix(fresh, green, smoothstep(0.45, 1.0, grown));
  through = mix(fresh * 1.5, through, smoothstep(0.45, 1.0, grown));
  float creep = clamp(turned * 1.55 - 0.55 * mid, 0.0, 1.0);
  vec3 full = hue < 0.5 ? mix(CF_YELLOW, CF_ORANGE, hue * 2.0) : mix(CF_ORANGE, CF_RED, hue * 2.0 - 1.0);
  vec3 turning = mix(CF_YELLOW, full, smoothstep(0.4, 1.0, creep)) * tone;
  green = mix(green, turning, smoothstep(0.0, 0.55, creep));
  through = mix(through, turning * 1.45, smoothstep(0.0, 0.55, creep));
  float dead = clamp(dried * 1.6 - 0.6 * mid, 0.0, 1.0);
  green = mix(green, ${rgb(AUTUMN.brown)} * tone, dead * 0.9);
  through = mix(through, ${rgb(AUTUMN.brown)} * tone * 0.8, dead * 0.9);
#ifdef CF_BLOSSOM
  if (flower > 0.0) {
    // Flowers are paler toward the rim, and no two clusters have the same pink.
    green = mix(vec3(0.66, 0.26, 0.42), vec3(0.95, 0.72, 0.83), smoothstep(0.75, 0.1, mid)) * (0.8 + 0.3 * own);
#ifdef CF_FLOWER
    // The cards have no painted petals to deepen the colour.
    green *= CF_FLOWER * vec3(0.94, 0.72, 0.76);
#endif
    through = green * vec3(0.20, 0.25, 0.46);
    detail = mix(detail, 1.0, 0.6);
  }
#endif
#endif
  colour = green * detail;
  cfThrough = through * detail;
  // Inside a crown a leaf is either in the sun or in the shade of another.
  float gap = fract(own * 3.7 + 0.31);
  cfSun = mix(mix(cfVar.y, smoothstep(gap - 0.18, gap + 0.18, cfVar.y), 0.65), 1.0, cfVar.z);
  return true;
}

/** Rain and snow on a leaf that faces the sky by the share \`up\`. */
void cfLeafWeather(float own, float up, float light, inout vec3 colour, inout float rough) {
#ifdef CF_WEATHER
  float soaked = cfRain.w * mix(0.55, 1.0, light);
  colour *= mix(vec3(1.0), vec3(0.70, 0.76, 0.64), soaked);
  cfThrough *= mix(1.0, 0.7, soaked);
  rough = mix(rough, 0.36, soaked);
  float snow = clamp(cfSnow * 1.4 - 0.4 * own, 0.0, 1.0);
  cfWhite = smoothstep(0.1, 0.45, up + (snow - 0.7) * 0.5) * smoothstep(0.03, 0.3, snow);
  colour = mix(colour, vec3(0.80, 0.85, 0.93), cfWhite);
  cfThrough *= 1.0 - cfWhite * 0.9;
  rough = mix(rough, 0.75, cfWhite);
#endif
}
`;

/** Snow on this tree. Some hold a little more than others. */
const TREE_LOAD = /* glsl */ `
#ifdef CF_WEATHER
cfSnow = clamp(cfLoad * (0.8 + 0.4 * fract(iForm.z * 4.3)), 0.0, 1.0);
#endif
`;
const LOAD_PARS = /* glsl */ `
#ifdef CF_WEATHER
uniform float cfLoad;
varying float cfSnow;
#endif
`;

function install(material: THREE.Material, key: string, uniforms: object[], view: VelocityUniforms | null, edit: (shader: Shader) => void): void {
  material.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, ...uniforms, view ?? {});
    edit(shader);
    if (!view) return;
    shader.vertexShader = replace(shader.vertexShader, "void main() {", `${VELOCITY_VERTEX_PARS}\nvoid main() {`);
    shader.fragmentShader = replace(shader.fragmentShader, "void main() {", `${VELOCITY_FRAGMENT_PARS}\nvoid main() {`).replace(/}\s*$/, `${VELOCITY_FRAGMENT}\n}`);
  };
  material.customProgramCacheKey = () => `cf-forest-${key}-${view ? 1 : 0}`;
}

const trackMotion = (view: VelocityUniforms | null): string =>
  view
    ? /* glsl */ `
#include <project_vertex>
{
  vec3 pb; vec3 nb;
  cfVertex(true, pb, nb);
  cfClipNow = gl_Position;
  cfClipBefore = cfViewBefore * modelMatrix * vec4(pb, 1.0);
}`
    : "#include <project_vertex>";

/** Leaf cards of the forest. */
export function makeCardMaterial(forest: ForestUniforms, kind: KindUniforms, form: FormUniforms, view: VelocityUniforms | null): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62 });
  material.defines = { ...material.defines, CF_CAMERA: "" };
  install(material, "card", [forest, kind, form], view, (shader) => {
    let v = replace(
      shader.vertexShader,
      "void main() {",
      `${CARD_VERTEX}\n${OCTAHEDRON}\n${ATLAS_PARS}\n${SELF_SHADE}\n${LOAD_PARS}\nvarying vec4 cfTree;\nvarying vec3 cfVar;\nvarying vec3 cfOut;\nvoid main() {
      vec3 cfP; vec3 cfN;
      cfVertex(false, cfP, cfN);
      ${TREE_LOAD}
      cfTree = vec4(position, iForm.z);
      cfVar = vec3(aOut.w, cfThroughCrown(position, iForm.xy, 1.0), cfMapped(cfP.xz));
      cfOut = normalize(normalMatrix * cfHead(aOut.xyz));`,
    );
    v = replace(v, "#include <beginnormal_vertex>", "vec3 objectNormal = cfN;");
    v = replace(v, "#include <begin_vertex>", "vec3 transformed = cfP;");
    shader.vertexShader = replace(v, "#include <project_vertex>", trackMotion(view));
    let f = replace(shader.fragmentShader, "#include <common>", `#include <common>\nvarying vec4 cfCard;\nvarying vec3 cfOut;\nuniform sampler2D cfCards;\nfloat cfOwn = 0.0;\nfloat cfIsLeaf = 0.0;\n${LEAF_PARS}`);
    f = replace(f, "#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}\n${SELF_SHADED_LIGHT("cfLeafDirect")}`);
    f = replace(
      f,
      "#include <map_fragment>",
      /* glsl */ `
      if (cfNoise(gl_FragCoord.xy) < cfCard.w) discard;
      vec4 cfTexel = texture2D(cfCards, cfCard.xy);
      if (cfTexel.a < 0.5) discard;
      cfOwn = fract(cfTexel.g + cfCard.z);
      cfIsLeaf = step(0.17, cfTexel.b);
      cfSun = mix(cfVar.y, 1.0, cfVar.z);
      if (cfIsLeaf > 0.5) {
        if (!cfLeaf(cfOwn, clamp((cfTexel.b - 0.353) / 0.647, 0.0, 1.0), cfTexel.r, cfVar.x, cfTree.xyz, diffuseColor.rgb)) discard;
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(1.5, 1.8, 1.3), 0.25);
      } else {
        // The thinnest twigs hang on leaves, not on wood, so they go when the leaves do.
        #ifdef CF_YEAR
        vec3 none;
        if (!cfLeaf(cfCard.z, 0.9, 1.0, cfVar.x, cfTree.xyz, none)) discard;
        cfThrough = vec3(0.0);
        cfSun = mix(cfVar.y, 1.0, cfVar.z);
        #endif
        diffuseColor.rgb = CF_TWIG;
      }`,
    );
    f = replace(
      f,
      "#include <normal_fragment_maps>",
      /* glsl */ `
      {
        vec3 flat_ = normal;
        // Leaves of one card face different ways.
        float a = cfOwn * 43.98;
        normal = normalize(normal + mat3(viewMatrix) * vec3(cos(a), 0.25, sin(a)) * 0.8 * cfIsLeaf);
        normal = normalize(mix(normal, normalize(cfOut), 0.42));
        #ifdef CF_WEATHER
        if (cfIsLeaf > 0.5) cfLeafWeather(cfOwn, cfSkyward(flat_), cfVar.x, diffuseColor.rgb, roughnessFactor);
        else {
          cfWhite = smoothstep(-0.35, 0.25, cfSkyward(flat_)) * smoothstep(0.03, 0.3, cfSnow);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93), cfWhite);
        }
        #endif
      }`,
    );
    shader.fragmentShader = replace(f, "#include <aomap_fragment>", `${LEAF_OCCLUSION}\n#define CF_SHEEN 0.35\n${WET_SHEEN}`);
  });
  return material;
}

/** Trunks and branches of the forest. */
export function makeBranchMaterial(options: THREE.MeshStandardMaterialParameters, forest: ForestUniforms, kind: KindUniforms, form: FormUniforms, view: VelocityUniforms | null): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ ...options, roughness: 0.93 });
  material.defines = { ...material.defines, CF_CAMERA: "" };
  install(material, "branch", [forest, kind, form], view, (shader) => {
    let v = replace(
      shader.vertexShader,
      "void main() {",
      `${BRANCH_VERTEX}\n${OCTAHEDRON}\n${ATLAS_PARS}\n${SELF_SHADE}\n${LOAD_PARS}\nvarying vec4 cfVar;\nvarying vec2 cfLit;\nvoid main() {
      vec3 cfP; vec3 cfN;
      cfVertex(false, cfP, cfN);
      ${TREE_LOAD}
      cfVar = vec4(aBranch.z, aBranch.y, position.y, 0.0);
      cfLit = vec2(cfThroughCrown(position, iForm.xy, 2.0), cfMapped(cfP.xz));`,
    );
    v = replace(v, "#include <beginnormal_vertex>", "vec3 objectNormal = cfN;");
    v = replace(v, "#include <begin_vertex>", "vec3 transformed = cfP;");
    shader.vertexShader = replace(v, "#include <project_vertex>", trackMotion(view));
    let f = replace(shader.fragmentShader, "#include <common>", `#include <common>\nvarying float cfFade;\nvarying vec2 cfLit;\nfloat cfSun = 1.0;\n${DITHER}\n${WOOD_FRAGMENT_PARS}`);
    f = replace(f, "#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${SELF_SHADED_LIGHT("RE_Direct_Physical")}`);
    f = replace(f, "#include <map_fragment>", "if (cfNoise(gl_FragCoord.xy) < cfFade) discard;\ncfSun = mix(cfLit.x, 1.0, cfLit.y);\n#include <map_fragment>");
    f = replace(f, "#include <color_fragment>", WOOD_COLOR);
    f = replace(f, "#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${WOOD_WEATHER}`);
    shader.fragmentShader = replace(f, "#include <aomap_fragment>", `reflectedLight.indirectDiffuse *= cfOcclusion;\nreflectedLight.directSpecular *= 0.6;\n#define CF_SHEEN 1.0\n${WET_SHEEN}`);
  });
  return material;
}

/** Shadow pass for cards or branches. */
export function makeForestDepth(part: "card" | "branch", forest: ForestUniforms, kind: KindUniforms): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  install(material, `depth-${part}`, [forest, kind], null, (shader) => {
    const v = replace(
      shader.vertexShader,
      "void main() {",
      `${part === "card" ? CARD_VERTEX : BRANCH_VERTEX}\nvarying vec3 cfGrow;\nvoid main() {\nvec3 cfP; vec3 cfN;\ncfVertex(false, cfP, cfN);\ncfGrow = vec3(iForm.z, 0.0, 0.0);`,
    );
    shader.vertexShader = replace(v, "#include <begin_vertex>", "vec3 transformed = cfP;");
    if (part === "branch") return;
    const f = replace(shader.fragmentShader, "void main() {", `uniform sampler2D cfCards;\nuniform vec2 cfHabit;\nuniform vec2 cfTime;\nvarying vec4 cfCard;\nvarying vec3 cfGrow;\nvoid main() {`);
    shader.fragmentShader = replace(
      f,
      "#include <map_fragment>",
      /* glsl */ `
      vec4 cfTexel = texture2D(cfCards, cfCard.xy);
      if (cfTexel.a < 0.5) discard;
      #ifdef CF_YEAR
      if (cfHabit.x < 0.5) {
        bool leaf = cfTexel.b > 0.17;
        float own = leaf ? fract(cfTexel.g + cfCard.z) : cfCard.z;
        float t = cfTime.x + (fract(cfGrow.x * 9.1) - 0.5) * 0.035;
        float opens = ${float(LEAF_YEAR.bud)} + ${float(LEAF_YEAR.budSpread)} * own;
        float grown = smoothstep(opens, opens + ${float(LEAF_YEAR.grow)}, t);
        #ifdef CF_BLOSSOM
        float early = fract(own * 7.31 + cfGrow.x) * 0.58 + 0.21;
        #endif
        ${FLOWER}
        if ((leaf ? (cfTexel.b - 0.353) / 0.647 : 0.9) < 1.0 - 1.1 * grown) discard;
        if (cfTime.y < 0.5 && t > ${float(LEAF_YEAR.turn + LEAF_YEAR.fall)} + ${float(LEAF_YEAR.turnSpread)} * (fract(own * 7.31 + cfGrow.x) * 0.58 + 0.21) + ${float(LEAF_YEAR.fallSpread)} * own) discard;
      }
      #endif`,
    );
  });
  return material;
}

export { ATLAS_PARS, DITHER, INSTANCE_PARS, install, LEAF_PARS, LOAD_PARS, SELF_SHADE, SELF_SHADED_LIGHT, TREE_LOAD };
