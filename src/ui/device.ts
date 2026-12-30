import type { Quality } from "../core/types";

export interface DeviceHints {
  /** The main pointer is a finger. */
  coarse: boolean;
  /** iPadOS reports itself as a Mac, and as a fine pointer once a trackpad is attached. */
  ipad: boolean;
  /** Shorter side of the screen in CSS pixels. */
  shortSide: number;
}

export interface DeviceProfile {
  touch: boolean;
  quality: Quality;
}

/** Phones get the lightest tree, tablets the next one up, everything else the default. */
export function pickProfile({ coarse, ipad, shortSide }: DeviceHints): DeviceProfile {
  const touch = coarse || ipad;
  return { touch, quality: !touch ? "medium" : shortSide < 600 ? "mobile" : "low" };
}

export function readDevice(): DeviceProfile {
  return pickProfile({
    coarse: matchMedia("(pointer: coarse)").matches,
    ipad: /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1,
    shortSide: Math.min(screen.width, screen.height),
  });
}

/** Windows too small for the desktop layout. */
export const NARROW = "(max-width: 760px), (max-width: 960px) and (max-height: 460px)";
