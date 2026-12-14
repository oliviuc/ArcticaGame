import type { Page } from "@playwright/test";

/**
 * Game situations the performance checks measure, set up through the dev-only
 * `window.__arcticGame` handle instead of playing up to them.
 */

/** Where each purchase is paid, in buying order (see `content/purchases.ts`). */
const LEVEL_1_PADS: readonly (readonly [number, number])[] = [
    [-17.99, -1.63], // fisherman 1
    [-8.9, 11.7], // salesperson 1
    [-15.39, -0.13], // fisherman 2
    [-2.4, 9.3], // the market's second level
    [-8.9, 11.7], // salesperson 2
    [-12.79, 1.37], // fisherman 3
];
const HOUSE_UPGRADE_PAD = [-2.9, -2.5] as const;
const LUMBER_YARD_PAD = [-18.2, -9.4] as const;
const LEVEL_2_PADS: readonly (readonly [number, number])[] = [
    [-15.9, -5.9], // lumberjack 1
    [-15.9, -5.9], // lumberjack 2
    [-15.9, -5.9], // lumberjack 3
    [15.5, 5.3], // the market's third level (the market stands south-east at level 2)
    [18.9, 5.3], // the market's fourth level
];

/** Opens a brand-new game and waits until its scene is drawn. */
export async function startNewGame(page: Page, errors: string[]): Promise<void> {
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(
        () => window.__arcticGame !== undefined && window.__arcticScene !== undefined,
    );
    await page.waitForFunction(() => !document.querySelector('[data-testid="loading"]'), null, {
        timeout: 60_000,
    });
    await page.waitForTimeout(2500);
}

async function payAt(page: Page, pads: readonly (readonly [number, number])[]): Promise<void> {
    await page.evaluate((pads) => {
        const game = window.__arcticGame!;
        game.grantMoney(100_000);
        for (const [x, z] of pads) {
            game.placePlayer(x, z);
            game.advance(4);
            game.placePlayer(0, 0);
            game.advance(0.5);
        }
    }, pads);
}

/** Fills every store and the market most of the way, so stacks and labels are at their busiest. */
async function stockUp(page: Page): Promise<void> {
    await page.evaluate(() => {
        const { store } = window.__arcticGame!.game;
        const inventories = { ...store.getState().inventories };
        for (const [id, inventory] of Object.entries(inventories)) {
            if (!inventory.limits || id.startsWith("site:")) continue;
            const items: Record<string, number> = {};
            for (const [resource, limit] of Object.entries(inventory.limits)) {
                items[resource] = Math.floor((limit ?? 0) * 0.8);
            }
            Object.assign(inventories, { [id]: { ...inventory, items } });
        }
        store.setState({ inventories });
    });
}

/** Level 1 with every hire and the market at level 2, customers queueing, its shelves stocked. */
export async function busyMarket(page: Page): Promise<void> {
    await payAt(page, LEVEL_1_PADS);
    await stockUp(page);
    await page.evaluate(() => {
        const game = window.__arcticGame!;
        game.placePlayer(-6, 8.85);
        game.advance(60);
        game.placePlayer(-4, 12.5);
    });
    await stockUp(page);
}

/** Level 2 with the lumber yard built, three lumberjacks and the market at its top level. */
async function reachFullLevel2(page: Page): Promise<void> {
    await payAt(page, [...LEVEL_1_PADS, HOUSE_UPGRADE_PAD]);
    await page.evaluate(() => {
        // The lumber yard is built from logs as well as money: deliver them.
        const { store } = window.__arcticGame!.game;
        const inventories = store.getState().inventories;
        const site = inventories["site:lumber_yard"];
        if (!site) throw new Error("the lumber yard's site is missing");
        store.setState({
            inventories: { ...inventories, "site:lumber_yard": { ...site, items: { log: 20 } } },
        });
    });
    await payAt(page, [LUMBER_YARD_PAD, ...LEVEL_2_PADS]);
    const paid = await page.evaluate(
        () => Object.keys(window.__arcticGame!.game.store.getState().purchases.paid).length,
    );
    if (paid < 13) throw new Error(`only ${paid} of 13 purchases went through`);
}

/** Level 2 at the log crib and the lumberjacks' camp, the crib and the market stocked. */
export async function lumberCamp(page: Page): Promise<void> {
    await reachFullLevel2(page);
    await stockUp(page);
    await page.evaluate(() => {
        const game = window.__arcticGame!;
        game.placePlayer(8.5, 4.85);
        game.advance(60);
        game.placePlayer(-15.5, -9);
    });
    await stockUp(page);
    await page.waitForTimeout(9000); // the map reveal plays out
}

/** Level 2 in front of the market at its top level, both counters busy. */
export async function busyMarketLevel2(page: Page): Promise<void> {
    await reachFullLevel2(page);
    await stockUp(page);
    await page.evaluate(() => {
        const game = window.__arcticGame!;
        game.placePlayer(8.5, 4.85);
        game.advance(90);
        game.placePlayer(13.5, 8.5);
    });
    await stockUp(page);
    await page.waitForTimeout(9000);
}

/** Level 2 outside the north gate, among the trees. */
export async function forest(page: Page): Promise<void> {
    await reachFullLevel2(page);
    await page.evaluate(() => {
        const game = window.__arcticGame!;
        game.advance(30);
        game.placePlayer(-4.9, -24);
    });
    await page.waitForTimeout(9000);
}
