import { CASH_BUNDLE } from "@/game/core/render/models/cashVisuals";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";

/**
 * Visual tuning for physical money. The amount on a pile is exact gameplay state; these only
 * decide how much of it is drawn, so the object count stays bounded however rich a pile gets.
 */
export const CASH_PILE_VISUAL = {
    /** Money one drawn bundle stands for. */
    dollarsPerBundle: 5,
    /** Piles are drawn with bigger, thicker bundles than the ones carried or flown. */
    bundleScale: 1.3,
    /** 2 x 3 bundles per layer, bills slightly askew. */
    layout: {
        columns: 2,
        rows: 3,
        spacingX: 1.22,
        spacingZ: 0.6,
        origin: [0, 0, 0],
        yawJitter: 0.12,
    } satisfies StackLayout,
    /** Layers before the pile stops growing (12 x 6 = 72 bundles, i.e. $360 and up). */
    maxLayers: 12,
    /** Piles sit flat on the ground; skipping their shadows saves a draw call each. */
    castShadow: false,
    /** The amount label's bottom edge sits here, just above a full pile. */
    labelHeight: 2.1,
} as const;

export const MAX_PILE_BUNDLES =
    CASH_PILE_VISUAL.layout.columns * CASH_PILE_VISUAL.layout.rows * CASH_PILE_VISUAL.maxLayers;

/** Bundles drawn for an amount: at least one while any money is there, capped. */
export function bundlesFor(amount: number): number {
    if (amount <= 0) return 0;
    return Math.min(Math.ceil(amount / CASH_PILE_VISUAL.dollarsPerBundle), MAX_PILE_BUNDLES);
}

/** Height of the top of a pile holding `amount`, where flying bills land and leave. */
export function pileTopFor(amount: number): number {
    const { columns, rows } = CASH_PILE_VISUAL.layout;
    return (
        Math.ceil(bundlesFor(amount) / (columns * rows)) *
        CASH_BUNDLE.height *
        CASH_PILE_VISUAL.bundleScale
    );
}

/** Flying bills: seconds in the air, arc height (m) and how often payments throw one. */
export const CASH_FX = {
    poolSize: 40,
    /**
     * A sale throws one bill per drawn bundle (at most `maxBills`) from the counter, a
     * cascade `staggerSeconds` apart, scattered up to `scatter` m sideways.
     */
    deposit: {
        seconds: 0.4,
        arc: 1.2,
        startHeight: 1.3,
        staggerSeconds: 0.07,
        maxBills: 4,
        scatter: 0.5,
        /** Bills land at least this high, so the first one lands on the ground, not in it. */
        minLandingHeight: 0.05,
    },
    /** Bills shrink by this share as they reach the player, like being pocketed. */
    collect: { seconds: 0.3, arc: 0.9, shrink: 0.35 },
    payment: { seconds: 0.3, arc: 1.1, minIntervalMs: 90, landingHeight: 0.1 },
    /** Where bills reach a character (chest height). */
    characterHeight: 1.2,
    /** Turns per flight around Y (radians), and the peak forward tilt mid-air. */
    spin: 7,
    tilt: 0.6,
} as const;
