/**
 * Render quality tiers, cheapest first (docs/PERFORMANCE.md). The frame governor picks the
 * tier: it steps down while frames arrive late and back up when there is room again. The
 * steps before "low" only change how many pixels are drawn, so the scene keeps its look.
 * `shadowTexelsPerMetre` is the shadow map's sharpness on the ground (0: no shadows).
 */
const QUALITY_TIERS = [
    { id: "low", maxDpr: 1, shadowTexelsPerMetre: 0 },
    { id: "reduced", maxDpr: 1.25, shadowTexelsPerMetre: 21 },
    { id: "medium", maxDpr: 1.5, shadowTexelsPerMetre: 42 },
    { id: "high", maxDpr: 2, shadowTexelsPerMetre: 42 },
] as const;

export type QualityTier = (typeof QUALITY_TIERS)[number];

export const TIER_COUNT = QUALITY_TIERS.length;
export const TOP_TIER_INDEX = TIER_COUNT - 1;

export function tierAt(index: number): QualityTier {
    const clamped = Math.min(Math.max(index, 0), TOP_TIER_INDEX);
    return QUALITY_TIERS[clamped] ?? QUALITY_TIERS[0];
}
