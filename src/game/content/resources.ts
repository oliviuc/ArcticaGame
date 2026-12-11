import { keysOf } from "@/game/core/records";
import type { ConstructionId } from "./buildings";

export interface ResourceDef {
    /** Money a customer pays for one unit. */
    readonly sellPrice: number;
    /** Made in this building: customers only ask for it once the building stands. */
    readonly madeAt?: ConstructionId;
}

export const RESOURCES = {
    fish: { sellPrice: 5 },
    /** Chopped from the forest's trees (map level 2). */
    log: { sellPrice: 3 },
    /** Sawn from logs at the sawmill: one log makes two, so sawing doubles a log's worth and more. */
    plank: { sellPrice: 4, madeAt: "sawmill" },
} as const satisfies Record<string, ResourceDef>;

export type ResourceId = keyof typeof RESOURCES;
export const RESOURCE_IDS = keysOf(RESOURCES);
