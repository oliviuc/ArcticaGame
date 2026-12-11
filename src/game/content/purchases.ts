import type { Point } from "@/game/core/math/vec2";
import { keysOf } from "@/game/core/records";
import type { BoothId } from "./buildings";
import type { MapLevel } from "./mapLevels";
import type { WorkerId } from "./workers";

/** Named moments in progression that can gate purchases. */
export type MilestoneId = "first_sale" | "level_1_complete";

export type PurchaseEffect =
    | { readonly kind: "hire"; readonly worker: WorkerId }
    | { readonly kind: "build"; readonly booth: BoothId }
    /** Raises a hired worker to `level` (see the type's `levels` in workers.ts). */
    | { readonly kind: "upgrade"; readonly worker: WorkerId; readonly level: number }
    /** Upgrades the house, which grows the map to `level` (mapLevels.ts). */
    | { readonly kind: "expand"; readonly level: MapLevel };

export type PurchaseRequirement =
    { readonly purchase: PurchaseId } | { readonly milestone: MilestoneId };

export interface PurchaseDef {
    readonly cost: number;
    /** Centre of the pad the player stands on to pay. */
    readonly position: Point;
    readonly radius: number;
    /** The pad appears once all of these are met. */
    readonly requires: readonly PurchaseRequirement[];
    readonly effect: PurchaseEffect;
}

const PURCHASE_DATA = {
    fisherman_1: {
        cost: 50,
        position: { x: -18.9, z: -2.15 },
        radius: 1,
        requires: [{ milestone: "first_sale" }],
        effect: { kind: "hire", worker: "fisherman_1" },
    },
    salesperson_1: {
        cost: 100,
        position: { x: -6, z: 1.7 },
        radius: 0.95,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "salesperson_1" },
    },
    fisherman_2: {
        cost: 125,
        position: { x: -16.3, z: -0.65 },
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "fisherman_2" },
    },
    booth_2: {
        cost: 150,
        position: { x: 0, z: 8.1 },
        radius: 1.4,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "build", booth: "booth_2" },
    },
    salesperson_2: {
        cost: 200,
        position: { x: 0, z: 1.7 },
        radius: 0.95,
        requires: [{ purchase: "booth_2" }],
        effect: { kind: "hire", worker: "salesperson_2" },
    },
    fisherman_3: {
        cost: 250,
        position: { x: -13.7, z: 0.85 },
        radius: 1,
        requires: [{ purchase: "fisherman_2" }],
        effect: { kind: "hire", worker: "fisherman_3" },
    },
    fisherman_4: {
        cost: 350,
        position: { x: -11.1, z: 2.35 },
        radius: 1,
        requires: [{ purchase: "fisherman_3" }],
        effect: { kind: "hire", worker: "fisherman_4" },
    },
    booth_3: {
        cost: 300,
        position: { x: 6, z: 8.1 },
        radius: 1.4,
        requires: [{ purchase: "booth_2" }],
        effect: { kind: "build", booth: "booth_3" },
    },
    salesperson_3: {
        cost: 400,
        position: { x: 6, z: 1.7 },
        radius: 0.95,
        requires: [{ purchase: "booth_3" }],
        effect: { kind: "hire", worker: "salesperson_3" },
    },
    /*
     * Fisherman upgrades. Each takes over its fisherman's hiring pad once hired: one level at a
     * time, so only one pad is ever available there.
     */
    fisherman_1_level_2: {
        cost: 100,
        position: { x: -18.9, z: -2.15 },
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "upgrade", worker: "fisherman_1", level: 2 },
    },
    fisherman_1_level_3: {
        cost: 300,
        position: { x: -18.9, z: -2.15 },
        radius: 1,
        requires: [{ purchase: "fisherman_1_level_2" }],
        effect: { kind: "upgrade", worker: "fisherman_1", level: 3 },
    },
    fisherman_2_level_2: {
        cost: 100,
        position: { x: -16.3, z: -0.65 },
        radius: 1,
        requires: [{ purchase: "fisherman_2" }],
        effect: { kind: "upgrade", worker: "fisherman_2", level: 2 },
    },
    fisherman_2_level_3: {
        cost: 300,
        position: { x: -16.3, z: -0.65 },
        radius: 1,
        requires: [{ purchase: "fisherman_2_level_2" }],
        effect: { kind: "upgrade", worker: "fisherman_2", level: 3 },
    },
    fisherman_3_level_2: {
        cost: 100,
        position: { x: -13.7, z: 0.85 },
        radius: 1,
        requires: [{ purchase: "fisherman_3" }],
        effect: { kind: "upgrade", worker: "fisherman_3", level: 2 },
    },
    fisherman_3_level_3: {
        cost: 300,
        position: { x: -13.7, z: 0.85 },
        radius: 1,
        requires: [{ purchase: "fisherman_3_level_2" }],
        effect: { kind: "upgrade", worker: "fisherman_3", level: 3 },
    },
    fisherman_4_level_2: {
        cost: 100,
        position: { x: -11.1, z: 2.35 },
        radius: 1,
        requires: [{ purchase: "fisherman_4" }],
        effect: { kind: "upgrade", worker: "fisherman_4", level: 2 },
    },
    fisherman_4_level_3: {
        cost: 300,
        position: { x: -11.1, z: 2.35 },
        radius: 1,
        requires: [{ purchase: "fisherman_4_level_2" }],
        effect: { kind: "upgrade", worker: "fisherman_4", level: 3 },
    },
    /** Beside the hut's west wall. */
    house_level_2: {
        cost: 2000,
        position: { x: -2.9, z: -2.5 },
        radius: 1,
        requires: [{ milestone: "level_1_complete" }],
        effect: { kind: "expand", level: 2 },
    },
} as const;

export type PurchaseId = keyof typeof PURCHASE_DATA;

/**
 * Everything the player can buy, with pads placed in the world. Hires and booths complete
 * level 1; worker upgrades are optional; the house upgrade comes after level 1.
 */
export const PURCHASES: { readonly [K in PurchaseId]: PurchaseDef } = PURCHASE_DATA;

export const PURCHASE_IDS = keysOf(PURCHASES);
