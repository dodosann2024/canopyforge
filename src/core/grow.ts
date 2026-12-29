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
import { SPECIES } from "./species";
import type { GrowResult, LeafInstance, TreeNode, TreeParams, YearSnapshot } from "./types";

interface Bud {
  node: number;
  dir: Vec3;
  preferred: Vec3;
  order: number;
  age: number;
  apical: boolean;
  alive: boolean;
}

const MAX_NODES_BASE = 28000;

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
    nodes[0].radius *= 1.18;
    if (nodes.length > 1) nodes[1].radius *= 1.08;
  }
}

function pruneLowLimbs(nodes: TreeNode[], year: number): void {
  if (year < 7) return;
  const kids = childrenOf(nodes);
  const kill = (i: number): void => {
    nodes[i].alive = false;
    nodes[i].leaf = false;
    for (const c of kids[i]) kill(c);
  };
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive || n.order === 0) continue;
    const p = nodes[n.parent];
    if (p && p.order === 0 && n.y < 2.15) kill(i);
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
    if ((shadeKill || oldTwig) && rng.chance(0.28 + params.favorBright * 0.18)) {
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

function sproutTwigs(nodes: TreeNode[], params: TreeParams, rng: Rng, maxNodes: number): void {
  const start = nodes.length;
  for (let i = 1; i < start && nodes.length < maxNodes; i++) {
    const n = nodes[i];
    if (!n.alive || n.order < 1 || n.y < 2.4 || n.light < 0.22) continue;
    if (!rng.chance(0.55 * params.detail)) continue;
    const dir = normalize(v3(n.dx, n.dy, n.dz));
    const side = lateralDirection(dir, rng.range(0, Math.PI * 2), params, rng);
    const len = params.growLength * rng.range(0.18, 0.38);
    const pos = addScaled(v3(n.x, n.y, n.z), side, len);
    if (pos.y < 1.6) continue;
    const twig = makeNode(i, pos, side, params.age, n.order + 1);
    twig.light = n.light;
    twig.radius = params.thickenTips;
    nodes.push(twig);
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

function placeLeaves(nodes: TreeNode[], params: TreeParams, rng: Rng): LeafInstance[] {
  const look = SPECIES[params.species].look;
  const leaves: LeafInstance[] = [];
  const kids = childrenOf(nodes);
  const density = (params.leafForm === "clusters" ? 8 : params.leafForm === "needles" ? 9 : 7) * params.detail;
  const maxLeaves = Math.floor(22000 * params.detail + 6000);
  const candidates: number[] = [];
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive) continue;
    const liveKids = kids[i].filter((c) => nodes[c].alive).length;
    const outer = liveKids === 0 || n.order >= 1;
    if (!outer) continue;
    if (n.y < 2.2) continue;
    if (n.light < 0.08 && n.order >= 3) continue;
    candidates.push(i);
  }
  // Spread the leaf budget across the whole crown. Walking nodes in creation
  // order used to spend every leaf on the oldest wood and leave the top bare.
  const want = Math.max(2, Math.round(density));
  const perNode = candidates.length === 0 ? want : Math.max(2, Math.min(want + 2, Math.floor(maxLeaves / candidates.length)));
  for (let c = 0; c < candidates.length && leaves.length < maxLeaves; c++) {
    const i = candidates[c];
    const n = nodes[i];
    const liveKids = kids[i].filter((child) => nodes[child].alive).length;
    const count = Math.max(2, Math.round(perNode * (liveKids === 0 ? 1.25 : 0.9) * (0.75 + n.light * 0.4)));
    const dir = normalize(v3(n.dx, n.dy, n.dz));
    const { t, b } = orthonormal(dir);
    for (let k = 0; k < count && leaves.length < maxLeaves; k++) {
      const along = rng.range(-0.08, 0.12);
      const spin = rng.range(0, Math.PI * 2);
      const radial = 0.04 + rng.range(0, look.leafSize * 0.85);
      const ox = t.x * Math.cos(spin) * radial + b.x * Math.sin(spin) * radial;
      const oy = t.y * Math.cos(spin) * radial + b.y * Math.sin(spin) * radial;
      const oz = t.z * Math.cos(spin) * radial + b.z * Math.sin(spin) * radial;
      let nx = dir.x * 0.25 + rng.signed() * 0.55;
      let ny = 0.45 + rng.signed() * 0.35;
      let nz = dir.z * 0.25 + rng.signed() * 0.55;
      if (params.species === "willow") ny -= 0.35;
      const nlen = Math.hypot(nx, ny, nz) || 1;
      nx /= nlen;
      ny /= nlen;
      nz /= nlen;
      leaves.push({
        x: n.x + dir.x * along + ox,
        y: n.y + dir.y * along + oy,
        z: n.z + dir.z * along + oz,
        nx,
        ny,
        nz,
        tx: t.x,
        ty: t.y,
        tz: t.z,
        scale: look.leafSize * rng.range(0.75, 1.2) * (params.leafForm === "clusters" ? 1.25 : 1),
        node: i,
        twist: rng.range(0, Math.PI * 2),
      });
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
    if (n.y < 0.04) n.y = 0.04;
    const nd = normalize(v3(n.x - p.x, n.y - p.y, n.z - p.z));
    n.dx = nd.x;
    n.dy = nd.y;
    n.dz = nd.z;
  }
}

export function growTree(params: TreeParams): GrowResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const rng = new Rng(hashSeed(params.seed + 1, 17));
  const grid = new ShadeGrid();
  const nodes: TreeNode[] = [];
  const buds: Bud[] = [];
  const snapshots: YearSnapshot[] = [];
  const maxNodes = Math.floor(MAX_NODES_BASE * clamp(params.detail, 0.25, 1.6));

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
    const budBudget = Math.floor((90 + year * 16) * clamp(params.detail, 0.35, 1.6));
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
      if (nodes.length >= maxNodes) break;
      const bud = item.b;
      if (!bud.alive) continue;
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
      const orderFalloff = Math.pow(order >= 2 ? 0.7 : 0.84, Math.max(0, order - (bud.apical ? 0 : 1)));
      const ageSlow = year > 14 && order > 0 ? 0.72 : 1;
      const shootLenScale = (bud.apical ? 1 : lerp(0.62, 0.9, light)) * orderFalloff * ageSlow;

      for (let s = 0; s < segs; s++) {
        if (nodes.length >= maxNodes) break;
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

      if (rng.chance(params.addFork) && nodes.length < maxNodes - 2) {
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
    pruneLowLimbs(nodes, year);
    markLeaves(nodes);
    thicken(nodes, params);
    sagBranches(nodes, params);
    snapshots.push(snapshotOf(year, nodes));
  }

  fillShade(grid, nodes, params);
  for (const n of nodes) n.light = grid.light(n.x, n.y, n.z);
  sproutTwigs(nodes, params, rng, maxNodes);
  markLeaves(nodes);
  thicken(nodes, params);
  let crownHeight = 1;
  for (const n of nodes) if (n.alive && n.y > crownHeight) crownHeight = n.y;
  const targetRoot = Math.max(0.035, crownHeight * SPECIES[params.species].look.trunkRatio);
  const radiusScale = nodes[0].radius > 1e-5 ? targetRoot / nodes[0].radius : 1;
  for (const n of nodes) n.radius *= radiusScale;

  const leaves = placeLeaves(nodes, params, rng);
  let height = 0;
  let units = 0;
  for (const n of nodes) {
    if (n.alive) {
      units++;
      if (n.y > height) height = n.y;
    }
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
  };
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

