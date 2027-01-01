import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { QUALITY_BUDGET } from "../core/quality";
import { buildWindRig } from "../core/rig";
import { SPECIES } from "../core/species";
import type { GrowResult, SpeciesLook } from "../core/types";
import { barkMean } from "../three/bark";
import { buildFoliage, sprayTemplates } from "../three/foliage";
import { speciesBark, makeLeafTexture, type BarkTextures } from "../three/textures";
import { buildWood, woodLight } from "../three/wood";

/** The exporter can only draw normal maps that are images, and painted bark is raw pixels. */
function asImage(texture: THREE.Texture): THREE.Texture {
  if (!(texture instanceof THREE.DataTexture)) return texture;
  const { data, width, height } = texture.image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const pixels = ctx.createImageData(width, height);
  pixels.data.set(data as Uint8Array);
  ctx.putImageData(pixels, 0, 0);
  const image = new THREE.CanvasTexture(canvas);
  image.wrapS = texture.wrapS;
  image.wrapT = texture.wrapT;
  image.flipY = texture.flipY;
  texture.dispose();
  return image;
}

/** Vertex colours that turn painted bark into twig colour on thin wood, as the live shader does. */
function twigColours(wood: THREE.BufferGeometry, mean: number[], look: SpeciesLook): THREE.BufferAttribute {
  const { position, cfCentre } = wood.attributes;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const radius = Math.hypot(position.getX(i) - cfCentre.getX(i), position.getY(i) - cfCentre.getY(i), position.getZ(i) - cfCentre.getZ(i));
    const thin = 0.82 * (1 - THREE.MathUtils.smoothstep(radius, 0.004, look.twigSize ?? 0.05));
    for (let c = 0; c < 3; c++) colours[i * 3 + c] = 1 + (Math.min(1, look.twig![c] / mean[c]) - 1) * thin;
  }
  return new THREE.BufferAttribute(colours, 3);
}

/** Static copy of the tree at rest: textured wood plus instanced leafy shoots. */
export function buildExportScene(result: GrowResult, bark: BarkTextures): THREE.Scene {
  const scene = new THREE.Scene();
  const look = SPECIES[result.params.species].look;
  const budget = QUALITY_BUDGET.low;
  const rig = buildWindRig(result, 1);
  const full = buildWood(result, rig, budget, woodLight(result), false).geometry;
  const geometry = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "uv"]) geometry.setAttribute(name, full.getAttribute(name));
  geometry.setIndex(full.index);
  const mean = barkMean(result.params.species);
  const twigs = mean !== null && look.twig !== undefined;
  if (twigs) geometry.setAttribute("color", twigColours(full, mean, look));
  const wood = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap ? asImage(bark.normalMap) : null, color: new THREE.Color(...look.bark), roughness: 0.93, vertexColors: twigs }),
  );
  wood.name = "Wood";
  scene.add(wood);

  const material = new THREE.MeshStandardMaterial({
    map: makeLeafTexture(result.params.species),
    color: new THREE.Color(...look.leaf),
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.6,
  });
  const parts = buildFoliage(result.shoots, result.skeleton.position, rig, sprayTemplates(look, budget), material, material, result.params.seed, 1, undefined, look.spray);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  parts.forEach((part, v) => {
    const { iPlace, iTurn } = part.mesh.geometry.attributes;
    const card = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "uv"]) card.setAttribute(name, part.template.geometry.getAttribute(name));
    card.setIndex(Array.from(part.template.geometry.index!.array).slice(part.template.stalkIndices));
    const leaves = new THREE.InstancedMesh(card, material, part.shoots.length);
    for (let i = 0; i < part.shoots.length; i++) {
      m.compose(p.fromBufferAttribute(iPlace, i), q.fromBufferAttribute(iTurn, i), s.setScalar(iPlace.getW(i)));
      leaves.setMatrixAt(i, m);
    }
    leaves.name = `Leaves${v + 1}`;
    scene.add(leaves);
  });
  return scene;
}

export async function exportGlb(result: GrowResult): Promise<ArrayBuffer> {
  const bark = speciesBark(result.params.species);
  await bark.ready;
  const scene = buildExportScene(result, bark);
  const data = await new GLTFExporter().parseAsync(scene, { binary: true });
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const material = obj.material as THREE.MeshStandardMaterial;
    obj.geometry.dispose();
    material.map?.dispose();
    material.normalMap?.dispose();
    material.dispose();
  });
  if (data instanceof ArrayBuffer) return data;
  throw new Error("GLB export failed");
}
