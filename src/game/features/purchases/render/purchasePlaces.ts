import { MARKET_LEVELS } from "@/game/content/buildings";
import type { MapLevel } from "@/game/content/mapLevels";
import {
    PURCHASE_IDS,
    purchasePosition,
    PURCHASES,
    type PurchaseId,
} from "@/game/content/purchases";
import { recordFrom } from "@/game/core/records";
import type { MapPlaces } from "@/game/features/terrain";

/**
 * The map level a purchase's plate and plot first show at: the level of the house upgrade it
 * waits for, or that a market upgrade needs (1 if neither). Plates of a later level spring up
 * with the map's growth.
 */
function opensAtLevel(purchase: PurchaseId): MapLevel {
    const { effect, requires } = PURCHASES[purchase];
    let level: MapLevel =
        effect.kind === "upgradeMarket" ? MARKET_LEVELS[effect.level].mapLevel : 1;
    for (const requirement of requires) {
        if (!("purchase" in requirement)) continue;
        const needed = PURCHASES[requirement.purchase].effect;
        if (needed.kind === "expand" && needed.level > level) level = needed.level;
    }
    return level;
}

const OPENS_AT = recordFrom(PURCHASE_IDS, opensAtLevel);

/** Whether a purchase's plate or plot can stand at `level`. */
export function isOpenAt(purchase: PurchaseId, level: MapLevel): boolean {
    return level >= OPENS_AT[purchase];
}

/** Where each purchase's plate stands at each map level (null before it opens), for the map's transition. */
export const PAD_PLACES = recordFrom(
    PURCHASE_IDS,
    (purchase): MapPlaces =>
        (level) =>
            isOpenAt(purchase, level) ? purchasePosition(level, purchase) : null,
);
