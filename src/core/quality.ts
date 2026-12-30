import type { Quality } from "./types";

export interface QualityBudget {
  maxNodes: number;
  maxLeaves: number;
  budScale: number;
  twigPasses: number;
  leavesPerTwig: number;
  radialTrunk: number;
  radialBranch: number;
  radialTwig: number;
  leafShadows: boolean;
  shadowMap: number;
}

export const QUALITY_BUDGET: Record<Quality, QualityBudget> = {
  low: {
    maxNodes: 36000,
    maxLeaves: 52000,
    budScale: 1.0,
    twigPasses: 2,
    leavesPerTwig: 16,
    radialTrunk: 8,
    radialBranch: 5,
    radialTwig: 3,
    leafShadows: false,
    shadowMap: 1024,
  },
  medium: {
    maxNodes: 110000,
    maxLeaves: 150000,
    budScale: 1.4,
    twigPasses: 3,
    leavesPerTwig: 24,
    radialTrunk: 12,
    radialBranch: 6,
    radialTwig: 4,
    leafShadows: true,
    shadowMap: 2048,
  },
  high: {
    maxNodes: 120000,
    maxLeaves: 160000,
    budScale: 1.65,
    twigPasses: 3,
    leavesPerTwig: 30,
    radialTrunk: 16,
    radialBranch: 8,
    radialTwig: 5,
    leafShadows: true,
    shadowMap: 4096,
  },
};

export function resolveQuality(quality: Quality | undefined): Quality {
  return quality === "low" || quality === "high" ? quality : "medium";
}
