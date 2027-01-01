import * as THREE from "three";
import type { ForestBudget } from "../core/forest";
import type { TreeParts } from "./forestParts";
import {
  ATLAS_PARS,
  INSTANCE_PARS,
  install,
  LEAF_PARS,
  LOAD_PARS,
  MARGIN,
  OCTAHEDRON,
  SELF_SHADE,
  SELF_SHADED_LIGHT,
  TREE_LOAD,
  type ForestUniforms,
  type FormUniforms,
  type KindUniforms,
} from "./forestShaders";
import { LEAF_LIGHT, LEAF_OCCLUSION, replace, WET_SHEEN, type VelocityUniforms } from "./shaders";

/** Mean linear colour of the bundled bark. From far away its pattern is gone. */
const BARK_MEAN = [0.1266, 0.1023, 0.0805] as const;
/** Coarsest mip that still keeps the views apart. */
const MAX_LOD = 3;
/** Cards drawn per view at most. More are smaller than a pixel of the picture. */
const BAKE_CARDS = 9000;

export interface ImpostorUniforms extends FormUniforms {
  uBare: THREE.IUniform<THREE.Texture | null>;
  uBark: THREE.IUniform<THREE.Color>;
  /** 1 while the camera looks up at a mirror image. */
  uFull: THREE.IUniform<number>;
}

/** Pictures of one tree from every direction above the ground. */
export class Impostor {
  readonly uniforms: ImpostorUniforms;
  private readonly leaves: THREE.WebGLRenderTarget;
  private readonly shape: THREE.WebGLRenderTarget;
  private bare: THREE.WebGLRenderTarget | null = null;
  private readonly parts: TreeParts;
  private readonly cards: THREE.Texture;
  private readonly span: number;
  private readonly size: number;
  private readonly twig: number;

  /** @param twig radius up to which wood has the colour of twigs, 0 to paint all of it like bark */
  constructor(parts: TreeParts, cards: THREE.Texture, span: number, bark: THREE.Color, budget: Pick<ForestBudget, "views" | "tile">, mean: readonly [number, number, number] | null = null, twig = 0) {
    this.twig = twig;
    this.parts = parts;
    this.cards = cards;
    this.span = span;
    this.size = budget.views * budget.tile;
    this.leaves = atlas(this.size);
    this.shape = atlas(this.size);
    this.uniforms = {
      uBall: { value: new THREE.Vector2(...parts.ball) },
      uGrid: { value: new THREE.Vector2(budget.views, budget.tile) },
      uLeaves: { value: this.leaves.texture },
      uShape: { value: this.shape.texture },
      uBare: { value: null },
      uBark: { value: new THREE.Color(...(mean ?? BARK_MEAN)).multiply(bark) },
      uFull: { value: 0 },
      uDense: { value: 1 },
    };
  }

  /** Video memory of the pictures in bytes. */
  get bytes(): number {
    return ((this.size * this.size * 4 * 4) / 3) * (this.bare ? 3 : 2);
  }

  /** Take the pictures. They stay valid for as long as the tree does. */
  bake(baker: ImpostorBaker, what: "leafy" | "bare"): void {
    const targets: [Picture, THREE.WebGLRenderTarget][] =
      what === "leafy"
        ? [["leaves", this.leaves], ["shape", this.shape]]
        : [["bare", (this.bare ??= atlas(this.size))]];
    for (const [picture, target] of targets) baker.take(target, picture, this.parts, this.cards, this.span, this.uniforms, this.twig);
    if (this.bare) this.uniforms.uBare.value = this.bare.texture;
  }

  dispose(): void {
    this.leaves.dispose();
    this.shape.dispose();
    this.bare?.dispose();
  }
}

/** Leaves with their light and coverage, normals with depth, or the normals of the wood alone with coverage. */
type Picture = "leaves" | "shape" | "bare";

function atlas(size: number): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  target.texture.colorSpace = THREE.NoColorSpace;
  return target;
}

const BAKE_VERTEX = (kind: "card" | "branch"): string => /* glsl */ `
uniform vec2 uBall;
uniform vec2 uGrid;
${OCTAHEDRON}
out vec4 vData;
out vec3 vNormal_;
out vec3 vOut;
out vec3 vView;
${
  kind === "card"
    ? /* glsl */ `
in vec4 aTurn;
in vec4 aOut;
in vec4 aLeaf;
uniform float cfSpan;
uniform float uKeep;
out vec2 vUv_;
vec3 cfTurn(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }`
    : "in vec3 aBranch;\nuniform float uWiden;\nuniform float uTwig;"
}
void main() {
  float cell = float(gl_InstanceID);
  vec2 at = vec2(mod(cell, uGrid.x), floor(cell / uGrid.x));
  vec3 d = cfUnfold(at / (uGrid.x - 1.0) * 2.0 - 1.0);
  vec3 r = cfAcross(d);
  vec3 u = cross(d, r);
  ${
    kind === "card"
      ? /* glsl */ `
  float corner = floor(aLeaf.x * 3.0 + 0.5);
  vec2 uv = vec2(mod(corner, 2.0), floor(corner * 0.5));
  float size = cfSpan * aLeaf.z * 4.0 * step(aLeaf.w, uKeep) * min(2.3, inversesqrt(uKeep));
  vec4 turn = normalize(aTurn);
  vec3 p = position + cfTurn(turn, vec3((uv.x - 0.5) * size, (uv.y - 0.42) * size, 0.0));
  vNormal_ = cfTurn(turn, vec3(0.0, 0.0, 1.0));
  vOut = aOut.xyz;
  float tile = floor(aLeaf.y * 4.0 * 0.9999);
  if (fract(aLeaf.y * 37.0) > 0.5) uv.x = 1.0 - uv.x;
  vUv_ = (vec2(mod(tile, 2.0), floor(tile * 0.5)) + uv) * 0.5;
  vData = vec4(fract(aLeaf.y * 11.0), aOut.w, 0.0, 0.0);`
      : /* glsl */ `
  // Twigs thinner than a pixel would break up, so they get a little wider.
  float pixel = uBall.y / uGrid.y;
  vec3 p = position + normal * max(0.0, pixel * uWiden - aBranch.y);
  p.y = max(p.y, -0.4);
  vNormal_ = normal;
  vOut = normal;
  vData = vec4(uTwig > 0.0 ? smoothstep(0.004, uTwig, aBranch.y) : 0.5, aBranch.z, 0.0, 0.0);`
  }
  vec3 q = (p - vec3(0.0, uBall.x, 0.0)) / uBall.y;
  float room = 1.0 - ${(MARGIN * 2).toFixed(1)} / uGrid.y;
  vec2 place = (at + 0.5 + 0.5 * room * vec2(dot(q, r), dot(q, u))) / uGrid.x;
  gl_Position = vec4(place * 2.0 - 1.0, -dot(q, d) * 0.98, 1.0);
  vData.z = dot(q, d);
  vView = d;
}
`;

const BAKE_FRAGMENT = (kind: "card" | "branch", picture: Picture): string => /* glsl */ `
out highp vec4 oPicture;
in vec4 vData;
in vec3 vNormal_;
in vec3 vOut;
in vec3 vView;
${kind === "card" ? "in vec2 vUv_;\nuniform sampler2D cfCards;" : ""}
void main() {
  vec3 n = normalize(vNormal_);
  if (dot(n, vView) < 0.0) n = -n;
  ${
    kind === "card"
      ? /* glsl */ `
  vec4 t = texture(cfCards, vUv_);
  if (t.a < 0.5) discard;
  float leaf = step(0.17, t.b);
  float own = fract(t.g + vData.x);
  float a = own * 43.98;
  n = normalize(n + vec3(cos(a), 0.25, sin(a)) * 0.8 * leaf);
  n = normalize(mix(n, normalize(vOut), 0.42));
  // Blue holds the place on the leaf, and stays below 0.17 on wood.
  vec4 leaves = vec4(own, leaf > 0.5 ? t.b : 0.0, vData.y, 1.0);`
      : "vec4 leaves = vec4(vData.x, 0.0, vData.y, 1.0);"
  }
  oPicture = ${picture === "leaves" ? "leaves" : `vec4(n * 0.5 + 0.5, ${picture === "bare" ? "1.0" : "vData.z * 0.5 + 0.5"})`};
}
`;

/** Averages four samples. Empty ones are 0, so the result is weighed by coverage, as later mips need it. */
const SHRINK_FRAGMENT = /* glsl */ `
out highp vec4 oPicture;
uniform sampler2D uLarge;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 2;
  oPicture = (texelFetch(uLarge, at, 0) + texelFetch(uLarge, at + ivec2(1, 0), 0) + texelFetch(uLarge, at + ivec2(0, 1), 0) + texelFetch(uLarge, at + ivec2(1, 1), 0)) * 0.25;
}
`;

/** Draws the pictures. One is enough for a forest; free it once everything is baked. */
export class ImpostorBaker {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private large: THREE.WebGLRenderTarget | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
  }

  take(target: THREE.WebGLRenderTarget, picture: Picture, parts: TreeParts, cards: THREE.Texture, span: number, look: ImpostorUniforms, twig: number): void {
    const { renderer, camera } = this;
    const views = look.uGrid.value.x ** 2;
    const size = target.width * 2;
    if (this.large?.width !== size) {
      this.large?.dispose();
      this.large = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    }
    const keep = Math.min(1, BAKE_CARDS / parts.cardCount);
    const uniforms = { uBall: look.uBall, uGrid: look.uGrid, cfSpan: { value: span }, cfCards: { value: cards }, uKeep: { value: keep }, uTwig: { value: twig }, uWiden: { value: picture === "bare" ? 0.32 : 0.45 } };
    const owned: { dispose(): void }[] = [];
    const part = (source: THREE.BufferGeometry, kind: "card" | "branch", indices: number): THREE.Mesh => {
      const geometry = share(source);
      geometry.instanceCount = views;
      geometry.setDrawRange(0, indices);
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: BAKE_VERTEX(kind),
        fragmentShader: BAKE_FRAGMENT(kind, picture),
        side: THREE.DoubleSide,
        blending: THREE.NoBlending,
      });
      owned.push(geometry, material);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      return mesh;
    };
    const scene = new THREE.Scene();
    const wood = views * parts.wood.fine.index!.count > 6e6 ? parts.wood.coarse : parts.wood.fine;
    scene.add(part(wood, "branch", Infinity));
    if (picture !== "bare") scene.add(part(parts.cards, "card", Math.ceil(parts.cardCount * keep) * 6));

    const square = new THREE.PlaneGeometry(2, 2);
    const shrink = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { uLarge: { value: this.large.texture } },
      vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: SHRINK_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    owned.push(square, shrink);
    const screen = new THREE.Mesh(square, shrink);
    screen.frustumCulled = false;

    const before = { target: renderer.getRenderTarget(), face: renderer.getActiveCubeFace(), level: renderer.getActiveMipmapLevel(), clear: renderer.autoClear, alpha: renderer.getClearAlpha(), colour: renderer.getClearColor(new THREE.Color()), auto: renderer.shadowMap.autoUpdate, needs: renderer.shadowMap.needsUpdate, xr: renderer.xr.enabled };
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.large);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(screen, camera);
    renderer.setRenderTarget(before.target, before.face, before.level);
    renderer.setClearColor(before.colour, before.alpha);
    renderer.autoClear = before.clear;
    renderer.shadowMap.autoUpdate = before.auto;
    renderer.shadowMap.needsUpdate = before.needs;
    renderer.xr.enabled = before.xr;
    for (const item of owned) item.dispose();
  }

  dispose(): void {
    this.large?.dispose();
    this.large = null;
  }
}

/** An instanced geometry that uses the buffers of another one. */
export function share(source: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.boundingSphere = source.boundingSphere;
  return geometry;
}

const IMPOSTOR_VERTEX = /* glsl */ `
${INSTANCE_PARS}
${OCTAHEDRON}
uniform vec2 uBall;
uniform vec2 uGrid;
varying vec3 cfRest;          // point on the picture plane, in the space of the tree
flat varying vec3 cfEye;      // camera in the space of the tree
flat varying vec4 cfPlace;    // height of the foot, scale, cosine and sine of the heading
flat varying vec3 cfShare;    // weights of the three nearest views
flat varying vec4 cfCellsA;   // their cells
flat varying vec2 cfCellsB;
varying vec4 cfTree;
varying float cfFade;
flat varying float cfMap;

void cfVertex(bool before, vec3 rest, out vec3 p) {
  p = cfHead(rest) * iPlace.w;
  vec3 n = vec3(0.0, 1.0, 0.0);
  cfLean(before, p, n);
  p += iPlace.xyz;
}
`;

const IMPOSTOR_PARS = /* glsl */ `
uniform sampler2D uBare;
uniform vec3 uBark;
varying vec3 cfRest;
flat varying vec3 cfEye;
flat varying vec4 cfPlace;
flat varying vec3 cfShare;
flat varying vec4 cfCellsA;
flat varying vec2 cfCellsB;
varying float cfFade;
flat varying float cfMap;
float cfIsLeaf = 0.0;
float cfOwn = 0.0;
vec3 cfFacing = vec3(0.0);

vec2 cfLook(vec2 cell, vec3 ray, float deep) {
  vec3 d = cfUnfold(cell / (uGrid.x - 1.0) * 2.0 - 1.0);
  vec3 r = cfAcross(d);
  vec3 u = cross(d, r);
  vec3 q = (cfRest - vec3(0.0, uBall.x, 0.0)) / uBall.y;
  q += ray * (deep - dot(q, d)) / min(-0.15, dot(ray, d));
  vec2 at = clamp(vec2(dot(q, r), dot(q, u)), -1.0, 1.0);
  return (cell + 0.5 + 0.5 * (1.0 - ${(MARGIN * 2).toFixed(1)} / uGrid.y) * at) / uGrid.x;
}

/** Follow the ray through one picture, correct for depth once, and add what it shows. */
void cfView(vec2 cell, float weight, vec3 ray, float lod, inout vec4 leaves, inout vec4 shape, inout vec4 bare) {
  vec2 at = cfLook(cell, ray, 0.0);
  float cover = textureLod(uLeaves, at, lod).a;
  float deep = cover > 0.05 ? textureLod(uShape, at, lod).a / cover * 2.0 - 1.0 : 0.0;
  at = cfLook(cell, ray, deep);
  leaves += textureLod(uLeaves, at, lod) * weight;
  shape += textureLod(uShape, at, lod) * weight;
#ifdef CF_YEAR
  bare += textureLod(uBare, at, lod) * weight;
#endif
}
`;

const IMPOSTOR_SAMPLE = (one: boolean): string => /* glsl */ `
vec3 cfRay = normalize(cfRest - cfEye);
vec2 cfStepX = vec2(length(dFdx(cfRest)), length(dFdy(cfRest)));
float cfLod = clamp(log2(max(cfStepX.x, cfStepX.y) * uGrid.y / (2.0 * uBall.y)), 0.0, ${MAX_LOD.toFixed(1)});
float cfGrain = cfNoise(gl_FragCoord.xy);
if (cfGrain >= cfFade) discard;
vec4 cfLeaves = vec4(0.0);
vec4 cfShape = vec4(0.0);
vec4 cfTwigs = vec4(0.0);
${
  one
    ? /* glsl */ `
float cfPick = cfNoise(gl_FragCoord.yx + 17.0);
cfView(cfPick < cfShare.x ? cfCellsA.xy : cfPick < cfShare.x + cfShare.y ? cfCellsA.zw : cfCellsB, 1.0, cfRay, cfLod, cfLeaves, cfShape, cfTwigs);`
    : /* glsl */ `
if (cfShare.x > 0.02) cfView(cfCellsA.xy, cfShare.x, cfRay, cfLod, cfLeaves, cfShape, cfTwigs);
if (cfShare.y > 0.02) cfView(cfCellsA.zw, cfShare.y, cfRay, cfLod, cfLeaves, cfShape, cfTwigs);
if (cfShare.z > 0.02) cfView(cfCellsB, cfShare.z, cfRay, cfLod, cfLeaves, cfShape, cfTwigs);`
}
// Thin foliage covers a pixel in part. A little noise turns that into fewer pixels.
float cfCut = 0.45 + 0.3 * (fract(cfGrain * 7.0) - 0.5);
bool cfSolid = cfLeaves.a > cfCut;
vec3 cfKept = cfLeaves.rgb / max(cfLeaves.a, 1e-3);
vec4 cfForm = cfShape / max(cfLeaves.a, 1e-3);
vec3 cfN = normalize(cfForm.xyz * 2.0 - 1.0 + vec3(0.0, 1e-3, 0.0));
vec3 cfAt = vec3(0.0, uBall.x, 0.0) + ((cfRest - vec3(0.0, uBall.x, 0.0)) / uBall.y + cfRay * (cfForm.w * 2.0 - 1.0) * -1.0) * uBall.y;
cfOwn = cfKept.r;
cfIsLeaf = smoothstep(0.12, 0.3, cfKept.g);
vec3 cfVar = vec3(cfKept.b, 1.0, cfMap);
cfVar.y = cfThroughCrown(cfAt, cfPlace.zw, max(cfLod, 1.0));
vec3 cfBole = uBark * mix(0.8, 1.1, cfVar.x);
#ifdef CF_OWN_TWIGS
cfBole = mix(CF_TWIG, cfBole, clamp(cfKept.r, 0.0, 1.0));
#endif
if (cfSolid && cfIsLeaf > 0.1) {
  vec3 colour;
  if (cfLeaf(cfOwn, clamp((cfKept.g / max(cfIsLeaf, 0.3) - 0.353) / 0.647, 0.0, 1.0), CF_DETAIL, cfVar.x, cfAt, colour)) diffuseColor.rgb = mix(cfBole, colour, cfIsLeaf);
  else cfSolid = false;
}
else { diffuseColor.rgb = cfBole; cfSun = mix(cfVar.y, 1.0, cfVar.z); }
#ifdef CF_YEAR
// Twigs thinner than a pixel cover some of its samples. Without samples, noise drops whole pixels instead.
if (!cfSolid && cfTwigs.a > (cfSmooth > 0.5 ? 0.06 : 0.26 + 0.45 * fract(cfGrain * 7.0))) {
  if (cfSmooth > 0.5) diffuseColor.a = min(1.0, cfTwigs.a * 1.15);
  cfSolid = true;
  cfIsLeaf = 0.0;
  cfThrough = vec3(0.0);
  cfN = normalize(cfTwigs.rgb / cfTwigs.a * 2.0 - 1.0 + vec3(0.0, 1e-3, 0.0));
#ifdef CF_OWN_TWIGS
  // What fills a pixel is the trunk or a limb.
  diffuseColor.rgb = mix(CF_TWIG, uBark, 0.03 + 0.77 * smoothstep(0.8, 1.0, cfTwigs.a));
#else
  diffuseColor.rgb = mix(CF_TWIG, uBark, 0.15);
#endif
  cfVar.x = 0.6;
  cfSun = 0.7;
}
#endif
if (!cfSolid) discard;
cfFacing = vec3(cfN.x * cfPlace.z + cfN.z * cfPlace.w, cfN.y, cfN.z * cfPlace.z - cfN.x * cfPlace.w);
`;

/** Far trees: one square each that always shows the pictures taken from the nearest directions. */
export function makeImpostorMaterial(forest: ForestUniforms, kind: KindUniforms, look: ImpostorUniforms, detail: number, one: boolean, view: VelocityUniforms | null): THREE.MeshStandardMaterial {
  // Coverage goes out as alpha. This blending keeps it from making the canvas see-through.
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  install(material, `impostor-${one ? 1 : 3}`, [forest, kind, look, { cfDetail: { value: detail } }], view, (shader) => {
    let v = replace(
      shader.vertexShader,
      "void main() {",
      /* glsl */ `${IMPOSTOR_VERTEX}
      ${LOAD_PARS}
      uniform float uFull;
      void main() {
        vec3 middle = vec3(0.0, uBall.x, 0.0);
        vec3 eye = ((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - iPlace.xyz) / iPlace.w;
        cfEye = vec3(eye.x * iForm.x - eye.z * iForm.y, eye.y, eye.z * iForm.x + eye.x * iForm.y);
        vec3 d = normalize(cfEye - middle);
        vec3 r = cfAcross(d);
        vec3 u = cross(d, r);
        cfRest = middle + (r * position.x + u * position.y) * uBall.y;
        vec3 cfP;
        cfVertex(false, cfRest, cfP);
        ${TREE_LOAD}
        cfPlace = vec4(iPlace.y, iPlace.w, iForm.xy);
        cfTree = vec4(0.0, 0.0, 0.0, iForm.z);
        cfFade = uFull > 0.5 ? 1.0 : iFade;
        cfMap = 0.0;
        // The three pictures around the direction to the camera.
        d.y = max(d.y, 0.0);
        vec2 at = (cfFold(normalize(d)) * 0.5 + 0.5) * (uGrid.x - 1.0);
        vec2 low = min(floor(at), uGrid.x - 2.0);
        vec2 part = at - low;
        bool upper = part.x + part.y > 1.0;
        cfCellsA = upper ? vec4(low + 1.0, low + vec2(0.0, 1.0)) : vec4(low, low + vec2(1.0, 0.0));
        cfCellsB = upper ? low + vec2(1.0, 0.0) : low + vec2(0.0, 1.0);
        cfShare = upper ? vec3(part.x + part.y - 1.0, 1.0 - part.x, 1.0 - part.y) : vec3(1.0 - part.x - part.y, part.x, part.y);`,
    );
    v = replace(v, "#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);");
    v = replace(v, "#include <begin_vertex>", "vec3 transformed = cfP;");
    shader.vertexShader = view
      ? replace(v, "#include <project_vertex>", "#include <project_vertex>\n{ vec3 pb; cfVertex(true, cfRest, pb); cfClipNow = gl_Position; cfClipBefore = cfViewBefore * modelMatrix * vec4(pb, 1.0); }")
      : v;
    let f = replace(shader.fragmentShader, "#include <common>", `#include <common>\nuniform float cfDetail;\nuniform float cfSmooth;\n#define CF_DETAIL cfDetail\n${LEAF_PARS.replace("varying vec3 cfVar;", "")}\n${OCTAHEDRON}\n${ATLAS_PARS}\n${SELF_SHADE}\n${IMPOSTOR_PARS}`);
    f = f.replace("bool cfLeaf(", "vec3 cfVar = vec3(1.0);\nbool cfLeaf(");
    f = replace(f, "#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${LEAF_LIGHT}\n${SELF_SHADED_LIGHT("cfLeafDirect")}`);
    f = replace(f, "#include <map_fragment>", IMPOSTOR_SAMPLE(one).replace("vec3 cfVar = ", "cfVar = "));
    f = replace(
      f,
      "#include <normal_fragment_maps>",
      /* glsl */ `
      normal = normalize((viewMatrix * vec4(cfFacing, 0.0)).xyz);
      #ifdef CF_WEATHER
      cfLeafWeather(cfOwn, cfFacing.y, cfVar.x, diffuseColor.rgb, roughnessFactor);
      #endif`,
    );
    shader.fragmentShader = replace(f, "#include <aomap_fragment>", `${LEAF_OCCLUSION}\n#define CF_SHEEN 0.35\n${WET_SHEEN}`);
  });
  return material;
}
