/** Render quality tiers from docs/PERFORMANCE.md. Lowered automatically when FPS drops. */
export const QUALITY_TIERS = [
    { id: "low", maxDpr: 1, shadowMapSize: 0 },
    { id: "medium", maxDpr: 1.5, shadowMapSize: 1024 },
    { id: "high", maxDpr: 2, shadowMapSize: 2048 },
] as const;

export type QualityTier = (typeof QUALITY_TIERS)[number];

export const START_TIER_INDEX = QUALITY_TIERS.length - 1;

export function tierAt(index: number): QualityTier {
    const clamped = Math.min(Math.max(index, 0), QUALITY_TIERS.length - 1);
    return QUALITY_TIERS[clamped] ?? QUALITY_TIERS[0];
}
