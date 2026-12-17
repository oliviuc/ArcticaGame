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
    /** 2 x 4 bundles per layer, bills slightly askew: a big fat stack. */
    layout: {
        columns: 2,
        rows: 4,
        spacingX: 1.22,
        spacingZ: 0.6,
        origin: [0, 0, 0],
        yawJitter: 0.16,
    } satisfies StackLayout,
    /** Layers before the pile stops growing (12 x 8 = 96 bundles, i.e. $480 and up). */
    maxLayers: 12,
    /**
     * Money landing on the pile makes the whole stack jump: it stretches up by `stretch` and
     * settles over `seconds`.
     */
    bounce: { stretch: 0.16, seconds: 0.32 },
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
    poolSize: 120,
    /**
     * A sale throws one bill per drawn bundle (at most `maxBills`) out of the register of the
     * counter that sold, in a fan: a cascade `staggerSeconds` apart, each a little higher
     * (`arcStep`) and slower (`secondsStep`) than the one before, landing up to `scatter` m
     * apart on the pile.
     */
    deposit: {
        seconds: 0.42,
        secondsStep: 0.035,
        arc: 1.3,
        arcStep: 0.28,
        startHeight: 1.35,
        staggerSeconds: 0.05,
        maxBills: 7,
        scatter: 0.7,
        /** Bills land at least this high, so the first one lands on the ground, not in it. */
        minLandingHeight: 0.05,
    },
    /**
     * A VIP's payment is a shower: `bills` more burst up from over their head, far higher, and
     * rain down on the pile one after another.
     */
    vipShower: {
        bills: 16,
        startHeight: 2.3,
        seconds: 0.75,
        secondsSpread: 0.5,
        arc: 2.6,
        arcSpread: 1.6,
        staggerSeconds: 0.04,
        scatter: 1.3,
    },
    /**
     * Collecting: each bill pops up out of the pile, swelling to `pop` times its size, and
     * floats there a moment, fluttering like paper, `hover` m up and up to `burst` m out (the
     * first `rise` share of the flight); then the player pulls it in, faster and faster, and it
     * shrinks by `shrink` as it is pocketed. From a pile still holding `thickFrom` or more, two
     * leave at once, `spread` m apart: a thick stream.
     */
    collect: {
        seconds: 0.62,
        rise: 0.4,
        hover: [0.8, 1.35],
        burst: [0.35, 0.8],
        pop: 1.25,
        shrink: 0.6,
        thickFrom: 60,
        spread: 0.5,
    },
    payment: { seconds: 0.42, arc: 1.2, minIntervalMs: 90, landingHeight: 0.1 },
    /** Where bills reach a character (chest height). */
    characterHeight: 1.2,
    /** Turns per flight around Y (radians), and the peak forward tilt mid-air. */
    spin: 7,
    tilt: 0.6,
    /** Paper flutter: rocking `angle` radians `rate` times a second, drifting `drift` m aside. */
    flutter: { angle: 0.55, rate: 3.2, drift: 0.14 },
    /**
     * A gold sparkle trail: `glints` behind each bill, `gap` of its flight apart, `size` m. A
     * bill pocketed or landed bursts into `burst.glints` glints flying `burst.reach` m out over
     * `burst.seconds` (`burst.pool` bursts at once).
     */
    trail: { glints: 2, gap: 0.07, size: 0.17 },
    burst: { glints: 6, reach: 0.55, seconds: 0.32, size: 0.2, pool: 14 },
} as const;
