import { MARKET_LEVELS, type MarketLevel } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { ResourceId } from "@/game/content/resources";
import { stackSlots, type StackLayout } from "@/game/core/render/stacks/stackLayout";

/**
 * The market's storage is kept on shelves behind the counters, in bays across the hall: fish on
 * ice in stepped stands (a low step in front, a higher one behind), logs on racks at the east end
 * where the market sells them, their sawn ends to the camera. In the market's frame
 * (`marketOrigin`): x from the hall's west wall, z from the counters' line (+z to the customers).
 */
export const SHELF = {
    frontZ: MAP.market.shelvesOffsetZ,
    stepZ: -2.7,
    backZ: -3.4,
    /** Tops of the fish stands' two steps, and of the log racks' floor. */
    frontTop: 0.62,
    backTop: 1.12,
    rackTop: 0.34,
    /** Layers shown on each step or rack before a bigger stock is shown in proportion. */
    layers: { fish: 4, log: 6 },
    fishSize: 0.78,
} as const;

/** Centre (x, in the market's frame) of shelf bay `index`, counted from the west. */
export function bayCenterX(index: number): number {
    return MAP.market.sideWall + MAP.market.bayWidth * (index + 0.5);
}

/** How many of the hall's bays keep logs: its east-most ones, once the market sells logs. */
export function logBayCount(market: MarketLevel, sellsLogs: boolean): number {
    return sellsLogs ? MARKET_LEVELS[market].logBays : 0;
}

/** How a good lies on the shelves: its stack layout, and the most units it shows. */
export interface ShelfDisplay {
    readonly layout: StackLayout;
    readonly shown: number;
}

function fishDisplay(market: MarketLevel, sellsLogs: boolean): ShelfDisplay {
    const bays = MARKET_LEVELS[market].bays - logBayCount(market, sellsLogs);
    const frontZ = (SHELF.frontZ + SHELF.stepZ) / 2;
    const backZ = (SHELF.stepZ + SHELF.backZ) / 2;
    // Every front step first, so the first fish are in plain view.
    const trays: (readonly [number, number, number])[] = [];
    for (let i = 0; i < bays; i++) trays.push([bayCenterX(i), SHELF.frontTop, frontZ]);
    for (let i = 0; i < bays; i++) trays.push([bayCenterX(i), SHELF.backTop, backZ]);
    const layout: StackLayout = {
        columns: 2,
        rows: 2,
        spacingX: 0.8,
        spacingZ: 0.3,
        size: SHELF.fishSize,
        alternate: true,
        origin: [0, 0.01, 0],
        yawJitter: 0.05,
        trays,
    };
    return { layout, shown: stackSlots(layout, SHELF.layers.fish) };
}

function logDisplay(market: MarketLevel, sellsLogs: boolean): ShelfDisplay {
    const { bays } = MARKET_LEVELS[market];
    const first = bays - Math.max(logBayCount(market, sellsLogs), 1);
    const trays: (readonly [number, number, number])[] = [];
    for (let i = first; i < bays; i++) {
        trays.push([bayCenterX(i), SHELF.rackTop, (SHELF.frontZ + SHELF.backZ) / 2]);
    }
    const layout: StackLayout = {
        columns: 4,
        rows: 1,
        spacingX: 0.4,
        spacingZ: 0,
        origin: [0, 0, 0],
        yaw: Math.PI / 2,
        stagger: "x",
        yawJitter: 0.03,
        trays,
    };
    return { layout, shown: stackSlots(layout, SHELF.layers.log) };
}

type Displays = Readonly<Record<ResourceId, ShelfDisplay>>;

const displays = (market: MarketLevel, sellsLogs: boolean): Displays => ({
    fish: fishDisplay(market, sellsLogs),
    log: logDisplay(market, sellsLogs),
});
const displaysAt = (sellsLogs: boolean): Readonly<Record<MarketLevel, Displays>> => ({
    1: displays(1, sellsLogs),
    2: displays(2, sellsLogs),
    3: displays(3, sellsLogs),
    4: displays(4, sellsLogs),
});
const WITH_LOGS = displaysAt(true);
const FISH_ONLY = displaysAt(false);

/** How `resource` lies on the market's shelves at `market` level, with or without log racks. */
export function getShelfDisplay(
    market: MarketLevel,
    sellsLogs: boolean,
    resource: ResourceId,
): ShelfDisplay {
    return (sellsLogs ? WITH_LOGS : FISH_ONLY)[market][resource];
}
