import { CASH_BUNDLE } from "@/game/core/render/cashVisuals";
import type { StackLayout } from "@/game/core/render/resourceVisuals";

/**
 * Visual tuning for physical money. The amount on a pile is exact gameplay state; these only
 * decide how much of it is drawn, so the object count stays bounded however rich a pile gets.
 */
export const CASH_PILE_VISUAL = {
    /** Money one drawn bundle stands for. */
    dollarsPerBundle: 5,
    /** 2 x 2 bundles per layer, bills slightly askew. */
    layout: {
        columns: 2,
        rows: 2,
        spacingX: 0.96,
        spacingZ: 0.5,
        origin: [0, 0, 0],
        yawJitter: 0.12,
    } satisfies StackLayout,
    /** Layers before the pile stops growing (12 x 4 = 48 bundles, i.e. $240 and up). */
    maxLayers: 12,
    /** Piles sit flat on the ground; skipping their shadows saves a draw call each. */
    castShadow: false,
    /** The amount label's bottom edge sits here, just above a full pile. */
    labelHeight: 1.5,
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
    return Math.ceil(bundlesFor(amount) / (columns * rows)) * CASH_BUNDLE.height;
}

/** Flying bills: seconds in the air, arc height (m) and how often payments throw one. */
export const CASH_FX = {
    poolSize: 40,
    deposit: { seconds: 0.4, arc: 1.2, startHeight: 1.3, staggerSeconds: 0.07, maxBills: 4 },
    collect: { seconds: 0.3, arc: 0.9 },
    payment: { seconds: 0.3, arc: 1.1, minIntervalMs: 90 },
    /** Where bills reach a character (chest height). */
    characterHeight: 1.2,
    spin: 7,
} as const;
