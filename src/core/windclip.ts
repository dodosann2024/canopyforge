import type { WindClip, WindKeyframe } from "./types";

export function defaultWindClip(): WindClip {
  return {
    duration: 10,
    loop: true,
    base: 3.2,
    gusts: [
      { id: "g1", time: 1.6, peak: 8.4, length: 1.4 },
      { id: "g2", time: 4.5, peak: 14.5, length: 2.2 },
      { id: "g3", time: 6.7, peak: 9.2, length: 1.6 },
    ],
  };
}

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

export function windSpeedAt(clip: WindClip, t: number): number {
  const time = clip.loop ? ((t % clip.duration) + clip.duration) % clip.duration : Math.min(clip.duration, Math.max(0, t));
  let speed = clip.base + noise(time) * 1.35;
  for (const g of clip.gusts) {
    speed += Math.max(0, g.peak - clip.base) * gustEnvelope(g, time);
  }
  return Math.max(0, speed);
}

export function sampleWindCurve(clip: WindClip, samples = 240): Float32Array {
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    out[i] = windSpeedAt(clip, (i / (samples - 1)) * clip.duration);
  }
  return out;
}

export function nextGustId(clip: WindClip): string {
  return `g${Date.now().toString(36)}${clip.gusts.length}`;
}
