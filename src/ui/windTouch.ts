import type { WindClip, WindKeyframe } from "../core/types";
import { windSpeedAt } from "../core/windclip";

/** Wind timeline geometry and hit testing for fingers. Pure, so it can be tested without a page. */
export interface WindPlot {
  width: number;
  height: number;
  /** Wind speed at the top edge, m/s. */
  scale: number;
}

export type WindHit = { kind: "gust" | "length"; gust: WindKeyframe };

const REACH = 26;
export const MIN_LENGTH = 0.4;
export const MAX_LENGTH = 6;
export const MAX_PEAK = 72;
const PAD = 4;

/** Leaves headroom above the highest gust, so there is always room to drag it up. */
export function touchScale(clip: WindClip): number {
  let top = 40;
  for (const g of clip.gusts) top = Math.max(top, g.peak * 1.3, windSpeedAt(clip, g.time) * 1.1);
  return Math.min(80, top);
}

export function plotX(clip: WindClip, plot: WindPlot, time: number): number {
  return (time / clip.duration) * plot.width;
}

export function plotY(plot: WindPlot, speed: number): number {
  return plot.height - PAD - (speed / plot.scale) * (plot.height - PAD * 2);
}

/** What a finger at x, y grabs: a gust's dot, or an end of the selected gust's band. */
export function hitGust(clip: WindClip, plot: WindPlot, selected: string | null, x: number, y: number): WindHit | null {
  let best: WindHit | null = null;
  let nearest = REACH;
  for (const gust of clip.gusts) {
    const at = plotX(clip, plot, gust.time);
    const dx = Math.abs(at - x);
    // Forgiving vertically: the strip is short and a finger hides the dot.
    const dy = Math.max(0, Math.abs(plotY(plot, windSpeedAt(clip, gust.time)) - y) - REACH);
    if (Math.hypot(dx, dy) < nearest) {
      nearest = Math.hypot(dx, dy);
      best = { kind: "gust", gust };
    }
    if (gust.id !== selected) continue;
    const half = plotX(clip, plot, gust.length / 2);
    const edge = Math.min(Math.abs(at - half - x), Math.abs(at + half - x));
    if (edge < nearest) {
      nearest = edge;
      best = { kind: "length", gust };
    }
  }
  return best;
}

/** Apply a drag from where the finger went down to where it is now. */
export function dragGust(clip: WindClip, plot: WindPlot, hit: WindHit, start: WindKeyframe, from: [number, number], to: [number, number]): void {
  const seconds = clip.duration / plot.width;
  const { gust } = hit;
  if (hit.kind === "length") {
    const side = Math.sign(from[0] - plotX(clip, plot, start.time)) || 1;
    gust.length = clamp(start.length + (to[0] - from[0]) * side * seconds * 2, MIN_LENGTH, MAX_LENGTH);
    return;
  }
  gust.time = clamp(start.time + (to[0] - from[0]) * seconds, 0.1, clip.duration - 0.1);
  gust.peak = clamp(start.peak - ((to[1] - from[1]) / (plot.height - PAD * 2)) * plot.scale, 1, MAX_PEAK);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
