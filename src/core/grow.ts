import {
  UP,
  add,
  addScaled,
  clamp,
  copy,
  horizontal,
  lerp,
  normalize,
  orthonormal,
  rotateAround,
  saturate,
  scale,
  v3,
  type Vec3,
} from "./math";
import { Rng, hashSeed } from "./rng";
import { fillShade, ShadeGrid } from "./shade";
import { QUALITY_BUDGET, resolveQuality } from "./quality";
import { SPECIES } from "./species";
import type { GrowOptions, GrowResult, LeafInstance, Quality, TreeNode, TreeParams, YearSnapshot } from "./types";

interface Bud {
  node: number;
  dir: Vec3;
  preferred: Vec3;
  order: number;
  age: number;
  apical: boolean;
  alive: boolean;
}

function makeNode(
  parent: number,
  pos: Vec3,
  dir: Vec3,
  year: number,
  order: number,
): TreeNode {
  return {
    parent,
    x: pos.x,
    y: pos.y,
    z: pos.z,
    dx: dir.x,
    dy: dir.y,
    dz: dir.z,
    radius: 0.01,
    year,
    order,
    alive: true,
    light: 1,
    leaf: false,
  };
}

function snapshotOf(year: number, nodes: TreeNode[]): YearSnapshot {
  const n = nodes.length;
  const positions = new Float32Array(n * 3);
  const radii = new Float32Array(n);
  const parents = new Int32Array(n);
  const alive = new Uint8Array(n);
  let height = 0;
  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    positions[i * 3] = node.x;
    positions[i * 3 + 1] = node.y;
    positions[i * 3 + 2] = node.z;
    radii[i] = node.radius;
    parents[i] = node.parent;
    alive[i] = node.alive ? 1 : 0;
    if (node.alive && node.y > height) height = node.y;
  }
  return { year, nodeCount: n, height, positions, radii, parents, alive };
}

function tropism(
  dir: Vec3,
  pos: Vec3,
  grid: ShadeGrid,
  params: TreeParams,
  rng: Rng,
  order: number,
): Vec3 {
  let d = copy(dir);
  if (params.turnToLight > 0) {
    const g = grid.gradient(pos.x, pos.y, pos.z);
    const lightTurn = params.turnToLight * (order === 0 ? 0.35 : 0.22);
    d = addScaled(d, normalize(g), lightTurn);
  }
  if (params.turnUp !== 0) {
    d = addScaled(d, UP, params.turnUp * (order === 0 ? 0.55 : 0.28));
  }
  if (params.turnToHorizon > 0) {
    const h = horizontal(d);
    d = addScaled(d, h, params.turnToHorizon * 0.7);
    d.y *= 1 - params.turnToHorizon * 0.35;
  }
  if (params.turnRandom > 0) {
    const rad = (params.turnRandom * Math.PI) / 180;
    const jitter = order === 0 ? rad : rad * 0.45;
    d.x += rng.signed() * jitter;
    d.y += rng.signed() * jitter * 0.45;
    d.z += rng.signed() * jitter;
  }
  if (params.species === "pine" && order === 0) {
    d = addScaled(d, UP, 0.55);
  }
  if (params.species === "willow" && order >= 2) {
    d.y -= 0.08 + params.bendMass * 0.04;
  }
  return normalize(d);
}

function gravityBend(dir: Vec3, radius: number, params: TreeParams, order: number): Vec3 {
  if (params.bendMass <= 0) return dir;
  const thin = clamp(0.018 / Math.max(radius, 0.004), 0.15, 3.2);
  const amount = params.bendMass * thin * (order === 0 ? 0.012 : order === 1 ? 0.028 : 0.07);
  return normalize({ x: dir.x, y: dir.y - amount, z: dir.z });
}

function lateralDirection(
  parentDir: Vec3,
  around: number,
  params: TreeParams,
  rng: Rng,
): Vec3 {
  const { t, b } = orthonormal(parentDir);
  const radial = normalize(add(scale(t, Math.cos(around)), scale(b, Math.sin(around))));
  const angle = (params.addAngle * Math.PI) / 180;
  let dir = normalize(add(scale(parentDir, Math.cos(angle)), scale(radial, Math.sin(angle))));
  if (params.addHorizontal > 0) {
    const flat = horizontal(dir);
    dir = normalize({
      x: lerp(dir.x, flat.x, params.addHorizontal),
      y: lerp(dir.y, 0.02, params.addHorizontal),
      z: lerp(dir.z, flat.z, params.addHorizontal),
    });
  }
  if (params.addUp !== 0) {
    dir = normalize(addScaled(dir, UP, params.addUp));
  }
  dir.x += rng.signed() * 0.04;
  dir.z += rng.signed() * 0.04;
  return normalize(dir);
}

function childrenOf(nodes: TreeNode[]): number[][] {
  const kids: number[][] = Array.from({ length: nodes.length }, () => []);
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i].parent;
    if (p >= 0) kids[p].push(i);
  }
  return kids;
}

function thicken(nodes: TreeNode[], params: TreeParams): void {
  const kids = childrenOf(nodes);
  const join = clamp(params.thickenJoin, 0.2, 1.4);
  const exponent = lerp(1.6, 3.1, saturate(join));
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    const tip = params.thickenTips * (1 - params.thickenTipsReduce * saturate(n.order / 6));
    let acc = 0;
    let living = 0;
    for (const c of kids[i]) {
      const child = nodes[c];
      if (!child.alive && params.thickenDeadwood <= 0) continue;
      const r = child.alive ? child.radius : child.radius * params.thickenDeadwood;
      acc += Math.pow(Math.max(r, 0.0005), exponent);
      living++;
    }
    if (living === 0) {
      n.radius = Math.max(tip, n.alive ? tip : tip * Math.max(params.thickenDeadwood, 0.35));
    } else if (living === 1) {
      // A single continuation keeps the child's radius. Flaring every segment
      // would compound along the trunk and explode the pipe model.
      let childR = tip;
      for (const c of kids[i]) {
        const child = nodes[c];
        if (!child.alive && params.thickenDeadwood <= 0) continue;
        childR = child.alive ? child.radius : child.radius * params.thickenDeadwood;
        break;
      }
      n.radius = Math.max(tip, childR);
    } else {
      const flare = lerp(1.01, 1.08, saturate(join));
      n.radius = Math.max(tip, Math.pow(acc, 1 / exponent) * flare);
    }
  }
  if (nodes.length > 0) {
    nodes[0].radius *= 1.22;
    if (nodes.length > 1) nodes[1].radius *= 1.1;
  }
  // Root flare: the lowest trunk thickens toward the ground instead of ending in a collar.
  for (const n of nodes) {
    if (!n.alive || n.order !== 0 || n.y > 2.4) continue;
    const u = 1 - n.y / 2.4;
    n.radius *= 1 + u * u * 1.35;
  }
}

/** Horizontal reach of the leafy crown at a given height. Angle still widens or narrows it. */
function crownRadiusAt(params: TreeParams, height: number, y: number): number {
  const floor = crownFloor(params.species, params.age, height);
  const bias = SPECIES[params.species].look.crownBias;
  const angle = clamp(params.addAngle / 68, 0.42, 1.2);
  const maxR = Math.max(2.0, height * 0.42 * bias * angle);
  const top = Math.max(floor + 1.2, height);
  const u = clamp((y - floor * 0.35) / Math.max(0.4, top - floor * 0.35), 0, 1);
  if (params.species === "pine") return maxR * (1.02 - u * 0.78);
  if (params.species === "willow") return maxR * (0.55 + 0.55 * Math.sin(Math.pow(u, 0.7) * Math.PI));
  const profile = Math.sin(Math.pow(clamp(u, 0.02, 0.98), 0.78) * Math.PI);
  return maxR * (0.34 + 0.66 * profile);
}

function containCrown(nodes: TreeNode[], params: TreeParams): void {
  let height = 1;
  for (const n of nodes) if (n.alive && n.y > height) height = n.y;
  const kids = childrenOf(nodes);
  const kill = (i: number): void => {
    nodes[i].alive = false;
    nodes[i].leaf = false;
    for (const c of kids[i] ?? []) kill(c);
  };
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive) continue;
    if (n.order === 0 || n.y > height * 0.82) continue;
    const limit = crownRadiusAt(params, height, n.y);
    const radial = Math.hypot(n.x, n.z);
    if (radial <= limit * 1.08) continue;
    if (n.order <= 1 && radial < limit * 1.28) continue;
    kill(i);
  }
}

function crownFloor(species: TreeParams["species"], year: number, height: number): number {
  const mature = species === "willow" ? 2.1 : species === "pine" ? 2.4 : species === "birch" ? 2.2 : 2.8;
  const risen = 0.55 + year * 0.065;
  return Math.min(mature, Math.max(1.15, risen), Math.max(1.05, height * 0.16));
}

function pruneLowLimbs(nodes: TreeNode[], year: number, species: TreeParams["species"]): void {
  if (year < 5) return;
  let height = 1;
  for (const n of nodes) if (n.alive && n.y > height) height = n.y;
  const floor = crownFloor(species, year, height);
  if (height < floor + 1.4) return;
  const kids = childrenOf(nodes);
  const stem = new Uint8Array(nodes.length);
  let cursor = 0;
  stem[0] = 1;
  while (cursor >= 0) {
    let next = -1;
    let best = -1;
    for (const c of kids[cursor]) {
      if (!nodes[c].alive || nodes[c].order !== 0) continue;
      if (nodes[c].y >= nodes[next < 0 ? c : next].y && nodes[c].radius >= best) {
        best = nodes[c].radius;
        next = c;
      }
    }
    if (next < 0) break;
    stem[next] = 1;
    cursor = next;
  }
  const kill = (i: number): void => {
    if (stem[i]) return;
    nodes[i].alive = false;
    nodes[i].leaf = false;
    for (const c of kids[i]) kill(c);
  };
  for (let i = 1; i < nodes.length; i++) {
    if (!nodes[i].alive || stem[i]) continue;
    if (nodes[i].y < floor) kill(i);
  }
}

function shed(nodes: TreeNode[], params: TreeParams, rng: Rng): void {
  const kids = childrenOf(nodes);
  const threshold = 0.08 + (1 - params.favorBright) * 0.04;
  for (let i = nodes.length - 1; i >= 1; i--) {
    const n = nodes[i];
    if (!n.alive) continue;
    const isTip = kids[i].every((c) => !nodes[c].alive);
    if (!isTip) continue;
    if (n.order === 0) continue;
    const shadeKill = n.light < threshold && n.order >= 2;
    const oldTwig = params.age - n.year > 11 && n.order >= 3 && n.light < 0.28;
    if ((shadeKill || oldTwig) && rng.chance(0.08 + params.favorBright * 0.05)) {
      n.alive = false;
      n.leaf = false;
    }
  }
  for (let i = nodes.length - 1; i >= 1; i--) {
    const n = nodes[i];
    if (!n.alive) continue;
    if (kids[i].length > 0 && kids[i].every((c) => !nodes[c].alive) && n.order >= 2 && n.light < threshold) {
      n.alive = false;
      n.leaf = false;
    }
  }
}

function sproutTwigs(
  nodes: TreeNode[],
  params: TreeParams,
  rng: Rng,
  maxNodes: number,
  passes: number,
): void {
  let height = 1;
  for (const n of nodes) if (n.alive && n.y > height) height = n.y;
  const floor = crownFloor(params.species, params.age, height);
  for (let pass = 0; pass < passes; pass++) {
    const start = nodes.length;
    const chance = (pass === 0 ? 0.9 : 0.72) * Math.min(1.15, params.detail);
    for (let i = 1; i < start && nodes.length < maxNodes; i++) {
      const n = nodes[i];
      if (!n.alive || n.y < floor + 0.15 || n.light < 0.12) continue;
      if (n.order < 2 && n.y < floor + 1.4) continue;
      if (n.radius > 0.045) continue;
      if (!rng.chance(chance)) continue;
      const shoots = 4;
      const dir = normalize(v3(n.dx, n.dy, n.dz));
      for (let s = 0; s < shoots && nodes.length < maxNodes; s++) {
        const side = lateralDirection(dir, rng.range(0, Math.PI * 2), params, rng);
        // Short leafy spurs. Long sprouts were the bare wires outside the crown.
        const len = params.growLength * rng.range(0.06, 0.15);
        const pos = addScaled(v3(n.x, n.y, n.z), side, len);
        if (pos.y < floor) continue;
        const twig = makeNode(i, pos, side, Math.max(1, params.age - (pass === 0 ? 1 : 0)), n.order + 1);
        twig.light = n.light;
        twig.radius = params.thickenTips * (pass === 0 ? 0.85 : 0.7);
        nodes.push(twig);
      }
    }
  }
}

/** Pull long bare tips back so a leaf tuft can cover the end of the shoot. */
function shortenBareTips(nodes: TreeNode[]): void {
  const kids = childrenOf(nodes);
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive || n.order < 2) continue;
    if (!kids[i].every((c) => !nodes[c].alive)) continue;
    const p = nodes[n.parent];
    if (!p) continue;
    const dx = n.x - p.x;
    const dy = n.y - p.y;
    const dz = n.z - p.z;
    const len = Math.hypot(dx, dy, dz);
    if (len <= 0.34) continue;
    const s = 0.3 / len;
    n.x = p.x + dx * s;
    n.y = p.y + dy * s;
    n.z = p.z + dz * s;
  }
}

/** Drop thin outer whips that stick past the leafy crown. */
function trimStrayShoots(nodes: TreeNode[], params: TreeParams): void {
  let height = 1;
  for (const n of nodes) if (n.alive && n.y > height) height = n.y;
  const floor = crownFloor(params.species, params.age, height);
  const radii: number[] = [];
  let cx = 0;
  let cz = 0;
  let count = 0;
  for (const n of nodes) {
    if (!n.alive || n.y < floor || n.order < 1) continue;
    cx += n.x;
    cz += n.z;
    count++;
  }
  if (count < 8) return;
  cx /= count;
  cz /= count;
  for (const n of nodes) {
    if (!n.alive || n.y < floor || n.order < 1) continue;
    radii.push(Math.hypot(n.x - cx, n.z - cz));
  }
  radii.sort((a, b) => a - b);
  const limit = radii[Math.floor(radii.length * 0.86)] * 1.02;
  const kids = childrenOf(nodes);
  const kill = (i: number): void => {
    nodes[i].alive = false;
    nodes[i].leaf = false;
    for (const c of kids[i]) kill(c);
  };
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive || n.order < 2) continue;
    const radial = Math.hypot(n.x - cx, n.z - cz);
    if (n.order >= 1 && n.radius < 0.06 && radial > limit) kill(i);
  }
}

function markLeaves(nodes: TreeNode[]): void {
  const kids = childrenOf(nodes);
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive) {
      n.leaf = false;
      continue;
    }
    const liveKids = kids[i].filter((c) => nodes[c].alive).length;
    n.leaf = liveKids === 0 || (n.order >= 2 && liveKids <= 1);
  }
}

/** Remove limbs that still stick out past the leafy hull. */
function cutWoodPastFoliage(nodes: TreeNode[], leaves: LeafInstance[]): void {
  if (leaves.length === 0) return;
  let maxR = 0;
  let maxY = 0;
  for (const leaf of leaves) {
    maxR = Math.max(maxR, Math.hypot(leaf.x, leaf.z));
    maxY = Math.max(maxY, leaf.y);
  }
  const kids = childrenOf(nodes);
  const kill = (i: number): void => {
    nodes[i].alive = false;
    nodes[i].leaf = false;
    for (const c of kids[i]) kill(c);
  };
  const cell = 0.7;
  const bins = new Map<string, number>();
  const keyOf = (x: number, y: number, z: number) =>
    `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (const leaf of leaves) {
    const key = keyOf(leaf.x, leaf.y, leaf.z);
    bins.set(key, (bins.get(key) ?? 0) + 1);
  }
  const nearbyLeaves = (x: number, y: number, z: number) => {
    let sum = 0;
    const ix = Math.floor(x / cell);
    const iy = Math.floor(y / cell);
    const iz = Math.floor(z / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) sum += bins.get(`${ix + dx},${iy + dy},${iz + dz}`) ?? 0;
      }
    }
    return sum;
  };
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive) continue;
    const radial = Math.hypot(n.x, n.z);
    if (n.order === 0 && radial < 0.75) continue;
    if (radial > maxR + 0.18 || n.y > maxY + 0.25) {
      kill(i);
      continue;
    }
    // A far limb with almost no leaves reads as a bare shoot.
    if (radial > maxR - 0.35 && nearbyLeaves(n.x, n.y, n.z) < 8) kill(i);
  }
}

function placeLeaves(
  nodes: TreeNode[],
  params: TreeParams,
  rng: Rng,
  maxLeaves: number,
  leavesPerTwig: number,
): LeafInstance[] {
  const look = SPECIES[params.species].look;
  const leaves: LeafInstance[] = [];
  const kids = childrenOf(nodes);
  let height = 1;
  for (const n of nodes) if (n.alive && n.y > height) height = n.y;
  const floor = crownFloor(params.species, params.age, height);
  const density = leavesPerTwig * params.detail * (params.leafForm === "clusters" ? 1.2 : params.leafForm === "needles" ? 1.35 : 1);
  const candidates: number[] = [];
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive || n.y < floor) continue;
    const liveKids = kids[i].filter((c) => nodes[c].alive).length;
    const leafy = liveKids === 0 || n.order >= 1 || n.radius < 0.04;
    if (!leafy) continue;
    if (n.order === 0 && n.radius > 0.06) continue;
    if (n.light < 0.04 && n.order >= 5) continue;
    candidates.push(i);
  }
  const want = Math.max(3, Math.round(density));
  const perNode =
    candidates.length === 0
      ? want
      : Math.max(5, Math.min(want + 8, Math.ceil(maxLeaves / Math.max(1, candidates.length))));

    const addCluster = (i: number, count: number) => {
    const n = nodes[i];
    const parent = nodes[n.parent] ?? n;
    const dir = normalize(v3(n.x - parent.x, n.y - parent.y, n.z - parent.z));
    const { t, b } = orthonormal(dir);
    const outward = normalize(v3(n.x + 0.001, 0.15, n.z));
    const pine = params.species === "pine" || look.needle;
    const willow = params.species === "willow";
    const stations = Math.max(3, Math.ceil(count / 4));
    let placed = 0;
    for (let s = 0; s < stations && leaves.length < maxLeaves; s++) {
      const along = stations <= 1 ? 1 : s / (stations - 1);
      const around = pine ? 5 : s === stations - 1 ? 5 : 4;
      for (let k = 0; k < around && placed < count && leaves.length < maxLeaves; k++) {
        const spin = s * 2.399963 + (k / around) * Math.PI * 2 + n.year * 0.11;
        const cs = Math.cos(spin);
        const sn = Math.sin(spin);
        const radialDirX = t.x * cs + b.x * sn;
        const radialDirY = t.y * cs + b.y * sn;
        const radialDirZ = t.z * cs + b.z * sn;
        // Short petiole. Leaves stay on the twig instead of floating in a halo.
        const radial = pine ? 0.03 : look.leafSize * (0.08 + rng.range(0, 0.22));
        const tipExtend = s === stations - 1 ? look.leafSize * 0.12 : 0;
        let nx = outward.x * 0.82 + radialDirX * 0.28 + rng.signed() * 0.22;
        let ny = (willow ? 0.22 : 0.38) + rng.signed() * 0.2;
        let nz = outward.z * 0.82 + radialDirZ * 0.28 + rng.signed() * 0.22;
        if (pine) {
          nx = radialDirX;
          ny = radialDirY * 0.35 + 0.42;
          nz = radialDirZ;
        }
        const nlen = Math.hypot(nx, ny, nz) || 1;
        nx /= nlen;
        ny /= nlen;
        nz /= nlen;
        // Blade points outward along the shoot so the face stays toward the sky.
        let lx = outward.x * 0.55 + dir.x * 0.5 + radialDirX * 0.18;
        let ly = (willow ? -0.55 : 0.22) + dir.y * 0.2;
        let lz = outward.z * 0.55 + dir.z * 0.5 + radialDirZ * 0.18;
        const llen = Math.hypot(lx, ly, lz) || 1;
        lx /= llen;
        ly /= llen;
        lz /= llen;
        let tx = ny * lz - nz * ly;
        let ty = nz * lx - nx * lz;
        let tz = nx * ly - ny * lx;
        const tlen = Math.hypot(tx, ty, tz) || 1;
        tx /= tlen;
        ty /= tlen;
        tz /= tlen;
        const shade = Math.min(1, n.light * (0.72 + along * 0.28));
        leaves.push({
          x: parent.x + (n.x - parent.x) * along + radialDirX * radial + dir.x * tipExtend,
          y: parent.y + (n.y - parent.y) * along + radialDirY * radial + dir.y * tipExtend + (willow ? -look.leafSize * 0.15 : 0),
          z: parent.z + (n.z - parent.z) * along + radialDirZ * radial + dir.z * tipExtend,
          nx,
          ny,
          nz,
          tx,
          ty,
          tz,
          scale: look.leafSize * rng.range(0.78, 1.16) * (params.leafForm === "clusters" ? 1.2 : 1),
          node: i,
          twist: rng.signed() * 0.7,
          year: n.year,
          light: shade,
        });
        placed++;
      }
    }
  };

  // Cover every live tip first so the silhouette has no bare wires.
  for (let c = 0; c < candidates.length && leaves.length < maxLeaves; c++) {
    const i = candidates[c];
    const liveKids = kids[i].filter((child) => nodes[child].alive).length;
    if (liveKids === 0) addCluster(i, Math.max(8, Math.round(want * 0.7)));
  }
  for (let pass = 0; pass < 5 && leaves.length < maxLeaves && candidates.length > 0; pass++) {
    for (let c = 0; c < candidates.length && leaves.length < maxLeaves; c++) {
      const i = candidates[(c + pass * 17) % candidates.length];
      const n = nodes[i];
      const liveKids = kids[i].filter((child) => nodes[child].alive).length;
      const sun = 0.7 + n.light * 0.55;
      const count = Math.max(2, Math.round(perNode * (pass === 0 ? 0.42 : 0.22) * (liveKids === 0 ? 1.05 : 0.7) * sun));
      addCluster(i, count);
    }
  }
  return leaves;
}

function sagBranches(nodes: TreeNode[], params: TreeParams): void {
  if (params.bendMass <= 0.01) return;
  const kids = childrenOf(nodes);
  for (let i = nodes.length - 1; i >= 1; i--) {
    const n = nodes[i];
    if (!n.alive || n.parent < 0 || n.order === 0) continue;
    const p = nodes[n.parent];
    const dx = n.x - p.x;
    const dy = n.y - p.y;
    const dz = n.z - p.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) continue;
    const thin = clamp(0.02 / Math.max(n.radius, 0.004), 0.2, 2.8);
    const orderScale = n.order === 1 ? 0.35 : 1;
    const sag = params.bendMass * thin * 0.01 * orderScale * (kids[i].length === 0 ? 1.1 : 0.55);
    n.y -= sag * len;
    const floor = n.order === 0 ? 0.04 : 1.05;
    if (n.y < floor) n.y = floor;
    const nd = normalize(v3(n.x - p.x, n.y - p.y, n.z - p.z));
    n.dx = nd.x;
    n.dy = nd.y;
    n.dz = nd.z;
  }
}

export function growTree(params: TreeParams, options: GrowOptions = {}): GrowResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const quality: Quality = resolveQuality(options.quality);
  const budget = QUALITY_BUDGET[quality];
  const rng = new Rng(hashSeed(params.seed + 1, 17));
  const grid = new ShadeGrid();
  const nodes: TreeNode[] = [];
  const buds: Bud[] = [];
  const snapshots: YearSnapshot[] = [];
  const maxNodes = Math.floor(budget.maxNodes * clamp(params.detail, 0.25, 1.6));
  // Leave room for crown twigs. Filling the whole budget during yearly growth
  // used to stall lateral branches and leave a thin spike on top.
  const growCap = Math.floor(maxNodes * 0.82);

  const root = makeNode(-1, v3(0, 0, 0), v3(0, 1, 0), 0, 0);
  root.radius = 0.02;
  nodes.push(root);
  buds.push({
    node: 0,
    dir: v3(0, 1, 0),
    preferred: v3(0, 1, 0),
    order: 0,
    age: 0,
    apical: true,
    alive: true,
  });
  snapshots.push(snapshotOf(0, nodes));

  const years = Math.max(1, Math.round(params.age));
  let phyllotaxis = rng.range(0, Math.PI * 2);

  for (let year = 1; year <= years; year++) {
    fillShade(grid, nodes, { ...params, age: year });
    for (const n of nodes) n.light = grid.light(n.x, n.y + 0.05, n.z);

    const active = buds.filter((b) => b.alive);
    const scored = active.map((b) => {
      const n = nodes[b.node];
      const light = grid.light(n.x, n.y, n.z);
      const rising = saturate(b.dir.y);
      const endBias = b.apical ? 1 : 1 - params.favorEnd * (1 - params.favorEndReduce * saturate(b.order / 5));
      const bright = lerp(1, light, params.favorBright);
      const rise = lerp(1, 0.35 + 0.65 * rising, params.favorRising);
      const leader = b.apical && b.order === 0 ? 8 : b.apical ? 1.4 : 0;
      return { b, score: bright * endBias * rise * (0.55 + 0.45 * light) + leader };
    });
    scored.sort((a, c) => c.score - a.score);
    const budBudget = Math.floor((180 + year * 38) * clamp(params.detail, 0.35, 1.6) * budget.budScale);
    const growing = scored.slice(0, Math.max(8, budBudget));

    const yearly = params.growLength * (year < 4 ? 1.2 : year < 12 ? 1.05 : 0.94);
    const segs = Math.max(1, Math.round(params.growNodes));
    const internode = yearly / segs;

    for (const item of scored.slice(growing.length)) {
      const bud = item.b;
      if (bud.apical && bud.order === 0) continue;
      bud.age += 1;
      if (bud.age > params.addBudLife) {
        const host = nodes[bud.node];
        const light = host ? grid.light(host.x, host.y, host.z) : 0;
        if (!(rng.chance(params.addRegenerate) && light > 0.22)) bud.alive = false;
        else bud.age = 0;
      }
    }

    for (const item of growing) {
      const bud = item.b;
      if (!bud.alive) continue;
      // Crown twigs keep a reserved budget, but the leader and main limbs keep growing.
      if (nodes.length >= maxNodes) break;
      if (nodes.length >= growCap && bud.order > 1) continue;
      const host = nodes[bud.node];
      if (!host.alive) {
        bud.alive = false;
        continue;
      }
      const light = grid.light(host.x, host.y, host.z);
      const growChance = lerp(0.45, 1, Math.min(1, item.score)) * lerp(1, Math.max(light, 0.35), params.favorBright * 0.45);
      if (!bud.apical && !rng.chance(clamp(growChance, 0.08, 1))) {
        bud.age += 1;
        if (bud.age > params.addBudLife) {
          if (rng.chance(params.addRegenerate) && light > 0.22) {
            bud.age = 0;
          } else {
            bud.alive = false;
          }
        }
        continue;
      }

      let pos = v3(host.x, host.y, host.z);
      let dir = normalize(bud.dir);
      let parent = bud.node;
      const order = bud.order;
      const orderFalloff = Math.pow(order >= 2 ? 0.8 : 0.92, Math.max(0, order - (bud.apical ? 0 : 1)));
      const ageSlow = year > 18 && order > 1 ? 0.84 : 1;
      const shootLenScale = (bud.apical ? 1 : lerp(0.62, 0.9, light)) * orderFalloff * ageSlow;

      for (let s = 0; s < segs; s++) {
        if (nodes.length >= maxNodes) break;
        if (nodes.length >= growCap && bud.order > 1) break;
        dir = tropism(dir, pos, grid, params, rng, order);
        dir = gravityBend(dir, host.radius, params, order);
        const hold = bud.apical ? 0.32 : 0.7;
        dir = normalize({
          x: lerp(dir.x, bud.preferred.x, hold),
          y: lerp(dir.y, bud.preferred.y, hold),
          z: lerp(dir.z, bud.preferred.z, hold),
        });
        if (order === 0) dir = normalize(addScaled(dir, UP, 0.18));
        pos = addScaled(pos, dir, internode * shootLenScale);
        if (pos.y < 0.05) {
          pos.y = 0.05;
          dir = normalize({ x: dir.x, y: Math.abs(dir.y) * 0.4 + 0.2, z: dir.z });
        }
        const node = makeNode(parent, pos, dir, year, order);
        node.light = grid.light(pos.x, pos.y, pos.z);
        node.radius = params.thickenTips;
        nodes.push(node);
        const idx = nodes.length - 1;
        parent = idx;

        const onEnd = s === segs - 1;
        const endGate = params.addOnlyOnEnd <= 0.001 ? 1 : onEnd ? 1 : 1 - params.addOnlyOnEnd;
        const chance =
          params.addChance *
          Math.pow(1 - params.addChanceReduce, order) *
          endGate *
          lerp(1, node.light, params.favorBright * 0.5);
        const laterals = Math.round(params.addSideBranches);
        const clearTrunk = pos.y < 2.3 && year < 8;
        if (!clearTrunk && laterals > 0 && rng.chance(clamp(chance, 0, 1))) {
          for (let k = 0; k < laterals; k++) {
            phyllotaxis += 2.399963 + (params.addTwist * Math.PI) / 180;
            const ldir = lateralDirection(dir, phyllotaxis + k * ((Math.PI * 2) / Math.max(1, laterals)), params, rng);
            buds.push({
              node: idx,
              dir: ldir,
              preferred: ldir,
              order: order + 1,
              age: 0,
              apical: false,
              alive: true,
            });
          }
        }
      }

      bud.node = parent;
      bud.dir = dir;
      if (bud.apical) {
        bud.preferred = normalize({
          x: lerp(bud.preferred.x, dir.x, 0.4),
          y: lerp(bud.preferred.y, dir.y, 0.4),
          z: lerp(bud.preferred.z, dir.z, 0.4),
        });
      }
      bud.age = 0;

      if (rng.chance(params.addFork) && nodes.length < growCap - 2) {
        const forkAngle = ((params.addAngle * 0.55) * Math.PI) / 180;
        const axis = orthonormal(dir).t;
        const d1 = normalize(rotateAround(dir, axis, forkAngle));
        const d2 = normalize(rotateAround(dir, axis, -forkAngle));
        bud.dir = d1;
        bud.preferred = d1;
        buds.push({
          node: parent,
          dir: d2,
          preferred: d2,
          order,
          age: 0,
          apical: true,
          alive: true,
        });
      }
    }

    shed(nodes, { ...params, age: year }, rng);
    pruneLowLimbs(nodes, year, params.species);
    containCrown(nodes, { ...params, age: year });
    markLeaves(nodes);
    thicken(nodes, params);
    sagBranches(nodes, params);
    snapshots.push(snapshotOf(year, nodes));
  }

  fillShade(grid, nodes, params);
  for (const n of nodes) n.light = grid.light(n.x, n.y, n.z);
  sproutTwigs(nodes, params, rng, maxNodes, budget.twigPasses);
  trimStrayShoots(nodes, params);
  shortenBareTips(nodes);
  sagBranches(nodes, params);
  pruneLowLimbs(nodes, params.age, params.species);
  containCrown(nodes, params);
  markLeaves(nodes);
  thicken(nodes, params);
  let crownHeight = 1;
  for (const n of nodes) if (n.alive && n.y > crownHeight) crownHeight = n.y;
  const targetRoot = Math.max(0.045, crownHeight * SPECIES[params.species].look.trunkRatio);
  // Scale the pipe model onto the trunk target without crushing tips below thickenTips.
  const tipFloor = Math.max(0.0035, params.thickenTips);
  const rootExcess = Math.max(1e-5, nodes[0].radius - tipFloor);
  const radiusScale = Math.max(1e-4, (targetRoot - tipFloor) / rootExcess);
  const remap = (radius: number) => tipFloor + Math.max(0, radius - tipFloor) * radiusScale;
  for (const n of nodes) n.radius = remap(n.radius);
  for (const snap of snapshots) {
    for (let i = 0; i < snap.radii.length; i++) snap.radii[i] = remap(snap.radii[i]);
  }
  // Only the main stem keeps a trunk taper. Forks stay order 0, and flooring
  // every one of them turned the crown into a bundle of poles.
  const stem = new Uint8Array(nodes.length);
  let stemIndex = 0;
  stem[0] = 1;
  while (stemIndex >= 0) {
    let next = -1;
    let nextRadius = -1;
    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.parent !== stemIndex || n.order !== 0 || !n.alive) continue;
      if (n.radius > nextRadius) {
        nextRadius = n.radius;
        next = i;
      }
    }
    if (next < 0) break;
    stem[next] = 1;
    stemIndex = next;
  }
  const stemFloor = (y: number, height: number, root: number) => {
    const t = Math.min(1, Math.max(0, y / Math.max(1, height)));
    return tipFloor + (root - tipFloor) * Math.pow(1 - t, 1.35);
  };
  for (let i = 0; i < nodes.length; i++) {
    if (!stem[i]) continue;
    nodes[i].radius = Math.max(nodes[i].radius, stemFloor(nodes[i].y, crownHeight, targetRoot));
  }
  for (const snap of snapshots) {
    // A young trunk must taper against its own height. Using the mature height
    // left a thick stub sticking out of the crown during growth playback.
    const youngRoot = Math.max(0.02, snap.height * SPECIES[params.species].look.trunkRatio);
    for (let i = 0; i < snap.nodeCount; i++) {
      if (!stem[i]) continue;
      snap.radii[i] = Math.max(snap.radii[i], stemFloor(snap.positions[i * 3 + 1], snap.height, youngRoot));
    }
  }

  const maxLeaves = Math.floor(budget.maxLeaves * clamp(params.detail, 0.35, 1.6));
  const placed = placeLeaves(nodes, params, rng, maxLeaves, budget.leavesPerTwig);
  cutWoodPastFoliage(nodes, placed);
  const leaves = placed.filter((leaf) => nodes[leaf.node]?.alive);
  let height = 0;
  let units = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const n of nodes) {
    if (!n.alive) continue;
    units++;
    if (n.y > height) height = n.y;
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    minZ = Math.min(minZ, n.z);
    maxX = Math.max(maxX, n.x);
    maxY = Math.max(maxY, n.y);
    maxZ = Math.max(maxZ, n.z);
  }

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    params: { ...params },
    nodes,
    leaves,
    snapshots,
    height,
    age: years,
    unitCount: units,
    nodeCount: nodes.length,
    growMs: t1 - t0,
    quality,
    bounds: { minX, minY, minZ, maxX, maxY, maxZ },
  };
}

export interface GrowthSample {
  year: number;
  positions: Float32Array;
  radii: Float32Array;
  alive: Uint8Array;
  parents: Int32Array;
  count: number;
  height: number;
}

/** Interpolate the skeleton between yearly snapshots. `year` may be fractional. */
export function sampleGrowth(result: GrowResult, year: number): GrowthSample {
  const snaps = result.snapshots;
  const maxYear = snaps.length - 1;
  const t = Math.max(0, Math.min(maxYear, year));
  const i0 = Math.floor(t);
  const i1 = Math.min(maxYear, i0 + 1);
  const f = t - i0;
  const a = snaps[i0];
  const b = snaps[i1];
  const count = b.nodeCount;
  const positions = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const alive = new Uint8Array(count);
  const parents = new Int32Array(count);
  let height = 0;
  for (let i = 0; i < count; i++) {
    parents[i] = b.parents[i];
    const born = i < a.nodeCount;
    const parent = parents[i];
    const ax = born ? a.positions[i * 3] : parent >= 0 ? positions[parent * 3] : 0;
    const ay = born ? a.positions[i * 3 + 1] : parent >= 0 ? positions[parent * 3 + 1] : 0;
    const az = born ? a.positions[i * 3 + 2] : parent >= 0 ? positions[parent * 3 + 2] : 0;
    const bx = b.positions[i * 3];
    const by = b.positions[i * 3 + 1];
    const bz = b.positions[i * 3 + 2];
    // New wood extends out of its parent during the year it appears.
    const u = born ? f : Math.max(0, f);
    positions[i * 3] = ax + (bx - ax) * u;
    positions[i * 3 + 1] = ay + (by - ay) * u;
    positions[i * 3 + 2] = az + (bz - az) * u;
    const ar = born ? a.radii[i] : Math.max(0.002, b.radii[i] * 0.35);
    radii[i] = ar + (b.radii[i] - ar) * u;
    alive[i] = born ? (f < 0.98 ? a.alive[i] || b.alive[i] : b.alive[i]) : f > 0.02 ? 1 : 0;
    if (alive[i] && positions[i * 3 + 1] > height) height = positions[i * 3 + 1];
  }
  return { year: t, positions, radii, alive, parents, count, height };
}

export function snapshotHeight(s: YearSnapshot): number {
  return s.height;
}

export function childrenMap(nodes: TreeNode[]): number[][] {
  return childrenOf(nodes);
}

export function liveBounds(nodes: TreeNode[]): { min: Vec3; max: Vec3; height: number } {
  const min = v3(Infinity, Infinity, Infinity);
  const max = v3(-Infinity, -Infinity, -Infinity);
  for (const n of nodes) {
    if (!n.alive) continue;
    min.x = Math.min(min.x, n.x);
    min.y = Math.min(min.y, n.y);
    min.z = Math.min(min.z, n.z);
    max.x = Math.max(max.x, n.x);
    max.y = Math.max(max.y, n.y);
    max.z = Math.max(max.z, n.z);
  }
  return { min, max, height: max.y };
}

