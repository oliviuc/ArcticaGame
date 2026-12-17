import type { Vector3 } from "three";
import { PRODUCTIONS, type ProductionId } from "@/game/content/buildings";
import type { ResourceId } from "@/game/content/resources";
import { MAP } from "@/game/content/map";
import type { StackLayout } from "@/game/core/render/stacks/stackLayout";
import { CANNERY_SHAPE } from "./canneryGeometry";
import { GRILL_SHAPE } from "./grillGeometry";

/**
 * Where goods lie and land at the grill and the cannery, in each building's frame (from its
 * block's middle): the hoppers' piles, the plots' piles of materials, and the machine's ends,
 * where its input lands and what it makes leaves. Shared with the transfer effects (the game
 * root's anchors).
 */
export interface PileDisplay {
    readonly layout: StackLayout;
    /** Most units shown; a bigger pile is shown in proportion. */
    readonly shown: number;
}

/** The raw meat in the grill's basket and the ingots in the cannery's bin. */
export const HOPPER_PILES: Readonly<Record<ProductionId, PileDisplay>> = {
    grill: {
        layout: {
            columns: 1,
            rows: 2,
            spacingX: 0,
            spacingZ: 0.66,
            size: 0.95,
            yaw: -Math.PI / 2,
            yawJitter: 0.08,
            origin: [GRILL_SHAPE.basket.x, GRILL_SHAPE.basket.floor, 0],
        },
        shown: 16,
    },
    cannery: {
        layout: {
            columns: 2,
            rows: 3,
            spacingX: 0.5,
            spacingZ: 0.4,
            size: 0.85,
            yaw: -Math.PI / 2,
            yawJitter: 0.05,
            origin: [CANNERY_SHAPE.bin.x, CANNERY_SHAPE.bin.floor, 0],
        },
        shown: 30,
    },
};

/** The cannery's fish, head to tail on the ice in the crate against its front. */
const FISH_CRATE_PILE: PileDisplay = {
    layout: {
        columns: 1,
        rows: 2,
        spacingX: 0,
        spacingZ: 0.3,
        size: 0.74,
        alternate: true,
        yawJitter: 0.05,
        origin: [CANNERY_SHAPE.crate.x, CANNERY_SHAPE.crate.floor, CANNERY_SHAPE.crate.z],
    },
    shown: 12,
};

/** Where a building's hopper keeps one of its ingredients. */
export function hopperPile(building: ProductionId, resource: ResourceId): PileDisplay {
    return building === "cannery" && resource === PRODUCTIONS.cannery.extra
        ? FISH_CRATE_PILE
        : HOPPER_PILES[building];
}

/** The logs brought to each plot, piled where its hopper goes. */
export const SITE_PILES: Readonly<Record<ProductionId, StackLayout>> = {
    grill: {
        columns: 4,
        rows: 1,
        spacingX: 0.4,
        spacingZ: 0,
        origin: [GRILL_SHAPE.basket.x, 0, 0],
        yaw: Math.PI / 2,
        stagger: "x",
        yawJitter: 0.03,
    },
    cannery: {
        columns: 4,
        rows: 1,
        spacingX: 0.4,
        spacingZ: 0,
        origin: [CANNERY_SHAPE.bin.x + 0.6, 0, 0],
        yaw: Math.PI / 2,
        stagger: "x",
        yawJitter: 0.03,
    },
};

/** Where a unit is on the machine: where its input lands ("in") and its make leaves ("out"). */
const MACHINE_POINTS: Readonly<
    Record<ProductionId, Record<"in" | "out", readonly [number, number, number]>>
> = {
    grill: {
        in: [GRILL_SHAPE.cook.x, GRILL_SHAPE.grateY + 0.04, GRILL_SHAPE.cook.z],
        out: [GRILL_SHAPE.cook.x, GRILL_SHAPE.grateY + 0.04, GRILL_SHAPE.cook.z],
    },
    cannery: {
        in: [CANNERY_SHAPE.belt.from + 0.3, CANNERY_SHAPE.belt.y + 0.02, 0],
        out: [CANNERY_SHAPE.belt.to - 0.3, CANNERY_SHAPE.belt.y + 0.02, 0],
    },
};

/** Writes the world position of a machine's end into `out`. */
export function machinePoint(building: ProductionId, end: "in" | "out", out: Vector3): Vector3 {
    const [x, y, z] = MACHINE_POINTS[building][end];
    const { center } = MAP[building];
    return out.set(center.x + x, y, center.z + z);
}

/** The machine's end in the building's own frame. */
export function localMachinePoint(building: ProductionId, end: "in" | "out") {
    return MACHINE_POINTS[building][end];
}
