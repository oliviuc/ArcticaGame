import { describe, expect, it } from "vitest";
import { CASH_PILES } from "@/game/content/cashPiles";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { depositCash, earnMoney } from "@/game/features/economy";
import { addResource } from "@/game/features/inventory";
import { payTowardsPurchase } from "@/game/features/purchases";
import { createGame, createNewGameState } from "@/game/root/createGame";
import { isSawmillBuilt } from "@/game/features/sawmill";
import { advanceSeconds, placePlayer, reachLevel2 } from "@/game/root/simulate";
import { createSave, parseSave, restoreState, SAVE_VERSION } from ".";

function roundTrip(save: unknown) {
    const parsed = parseSave(JSON.parse(JSON.stringify(save)));
    if (!parsed.ok) throw new Error(parsed.reason);
    return createGame({ save: parsed.save });
}

describe("persistence", () => {
    it("restores the economic state of a game", () => {
        const game = createGame();
        earnMoney(game, 1000);
        addResource(game, "player", "fish", 7);
        addResource(game, "storage", "fish", 42);
        addResource(game, "booth:booth_1", "fish", 9);
        payTowardsPurchase(game, "fisherman_1", 50);
        payTowardsPurchase(game, "booth_2", PURCHASES.booth_2.cost);
        payTowardsPurchase(game, "fisherman_2", 60); // partial
        depositCash(game, "market", 35); // uncollected
        advanceSeconds(game, 1);

        const restored = roundTrip(createSave(game.store.getState()));
        const state = restored.store.getState();
        expect(state.economy).toEqual(game.store.getState().economy);
        expect(state.economy.cash).toEqual({ market: 35 });
        expect(state.inventories.player.items.fish).toBe(7);
        expect(state.inventories.storage.items.fish).toBeGreaterThanOrEqual(42);
        expect(state.marketplace.built).toEqual(["booth_1", "booth_2"]);
        expect(state.staff.hired).toEqual(["fisherman_1"]);
        expect(state.purchases.paid.fisherman_2).toBe(60);
        expect(state.tutorial.step).toBe(game.store.getState().tutorial.step);
        // Hired workers come back at their workplace.
        expect(restored.world.staff.workers.map((w) => w.id)).toEqual(["fisherman_1"]);
    });

    it("keeps collected and uncollected money across a save and reload", () => {
        const game = createGame();
        depositCash(game, "market", 50);
        placePlayer(game, CASH_PILES.market.position);
        advanceSeconds(game, 0.2); // part of the pile collected
        const before = game.store.getState().economy;
        expect(before.money).toBeGreaterThan(0);
        expect(before.cash.market).toBeGreaterThan(0);

        const restored = roundTrip(createSave(game.store.getState()));
        expect(restored.store.getState().economy).toEqual(before);
        // The rest is still there to collect, and nothing is credited twice.
        placePlayer(restored, CASH_PILES.market.position);
        advanceSeconds(restored, 2);
        expect(restored.store.getState().economy.money).toBe(50);
        expect(restored.store.getState().economy.cash.market).toBe(0);
    });

    it("keeps upgrades and what upgraded workers carry", () => {
        const game = createGame();
        earnMoney(game, 1000);
        payTowardsPurchase(game, "fisherman_1", 50);
        payTowardsPurchase(game, "fisherman_1_level_2", 100);
        payTowardsPurchase(game, "fisherman_1_level_3", 300);
        addResource(game, "worker:fisherman_1", "fish", 24);

        const restored = roundTrip(createSave(game.store.getState())).store.getState();
        expect(restored.staff.levels).toEqual({ fisherman_1: 3 });
        expect(restored.inventories["worker:fisherman_1"]).toEqual({
            capacity: 30,
            items: { fish: 24 },
        });
        expect(restored.inventories["worker:fisherman_2"].capacity).toBe(5);
    });

    it("restores levels from paid upgrades even if the saved level is missing", () => {
        const save = createSave(createNewGameState());
        const parsed = parseSave({
            ...save,
            purchases: { paid: { fisherman_1: 50, fisherman_1_level_2: 100 } },
        });
        if (!parsed.ok) throw new Error(parsed.reason);
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.staff.levels).toEqual({ fisherman_1: 2 });
        expect(state.inventories["worker:fisherman_1"].capacity).toBe(10);
    });

    it("keeps the map level, which the house upgrade always restores", () => {
        const game = createGame();
        game.store.setState({ purchases: { paid: { fisherman_1: 50 } } });
        earnMoney(game, 2000);
        expect(payTowardsPurchase(game, "house_level_2", 2000)).toEqual({ ok: true });
        const save = createSave(game.store.getState());
        expect(save.terrain).toEqual({ level: 2 });
        expect(roundTrip(save).store.getState().terrain).toEqual({ level: 2 });

        // Paid for but saved at level 1 (or at an unknown level): the purchase wins.
        for (const level of [1, 7]) {
            const parsed = parseSave({ ...save, terrain: { level } });
            if (!parsed.ok) throw new Error(parsed.reason);
            expect(restoreState(parsed.save, createNewGameState()).terrain.level).toBe(2);
        }
        const unpaid = parseSave({ ...save, purchases: { paid: {} }, terrain: { level: 7 } });
        if (!unpaid.ok) throw new Error(unpaid.reason);
        expect(restoreState(unpaid.save, createNewGameState()).terrain.level).toBe(1);
    });

    it("keeps level 2's goods, the sawmill and what lies on its plates", () => {
        const game = createGame();
        reachLevel2(game);
        addResource(game, "storage", "log", 60);
        addResource(game, "storage", "plank", 150);
        addResource(game, "booth:booth_1", "plank", 12);
        addResource(game, "site:sawmill", "log", 30);
        earnMoney(game, PURCHASES.sawmill.cost);
        payTowardsPurchase(game, "sawmill", PURCHASES.sawmill.cost);
        addResource(game, "sawmill:logs", "log", 5);
        addResource(game, "sawmill:planks", "plank", 8);
        expect(isSawmillBuilt(game.store.getState())).toBe(true);

        const restored = roundTrip(createSave(game.store.getState()));
        const state = restored.store.getState();
        expect(state.sawmill).toEqual({ built: true });
        expect(state.inventories.storage.items).toMatchObject({ log: 60, plank: 150 });
        expect(state.inventories.storage.limits).toEqual({ fish: 100, log: 200, plank: 200 });
        expect(state.inventories["booth:booth_1"].items.plank).toBe(12);
        expect(state.inventories["sawmill:logs"].items.log).toBe(5);
        expect(state.inventories["sawmill:planks"].items.plank).toBe(8);
        // The mill is solid again.
        expect(restored.world.terrain.obstacles.length).toBe(game.world.terrain.obstacles.length);
    });

    it("brings a hired lumberjack back at its rest spot in the camp, with the logs it carried", () => {
        const game = createGame();
        reachLevel2(game);
        earnMoney(game, PURCHASES.sawmill.cost + PURCHASES.lumberjack_1.cost);
        addResource(game, "site:sawmill", "log", PURCHASES.sawmill.materials?.amount ?? 0);
        payTowardsPurchase(game, "sawmill", PURCHASES.sawmill.cost);
        expect(payTowardsPurchase(game, "lumberjack_1", PURCHASES.lumberjack_1.cost)).toEqual({
            ok: true,
        });
        addResource(game, "worker:lumberjack_1", "log", 4);

        const restored = roundTrip(createSave(game.store.getState()));
        const state = restored.store.getState();
        expect(state.staff.hired).toContain("lumberjack_1");
        expect(state.inventories["worker:lumberjack_1"]?.items.log).toBe(4);
        const worker = restored.world.staff.workers.find((w) => w.id === "lumberjack_1");
        expect(worker).toMatchObject({ kind: "chopper", ...MAP.lumberCamp.restSpots[0] });
    });

    it("builds the sawmill whose money and logs are all in, and drops goods a level doesn't keep", () => {
        const save = createSave(createNewGameState());
        const parsed = parseSave({
            ...save,
            purchases: {
                paid: { fisherman_1: 50, house_level_2: 2000, sawmill: PURCHASES.sawmill.cost },
            },
            inventories: { ...save.inventories, "site:sawmill": { log: 99 } },
        });
        if (!parsed.ok) throw new Error(parsed.reason);
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.sawmill.built).toBe(true);
        expect(state.inventories["site:sawmill"].items.log).toBe(30);

        const levelOne = parseSave({ ...save, inventories: { storage: { fish: 5, log: 40 } } });
        if (!levelOne.ok) throw new Error(levelOne.reason);
        const items = restoreState(levelOne.save, createNewGameState()).inventories.storage.items;
        expect(items.fish).toBe(5);
        expect(items.log ?? 0).toBe(0);
    });

    it("migrates version 4 saves, from before the sawmill", () => {
        const v4 = { ...createSave(createNewGameState()), version: 4, sawmill: undefined };
        const parsed = parseSave(JSON.parse(JSON.stringify(v4)));
        if (!parsed.ok) throw new Error(parsed.reason);
        expect(parsed.save.version).toBe(SAVE_VERSION);
        expect(parsed.save.sawmill).toEqual({ built: false });
    });

    it("migrates version 3 saves to map level 1", () => {
        const v3 = { ...createSave(createNewGameState()), version: 3, terrain: undefined };
        const parsed = parseSave(JSON.parse(JSON.stringify(v3)));
        if (!parsed.ok) throw new Error(parsed.reason);
        expect(parsed.save.version).toBe(SAVE_VERSION);
        expect(parsed.save.terrain).toEqual({ level: 1 });
    });

    it("migrates version 2 saves, where everyone was level 1", () => {
        const v2 = {
            version: 2,
            economy: { money: 10, totalEarned: 300, cash: { booth_1: 5 } },
            inventories: { "worker:fisherman_1": { fish: 5 } },
            purchases: { paid: { fisherman_1: 50 } },
            marketplace: { built: ["booth_1"] },
            staff: { hired: ["fisherman_1"] },
            tutorial: { step: "hire_salesperson" },
            progression: { levelComplete: false },
        };
        const parsed = parseSave(v2);
        if (!parsed.ok) throw new Error(parsed.reason);
        expect(parsed.save.version).toBe(SAVE_VERSION);
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.staff).toEqual({ hired: ["fisherman_1"], levels: {} });
        expect(state.inventories["worker:fisherman_1"]).toEqual({
            capacity: 5,
            items: { fish: 5 },
        });
    });

    it("migrates version 1 saves, which had no uncollected cash", () => {
        const v1 = {
            version: 1,
            economy: { money: 120, totalEarned: 300 },
            inventories: { player: { fish: 4 } },
            purchases: { paid: { fisherman_1: 50 } },
            marketplace: { built: ["booth_1"] },
            staff: { hired: ["fisherman_1"] },
            tutorial: { step: "hire_salesperson" },
            progression: { levelComplete: false },
        };
        const parsed = parseSave(v1);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.save.version).toBe(SAVE_VERSION);
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.economy).toEqual({ money: 120, totalEarned: 300, cash: {} });
        expect(state.inventories.player.items).toEqual({ fish: 4 });
        // A step the tutorial no longer has: it had got past the first fisherman, so it's over.
        expect(state.tutorial.step).toBe("done");
    });

    it("rejects data that is not a save", () => {
        expect(parseSave(null)).toEqual({ ok: false, reason: "not_a_save" });
        expect(parseSave({ version: 99 })).toEqual({ ok: false, reason: "unsupported_version" });
        expect(parseSave({ version: 1, economy: "lots" })).toEqual({
            ok: false,
            reason: "invalid",
        });
    });

    it("drops unknown ids and clamps numbers to content limits", () => {
        const save = createSave(createNewGameState());
        const tampered = {
            ...save,
            economy: {
                money: -50,
                totalEarned: 12.7,
                cash: { market: 33.9, ghost: 4 },
            },
            inventories: {
                ...save.inventories,
                player: { fish: 999, gold: 5 },
                ghost: { fish: 3 },
            },
            purchases: { paid: { fisherman_1: 10_000, dragon: 5 } },
            staff: {
                hired: ["salesperson_2", "wizard"],
                levels: { salesperson_2: 5, fisherman_1: 2.5, fisherman_2: 3, wizard: 2 },
            },
            tutorial: { step: "nope" },
        };
        const parsed = parseSave(tampered);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.economy.money).toBe(0);
        expect(state.economy.totalEarned).toBe(12);
        expect(state.economy.cash).toEqual({ market: 33 });
        expect(state.inventories.player.items).toEqual({ fish: 10 });
        expect(state.purchases.paid).toEqual({ fisherman_1: 50 });
        // A completed purchase always has its effect.
        expect(state.staff.hired).toEqual(["salesperson_2", "fisherman_1"]);
        // Levels only for hired workers, whole numbers within the type's levels.
        expect(state.staff.levels).toEqual({ fisherman_1: 2 });
        expect(state.tutorial.step).toBe("catch_fish");
    });

    it("moves the money on the old per-booth piles to the market's one pile", () => {
        const save = createSave(createNewGameState());
        const parsed = parseSave({
            ...save,
            economy: { ...save.economy, cash: { booth_1: 30, booth_2: 12, booth_3: 5 } },
            marketplace: { built: ["booth_1", "booth_2", "booth_5"] },
        });
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.economy.cash).toEqual({ market: 47 });
        // A booth that doesn't exist (any more) is dropped.
        expect(state.marketplace.built).toEqual(["booth_1", "booth_2"]);
    });
});
