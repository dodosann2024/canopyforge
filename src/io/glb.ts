import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { QUALITY_BUDGET } from "../core/quality";
import { buildWindRig } from "../core/rig";
import { SPECIES } from "../core/species";
import type { GrowResult } from "../core/types";
import { buildFoliage, sprayTemplates } from "../three/foliage";
import { speciesBark, makeLeafTexture, type BarkTextures } from "../three/textures";
import { buildWood, woodLight } from "../three/wood";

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
  const wood = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap ?? null, color: new THREE.Color(...look.bark), roughness: 0.93 }),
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
