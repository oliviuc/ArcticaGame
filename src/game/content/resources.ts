import { keysOf } from "@/game/core/records";

export interface ResourceDef {
    /** Money a customer pays for one unit; 0 for goods the market never sells. */
    readonly sellPrice: number;
}

/**
 * Every good, in content order (the order a mixed bag unloads in). Raw meat and metal are never
 * sold: they are turned into steaks and cans (`PRODUCTIONS`), which sell for more.
 */
export const RESOURCES = {
    fish: { sellPrice: 5 },
    /** Chopped from the forest's trees (map level 2). */
    log: { sellPrice: 3 },
    /** Bonked out of the wild bears in the forest's dens (map level 2): cooked on the grill. */
    meat: { sellPrice: 0 },
    /** Cooked on the grill from raw meat: customers buy only cooked meat. */
    steak: { sellPrice: 10 },
    /** Mined from ore rocks with a pickaxe (map level 2): canned with fish at the cannery. */
    metal: { sellPrice: 0 },
    /** A fish in a metal can, made at the cannery: the dearest good. */
    can: { sellPrice: 16 },
} as const satisfies Record<string, ResourceDef>;

export type ResourceId = keyof typeof RESOURCES;
export const RESOURCE_IDS = keysOf(RESOURCES);

/** Whether customers buy `resource` (it has a price). */
export function isSold(resource: ResourceId): boolean {
    return RESOURCES[resource].sellPrice > 0;
}
