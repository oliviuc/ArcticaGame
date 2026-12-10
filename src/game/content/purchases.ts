import type { Point } from "@/game/core/math/vec2";
import type { BoothId } from "./buildings";
import type { WorkerId } from "./workers";

/** Named moments in progression that can gate purchases. */
export type MilestoneId = "first_sale";

export type PurchaseEffect =
    | { readonly kind: "hire"; readonly worker: WorkerId }
    | { readonly kind: "build"; readonly booth: BoothId };

export type PurchaseRequirement =
    { readonly purchase: PurchaseId } | { readonly milestone: MilestoneId };

export type PurchaseIcon = "fisherman" | "salesperson" | "booth";

export interface PurchaseDef {
    readonly name: string;
    readonly cost: number;
    readonly icon: PurchaseIcon;
    /** Centre of the pad the player stands on to pay. */
    readonly position: Point;
    readonly radius: number;
    /** The pad appears once all of these are met. */
    readonly requires: readonly PurchaseRequirement[];
    readonly effect: PurchaseEffect;
}

const PURCHASE_DATA = {
    fisherman_1: {
        name: "Fisherman",
        cost: 50,
        icon: "fisherman",
        position: { x: 2.5, z: -8.4 },
        radius: 1,
        requires: [{ milestone: "first_sale" }],
        effect: { kind: "hire", worker: "fisherman_1" },
    },
    salesperson_1: {
        name: "Salesperson",
        cost: 100,
        icon: "salesperson",
        position: { x: -6, z: 3 },
        radius: 0.95,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "salesperson_1" },
    },
    fisherman_2: {
        name: "Fisherman",
        cost: 125,
        icon: "fisherman",
        position: { x: -7.2, z: -8.4 },
        radius: 1,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "hire", worker: "fisherman_2" },
    },
    booth_2: {
        name: "Fish Booth",
        cost: 150,
        icon: "booth",
        position: { x: 0, z: 6.6 },
        radius: 1.4,
        requires: [{ purchase: "fisherman_1" }],
        effect: { kind: "build", booth: "booth_2" },
    },
    salesperson_2: {
        name: "Salesperson",
        cost: 200,
        icon: "salesperson",
        position: { x: 0, z: 3 },
        radius: 0.95,
        requires: [{ purchase: "booth_2" }],
        effect: { kind: "hire", worker: "salesperson_2" },
    },
    fisherman_3: {
        name: "Fisherman",
        cost: 250,
        icon: "fisherman",
        position: { x: 7.2, z: -8.4 },
        radius: 1,
        requires: [{ purchase: "fisherman_2" }],
        effect: { kind: "hire", worker: "fisherman_3" },
    },
    booth_3: {
        name: "Fish Booth",
        cost: 300,
        icon: "booth",
        position: { x: 6, z: 6.6 },
        radius: 1.4,
        requires: [{ purchase: "booth_2" }],
        effect: { kind: "build", booth: "booth_3" },
    },
    salesperson_3: {
        name: "Salesperson",
        cost: 400,
        icon: "salesperson",
        position: { x: 6, z: 3 },
        radius: 0.95,
        requires: [{ purchase: "booth_3" }],
        effect: { kind: "hire", worker: "salesperson_3" },
    },
} as const;

export type PurchaseId = keyof typeof PURCHASE_DATA;

/** Everything the player can buy in level 1, with pads placed in the world. */
export const PURCHASES: { readonly [K in PurchaseId]: PurchaseDef } = PURCHASE_DATA;
