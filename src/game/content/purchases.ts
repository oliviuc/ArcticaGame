import type { Point } from "@/game/core/math/vec2";
import { keysOf } from "@/game/core/records";
import { MAP } from "./map";
import type { BoothId, ConstructionId } from "./buildings";
import type { MapLevel } from "./mapLevels";
import type { ResourceId } from "./resources";
import type { WorkerId } from "./workers";

/** Named moments in progression that can gate purchases. */
export type MilestoneId = "first_sale" | "level_1_complete";

export type PurchaseEffect =
    | { readonly kind: "hire"; readonly worker: WorkerId }
    | { readonly kind: "build"; readonly booth: BoothId }
    /** Raises a hired worker to `level` (see the type's `levels` in workers.ts). */
    | { readonly kind: "upgrade"; readonly worker: WorkerId; readonly level: number }
    /** Upgrades the house, which grows the map to `level` (mapLevels.ts). */
    | { readonly kind: "expand"; readonly level: MapLevel }
    /** Puts up a building paid for with materials as well as money. */
    | { readonly kind: "construct"; readonly building: ConstructionId };

export type PurchaseRequirement =
    { readonly purchase: PurchaseId } | { readonly milestone: MilestoneId };

export interface PurchaseDef {
    /** Money to pay. */
    readonly cost: number;
    /**
     * Resources to bring as well (constructions only): the player drops them on the plate,
     * which keeps them, while paying. The purchase completes once both are in.
     */
    readonly materials?: { readonly resource: ResourceId; readonly amount: number };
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
        position: { x: -16.3, z: -0.65 },
        radius: 1,
        requires: [{ milestone: "first_sale" }],
        effect: { kind: "hire", worker: "fisherman_1" },
    },
    /*
     * Salespeople are hired on one pad, beside the stall's front west corner where the camera
     * always sees it: the second takes it over once the first is hired and the market has its
     * second counter, for a little more.
     */
    salesperson_1: {
        cost: 100,
        position: { x: -8.9, z: 11.7 },
        radius: 0.95,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "salesperson_1" },
    },
    fisherman_2: {
        cost: 150,
        position: { x: -13.7, z: 0.85 },
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "fisherman_2" },
    },
    /** Extends the market by a section with a second counter. */
    booth_2: {
        cost: 400,
        position: { x: -2.6, z: 10.3 },
        radius: 1.4,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "build", booth: "booth_2" },
    },
    /** Extends the market by a third and a fourth section once the map has grown (level 2). */
    booth_3: {
        cost: 800,
        position: { x: 0.8, z: 10.3 },
        radius: 1.4,
        requires: [{ purchase: "house_level_2" }, { purchase: "booth_2" }],
        effect: { kind: "build", booth: "booth_3" },
    },
    booth_4: {
        cost: 1200,
        position: { x: 4.2, z: 10.3 },
        radius: 1.4,
        requires: [{ purchase: "booth_3" }],
        effect: { kind: "build", booth: "booth_4" },
    },
    salesperson_2: {
        cost: 200,
        position: { x: -8.9, z: 11.7 },
        radius: 0.95,
        requires: [{ purchase: "salesperson_1" }, { purchase: "booth_2" }],
        effect: { kind: "hire", worker: "salesperson_2" },
    },
    fisherman_3: {
        cost: 350,
        position: { x: -11.1, z: 2.35 },
        radius: 1,
        requires: [{ purchase: "fisherman_2" }],
        effect: { kind: "hire", worker: "fisherman_3" },
    },
    /*
     * Fisherman upgrades. Each takes over its fisherman's hiring pad once hired: one level at a
     * time, so only one pad is ever available there.
     */
    fisherman_1_level_2: {
        cost: 100,
        position: { x: -16.3, z: -0.65 },
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "upgrade", worker: "fisherman_1", level: 2 },
    },
    fisherman_1_level_3: {
        cost: 300,
        position: { x: -16.3, z: -0.65 },
        radius: 1,
        requires: [{ purchase: "fisherman_1_level_2" }],
        effect: { kind: "upgrade", worker: "fisherman_1", level: 3 },
    },
    fisherman_2_level_2: {
        cost: 100,
        position: { x: -13.7, z: 0.85 },
        radius: 1,
        requires: [{ purchase: "fisherman_2" }],
        effect: { kind: "upgrade", worker: "fisherman_2", level: 2 },
    },
    fisherman_2_level_3: {
        cost: 300,
        position: { x: -13.7, z: 0.85 },
        radius: 1,
        requires: [{ purchase: "fisherman_2_level_2" }],
        effect: { kind: "upgrade", worker: "fisherman_2", level: 3 },
    },
    fisherman_3_level_2: {
        cost: 100,
        position: { x: -11.1, z: 2.35 },
        radius: 1,
        requires: [{ purchase: "fisherman_3" }],
        effect: { kind: "upgrade", worker: "fisherman_3", level: 2 },
    },
    fisherman_3_level_3: {
        cost: 300,
        position: { x: -11.1, z: 2.35 },
        radius: 1,
        requires: [{ purchase: "fisherman_3_level_2" }],
        effect: { kind: "upgrade", worker: "fisherman_3", level: 3 },
    },
    /*
     * Lumberjacks are hired on one plate beside the sawmill's west end (MAP.lumberCamp), once
     * the sawmill stands; the second takes it over once the first is hired.
     */
    lumberjack_1: {
        cost: 300,
        position: MAP.lumberCamp.hirePad,
        radius: 1,
        requires: [{ purchase: "sawmill" }],
        effect: { kind: "hire", worker: "lumberjack_1" },
    },
    lumberjack_2: {
        cost: 500,
        position: MAP.lumberCamp.hirePad,
        radius: 1,
        requires: [{ purchase: "lumberjack_1" }],
        effect: { kind: "hire", worker: "lumberjack_2" },
    },
    /** Beside the hut's west wall. Offered as soon as the tutorial ends (first fisherman hired). */
    house_level_2: {
        cost: 2000,
        position: { x: -2.9, z: -2.5 },
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "expand", level: 2 },
    },
    /**
     * In front of the sawmill's plot (MAP.sawmill), between where its plates will be, in the
     * bigger settlement. Built with logs and money.
     */
    sawmill: {
        cost: 400,
        materials: { resource: "log", amount: 30 },
        position: MAP.sawmill.plotPad,
        radius: 1.2,
        requires: [{ purchase: "house_level_2" }],
        effect: { kind: "construct", building: "sawmill" },
    },
} as const;

export type PurchaseId = keyof typeof PURCHASE_DATA;

/**
 * Everything the player can buy, with pads placed in the world. Hires and booths complete
 * level 1; worker upgrades are optional; the house upgrade (once the first fisherman is hired)
 * opens map level 2, where the sawmill is built.
 */
export const PURCHASES: { readonly [K in PurchaseId]: PurchaseDef } = PURCHASE_DATA;

export const PURCHASE_IDS = keysOf(PURCHASES);
