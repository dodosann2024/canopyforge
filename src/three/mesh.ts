import * as THREE from "three";
import { QUALITY_BUDGET } from "../core/quality";
import { SPECIES } from "../core/species";
import type { GrowResult, LeafForm, Quality, TreeNode } from "../core/types";
import { NODE_SAMPLE_GLSL, NodeTexture } from "./nodes";
import { makeBarkTexture, makeLeafTexture } from "./textures";

export interface BuiltTree {
  wood: THREE.Mesh;
  leaves: THREE.InstancedMesh | null;
  leafCount: number;
  woodTriangles: number;
  leafTriangles: number;
  nodes: NodeTexture;
  restNodes: NodeTexture;
  leafAttached: THREE.InstancedBufferAttribute | null;
  setSeason: (season: number, retention: number) => void;
  setGrowthYear: (year: number) => void;
  setSun: (dir: THREE.Vector3) => void;
  dispose: () => void;
}

function radialFor(radius: number, quality: Quality): number {
  const budget = QUALITY_BUDGET[quality];
  if (radius > 0.12) return budget.radialTrunk;
  if (radius > 0.035) return budget.radialBranch;
  return budget.radialTwig;
}

function basis(dir: THREE.Vector3): { t: THREE.Vector3; b: THREE.Vector3 } {
  const up = Math.abs(dir.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t = new THREE.Vector3().crossVectors(up, dir).normalize();
  const b = new THREE.Vector3().crossVectors(dir, t).normalize();
  return { t, b };
}

export function buildWoodGeometry(nodes: TreeNode[], quality: Quality): { geometry: THREE.BufferGeometry; triangles: number } {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const nodeA: number[] = [];
  const parentA: number[] = [];
  const alongA: number[] = [];
  const cosA: number[] = [];
  const sinA: number[] = [];
  const indices: number[] = [];

  const pushRing = (
    center: THREE.Vector3,
    dir: THREE.Vector3,
    radius: number,
    segs: number,
    node: number,
    parent: number,
    along: number,
    v: number,
  ): void => {
    const { t, b } = basis(dir);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const nx = cs * t.x + sn * b.x;
      const ny = cs * t.y + sn * b.y;
      const nz = cs * t.z + sn * b.z;
      // Slight trunk irregularity so the bole is not a perfect cylinder.
      const wobble = radius > 0.08 ? 1 + Math.sin(a * 3 + v * 1.7) * 0.08 + Math.sin(a * 5 - v) * 0.035 : 1;
      positions.push(center.x + nx * radius * wobble, center.y + ny * radius * wobble, center.z + nz * radius * wobble);
      normals.push(nx, ny, nz);
      uvs.push(i / segs, v);
      nodeA.push(node);
      parentA.push(parent);
      alongA.push(along);
      cosA.push(cs);
      sinA.push(sn);
    }
  };

  let vCursor = 0;
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const p = nodes[n.parent];
    if (!p) continue;
    if (!n.alive) continue;
    const start = new THREE.Vector3(p.x, p.y, p.z);
    const end = new THREE.Vector3(n.x, n.y, n.z);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 1e-5) continue;
    dir.multiplyScalar(1 / len);
      const r0 = Math.max(p.radius, 0.0016);
    const r1 = Math.max(n.radius * (n.alive ? 1 : 0.72), n.order >= 3 ? 0.0032 : 0.0022);
    const segs = radialFor(Math.max(r0, r1), quality);
    const base = positions.length / 3;
    const v1 = vCursor + len * 0.65;
    pushRing(start, dir, r0, segs, n.parent, Math.max(0, p.parent), 0, vCursor);
    pushRing(end, dir, r1, segs, i, n.parent, 1, v1);
    if (n.parent === 0) {
      // Close the trunk at the ground so the open tube does not read as a dark disc.
      const centerIndex = positions.length / 3;
      positions.push(start.x, Math.max(0.01, start.y), start.z);
      normals.push(0, -1, 0);
      uvs.push(0.5, vCursor);
      nodeA.push(0);
      parentA.push(0);
      alongA.push(0);
      cosA.push(0);
      sinA.push(0);
      for (let s = 0; s < segs; s++) indices.push(centerIndex, base + s, base + s + 1);
    }
    vCursor = v1;
    for (let s = 0; s < segs; s++) {
      const a = base + s;
      const b = base + s + 1;
      const c = base + (segs + 1) + s;
      const d = base + (segs + 1) + s + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Buttress roots leave the flared trunk and taper into the soil. No flat collar.
  if (nodes.length > 1) {
    const root = nodes[0];
    const trunkR = Math.max(root.radius, 0.04);
    const roots = quality === "low" ? 6 : 8;
    for (let r = 0; r < roots; r++) {
      const ang = (r / roots) * Math.PI * 2 + 0.18 + (r % 2) * 0.11;
      const reach = trunkR * (4.2 + (r % 3) * 0.85);
      const segs = quality === "low" ? 5 : 8;
      const steps = 7;
      const startH = Math.min(1.7, trunkR * 3.1);
      let prevCenter = new THREE.Vector3(
        Math.cos(ang) * trunkR * 0.55,
        startH,
        Math.sin(ang) * trunkR * 0.55,
      );
      let prevR = trunkR * 0.2;
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const drop = startH * (1 - u) * (1 - u);
        const center = new THREE.Vector3(
          Math.cos(ang) * (trunkR * 0.78 + reach * u),
          Math.max(0.015, drop * 0.22),
          Math.sin(ang) * (trunkR * 0.78 + reach * u),
        );
        const dir = new THREE.Vector3().subVectors(center, prevCenter);
        if (dir.lengthSq() < 1e-8) continue;
        dir.normalize();
        const nextR = Math.max(trunkR * 0.035, trunkR * 0.18 * (1 - u * 0.84));
        const base = positions.length / 3;
        pushRing(prevCenter, dir, prevR, segs, 0, 0, 0, u);
        pushRing(center, dir, nextR, segs, 1, 0, 1, u + 0.15);
        for (let k = 0; k < segs; k++) {
          const a = base + k;
          const b = base + k + 1;
          const c = base + (segs + 1) + k;
          const d = base + (segs + 1) + k + 1;
          indices.push(a, c, b, b, c, d);
        }
        prevCenter = center;
        prevR = nextR;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("aNode", new THREE.Float32BufferAttribute(nodeA, 1));
  geometry.setAttribute("aParent", new THREE.Float32BufferAttribute(parentA, 1));
  geometry.setAttribute("aAlong", new THREE.Float32BufferAttribute(alongA, 1));
  geometry.setAttribute("aCos", new THREE.Float32BufferAttribute(cosA, 1));
  geometry.setAttribute("aSin", new THREE.Float32BufferAttribute(sinA, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  if (geometry.boundingSphere) geometry.boundingSphere.radius *= 1.8;
  return { geometry, triangles: indices.length / 3 };
}

function leafGeometry(form: LeafForm, aspect: number, crossed: boolean): THREE.BufferGeometry {
  const w = form === "needles" ? 0.42 : 0.92 * Math.min(1.4, aspect);
  const h = 1;
  const cards: THREE.BufferGeometry[] = [];
  // A second card, turned off the first, keeps the crown from collapsing into edge-on slivers.
  const turns = form === "needles" || crossed ? [0, Math.PI * 0.5] : [0];
  const segX = form === "needles" ? 1 : 2;
  const segY = form === "needles" ? 2 : 3;
  for (const turn of turns) {
    const card = new THREE.PlaneGeometry(w, h, segX, segY);
    card.translate(0, h * 0.5, 0);
    card.rotateY(turn);
    cards.push(card);
  }
  const merged = mergeLeafCards(cards);
  for (const card of cards) card.dispose();
  return finishLeafGeometry(merged, form);
}

function mergeLeafCards(cards: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const names = ["position", "normal", "uv"] as const;
  for (const name of names) {
    const item = cards[0].getAttribute(name).itemSize;
    let total = 0;
    for (const card of cards) total += card.getAttribute(name).count;
    const arr = new Float32Array(total * item);
    let offset = 0;
    for (const card of cards) {
      const attr = card.getAttribute(name);
      arr.set(attr.array as Float32Array, offset);
      offset += attr.count * item;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, item));
  }
  let indexCount = 0;
  for (const card of cards) indexCount += card.getIndex()?.count ?? 0;
  const idx = new Uint32Array(indexCount);
  let cursor = 0;
  let vertexOffset = 0;
  for (const card of cards) {
    const ib = card.getIndex();
    if (!ib) continue;
    for (let i = 0; i < ib.count; i++) idx[cursor++] = ib.getX(i) + vertexOffset;
    vertexOffset += card.getAttribute("position").count;
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function finishLeafGeometry(geo: THREE.BufferGeometry, form: LeafForm): THREE.BufferGeometry {
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const cup = form === "needles" ? 0.015 : 0.11;
    const curl = form === "needles" ? 0.01 : 0.045;
    pos.setZ(i, pos.getZ(i) + Math.sin(Math.min(1, y) * Math.PI) * cup * (1 - x * x * 1.4) + y * y * curl);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function patchWoodShader(material: THREE.Material, nodes: NodeTexture): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNodes = { value: nodes.texture };
    shader.uniforms.uNodeTexSize = { value: new THREE.Vector2(nodes.width, nodes.height) };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aNode;
        attribute float aParent;
        attribute float aAlong;
        attribute float aCos;
        attribute float aSin;
        ${NODE_SAMPLE_GLSL}`,
      )
      .replace(
        "#include <begin_vertex>",
        `
        vec4 nNow = sampleNode(aNode);
        vec4 pNow = sampleNode(aParent);
        vec3 seg = nNow.xyz - pNow.xyz;
        float segLen = length(seg);
        vec3 dir = segLen > 1e-5 ? seg / segLen : vec3(0.0, 1.0, 0.0);
        vec3 upv = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tangent = normalize(cross(upv, dir));
        vec3 bitan = cross(dir, tangent);
        float radius = mix(pNow.w, nNow.w, aAlong);
        vec3 transformed = mix(pNow.xyz, nNow.xyz, aAlong) + (tangent * aCos + bitan * aSin) * radius;
        `,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `
        vec4 nN = sampleNode(aNode);
        vec4 pN = sampleNode(aParent);
        vec3 ndir = normalize(nN.xyz - pN.xyz + vec3(0.0, 1e-4, 0.0));
        vec3 nup = abs(ndir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 nt = normalize(cross(nup, ndir));
        vec3 nb = cross(ndir, nt);
        vec3 objectNormal = normalize(nt * aCos + nb * aSin);
        `,
      );
  };
  material.customProgramCacheKey = () => "canopy-wood-skin";
}

function patchLeafShader(
  material: THREE.MeshStandardMaterial,
  nodes: NodeTexture,
  rest: NodeTexture,
): { season: { value: number }; retention: { value: number }; growth: { value: number }; sun: { value: THREE.Vector3 } } {
  const uniforms = {
    season: { value: 0 },
    retention: { value: 1 },
    growth: { value: 999 },
    sun: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNodes = { value: nodes.texture };
    shader.uniforms.uRest = { value: rest.texture };
    shader.uniforms.uNodeTexSize = { value: new THREE.Vector2(nodes.width, nodes.height) };
    shader.uniforms.uSeason = uniforms.season;
    shader.uniforms.uRetention = uniforms.retention;
    shader.uniforms.uGrowth = uniforms.growth;
    shader.uniforms.uSunDir = uniforms.sun;
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWind = { value: 0 };
    shader.uniforms.uBlur = { value: 0 };
    shader.uniforms.uWindDir = { value: new THREE.Vector3(1, 0, 0.22) };
    shader.uniforms.uLeafBack = { value: new THREE.Vector3(0.5, 0.58, 0.24) };
    material.userData.shader = shader;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aNodeScale;
        attribute vec3 aOffset;
        attribute vec3 aRight;
        attribute vec3 aUp;
        attribute vec4 aLeafMeta;
        uniform float uSeason;
        uniform float uRetention;
        uniform float uGrowth;
        uniform float uTime;
        uniform float uWind;
        uniform float uBlur;
        uniform vec3 uWindDir;
        uniform sampler2D uRest;
        varying float vLight;
        varying float vTint;
        varying float vSeason;
        varying float vBack;
        varying vec3 vLeafNormal;
        ${NODE_SAMPLE_GLSL}
        vec4 sampleRest(float index) {
          float x = mod(index, uNodeTexSize.x);
          float y = floor(index / uNodeTexSize.x);
          vec2 uv = (vec2(x, y) + 0.5) / uNodeTexSize;
          return texture2D(uRest, uv);
        }`,
      )
      .replace(
        "#include <begin_vertex>",
        `
        float aNode = aNodeScale.x;
        float aParent = aNodeScale.y;
        float aScale = aNodeScale.z;
        float aPhase = aNodeScale.w;
        float aLight = aLeafMeta.x;
        float aYear = aLeafMeta.y;
        float aAttached = aLeafMeta.z;
        float aTint = aLeafMeta.w;
        float born = smoothstep(aYear - 0.15, aYear + 0.55, uGrowth);
        float keep = step(fract(sin(aPhase * 12.9898) * 43758.5453), uRetention);
        float alive = aAttached * born * keep;
        vec4 nNow = sampleNode(aNode);
        vec4 pNow = sampleNode(max(aParent, 0.0));
        vec4 nRest = sampleRest(aNode);
        vec4 pRest = sampleRest(max(aParent, 0.0));
        vec3 restDir = normalize(nRest.xyz - pRest.xyz + vec3(0.0, 1e-4, 0.0));
        vec3 nowDir = normalize(nNow.xyz - pNow.xyz + vec3(0.0, 1e-4, 0.0));
        vec3 offset = rotateFromTo(aOffset, restDir, nowDir);
        vec3 right = rotateFromTo(aRight, restDir, nowDir);
        vec3 upv = rotateFromTo(aUp, restDir, nowDir);
        float windAmt = clamp(uWind / 28.0, 0.0, 1.4);
        float flutter = sin(uTime * (13.0 + aPhase * 0.9) + aPhase) * windAmt;
        float twist = flutter * (0.28 + windAmt * 0.72);
        float ct = cos(twist);
        float st = sin(twist);
        vec3 rightT = right * ct + cross(upv, right) * st;
        vec3 upT = upv;
        // Strong wind streams the blade downwind and bends the tip.
        float stream = smoothstep(4.5, 22.0, uWind);
        upT = normalize(mix(upT, normalize(uWindDir + vec3(0.0, -0.38, 0.0)), stream * 0.9));
        rightT = normalize(rightT - upT * dot(rightT, upT));
        float bend = position.y * position.y * windAmt * 0.28 * sin(uTime * 8.4 + aPhase);
        float scale = aScale * alive * mix(0.15, 1.0, born);
        vec3 transformed = nNow.xyz + offset + rightT * position.x * scale + upT * position.y * scale;
        transformed += cross(rightT, upT) * bend * scale;
        // Optional per-leaf streak: elongate along the wind so fast foliage smears.
        transformed += uWindDir * position.y * scale * uBlur * windAmt * 0.22;
        vLeafNormal = normalize(cross(rightT, upT));
        vBack = 0.0;
        vLight = aLight;
        vTint = aTint;
        vSeason = uSeason;
        `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uLeafBack;
        varying float vLight;
        varying float vTint;
        varying float vSeason;
        varying float vBack;
        varying vec3 vLeafNormal;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 summer = diffuseColor.rgb;
        vec3 autumn = mix(vec3(0.78, 0.62, 0.14), vec3(0.55, 0.22, 0.08), clamp((vSeason - 0.45) / 0.55, 0.0, 1.0));
        diffuseColor.rgb = mix(summer, autumn, smoothstep(0.05, 0.85, vSeason));
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, uLeafBack, 0.72);
        diffuseColor.rgb *= mix(0.9, 1.16, vTint) * mix(0.62, 1.14, vLight);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
        vec3 nrm = normalize(vLeafNormal);
        if (!gl_FrontFacing) nrm = -nrm;
        float ndotl = dot(nrm, uSunDir);
        float back = pow(max(-ndotl, 0.0), 1.05);
        float wrap = max(ndotl * 0.65 + 0.35, 0.0);
        float transmit = back * 1.35 + wrap * 0.16;
        outgoingLight += diffuseColor.rgb * transmit * vec3(1.16, 1.08, 0.52);
        outgoingLight *= mix(0.42, 1.12, vLight);
        #include <opaque_fragment>
        `,
      );
  };
  material.customProgramCacheKey = () => "canopy-leaf-skin";
  return uniforms;
}

export function buildTreeMeshes(result: GrowResult, quality: Quality): BuiltTree {
  const look = SPECIES[result.params.species].look;
  const nodes = new NodeTexture(result.nodes.length);
  const restNodes = new NodeTexture(result.nodes.length);
  const positions = new Float32Array(result.nodes.length * 3);
  const radii = new Float32Array(result.nodes.length);
  for (let i = 0; i < result.nodes.length; i++) {
    positions[i * 3] = result.nodes[i].x;
    positions[i * 3 + 1] = result.nodes[i].y;
    positions[i * 3 + 2] = result.nodes[i].z;
    radii[i] = result.nodes[i].radius;
  }
  nodes.write(positions, radii, result.nodes.length);
  restNodes.write(positions, radii, result.nodes.length);

  const bark = makeBarkTexture(result.params.species);
  bark.repeat.set(2.5, 1);
  const woodBuilt = buildWoodGeometry(result.nodes, quality);
  const woodMat = new THREE.MeshStandardMaterial({
    map: bark,
    roughness: 0.9,
    metalness: 0.02,
    color: 0xffffff,
  });
  patchWoodShader(woodMat, nodes);
  const woodDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patchWoodShader(woodDepth, nodes);
  const wood = new THREE.Mesh(woodBuilt.geometry, woodMat);
  wood.customDepthMaterial = woodDepth;
  wood.castShadow = true;
  wood.receiveShadow = true;
  wood.frustumCulled = false;

  const leafTex = makeLeafTexture(result.params.species);
  const count = result.leaves.length;
  let leaves: THREE.InstancedMesh | null = null;
  let leafAttached: THREE.InstancedBufferAttribute | null = null;
  let leafUniforms: ReturnType<typeof patchLeafShader> | null = null;
  if (count > 0) {
    const geo = leafGeometry(result.params.leafForm, look.leafAspect, quality !== "low");
    const aNodeScale = new Float32Array(count * 4);
    const aOffset = new Float32Array(count * 3);
    const aRight = new Float32Array(count * 3);
    const aUp = new Float32Array(count * 3);
    const aLeafMeta = new Float32Array(count * 4);
    const ident = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const lf = result.leaves[i];
      const node = result.nodes[lf.node];
      aNodeScale[i * 4] = lf.node;
      aNodeScale[i * 4 + 1] = Math.max(0, node.parent);
      aOffset[i * 3] = lf.x - node.x;
      aOffset[i * 3 + 1] = lf.y - node.y;
      aOffset[i * 3 + 2] = lf.z - node.z;
      const normal = new THREE.Vector3(lf.nx, lf.ny, lf.nz).normalize();
      const right = new THREE.Vector3(lf.tx, lf.ty, lf.tz).normalize();
      right.addScaledVector(normal, -right.dot(normal));
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
      right.normalize();
      right.applyAxisAngle(normal, lf.twist);
      const along = new THREE.Vector3().crossVectors(normal, right).normalize();
      aRight[i * 3] = right.x;
      aRight[i * 3 + 1] = right.y;
      aRight[i * 3 + 2] = right.z;
      aUp[i * 3] = along.x;
      aUp[i * 3 + 1] = along.y;
      aUp[i * 3 + 2] = along.z;
      aNodeScale[i * 4 + 2] = lf.scale;
      aNodeScale[i * 4 + 3] = lf.twist;
      aLeafMeta[i * 4] = lf.light;
      aLeafMeta[i * 4 + 1] = lf.year;
      aLeafMeta[i * 4 + 2] = 1;
      aLeafMeta[i * 4 + 3] = 0.35 + ((i * 17) % 100) / 140;
    }
    geo.setAttribute("aNodeScale", new THREE.InstancedBufferAttribute(aNodeScale, 4));
    geo.setAttribute("aOffset", new THREE.InstancedBufferAttribute(aOffset, 3));
    geo.setAttribute("aRight", new THREE.InstancedBufferAttribute(aRight, 3));
    geo.setAttribute("aUp", new THREE.InstancedBufferAttribute(aUp, 3));
    leafAttached = new THREE.InstancedBufferAttribute(aLeafMeta, 4);
    geo.setAttribute("aLeafMeta", leafAttached);

    const alphaCut = result.params.leafForm === "needles" || look.needle ? 0.12 : 0.22;
    const mat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: alphaCut,
      side: THREE.DoubleSide,
      roughness: 0.62,
      metalness: 0,
      color: 0xffffff,
      shadowSide: THREE.DoubleSide,
    });
    leafUniforms = patchLeafShader(mat, nodes, restNodes);
    mat.userData.leafBack = look.leafBack;
    leaves = new THREE.InstancedMesh(geo, mat, count);
    for (let i = 0; i < count; i++) leaves.setMatrixAt(i, ident);
    leaves.instanceMatrix.needsUpdate = true;
    leaves.frustumCulled = false;
    leaves.castShadow = QUALITY_BUDGET[quality].leafShadows;
    leaves.receiveShadow = true;
    const leafDepth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: leafTex,
      alphaTest: alphaCut,
    });
    // Depth material needs the same vertex displacement so shadows follow the crown.
    const leafCompile = mat.onBeforeCompile;
    leafDepth.onBeforeCompile = (shader, renderer) => {
      const visible = mat.userData.shader;
      leafCompile?.call(mat, shader, renderer);
      // Depth compilation must not replace the visible leaf shader uniforms.
      mat.userData.shader = visible;
    };
    leafDepth.customProgramCacheKey = () => "canopy-leaf-depth";
    leaves.customDepthMaterial = leafDepth;
  }

  return {
    wood,
    leaves,
    leafCount: count,
    woodTriangles: woodBuilt.triangles,
    leafTriangles: count * (result.params.leafForm === "needles" || quality !== "low" ? 24 : 12),
    nodes,
    restNodes,
    leafAttached,
    setSeason: (season, retention) => {
      if (!leafUniforms) return;
      leafUniforms.season.value = season;
      leafUniforms.retention.value = retention;
    },
    setGrowthYear: (year) => {
      if (leafUniforms) leafUniforms.growth.value = year;
    },
    setSun: (dir) => {
      if (leafUniforms) leafUniforms.sun.value.copy(dir).normalize();
    },
    dispose: () => {
      wood.geometry.dispose();
      woodMat.dispose();
      woodDepth.dispose();
      bark.dispose();
      leafTex.dispose();
      nodes.dispose();
      restNodes.dispose();
      if (leaves) {
        leaves.geometry.dispose();
        (leaves.material as THREE.Material).dispose();
        leaves.customDepthMaterial?.dispose();
      }
    },
  };
}

export function setLeafMotion(
  mesh: THREE.InstancedMesh | null,
  time: number,
  wind: number,
  dirX = 1,
  dirZ = 0.22,
  blur = 0,
): void {
  if (!mesh) return;
  const mat = mesh.material as THREE.MeshStandardMaterial;
  const shader = mat.userData.shader as
    | { uniforms: Record<string, { value: number | THREE.Vector3 }> }
    | undefined;
  if (!shader) return;
  shader.uniforms.uTime.value = time;
  shader.uniforms.uWind.value = wind;
  if (shader.uniforms.uBlur) shader.uniforms.uBlur.value = blur;
  const dir = shader.uniforms.uWindDir?.value;
  if (dir instanceof THREE.Vector3) {
    const len = Math.hypot(dirX, dirZ) || 1;
    dir.set(dirX / len, 0, dirZ / len);
  }
  const back = mat.userData.leafBack as [number, number, number] | undefined;
  const backUniform = shader.uniforms.uLeafBack?.value;
  if (back && backUniform instanceof THREE.Vector3) backUniform.set(back[0], back[1], back[2]);
}
