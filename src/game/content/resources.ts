import { keysOf } from "@/game/core/records";

export interface ResourceDef {
    /** Money a customer pays for one unit. */
    readonly sellPrice: number;
}

export const RESOURCES = {
    fish: { sellPrice: 5 },
    /** Chopped from the forest's trees (map level 2). */
    log: { sellPrice: 3 },
} as const satisfies Record<string, ResourceDef>;

export type ResourceId = keyof typeof RESOURCES;
export const RESOURCE_IDS = keysOf(RESOURCES);
