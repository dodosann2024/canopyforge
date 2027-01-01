/** Outlines of a grown crown, drawn from its shoots as discs, and how full and even they are. */

const SECTORS = 12;

/** Squared distance of every cell to the nearest marked cell (Felzenszwalb and Huttenlocher). */
function distance(mark, n) {
  const f = Float64Array.from(mark, (m) => (m ? 0 : 1e9));
  const line = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const pass = (start, step) => {
    for (let q = 0; q < n; q++) line[q] = f[start + q * step];
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      const at = () => (line[q] + q * q - line[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      let s = at();
      while (s <= z[k]) {
        k--;
        s = at();
      }
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      f[start + q * step] = (q - v[k]) ** 2 + line[v[k]];
    }
  };
  for (let x = 0; x < n; x++) pass(x, n);
  for (let y = 0; y < n; y++) pass(y * n, 1);
  return f;
}

/** Everything inside the mark that cannot be reached from the edge of the picture. */
function fill(mark, n) {
  const out = new Uint8Array(n * n).fill(1);
  const stack = [0];
  out[0] = 0;
  while (stack.length) {
    const i = stack.pop();
    const x = i % n;
    for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) {
      if (j < 0 || j >= n * n || !out[j] || mark[j]) continue;
      out[j] = 0;
      stack.push(j);
    }
  }
  return out;
}

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const c of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(c);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

/**
 * One view of the crown.
 * @param points pairs across and up, in metres, with the trunk at 0
 * @param radius of the foliage around each point
 */
function view(points, radius, top) {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of points) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  const size = Math.sqrt((x1 - x0 + 2 * radius) * (y1 - y0 + 2 * radius));
  const cell = size / 110;
  const close = Math.round((0.1 * size) / cell);
  const pad = radius + (close + 2) * cell;
  const n = Math.ceil((Math.max(x1 - x0, y1 - y0) + 2 * pad) / cell);
  const ox = x0 - pad;
  const oy = y0 - pad;
  const dots = new Uint8Array(n * n);
  for (const [x, y] of points) dots[Math.floor((y - oy) / cell) * n + Math.floor((x - ox) / cell)] = 1;
  const leaf = Uint8Array.from(distance(dots, n), (d) => (d <= (radius / cell) ** 2 ? 1 : 0));
  const grown = Uint8Array.from(distance(leaf, n), (d) => (d <= close * close ? 1 : 0));
  const outside = distance(grown.map((g) => 1 - g), n);
  const outline = fill(Uint8Array.from(outside, (d) => (d > close * close ? 1 : 0)), n);
  const gap = distance(Uint8Array.from(outline, (o, i) => (o && !leaf[i] ? 0 : 1)), n);
  const hole = (2 * Math.sqrt(gap.reduce((a, b) => Math.max(a, b), 0)) * cell) / size;

  const corners = hull(points);
  const cy = top ? 0 : (y0 + y1) / 2;
  const area = new Float64Array(SECTORS);
  const room = new Float64Array(SECTORS);
  const green = new Float64Array(SECTORS);
  let [left, right, all, sx, sy] = [0, 0, 0, 0, 0];
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) + 0.5) * cell + ox;
    const y = (Math.floor(i / n) + 0.5) * cell + oy;
    const s = Math.min(SECTORS - 1, Math.floor(((Math.atan2(y - cy, x) + Math.PI) / (2 * Math.PI)) * SECTORS));
    if (outline[i]) {
      area[s]++;
      all++;
      sx += x;
      sy += y - cy;
      if (x < 0) left++;
      else right++;
    }
    if (corners.every((a, k) => { const b = corners[(k + 1) % corners.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; })) {
      room[s]++;
      if (leaf[i]) green[s]++;
    }
  }
  const total = room.reduce((a, b) => a + b);
  return {
    hole,
    bald: Math.min(...green.map((g, s) => (room[s] > total * 0.02 ? g / room[s] : 1))),
    lean: Math.abs(left - right) / (left + right),
    shift: Math.hypot(sx, sy) / all / Math.sqrt((all * cell * cell) / Math.PI),
    sector: (Math.min(...area) * SECTORS) / all,
  };
}

function trunkTop({ next, position }) {
  let i = 0;
  while (next[i] !== -1) i = next[i];
  return position.subarray(i * 3, i * 3 + 3);
}

/** Spray radius in metres that matches the drawn leaves. */
export function foliageRadius(look) {
  return (look.spray?.length ?? 0.3) * 0.5 + look.leafSize * 0.5;
}

/**
 * Worst values over two sides and the top. The other two sides have the same outlines, mirrored.
 * hole: widest empty circle inside the outline, as a share of the crown size.
 * bald: foliage in the emptiest twelfth of the crown.
 * lean: difference between the two halves beside the trunk, as a share of both.
 * shift: distance of the crown from the trunk seen from above, in crown radii.
 * sector: smallest twelfth of the crown seen from above, relative to the mean.
 * around: fewest shoots in an eighth of the compass, relative to the mean.
 * seam: the thinnest of ten height layers between two fuller ones, as the share of their shoots that it lacks.
 * spike: reach of the longest limb, as the farthest of 24 directions relative to the mean.
 */
export function crownMetrics(result, radius) {
  const { position } = result.skeleton;
  // A palm may lean. Its crown is even about the top of the trunk, other crowns about the foot.
  const axis = result.params.species === "palm" ? trunkTop(result.skeleton) : [0, 0, 0];
  const shoots = Array.from(result.shoots.node, (i) => [position[i * 3] - axis[0], position[i * 3 + 1], position[i * 3 + 2] - axis[2]]);
  const front = view(shoots.map(([x, y]) => [x, y]), radius, false);
  const side = view(shoots.map(([, y, z]) => [z, y]), radius, false);
  const top = view(shoots.map(([x, , z]) => [x, z]), radius, true);
  const around = new Float64Array(8);
  for (const [x, , z] of shoots) around[Math.min(7, Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 8))]++;
  const ys = shoots.map(([, y]) => y);
  const low = ys.reduce((a, b) => Math.min(a, b));
  const high = ys.reduce((a, b) => Math.max(a, b));
  const layers = new Float64Array(10);
  for (const y of ys) layers[Math.min(9, Math.floor(((y - low) / (high - low)) * 10))]++;
  const reach = Array.from({ length: 24 }, () => []);
  for (const [x, , z] of shoots) reach[Math.min(23, Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 24))].push(Math.hypot(x, z));
  const far = reach.map((r) => r.sort((a, b) => a - b)[Math.floor(0.98 * (r.length - 1))] ?? 0);
  return {
    hole: Math.max(front.hole, side.hole, top.hole),
    bald: Math.min(front.bald, side.bald, top.bald),
    lean: Math.max(front.lean, side.lean),
    shift: top.shift,
    sector: top.sector,
    around: (Math.min(...around) * 8) / shoots.length,
    seam: Math.max(...layers.slice(1, -1).map((n, i) => 1 - n / Math.min(Math.max(...layers.slice(0, i + 1)), Math.max(...layers.slice(i + 2))))),
    spike: (Math.max(...far) * far.length) / far.reduce((a, b) => a + b),
  };
}
