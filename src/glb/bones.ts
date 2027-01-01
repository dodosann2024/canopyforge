import { HOLD } from "../core/monument";
import type { GrowResult } from "../core/types";

/** Most bones one file may have. Vertices name their bones in a single byte. */
export const MAX_BONES = 255;
/** Most bones along the trunk and along any other branch. */
const ALONG = { trunk: 7, branch: 4 };
/** Share of a bone's length over which a branch goes from following its parent to following the bone. */
const BLEND = 0.5;
/** Share of the bones for vines. The longest ones get them, the others move with their bough. */
const VINES = 0.4;

/** A small skeleton that stands in for thousands of branches. Bone 0 is the root and never turns. */
export interface TreeBones {
  count: number;
  /** Parent bone, always a smaller index. -1 for the root. */
  parent: number[];
  /** Skeleton node that each bone turns around, the next one, and the one where it ends. */
  pivot: number[];
  lead: number[];
  end: number[];
  name: string[];
  /** Four bones and their shares per skeleton node. Shares add up to 1. */
  joints: Uint8Array;
  weights: Float32Array;
}

/** Give bones to the branches that carry the most. The rest moves with the branch it grows on. */
export function buildBones(result: GrowResult, limit: number): TreeBones {
  const s = result.skeleton;
  const n = s.count;
  const alive = (i: number): boolean => s.death[i] === Infinity;
  const length = (a: number, b: number): number => Math.hypot(s.position[a * 3] - s.position[b * 3], s.position[a * 3 + 1] - s.position[b * 3 + 1], s.position[a * 3 + 2] - s.position[b * 3 + 2]);
  const carries = new Float64Array(n);
  for (let k = 0; k < result.shoots.count; k++) carries[result.shoots.node[k]] += 1;
  for (let i = n - 1; i > 0; i--) if (alive(i)) carries[s.parent[i]] += carries[i] + 0.01;

  interface Candidate {
    lead: number;
    score: number;
  }
  const candidates: Candidate[] = [];
  const vines: Candidate[] = [];
  const piece = Math.max(0.12, result.height * 0.11);
  for (let first = 1; first < n; first++) {
    const from = s.parent[first];
    if (!alive(first) || (from !== 0 && s.next[from] === first) || s.hold?.[first] === HOLD.cling) continue;
    const chain = [from];
    for (let i = first; i !== -1 && alive(i); i = s.next[i]) chain.push(i);
    const along = [0];
    for (let i = 1; i < chain.length; i++) along.push(along[i - 1] + length(chain[i], chain[i - 1]));
    const whole = along[along.length - 1];
    if (s.hold?.[first] === HOLD.hang) {
      if (s.hold[from] === HOLD.wood) vines.push({ lead: first, score: whole });
      continue;
    }
    const trunk = s.order[first] === 0;
    // Short twigs are not worth a bone of their own.
    if (!trunk && whole < piece * 0.5) continue;
    const parts = Math.max(1, Math.min(trunk ? ALONG.trunk : ALONG.branch, Math.round(whole / piece)));
    for (let k = 0, at = 1; k < parts; k++) {
      while (at < chain.length - 1 && along[at - 1] < (whole * k) / parts - 1e-6) at++;
      const lead = chain[at];
      if (candidates.at(-1)?.lead === lead) continue;
      candidates.push({ lead, score: trunk ? Infinity : carries[lead] * (k === 0 ? 1 : 0.55) * Math.sqrt(whole) });
    }
  }
  // Nodes count from the ground up, so sorting by them puts parents first.
  const most = Math.max(1, Math.min(MAX_BONES, Math.round(limit)) - 1);
  const best = (list: Candidate[], count: number): Candidate[] => list.sort((a, b) => b.score - a.score || a.lead - b.lead).slice(0, count);
  const swinging = best(vines, Math.floor(most * VINES));
  const chosen = [...best(candidates, most - swinging.length), ...swinging].map((c) => c.lead).sort((a, b) => a - b);

  const count = chosen.length + 1;
  const bones: TreeBones = { count, parent: [-1], pivot: [0], lead: [0], end: [0], name: ["Root"], joints: new Uint8Array(n * 4), weights: new Float32Array(n * 4) };
  const starts = new Map<number, number>();
  for (const lead of chosen) {
    starts.set(lead, starts.size + 1);
    bones.pivot.push(s.parent[lead]);
    bones.lead.push(lead);
  }
  // Each bone reaches to the next one on its branch, or to the tip.
  const span = new Float64Array(count);
  for (const [lead, b] of starts) {
    let end = lead;
    let total = length(lead, s.parent[lead]);
    for (let i = s.next[lead]; i !== -1 && alive(i) && !starts.has(i); i = s.next[i]) {
      total += length(i, end);
      end = i;
    }
    bones.end.push(end);
    span[b] = total;
  }

  /** Bone that a node belongs to, and how far along it the node is. */
  const own = new Int16Array(n);
  const far = new Float64Array(n);
  /** Nearest bone below, whether or not it is on the same branch. */
  const holder = new Int16Array(n);
  const mixes: Map<number, number>[] = [new Map([[0, 1]])];
  const counter = new Map<number, number>();
  for (let i = 1; i < n; i++) {
    const p = s.parent[i];
    const start = starts.get(i);
    if (start !== undefined) {
      bones.parent[start] = holder[p];
      const order = s.hold?.[i] === HOLD.hang ? -1 : s.order[i];
      const nth = (counter.get(order) ?? 0) + 1;
      counter.set(order, nth);
      bones.name[start] = `${order < 0 ? "Vine" : order === 0 ? "Trunk" : order === 1 ? "Limb" : "Branch"}${nth}`;
      own[i] = start;
      far[i] = length(i, p);
      holder[i] = start;
    } else {
      own[i] = s.next[p] === i ? own[p] : 0;
      far[i] = own[i] ? far[p] + length(i, p) : 0;
      holder[i] = holder[p];
    }
    const b = own[i];
    if (!b) mixes[i] = mixes[p];
    else {
      const t = Math.min(1, far[i] / Math.max(1e-6, span[b] * BLEND));
      const k = t * t * (3 - 2 * t);
      const mix = new Map<number, number>([[b, k]]);
      for (const [other, share] of mixes[bones.pivot[b]]) if (share * (1 - k) > 0.004) mix.set(other, (mix.get(other) ?? 0) + share * (1 - k));
      mixes[i] = mix;
    }
  }
  for (let i = 0; i < n; i++) {
    const top = [...mixes[i]].sort((a, b) => b[1] - a[1]).slice(0, 4).filter(([, share]) => share > 0);
    const sum = top.reduce((a, [, share]) => a + share, 0);
    top.forEach(([bone, share], k) => {
      bones.joints[i * 4 + k] = bone;
      bones.weights[i * 4 + k] = share / sum;
    });
  }
  return bones;
}
