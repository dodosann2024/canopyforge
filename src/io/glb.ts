import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import type { GrowResult } from "../core/types";
import { SPECIES } from "../core/species";

function radialFor(radius: number): number {
  if (radius > 0.18) return 8;
  if (radius > 0.06) return 6;
  return 4;
}

export function buildExportScene(result: GrowResult): THREE.Scene {
  const scene = new THREE.Scene();
  const look = SPECIES[result.params.species].look;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 1; i < result.nodes.length; i++) {
    const n = result.nodes[i];
    if (!n.alive) continue;
    const p = result.nodes[n.parent];
    if (!p) continue;
    const start = new THREE.Vector3(p.x, p.y, p.z);
    const end = new THREE.Vector3(n.x, n.y, n.z);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 1e-5) continue;
    dir.multiplyScalar(1 / len);
    const up = Math.abs(dir.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t = new THREE.Vector3().crossVectors(up, dir).normalize();
    const b = new THREE.Vector3().crossVectors(dir, t).normalize();
    const segs = radialFor(Math.max(p.radius, n.radius));
    const base = positions.length / 3;
    for (const [center, radius] of [
      [start, Math.max(p.radius, 0.003)],
      [end, Math.max(n.radius, 0.0025)],
    ] as const) {
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const nx = Math.cos(a) * t.x + Math.sin(a) * b.x;
        const ny = Math.cos(a) * t.y + Math.sin(a) * b.y;
        const nz = Math.cos(a) * t.z + Math.sin(a) * b.z;
        positions.push(center.x + nx * radius, center.y + ny * radius, center.z + nz * radius);
        normals.push(nx, ny, nz);
      }
    }
    for (let s = 0; s < segs; s++) {
      const a0 = base + s;
      const b0 = base + s + 1;
      const c0 = base + (segs + 1) + s;
      const d0 = base + (segs + 1) + s + 1;
      indices.push(a0, c0, b0, b0, c0, d0);
    }
  }

  const woodGeo = new THREE.BufferGeometry();
  woodGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  woodGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  woodGeo.setIndex(indices);
  const wood = new THREE.Mesh(
    woodGeo,
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(look.bark[0], look.bark[1], look.bark[2]),
      roughness: 0.92,
    }),
  );
  wood.name = "Wood";
  scene.add(wood);

  const leafCount = result.leaves.length;
  if (leafCount > 0) {
    const card = new THREE.PlaneGeometry(0.16, 0.2);
    const leaves = new THREE.InstancedMesh(
      card,
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(look.leaf[0], look.leaf[1], look.leaf[2]),
        side: THREE.DoubleSide,
        roughness: 0.7,
      }),
      leafCount,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    for (let i = 0; i < leafCount; i++) {
      const lf = result.leaves[i];
      p.set(lf.x, lf.y, lf.z);
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(lf.nx, lf.ny, lf.nz).normalize());
      s.setScalar(lf.scale / 0.18);
      m.compose(p, q, s);
      leaves.setMatrixAt(i, m);
    }
    leaves.name = "Leaves";
    scene.add(leaves);
  }
  return scene;
}

export async function exportGlb(result: GrowResult): Promise<ArrayBuffer> {
  const scene = buildExportScene(result);
  const exporter = new GLTFExporter();
  const data = await exporter.parseAsync(scene, { binary: true });
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat?.dispose();
  });
  if (data instanceof ArrayBuffer) return data;
  throw new Error("GLB export failed");
}
