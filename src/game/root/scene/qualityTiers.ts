/**
 * Render quality tiers, cheapest first (docs/PERFORMANCE.md). The frame governor picks the
 * tier: it steps down while frames arrive late and back up when there is room again. The
 * steps before "low" only change how many pixels are drawn, so the scene keeps its look.
 *
 * - `maxDpr`: the most canvas pixels per CSS pixel.
 * - `maxPixels`: the most canvas pixels in all. The top tier has none: a device that keeps up
 *   draws at full sharpness. The lower ones keep a big desktop window that cannot keep up from
 *   costing many times what a phone does.
 * - `shadowTexelsPerMetre`: the shadow map's sharpness on the ground (0: no shadows).
 */
const QUALITY_TIERS = [
    { id: "low", maxDpr: 1, maxPixels: 1_000_000, shadowTexelsPerMetre: 0 },
    { id: "reduced", maxDpr: 1.25, maxPixels: 1_600_000, shadowTexelsPerMetre: 21 },
    { id: "medium", maxDpr: 1.5, maxPixels: 2_400_000, shadowTexelsPerMetre: 42 },
    { id: "high", maxDpr: 2, maxPixels: Infinity, shadowTexelsPerMetre: 42 },
] as const;

/** Below this many canvas pixels per CSS pixel the picture turns visibly soft. */
const MIN_DPR = 0.75;

export type QualityTier = (typeof QUALITY_TIERS)[number];

export const TIER_COUNT = QUALITY_TIERS.length;
export const TOP_TIER_INDEX = TIER_COUNT - 1;

export function tierAt(index: number): QualityTier {
    const clamped = Math.min(Math.max(index, 0), TOP_TIER_INDEX);
    return QUALITY_TIERS[clamped] ?? QUALITY_TIERS[0];
}

/**
 * Canvas pixels per CSS pixel for a canvas of `width` × `height` CSS pixels on a screen with
 * `deviceDpr`: the screen's own ratio, capped by the tier's ratio and its pixel budget, and
 * never below `MIN_DPR` (or the screen's own ratio, if that is lower).
 */
export function pixelRatioFor(
    tier: QualityTier,
    width: number,
    height: number,
    deviceDpr: number,
): number {
    const cssPixels = Math.max(width * height, 1);
    const budgetDpr = Math.sqrt(tier.maxPixels / cssPixels);
    const ratio = Math.min(deviceDpr, tier.maxDpr, budgetDpr);
    const ratioFloor = Math.min(MIN_DPR, deviceDpr);
    // Rounded to steps of 1/20 so small window changes don't reallocate the buffers.
    return Math.max(ratioFloor, Math.floor(ratio * 20) / 20);
}
