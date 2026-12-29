import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SPECIES } from "../core/species";
import type { GrowResult, LeafForm, TreeNode, YearSnapshot } from "../core/types";
import { makeBarkTexture, makeLeafTexture } from "./textures";

export interface TreeMeshes {
  wood: THREE.Mesh;
  skeleton: THREE.LineSegments;
  leaves: THREE.InstancedMesh | null;
  leafCount: number;
  woodTriangles: number;
  leafTriangles: number;
  dispose: () => void;
}

interface WoodSkin {
  rest: Float32Array;
  along: Float32Array;
  nodeIndex: Float32Array;
  parentIndex: Float32Array;
}

interface LeafSkin {
  node: Float32Array;
  offset: Float32Array;
  right: Float32Array;
  up: Float32Array;
  scale: Float32Array;
  phase: Float32Array;
}

function radialFor(radius: number): number {
  if (radius > 0.16) return 8;
  if (radius > 0.05) return 6;
  return 4;
}

function buildWoodGeometry(nodes: TreeNode[]): {
  geometry: THREE.BufferGeometry;
  triangles: number;
} {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const along: number[] = [];
  const nodeIndex: number[] = [];
  const parentIndex: number[] = [];
  const indices: number[] = [];

  const addRing = (
    center: THREE.Vector3,
    dir: THREE.Vector3,
    radius: number,
    segs: number,
    nIdx: number,
    pIdx: number,
    t: number,
  ): void => {
    const up = Math.abs(dir.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(up, dir).normalize();
    const bitan = new THREE.Vector3().crossVectors(dir, tangent).normalize();
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const nx = Math.cos(a) * tangent.x + Math.sin(a) * bitan.x;
      const ny = Math.cos(a) * tangent.y + Math.sin(a) * bitan.y;
      const nz = Math.cos(a) * tangent.z + Math.sin(a) * bitan.z;
      positions.push(center.x + nx * radius, center.y + ny * radius, center.z + nz * radius);
      normals.push(nx, ny, nz);
      uvs.push(i / segs, t);
      along.push(t);
      nodeIndex.push(nIdx);
      parentIndex.push(pIdx);
    }
  };

  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive && n.radius < 0.004) continue;
    const p = nodes[n.parent];
    if (!p) continue;
    if (!n.alive && !p.alive) continue;
    const start = new THREE.Vector3(p.x, p.y, p.z);
    const end = new THREE.Vector3(n.x, n.y, n.z);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 1e-5) continue;
    dir.multiplyScalar(1 / len);
    let r0 = Math.max(p.radius, p.order <= 1 ? 0.012 : 0.005);
    let r1 = Math.max(n.radius, n.order <= 1 ? 0.01 : 0.004);
    if (p.parent < 0) r0 *= 1.12;
    if (n.y < 0.45) r1 *= 1.08;
    const segs = radialFor(Math.max(r0, r1));
    const base = positions.length / 3;
    addRing(start, dir, r0, segs, i, n.parent, 0);
    addRing(end, dir, r1, segs, i, n.parent, 1);
    for (let s = 0; s < segs; s++) {
      const a = base + s;
      const b = base + s + 1;
      const c = base + (segs + 1) + s;
      const d = base + (segs + 1) + s + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  if (nodes.length > 1) {
    const root = nodes[0];
    const segs = 12;
    const base = positions.length / 3;
    const r = Math.max(root.radius * 1.55, 0.12);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const flare = r * (1.15 + 0.25 * Math.sin(a * 3.0));
      positions.push(Math.cos(a) * flare, 0.01, Math.sin(a) * flare);
      normals.push(Math.cos(a), 0.35, Math.sin(a));
      uvs.push(i / segs, 0);
      along.push(0);
      nodeIndex.push(0);
      parentIndex.push(0);
    }
    const top = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const rr = Math.max(root.radius * 1.08, 0.06);
      positions.push(Math.cos(a) * rr, Math.min(0.42, root.radius * 2.2 + 0.16), Math.sin(a) * rr);
      normals.push(Math.cos(a), 0.2, Math.sin(a));
      uvs.push(i / segs, 1);
      along.push(0);
      nodeIndex.push(Math.min(1, nodes.length - 1));
      parentIndex.push(0);
    }
    for (let s = 0; s < segs; s++) {
      indices.push(base + s, top + s, base + s + 1, base + s + 1, top + s, top + s + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.userData.skin = {
    rest: new Float32Array(positions),
    along: new Float32Array(along),
    nodeIndex: new Float32Array(nodeIndex),
    parentIndex: new Float32Array(parentIndex),
  } satisfies WoodSkin;
  return { geometry, triangles: indices.length / 3 };
}

export function buildSkeletonGeometry(snapshot: YearSnapshot): THREE.BufferGeometry {
  const pts: number[] = [];
  for (let i = 1; i < snapshot.nodeCount; i++) {
    if (!snapshot.alive[i]) continue;
    const p = snapshot.parents[i];
    if (p < 0) continue;
    pts.push(
      snapshot.positions[p * 3],
      snapshot.positions[p * 3 + 1],
      snapshot.positions[p * 3 + 2],
      snapshot.positions[i * 3],
      snapshot.positions[i * 3 + 1],
      snapshot.positions[i * 3 + 2],
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

function leafCardGeometry(form: LeafForm, aspect: number): THREE.BufferGeometry {
  const w = form === "needles" ? 0.1 : 0.2 * aspect;
  const h = form === "needles" ? 0.32 : 0.22;
  const a = new THREE.PlaneGeometry(w, h);
  a.translate(0, h * 0.5, 0);
  if (form === "needles") return a;
  const b = a.clone();
  b.rotateY(Math.PI * 0.5);
  const merged = mergeGeometries([a, b], false);
  a.dispose();
  b.dispose();
  return merged ?? a;
}

function buildLeaves(result: GrowResult, leafTex: THREE.Texture): { mesh: THREE.InstancedMesh | null; count: number } {
  const count = result.leaves.length;
  if (count === 0) return { mesh: null, count: 0 };
  const look = SPECIES[result.params.species].look;
  const geo = leafCardGeometry(result.params.leafForm, look.leafAspect);
  const mat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.18,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0,
    color: new THREE.Color(
      Math.min(1, look.leaf[0] * 1.25),
      Math.min(1, look.leaf[1] * 1.2),
      Math.min(1, look.leaf[2] * 1.15),
    ),
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  const skin: LeafSkin = {
    node: new Float32Array(count),
    offset: new Float32Array(count * 3),
    right: new Float32Array(count * 3),
    up: new Float32Array(count * 3),
    scale: new Float32Array(count),
    phase: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const lf = result.leaves[i];
    const node = result.nodes[lf.node];
    skin.node[i] = lf.node;
    skin.offset[i * 3] = lf.x - node.x;
    skin.offset[i * 3 + 1] = lf.y - node.y;
    skin.offset[i * 3 + 2] = lf.z - node.z;
    const normal = new THREE.Vector3(lf.nx, lf.ny, lf.nz).normalize();
    const right = new THREE.Vector3(lf.tx, lf.ty, lf.tz).normalize();
    right.addScaledVector(normal, -right.dot(normal));
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    right.applyAxisAngle(normal, lf.twist);
    const along = new THREE.Vector3().crossVectors(normal, right).normalize();
    skin.right[i * 3] = right.x;
    skin.right[i * 3 + 1] = right.y;
    skin.right[i * 3 + 2] = right.z;
    skin.up[i * 3] = along.x;
    skin.up[i * 3 + 1] = along.y;
    skin.up[i * 3 + 2] = along.z;
    const cardH = result.params.leafForm === "needles" ? 0.32 : 0.22;
    skin.scale[i] = (lf.scale * (result.params.leafForm === "clusters" ? 1.15 : 1)) / cardH;
    skin.phase[i] = lf.twist;
  }
  mesh.userData.skin = skin;
  return { mesh, count };
}

export function buildTreeMeshes(result: GrowResult): TreeMeshes {
  const bark = makeBarkTexture(result.params.species);
  bark.repeat.set(2, 1);
  const leafTex = makeLeafTexture(result.params.species);
  const woodBuilt = buildWoodGeometry(result.nodes);
  const woodMat = new THREE.MeshStandardMaterial({
    map: bark,
    roughness: 0.88,
    metalness: 0.02,
    color: 0xffffff,
  });
  const wood = new THREE.Mesh(woodBuilt.geometry, woodMat);
  wood.castShadow = true;
  wood.receiveShadow = true;
  wood.frustumCulled = false;

  const last = result.snapshots[result.snapshots.length - 1];
  const skeleton = new THREE.LineSegments(
    buildSkeletonGeometry(last),
    new THREE.LineBasicMaterial({ color: 0x3f3832 }),
  );
  skeleton.frustumCulled = false;

  const leaves = buildLeaves(result, leafTex);
  const rest = new Float32Array(result.nodes.length * 3);
  for (let i = 0; i < result.nodes.length; i++) {
    rest[i * 3] = result.nodes[i].x;
    rest[i * 3 + 1] = result.nodes[i].y;
    rest[i * 3 + 2] = result.nodes[i].z;
  }
  if (leaves.mesh) skinLeaves(leaves.mesh, rest, 0, 0);

  return {
    wood,
    skeleton,
    leaves: leaves.mesh,
    leafCount: leaves.count,
    woodTriangles: woodBuilt.triangles,
    leafTriangles: leaves.count * (result.params.leafForm === "needles" ? 2 : 4),
    dispose: () => {
      wood.geometry.dispose();
      woodMat.dispose();
      bark.dispose();
      leafTex.dispose();
      skeleton.geometry.dispose();
      (skeleton.material as THREE.Material).dispose();
      if (leaves.mesh) {
        leaves.mesh.geometry.dispose();
        (leaves.mesh.material as THREE.Material).dispose();
      }
    },
  };
}

export function skinWood(mesh: THREE.Mesh, restNodes: Float32Array, nowNodes: Float32Array): void {
  const skin = mesh.geometry.userData.skin as WoodSkin | undefined;
  if (!skin) return;
  const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  for (let i = 0; i < skin.along.length; i++) {
    const t = skin.along[i];
    const n = skin.nodeIndex[i] | 0;
    const p = skin.parentIndex[i] | 0;
    const dx = (nowNodes[p * 3] - restNodes[p * 3]) * (1 - t) + (nowNodes[n * 3] - restNodes[n * 3]) * t;
    const dy = (nowNodes[p * 3 + 1] - restNodes[p * 3 + 1]) * (1 - t) + (nowNodes[n * 3 + 1] - restNodes[n * 3 + 1]) * t;
    const dz = (nowNodes[p * 3 + 2] - restNodes[p * 3 + 2]) * (1 - t) + (nowNodes[n * 3 + 2] - restNodes[n * 3 + 2]) * t;
    arr[i * 3] = skin.rest[i * 3] + dx;
    arr[i * 3 + 1] = skin.rest[i * 3 + 1] + dy;
    arr[i * 3 + 2] = skin.rest[i * 3 + 2] + dz;
  }
  pos.needsUpdate = true;
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _fwd = new THREE.Vector3();

export function skinLeaves(
  mesh: THREE.InstancedMesh,
  nowNodes: Float32Array,
  time: number,
  wind: number,
): void {
  const skin = mesh.userData.skin as LeafSkin | undefined;
  if (!skin) return;
  for (let i = 0; i < skin.scale.length; i++) {
    const n = skin.node[i] | 0;
    const flutter = Math.sin(time * 7.5 + skin.phase[i]) * wind * 0.035;
    _p.set(
      nowNodes[n * 3] + skin.offset[i * 3] + flutter,
      nowNodes[n * 3 + 1] + skin.offset[i * 3 + 1],
      nowNodes[n * 3 + 2] + skin.offset[i * 3 + 2] + flutter * 0.4,
    );
    _right.set(skin.right[i * 3], skin.right[i * 3 + 1], skin.right[i * 3 + 2]);
    _up.set(skin.up[i * 3], skin.up[i * 3 + 1], skin.up[i * 3 + 2]);
    _fwd.crossVectors(_right, _up).normalize();
    if (_fwd.lengthSq() < 0.1) _fwd.set(0, 1, 0);
    _m.makeBasis(_right, _up, _fwd);
    _q.setFromRotationMatrix(_m);
    _s.setScalar(skin.scale[i]);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(i, _m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}
