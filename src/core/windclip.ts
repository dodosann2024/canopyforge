import type { WindClip, WindKeyframe } from "./types";

/** Ten seconds from a light breeze through a storm gust and back. */
export function defaultWindClip(): WindClip {
  return {
    duration: 10,
    loop: true,
    base: 4,
    gusts: [
      { id: "g1", time: 1.7, peak: 15, length: 2 },
      { id: "g2", time: 4.8, peak: 30, length: 3.4 },
      { id: "g3", time: 7.6, peak: 17, length: 2.2 },
    ],
  };
}

/** Copy a clip, including its gusts. */
export function cloneWind(clip: WindClip): WindClip {
  return {
    duration: clip.duration,
    loop: clip.loop,
    base: clip.base,
    gusts: clip.gusts.map((g) => ({ ...g })),
  };
}

function noise(t: number): number {
  return (
    Math.sin(t * 2.15) * 0.55 +
    Math.sin(t * 5.7 + 1.3) * 0.28 +
    Math.sin(t * 11.3 + 0.4) * 0.14 +
    Math.sin(t * 19.1 + 2.2) * 0.07
  );
}

export function gustEnvelope(g: WindKeyframe, t: number): number {
  const half = Math.max(0.15, g.length * 0.5);
  const d = Math.abs(t - g.time);
  if (d >= half) return 0;
  const x = d / half;
  const w = 0.5 + 0.5 * Math.cos(Math.PI * x);
  return w * w * (3 - 2 * w);
}

/** Wind speed in m/s at a time in seconds, with turbulence. Looping clips repeat. */
export function windSpeedAt(clip: WindClip, t: number): number {
  const time = clip.loop ? ((t % clip.duration) + clip.duration) % clip.duration : Math.min(clip.duration, Math.max(0, t));
  let mean = clip.base;
  for (const g of clip.gusts) mean += Math.max(0, g.peak - clip.base) * gustEnvelope(g, time);
  // Turbulence scales with the wind, as it does near the ground.
  const speed = mean + noise(time) * (0.5 + mean * 0.13);
  return Math.max(0, speed);
}

/** Wind speeds at evenly spaced times over the whole clip, for drawing a curve. */
export function sampleWindCurve(clip: WindClip, samples = 240): Float32Array {
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    out[i] = windSpeedAt(clip, (i / (samples - 1)) * clip.duration);
  }
  return out;
}

/** An unused id for a new gust. */
export function nextGustId(clip: WindClip): string {
  return `g${Date.now().toString(36)}${clip.gusts.length}`;
}
