import * as THREE from "three";
import { isEvergreen, wrapYear } from "../core/season";
import { SPECIES } from "../core/species";
import type { GrowResult, Quality } from "../core/types";
import { buildTreeParts, cardSpan, type TreeParts } from "../three/forestParts";
import { buildBones, type TreeBones } from "./bones";
import { bakeGrowth, bakeSway, type BoneClip } from "./clips";
import { barkFor, drawTwigs, paintLeafNormals, paintLeaves, PATCHES, TWIG_TILES, type Bark, type BarkImages } from "./pictures";
import { encodePng, GlbWriter } from "./write";

export type { BarkImages } from "./pictures";

/** Leaf cards, triangles of wood, bones and picture size per quality level. */
const DETAIL: Record<Quality, { cards: number; wood: number; bones: number; picture: number; bark: number }> = {
  mobile: { cards: 1500, wood: 1800, bones: 48, picture: 512, bark: 512 },
  low: { cards: 3500, wood: 3600, bones: 80, picture: 1024, bark: 512 },
  medium: { cards: 9000, wood: 7000, bones: 128, picture: 1024, bark: 1024 },
  high: { cards: 18000, wood: 15000, bones: 200, picture: 2048, bark: 1024 },
};
/** Keys per second. Players fill in what lies between. */
const SWAY_RATE = 15;
const GROW_RATE = 8;
/** Trembling of the leaves: times per second, and keys per tremble. */
const FLUTTER = { rate: 1.4, keys: 8 };

/** Wind of the `Sway` clip. */
export interface GlbSway {
  /** Mean wind speed in m/s. Defaults to 6. */
  strength?: number;
  /** How much the wind swells and drops, 0 for steady, 1 for very unsteady. Defaults to 0.35. */
  gustiness?: number;
  /** Direction the wind blows toward along x and z. Defaults to [1, 0]. Turn the tree in the game for any other. */
  direction?: [number, number];
  /** Length of the loop in seconds. Defaults to 6. */
  seconds?: number;
  /** Lets leaves tremble with two morph targets. Defaults to true. Without it the leaves only follow their branch. */
  flutter?: boolean;
}

/** Settings of `exportTreeGlb`. */
export interface TreeGlbOptions {
  /** Size of the file: leaf cards, triangles, bones and pictures. Defaults to "medium". */
  quality?: Quality;
  /** Most bones the tree may have, up to 255. By default what suits the quality. */
  bones?: number;
  /** Wind for a clip named `Sway` that loops without a seam. `false` leaves it out. */
  sway?: GlbSway | false;
  /** Adds a clip named `Grow` from seedling to finished tree, 8 seconds long unless told otherwise. */
  growth?: boolean | { seconds?: number };
  /** Time of year that the leaves show, from 0 for 1 January to 1 for 31 December. `null` or nothing is plain summer. */
  year?: number | null;
  /** More times of year in the same file, by name, as material variants. See `SEASONS`. */
  variants?: Record<string, number | null>;
  /** Bark as PNG or JPEG files. Needed outside of browsers for species that wear the bundled scan; they stay plain without it. */
  bark?: BarkImages;
}

/** Times of year for `TreeGlbOptions.variants`, one from the middle of each season. */
export const SEASONS = { spring: 0.29, summer: 0.5, autumn: 0.79, winter: 0.95 } as const;

/**
 * Save a grown tree as an animated GLB file for Unity, Godot, Blender and everything else that reads glTF 2.0.
 * It has a skeleton, a wind loop named `Sway`, and a growth clip named `Grow` if asked for.
 * @param result tree from `growTree` or `tree.result`
 * @return contents of the .glb file
 */
export async function exportTreeGlb(result: GrowResult, options: TreeGlbOptions = {}): Promise<ArrayBuffer> {
  const { species } = result.params;
  const detail = DETAIL[options.quality ?? "medium"];
  const bones = buildBones(result, options.bones ?? detail.bones);
  // More leaf cards than needed, because any part of them from the start is an even sample of the crown.
  const parts = buildTreeParts(result, { cards: Math.max(detail.cards * 2, 6000), wood: [detail.wood, 60] });
  const sway = options.sway === false ? null : { strength: 6, gustiness: 0.35, direction: [1, 0] as [number, number], seconds: 6, flutter: true, ...options.sway };
  if (sway) sway.seconds = Math.min(60, Math.max(1, sway.seconds));

  const writer = new GlbWriter({
    asset: { version: "2.0", generator: "CanopyForge", extras: { species, age: result.age, seed: result.params.seed, height: Math.round(result.height * 100) / 100 } },
    scene: 0,
  });
  const materials: Record<string, unknown>[] = [];
  const meshes: Record<string, unknown>[] = [];
  const nodes: Record<string, unknown>[] = [];

  const boneNodes = (first: number): void => {
    const at = (b: number): THREE.Vector3 => new THREE.Vector3().fromArray(result.skeleton.position, bones.pivot[b] * 3);
    for (let b = 0; b < bones.count; b++) {
      const children = bones.parent.flatMap((p, k) => (p === b ? [first + k] : []));
      const up = bones.parent[b];
      const place = up < 0 ? at(b) : at(b).sub(at(up));
      nodes.push({ name: bones.name[b], translation: place.toArray().map(Math.fround), ...(children.length ? { children } : {}) });
    }
  };

  // Wood
  const bark = await barkFor(species, options.bark, detail.bark);
  materials.push(await barkMaterial(writer, result, bark));
  meshes.push({ name: "Wood", primitives: [{ ...woodPrimitive(writer, result, parts, bones, bark), material: 0 }] });

  // Leaves, once per time of year
  const twigs = drawTwigs(species, detail.picture);
  const moments: [string, number | null][] = [["Leaves", options.year ?? null], ...Object.entries(options.variants ?? {})];
  const variants = moments.slice(1);
  const seen = new Map<number | null, number>();
  const leaves: number[] = [];
  let leafy = false;
  let bumps: number | null = null;
  for (const [name, time] of moments) {
    // Evergreens look the same all year, so one picture does for all.
    const year = time === null || isEvergreen(species) ? null : wrapYear(time);
    if (!seen.has(year)) {
      const pixels = paintLeaves(species, year, twigs, detail.picture);
      if (pixels) leafy = true;
      // A bare tree that can change its season keeps the mesh and draws nothing on it.
      const image = pixels ? await encodePng(pixels, detail.picture, detail.picture, true) : await encodePng(new Uint8Array(64), 4, 4, true);
      seen.set(year, materials.length);
      const label = name === "Leaves" && year !== null && variants.find(([, t]) => t !== null && wrapYear(t) === year)?.[0];
      const title = name === "Leaves" ? (label ? `Leaves ${label}` : "Leaves") : `Leaves ${name}`;
      if (pixels) bumps ??= writer.texture(await encodePng(paintLeafNormals(twigs, detail.picture / 2), detail.picture / 2, detail.picture / 2, false), "Leaves normal", false);
      if (pixels || variants.length > 0) materials.push({
        name: title,
        pbrMetallicRoughness: { baseColorTexture: { index: writer.texture(image, title, false) }, metallicFactor: 0, roughnessFactor: 0.65 },
        ...(pixels ? { normalTexture: { index: bumps } } : {}),
        alphaMode: "MASK",
        alphaCutoff: 0.4,
      });
    }
    leaves.push(seen.get(year)!);
  }
  const flutter = sway?.flutter ? Math.min(0.4, 0.012 * sway.strength + 0.05 * Math.min(1, sway.strength)) : 0;
  if (leafy) {
    const { targets, ...primitive } = leafPrimitive(writer, result, parts, bones, detail.cards, flutter);
    meshes.push({
      name: "Leaves",
      ...(targets ? { weights: [0.5, 0.5], extras: { targetNames: ["FlutterA", "FlutterB"] } } : {}),
      primitives: [{
        ...primitive,
        ...(targets ? { targets } : {}),
        material: leaves[0],
        ...(variants.length ? { extensions: { KHR_materials_variants: { mappings: [...new Set(leaves.slice(1))].map((material) => ({ material, variants: variants.flatMap((_, k) => (leaves[k + 1] === material ? [k] : [])) })) } } } : {}),
      }],
    });
  }

  const first = meshes.length;
  meshes.forEach((mesh, i) => nodes.push({ name: mesh.name, mesh: i, skin: 0 }));
  boneNodes(first);
  const inverse = new Float32Array(bones.count * 16);
  for (let b = 0; b < bones.count; b++) {
    const [x, y, z] = result.skeleton.position.subarray(bones.pivot[b] * 3, bones.pivot[b] * 3 + 3);
    new THREE.Matrix4().makeTranslation(-x, -y, -z).toArray(inverse, b * 16);
  }

  const animations: Record<string, unknown>[] = [];
  if (sway) {
    const clip = bakeSway(result, bones, { seconds: sway.seconds, rate: SWAY_RATE, speed: Math.max(0, sway.strength), gustiness: Math.max(0, sway.gustiness), direction: sway.direction });
    const animation = animate(writer, "Sway", clip, "rotation", first);
    if (leafy && flutter > 0) addFlutter(writer, animation, sway.seconds, 1);
    animations.push(animation);
  }
  if (options.growth) {
    const seconds = Math.min(120, Math.max(0.5, (options.growth === true ? undefined : options.growth.seconds) ?? 8));
    animations.push(animate(writer, "Grow", bakeGrowth(result, bones, { seconds, rate: GROW_RATE }), "scale", first));
  }

  Object.assign(writer.json, {
    scenes: [{ name: "Tree", nodes: [...meshes.keys(), first] }],
    nodes,
    meshes,
    materials,
    skins: [{ name: "Tree", skeleton: first, joints: bones.parent.map((_, b) => first + b), inverseBindMatrices: writer.accessor(inverse, "MAT4") }],
    ...(animations.length ? { animations } : {}),
    ...(leafy && variants.length ? { extensionsUsed: ["KHR_materials_variants"], extensions: { KHR_materials_variants: { variants: variants.map(([name]) => ({ name })) } } } : {}),
  });
  return writer.finish();
}

interface Animation extends Record<string, unknown> {
  name: string;
  channels: unknown[];
  samplers: unknown[];
}

function animate(writer: GlbWriter, name: string, clip: BoneClip, path: "rotation" | "scale", first: number): Animation {
  const input = writer.accessor(clip.times, "SCALAR", "time");
  const animation: Animation = { name, channels: [], samplers: [] };
  clip.values.forEach((values, bone) => {
    if (!values) return;
    animation.channels.push({ sampler: animation.samplers.length, target: { node: first + bone, path } });
    animation.samplers.push({ input, output: writer.accessor(values, path === "rotation" ? "VEC4" : "VEC3"), interpolation: "LINEAR" });
  });
  return animation;
}

/** Every leaf trembles at its own moment: two targets that take turns add up to any phase. */
function addFlutter(writer: GlbWriter, animation: Animation, seconds: number, node: number): void {
  const rounds = Math.max(1, Math.round(seconds * FLUTTER.rate));
  const keys = rounds * FLUTTER.keys;
  const values = new Float32Array((keys + 1) * 2);
  for (let k = 0; k <= keys; k++) {
    const turn = ((k % keys) / FLUTTER.keys) * Math.PI * 2;
    values.set([0.5 + 0.5 * Math.sin(turn), 0.5 + 0.5 * Math.cos(turn)], k * 2);
  }
  animation.channels.push({ sampler: animation.samplers.length, target: { node, path: "weights" } });
  animation.samplers.push({ input: writer.accessor(Float32Array.from({ length: keys + 1 }, (_, k) => (k * seconds) / keys), "SCALAR", "time"), output: writer.accessor(values, "SCALAR"), interpolation: "LINEAR" });
}

async function barkMaterial(writer: GlbWriter, result: GrowResult, { map, normalMap, pixels, mean }: Bark): Promise<Record<string, unknown>> {
  const { bark } = SPECIES[result.params.species].look;
  const texture = async (data: Uint8Array, name: string): Promise<number> => writer.texture(pixels ? await encodePng(data, pixels, pixels, false) : data, name, true);
  const tint = bark.map((v, c) => Math.min(1, map ? v : v * mean[c]));
  return {
    name: "Bark",
    pbrMetallicRoughness: { baseColorFactor: [...tint, 1], metallicFactor: 0, roughnessFactor: 0.93, ...(map ? { baseColorTexture: { index: await texture(map, "Bark") } } : {}) },
    ...(normalMap ? { normalTexture: { index: await texture(normalMap, "Bark normal") } } : {}),
  };
}

/** Bones and shares for a list of vertices. */
function skinned(writer: GlbWriter, bones: TreeBones, node: ArrayLike<number>, count: number): { JOINTS_0: number; WEIGHTS_0: number } {
  const joints = new Uint8Array(count * 4);
  const weights = new Uint8Array(count * 4);
  for (let v = 0; v < count; v++) {
    const from = node[v] * 4;
    let left = 255;
    for (let k = 3; k > 0; k--) {
      const w = Math.round(bones.weights[from + k] * 255);
      if (w === 0) continue;
      weights[v * 4 + k] = w;
      joints[v * 4 + k] = bones.joints[from + k];
      left -= w;
    }
    // The largest share takes what rounding leaves over.
    weights[v * 4] = left;
    joints[v * 4] = bones.joints[from];
  }
  return { JOINTS_0: writer.accessor(joints, "VEC4", "vertex"), WEIGHTS_0: writer.accessor(weights, "VEC4", "vertex", true) };
}

const byte = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v)));

function woodPrimitive(writer: GlbWriter, result: GrowResult, parts: TreeParts, bones: TreeBones, { map, normalMap, mean }: Bark): Record<string, unknown> {
  const { look } = SPECIES[result.params.species];
  const g = parts.wood.fine;
  const { position, normal, uv, aBranch } = g.attributes;
  const n = position.count;
  const normals = new Float32Array(n * 3);
  const colours = new Uint8Array(n * 4);
  const twig = look.twig ?? [0.08, 0.063, 0.048];
  const smooth = THREE.MathUtils.smoothstep;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v3.fromBufferAttribute(normal, i).normalize().toArray(normals, i * 3);
    const thin = 0.82 * (1 - smooth(aBranch.getY(i), 0.004, look.twigSize ?? 0.05));
    const shade = Math.min(1, (0.5 + 0.6 * aBranch.getZ(i)) * (0.45 + 0.55 * smooth(position.getY(i), -0.05, 0.5)));
    // Wood inside the crown gets less light, but never as little as a dark picture would show.
    const dim = 0.35 + 0.65 * shade;
    for (let c = 0; c < 3; c++) {
      const own = look.bark[c] * mean[c];
      colours[i * 4 + c] = byte((1 + (Math.min(1, twig[c] / own) - 1) * thin) * dim);
    }
    colours[i * 4 + 3] = 255;
  }
  const index = g.index!.array;
  // Enough below ground for a slope, and no long stump under the tree in an editor.
  const deep = -Math.min(0.35, result.height * 0.05);
  const places = Float32Array.from(position.array, (v, i) => (i % 3 === 1 ? Math.max(deep, v) : v));
  const textured: Record<string, number> = {};
  if (map) {
    // Pictures start at the top in glTF and at the bottom in three.js.
    const uvs = Float32Array.from(uv.array, (v, i) => (i % 2 ? 1 - v : v));
    textured.TEXCOORD_0 = writer.accessor(uvs, "VEC2", "vertex");
  }
  if (normalMap) {
    const plain = new THREE.BufferGeometry();
    plain.setAttribute("position", position).setAttribute("uv", uv).setAttribute("normal", new THREE.BufferAttribute(normals, 3)).setIndex(g.index);
    plain.computeTangents();
    const tangents = plain.attributes.tangent.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const at = i * 4;
      const long = Math.hypot(tangents[at], tangents[at + 1], tangents[at + 2]);
      // A corner of a triangle without any width has no direction of its own, so any will do.
      if (!(long > 0.5)) {
        v3.fromArray(normals, i * 3);
        v3.cross(Math.abs(v3.y) < 0.9 ? THREE.Object3D.DEFAULT_UP : new THREE.Vector3(1, 0, 0)).normalize().toArray(tangents, at);
      }
      tangents[at + 3] = tangents[at + 3] < 0 ? -1 : 1;
    }
    textured.TANGENT = writer.accessor(tangents, "VEC4", "vertex");
  }
  return {
    attributes: {
      POSITION: writer.accessor(places, "VEC3", "vertex"),
      NORMAL: writer.accessor(normals, "VEC3", "vertex"),
      ...textured,
      COLOR_0: writer.accessor(colours, "VEC4", "vertex", true),
      ...skinned(writer, bones, g.userData.node as Uint32Array, n),
    },
    indices: writer.accessor(n > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), "SCALAR", "index"),
  };
}

function leafPrimitive(writer: GlbWriter, result: GrowResult, parts: TreeParts, bones: TreeBones, limit: number, flutter: number): { attributes: Record<string, number>; indices: number; targets?: Record<string, number>[] } {
  const { look } = SPECIES[result.params.species];
  const { position, aTurn, aOut, aLeaf } = parts.cards.attributes;
  const span = cardSpan(look);
  const cards = parts.whole ? parts.cardCount : Math.min(limit, parts.cardCount);
  // Fewer cards are larger, so the crown stays as dense as it was. The live forest does the same.
  const grow = parts.whole ? 1 : Math.min(2.3, Math.sqrt(parts.cardCount / cards));
  // How much larger than a real twig that makes them.
  let [natural, sizes] = [0, 0];
  for (let k = 0; k < result.shoots.count; k++) natural += result.shoots.size[k] / result.shoots.count;
  for (let i = 0; i < parts.cardCount; i++) sizes += (aLeaf.getZ(i * 4) * 4) / parts.cardCount;
  const stretch = (sizes / natural) * grow;
  // Plants with few cards are seen from close by, and can afford cards that are not flat.
  const columns = cards * 2 <= limit ? 2 : 1;
  const rows = cards * 4 <= limit ? 2 : 1;
  const corners = (columns + 1) * (rows + 1);
  const n = cards * corners;
  const places = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const tangents = new Float32Array(n * 4);
  const uvs = new Float32Array(n * 2);
  const colours = new Uint8Array(n * 4);
  const shifts = [new Float32Array(n * 3), new Float32Array(n * 3)];
  const quads = cards * columns * rows;
  const index = new Uint32Array(quads * 12);
  const node = new Uint32Array(n);
  const turn = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const face = new THREE.Vector3();
  const out = new THREE.Vector3();
  const local = new THREE.Vector3();
  const fract = (v: number): number => v - Math.floor(v);
  for (let i = 0; i < cards; i++) {
    const v0 = i * corners;
    turn.fromBufferAttribute(aTurn, i * 4).normalize();
    at.fromBufferAttribute(position, i * 4);
    out.fromBufferAttribute(aOut, i * 4).normalize();
    const light = aOut.getW(i * 4);
    const own = aLeaf.getY(i * 4);
    const size = span * aLeaf.getZ(i * 4) * 4 * grow;
    face.set(0, 0, 1).applyQuaternion(turn);
    const side = face.dot(out) < 0 ? -1 : 1;
    // Neighbours turn together, with a few strays.
    const patchy = 0.5 + 0.25 * (Math.sin(at.x * 0.83 + at.y * 0.41 + 1.7) + Math.sin(at.z * 0.77 - at.y * 0.53 + 0.4)) + (fract(own * 19.7) - 0.5) * 0.3;
    const patch = Math.min(PATCHES * PATCHES - 1, Math.max(0, Math.floor(patchy * PATCHES * PATCHES)));
    const tile = Math.min(TWIG_TILES * TWIG_TILES - 1, Math.floor(own * TWIG_TILES * TWIG_TILES));
    // A card far larger than a twig shows several of them instead of giant leaves.
    const several = !parts.whole && stretch > 2.2 + 0.6 * fract(own * 53);
    const mirror = fract(own * 37) > 0.5;
    const shade = (0.58 + 0.42 * Math.min(1, Math.max(0, light * 1.15))) * (0.86 + 0.14 * fract(own * 5.7));
    const [a, b] = [own * Math.PI * 6, own * Math.PI * 10];
    for (let c = 0; c < corners; c++) {
      const v = v0 + c;
      const u = (c % (columns + 1)) / columns;
      const w = Math.floor(c / (columns + 1)) / rows;
      const [x, y] = [(u - 0.5) * size, (w - 0.42) * size];
      // Both halves rise from the twig, and its tip hangs down.
      const fold = columns > 1 ? side * (0.34 * Math.abs(x) - (rows > 1 ? (0.22 * (w * size) ** 2) / size : 0)) : 0;
      local.set(x, y, fold).applyQuaternion(turn).add(at).toArray(places, v * 3);
      face.set(columns > 1 ? -side * 0.6 * (2 * u - 1) : 0, rows > 1 ? 0.35 * w * side : 0, 1).applyQuaternion(turn).multiplyScalar(side * 0.38).addScaledVector(out, 0.62).normalize();
      face.toArray(normals, v * 3);
      local.set(mirror ? -1 : 1, 0, 0).applyQuaternion(turn);
      local.addScaledVector(face, -local.dot(face)).normalize().toArray(tangents, v * 4);
      tangents[v * 4 + 3] = 1;
      colours.set([byte(shade), byte(shade), byte(shade), 255], v * 4);
      node[v] = (parts.cards.userData.node as Uint32Array)[i * 4];
      const su = mirror ? 1 - u : u;
      const [tu, tv] = several ? [su, w] : [((tile % TWIG_TILES) + su) / TWIG_TILES, (Math.floor(tile / TWIG_TILES) + w) / TWIG_TILES];
      uvs.set([((patch % PATCHES) + tu) / PATCHES, (Math.floor(patch / PATCHES) + tv) / PATCHES], v * 2);
      if (flutter > 0) {
        // Depth of the corner is the sum of a sine and a cosine, and the morph weights are those two from 0 to 1.
        local.set(0, 0, -2 * flutter * (x * Math.cos(a) + 0.7 * y * Math.cos(b))).applyQuaternion(turn).toArray(shifts[0], v * 3);
        local.set(0, 0, -2 * flutter * (x * Math.sin(a) + 0.7 * y * Math.sin(b))).applyQuaternion(turn).toArray(shifts[1], v * 3);
        // Halfway through both targets is the leaf at rest.
        for (let k = 0; k < 3; k++) places[v * 3 + k] -= 0.5 * (shifts[0][v * 3 + k] + shifts[1][v * 3 + k]);
      }
    }
    for (let q = 0; q < columns * rows; q++) {
      const low = v0 + Math.floor(q / columns) * (columns + 1) + (q % columns);
      const high = low + columns + 1;
      // Both sides are drawn with the same normals. On double-sided materials the far side would be lit the wrong way around.
      index.set([low, low + 1, high, high, low + 1, high + 1, low, high, low + 1, high, high + 1, low + 1], (i * columns * rows + q) * 12);
    }
  }
  return {
    attributes: {
      POSITION: writer.accessor(places, "VEC3", "vertex"),
      NORMAL: writer.accessor(normals, "VEC3", "vertex"),
      TANGENT: writer.accessor(tangents, "VEC4", "vertex"),
      TEXCOORD_0: writer.accessor(uvs, "VEC2", "vertex"),
      COLOR_0: writer.accessor(colours, "VEC4", "vertex", true),
      ...skinned(writer, bones, node, n),
    },
    indices: writer.accessor(n > 65535 ? index : Uint16Array.from(index), "SCALAR", "index"),
    ...(flutter > 0 ? { targets: shifts.map((shift) => ({ POSITION: writer.accessor(shift, "VEC3", "vertex") })) } : {}),
  };
}
