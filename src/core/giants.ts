import type { MonumentForm } from "./monument";

/** An ancient cherry on open ground: a wide even dome on long low boughs. */
export const GRAND_SAKURA: MonumentForm = {
  kind: "monument",
  mature: 60,
  trunk: {
    radius: 1.35,
    top: 11.5,
    clear: 3.2,
    relief: { buttresses: 9, spread: 1.15, cut: 0.6, rise: 0.85, strands: 13, groove: 0.17, twist: 0.05, roots: [6.5, 1], bark: 1.15 },
  },
  outline: [
    {
      heading: 0,
      top: [[0, 17.3], [3.8, 17.1], [7.6, 15.9], [11.4, 13.6], [14.6, 11], [16.8, 8.4], [18.8, 5]],
      under: [[0, 8.4], [3.5, 7], [7, 5.3], [10, 3.9], [14, 2.7], [18.8, 3.5]],
    },
    {
      heading: 90,
      top: [[0, 17.3], [3.8, 17.1], [7.6, 15.9], [11.4, 13.6], [14.6, 11], [16.8, 8.6], [18.8, 5.8]],
      under: [[0, 8.4], [3.5, 7.4], [7, 6.2], [10, 5.2], [14, 4.3], [18.8, 4.6]],
    },
    {
      heading: 180,
      top: [[0, 17.3], [3.8, 17.1], [7.6, 15.9], [11.4, 13.6], [14.6, 11], [16.8, 8.4], [18.8, 5]],
      under: [[0, 8.4], [3.5, 7], [7, 5.3], [10, 3.9], [14, 2.7], [18.8, 3.5]],
    },
    {
      heading: 270,
      top: [[0, 17.3], [3.8, 17.1], [7.6, 15.9], [11.4, 13.6], [14.6, 11], [16.8, 8.6], [18.8, 5.8]],
      under: [[0, 8.4], [3.5, 7.4], [7, 6.2], [10, 5.2], [14, 4.3], [18.8, 4.6]],
    },
  ],
  boughs: [
    { headings: 7, path: [[0, 2], [1.5, 3.5], [3.6, 4.7], [6.4, 4.7], [9.4, 3.6], [12.5, 3.2], [15.4, 3.5], [17, 4.3]], girth: 2.1 },
    { headings: 5, path: [[0, 2.8], [1.2, 4.4], [3.2, 6.5], [6, 7.9], [9.2, 8.3], [12.4, 8], [14.4, 8.2]], vary: 0.12, girth: 1.8 },
    { headings: 4, path: [[0, 3.5], [0.9, 5.6], [2.4, 8.6], [4.6, 11.2], [7, 12.9], [9, 13.4]], vary: 0.12 },
  ],
  clouds: { radius: [1.25, 2.1], flat: 0.72, gap: 0.82, shell: 2, inner: 1.9, rough: 0.35, twig: 0.66 },
  step: [0.42, 0.27],
  leafy: 7,
  light: { cell: 0.75, shade: 4 },
};

/**
 * After a photograph: a high round dome on one side and, on the other, long low
 * boughs that carry a wing of blossom far out. Seen from +Z the wing is on the right.
 */
export const ANCIENT_SAKURA: MonumentForm = {
  kind: "monument",
  mature: 60,
  trunk: {
    radius: 0.98,
    top: 9.5,
    clear: 2.6,
    relief: { buttresses: 7, spread: 1.1, cut: 0.62, rise: 0.55, strands: 10, groove: 0.19, twist: -0.06, roots: [3.6, 1], bark: 1.15 },
  },
  outline: [
    {
      heading: 0,
      top: [[0, 14], [2.5, 13.6], [5, 12.2], [8, 10.2], [10, 8.5], [13, 7.6], [15, 5.9], [17.2, 3.9]],
      under: [[0, 4.6], [3, 2.9], [5, 2.6], [9, 1.9], [12, 1.5], [17.2, 2.9]],
    },
    { heading: 90, top: [[0, 14], [4, 12.8], [8, 9.6], [11.4, 5.2]], under: [[0, 4.6], [4, 3.3], [8, 2.5], [11.4, 3.4]] },
    {
      heading: 180,
      top: [[0, 14], [5, 13.2], [9.5, 11.9], [12.4, 9.9], [14.6, 7.3]],
      under: [[0, 4.6], [4, 3.4], [7.5, 2], [10.5, 2.2], [12.5, 3.4], [14.6, 5.6]],
    },
    { heading: 270, top: [[0, 14], [4, 12.8], [8, 9.8], [11.4, 5.4]], under: [[0, 4.6], [4, 3.3], [8, 2.5], [11.4, 3.4]] },
  ],
  boughs: [
    // The wing: low boughs that sag and rise again at their ends.
    { headings: [3], path: [[0, 2], [1.2, 3], [3.6, 3.3], [5.4, 3.1], [7.4, 2.3], [9.4, 2.3], [11.8, 1.9], [13.6, 2.2], [15.6, 3]], vary: 0.02, girth: 1.8 },
    { headings: [-19, 24], path: [[0, 2.3], [1.2, 3.5], [3.4, 4.4], [6, 4.4], [9, 3.7], [12, 3.8], [14.6, 4.1]], vary: 0.05, girth: 1.3 },
    { headings: [-4], path: [[0, 2.9], [1, 4.4], [2.8, 6.2], [5.4, 7.2], [8.4, 6.9], [11.4, 6.2]], vary: 0.04 },
    // The dome: a heavy bough that forks, and steep ones above it.
    { headings: [177], path: [[0, 1.9], [1.3, 3.3], [3.4, 4], [5, 4.6], [6.4, 6], [8.8, 7.7], [12.2, 8.3]], vary: 0.02, girth: 1.8 },
    { headings: [163, 198], path: [[0, 2.2], [1.2, 3.4], [3.2, 4.2], [5.4, 4.5], [7.8, 3.8], [10.4, 3.6], [12.6, 4.6]], vary: 0.05, girth: 1.3 },
    { headings: [150, 212], path: [[0, 2.8], [1, 4.4], [2.6, 6.8], [4.4, 8.8], [6.8, 10.2]], vary: 0.06 },
    { headings: [58, 100, 128, 236, 270, 304], path: [[0, 2.5], [1, 3.8], [2.8, 5], [5, 5.2], [7.6, 4.5], [10.2, 4.3]], vary: 0.1 },
    { headings: [45, 110, 285], path: [[0, 3.2], [0.8, 5], [2.2, 7.8], [4, 9.8], [5.8, 10.8]], vary: 0.08 },
  ],
  clouds: { radius: [1.1, 1.85], flat: 0.74, gap: 0.82, shell: 2, inner: 1.9, rough: 0.35, twig: 0.6 },
  step: [0.38, 0.26],
  leafy: 7,
  light: { cell: 0.7, shade: 4 },
};

/** The tree of myths: a hall of boughs on buttresses, with clouds of leaves above and vines below. */
export const WORLD_TREE: MonumentForm = {
  kind: "monument",
  mature: 80,
  trunk: {
    radius: 8.4,
    top: 30,
    clear: 11,
    relief: { buttresses: 13, spread: 1.8, cut: 0.5, rise: 4.2, strands: 34, groove: 0.23, twist: 0.012, roots: [17, 3], bark: 2.6 },
  },
  outline: [
    {
      heading: 0,
      top: [[0, 42.5], [11, 41.2], [22, 37.6], [30, 34.4], [37, 30.4], [42, 26.2], [46, 21]],
      under: [[0, 24], [9, 20], [16, 17], [30, 16.4], [40, 15.4], [46, 16.4]],
    },
  ],
  boughs: [
    { headings: 9, path: [[3, 6], [6.5, 10], [10, 13.6], [16, 16.2], [24, 17.4], [32, 17.2], [39, 17.6], [43, 18.6]] },
    { headings: 8, path: [[2, 9], [5, 14], [9, 19], [16, 23.4], [24, 25.6], [32, 26], [36, 26.4]], vary: 0.1 },
    { headings: 6, path: [[1, 12], [3, 18], [7, 25], [13, 30.4], [20, 33.2]], vary: 0.12 },
  ],
  clouds: { radius: [3.3, 5.8], flat: 0.82, gap: 1.02, shell: 1.6, inner: 2.2, rough: 1, twig: 1.2 },
  step: [0.95, 0.55],
  leafy: 9,
  light: { cell: 1.5, shade: 22 },
  vines: { spacing: 4.8, step: 0.4, length: [3, 17], end: [0.8, 3.5], roots: 0.26, leaf: 0.72, climbers: 26, rim: 4.2 },
};
