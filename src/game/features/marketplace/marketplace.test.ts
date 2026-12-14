import { describe, expect, it } from "vitest";
import { marketHallBox } from "@/game/content/buildings";
import { addResource } from "@/game/features/inventory";
import { createGame } from "@/game/root/createGame";
import { reachLevel2, reachLumberYard } from "@/game/root/simulate";
import {
    getMarketLevel,
    isBoothBuilt,
    MARKET_INVENTORY,
    upgradeMarket,
} from "@/game/features/marketplace";

describe("market hall", () => {
    it("starts at level 1 with one counter and a storage for 50 fish", () => {
        const game = createGame();
        const state = game.store.getState();
        expect(getMarketLevel(state)).toBe(1);
        expect(isBoothBuilt(state, "booth_1")).toBe(true);
        expect(isBoothBuilt(state, "booth_2")).toBe(false);
        expect(state.inventories.market.limits).toEqual({ fish: 50 });
    });

    it("grows a level: a second counter, more storage, and solid where it now stands", () => {
        const game = createGame();
        addResource(game, MARKET_INVENTORY, "fish", 40);
        const upgrades: unknown[] = [];
        game.events.on("marketUpgraded", (event) => upgrades.push(event));

        expect(upgradeMarket(game, 2)).toEqual({ ok: true });
        const state = game.store.getState();
        expect(getMarketLevel(state)).toBe(2);
        expect(isBoothBuilt(state, "booth_2")).toBe(true);
        // The stock on the shelves stays; there is room for more.
        expect(state.inventories.market).toMatchObject({
            items: { fish: 40 },
            limits: { fish: 100 },
        });
        expect(upgrades).toEqual([{ from: 1, level: 2 }]);
        // The hall's own obstacle is the bigger hall now, and the second counter is solid too.
        expect(game.world.marketplace.obstacles).toContainEqual(marketHallBox(1, 2));
        expect(game.world.marketplace.obstacles).not.toContainEqual(marketHallBox(1, 1));
        expect(game.world.marketplace.obstacles).toHaveLength(3);
    });

    it("only goes up, and its last two levels wait for the bigger map", () => {
        const game = createGame();
        const upgrades: unknown[] = [];
        game.events.on("marketUpgraded", (event) => upgrades.push(event));
        expect(upgradeMarket(game, 1)).toEqual({ ok: false, reason: "not_higher" });
        expect(upgradeMarket(game, 3)).toEqual({ ok: false, reason: "wrong_map_level" });
        expect(getMarketLevel(game.store.getState())).toBe(1);
        expect(upgrades).toEqual([]);

        reachLevel2(game);
        expect(upgradeMarket(game, 3)).toEqual({ ok: true });
        expect(upgradeMarket(game, 2)).toEqual({ ok: false, reason: "not_higher" });
        expect(getMarketLevel(game.store.getState())).toBe(3);
    });

    it("keeps more fish and more logs at every level on the bigger map", () => {
        const game = createGame();
        reachLumberYard(game);
        const limits = [game.store.getState().inventories.market.limits];
        for (const level of [2, 3, 4] as const) {
            expect(upgradeMarket(game, level)).toEqual({ ok: true });
            limits.push(game.store.getState().inventories.market.limits);
        }
        expect(limits).toEqual([
            { fish: 50, log: 25 },
            { fish: 100, log: 50 },
            { fish: 150, log: 75 },
            { fish: 200, log: 100 },
        ]);
    });
});
