import { MARKET_LEVELS, type MarketLevel } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { ResourceId } from "@/game/content/resources";
import { keysOf } from "@/game/core/records";
import { stackSlots, type StackLayout } from "@/game/core/render/stacks/stackLayout";
import { acceptsResource } from "@/game/features/inventory";
import { MARKET_INVENTORY } from "@/game/features/marketplace";
import type { GameState } from "@/game/state/gameState";

/**
 * The market's storage is kept on shelves behind the counters, in bays across the hall: fish on
 * ice in stepped stands (a low step in front, a higher one behind, which steaks and cans take
 * over once they are sold), logs on racks at the east end where the market sells them, their
 * sawn ends to the camera. In the market's frame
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
    layers: { fish: 4, log: 6, extra: 4 },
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

/**
 * Which goods the shelves make room for besides fish, as bits (`shelfGoods`): logs on their
 * racks, steaks and cans on the fish stands' back step.
 */
export const SHELF_GOODS = { log: 1, steak: 2, can: 4 } as const;
type ShelfGood = keyof typeof SHELF_GOODS;
const SHELF_GOOD_IDS = keysOf(SHELF_GOODS);
const EXTRAS: readonly ShelfGood[] = ["steak", "can"];

/** The `SHELF_GOODS` bits of the goods the market sells now. Allocation-free. */
export function shelfGoods(state: GameState): number {
    let mask = 0;
    for (const good of SHELF_GOOD_IDS) {
        if (acceptsResource(state, MARKET_INVENTORY, good)) mask |= SHELF_GOODS[good];
    }
    return mask;
}

/** The fish stands' bays: every bay but the log racks. */
function fishBays(market: MarketLevel, goods: number): number {
    return MARKET_LEVELS[market].bays - logBayCount(market, (goods & SHELF_GOODS.log) !== 0);
}

/** The goods kept on the fish stands' back step, west first. */
function extrasOf(goods: number): ShelfGood[] {
    return EXTRAS.filter((good) => (goods & SHELF_GOODS[good]) !== 0);
}

function fishDisplay(market: MarketLevel, goods: number): ShelfDisplay {
    const bays = fishBays(market, goods);
    const frontZ = (SHELF.frontZ + SHELF.stepZ) / 2;
    const backZ = (SHELF.stepZ + SHELF.backZ) / 2;
    // Every front step first, so the first fish are in plain view; the back step too while
    // no steaks or cans take it.
    const trays: (readonly [number, number, number])[] = [];
    for (let i = 0; i < bays; i++) trays.push([bayCenterX(i), SHELF.frontTop, frontZ]);
    if (extrasOf(goods).length === 0) {
        for (let i = 0; i < bays; i++) trays.push([bayCenterX(i), SHELF.backTop, backZ]);
    }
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

/** How steaks and cans lie on the back step: a row across each bay, long side along it. */
const EXTRA_ROWS: Readonly<Record<ShelfGood, Omit<StackLayout, "trays" | "origin">>> = {
    log: { columns: 1, rows: 1, spacingX: 0, spacingZ: 0 },
    steak: { columns: 2, rows: 1, spacingX: 0.74, spacingZ: 0, size: 0.66, yaw: -Math.PI / 2 },
    can: {
        columns: 4,
        rows: 1,
        spacingX: 0.37,
        spacingZ: 0,
        size: 0.66,
        yaw: -Math.PI / 2,
        stagger: "x",
    },
};

/** Steaks or cans on their share of the fish stands' back step (the west bays for steaks). */
function extraDisplay(market: MarketLevel, goods: number, good: ShelfGood): ShelfDisplay {
    const bays = fishBays(market, goods);
    const extras = extrasOf(goods);
    const index = Math.max(extras.indexOf(good), 0);
    const share = Math.max(extras.length, 1);
    const from = Math.floor((index * bays) / share);
    const to = Math.max(Math.floor(((index + 1) * bays) / share), from + 1);
    const trays: (readonly [number, number, number])[] = [];
    const backZ = (SHELF.stepZ + SHELF.backZ) / 2;
    for (let i = from; i < to; i++) trays.push([bayCenterX(i), SHELF.backTop, backZ]);
    const layout: StackLayout = {
        ...EXTRA_ROWS[good],
        origin: [0, 0.01, 0],
        yawJitter: 0.04,
        trays,
    };
    return { layout, shown: stackSlots(layout, SHELF.layers.extra) };
}

function logDisplay(market: MarketLevel, goods: number): ShelfDisplay {
    const { bays } = MARKET_LEVELS[market];
    const sellsLogs = (goods & SHELF_GOODS.log) !== 0;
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

function displays(market: MarketLevel, goods: number): Displays {
    const steak = extraDisplay(market, goods, "steak");
    const can = extraDisplay(market, goods, "can");
    // Raw meat and metal are never sold: they get the steaks' and cans' places, unused.
    return {
        fish: fishDisplay(market, goods),
        log: logDisplay(market, goods),
        meat: steak,
        steak,
        metal: can,
        can,
    };
}

/** Every market level's displays for every mix of goods, built on first use. */
const cache = new Map<number, Displays>();

/** How `resource` lies on the market's shelves at `market` level with `goods` (`shelfGoods`) on sale. */
export function getShelfDisplay(
    market: MarketLevel,
    goods: number,
    resource: ResourceId,
): ShelfDisplay {
    const key = market * 8 + goods;
    let found = cache.get(key);
    if (!found) {
        found = displays(market, goods);
        cache.set(key, found);
    }
    return found[resource];
}
