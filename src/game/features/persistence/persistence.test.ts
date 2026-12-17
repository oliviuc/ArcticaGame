import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { CASH_PILES } from "@/game/content/cashPiles";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { RESOURCE_IDS } from "@/game/content/resources";
import { recordFrom } from "@/game/core/records";
import { depositCash, earnMoney } from "@/game/features/economy";
import { getBears } from "@/game/features/hunting";
import { getRocks } from "@/game/features/mining";
import { isGatherSpotFree } from "@/game/features/gathering";
import { addResource } from "@/game/features/inventory";
import { payTowardsPurchase } from "@/game/features/purchases";
import { createGame, createNewGameState } from "@/game/root/createGame";
import {
    advanceSeconds,
    placePlayer,
    reachLevel2,
    reachLumberYard,
    reachGrill,
    reachCannery,
} from "@/game/root/simulate";
import { createSave, parseSave, restoreState, SAVE_VERSION } from "@/game/features/persistence";

function roundTrip(save: unknown) {
    const parsed = parseSave(JSON.parse(JSON.stringify(save)));
    if (!parsed.ok) throw new Error(parsed.reason);
    return createGame({ save: parsed.save });
}

/** Migrates and restores a raw save onto a fresh state. */
function restoreStateOf(save: unknown) {
    const parsed = parseSave(JSON.parse(JSON.stringify(save)));
    if (!parsed.ok) throw new Error(parsed.reason);
    return restoreState(parsed.save, createNewGameState());
}

/** A new game's save as a version before 9 wrote it, when the market was its counters. */
function oldSave(version: number) {
    return { ...createSave(createNewGameState()), version, marketplace: { built: ["booth_1"] } };
}

describe("persistence", () => {
    it("migrates v9 with no flying cargo, then restores the flight book, race and occupied machines", () => {
        const game = createGame({ seed: 35 });
        reachCannery(game);
        const old = restoreStateOf({ ...createSave(game.store.getState()), version: 9 });
        expect(old.freight.visited).toEqual([]);
        expect(old.cup.seconds).toBeNull();
        expect(old.batches).toEqual({ grill: "idle", cannery: "idle" });
        const village = createSave(old);
        const restored = restoreStateOf({
            ...village,
            freight: { seed: 111, streak: 2, best: 3, tours: 2, visited: [1, 3], seconds: 21 },
            batches: { grill: "hit", cannery: "waiting", sawmill: "waiting" },
            cup: { seed: 75, seconds: 16, counts: [2, 0, 1], rounds: 3, last: 97, best: 51 },
        });
        expect(restored.cup).toMatchObject({
            seed: 75,
            rounds: 3,
            seconds: 16,
            best: 51,
            last: 97,
        });
        expect(restored.cup.goals.map((g) => g.done)).toEqual([2, 0, 1]);
        expect(restored.batches).toEqual({ grill: "hit", cannery: "waiting" });
        expect(restoreStateOf(createSave(restored))).toEqual(restored);
        expect(
            restoreStateOf({ ...createSave(createNewGameState()), batches: { grill: "hit" } })
                .batches.grill,
        ).toBe("idle");
    });

    it("derives forest unlocks and the private pier from completed buildings on reload", () => {
        for (const [reach, bears, ore, pier] of [
            [reachLevel2, false, false, false],
            [reachLumberYard, false, false, false],
            [reachGrill, true, false, false],
            [reachCannery, true, true, true],
        ] as const) {
            const game = createGame();
            reach(game);
            const loaded = roundTrip(createSave(game.store.getState()));
            expect(getBears(loaded).length > 0).toBe(bears);
            expect(getRocks(loaded).length > 0).toBe(ore);
            expect(isGatherSpotFree(loaded.store.getState(), "pier")).toBe(pier);
        }
    });

    it("restores the economic state of a game", () => {
        const game = createGame();
        earnMoney(game, 1000);
        addResource(game, "player", "fish", 7);
        addResource(game, "storage", "fish", 42);
        addResource(game, "market", "fish", 9);
        payTowardsPurchase(game, "fisherman_1", 50);
        payTowardsPurchase(game, "market_2", PURCHASES.market_2.cost);
        payTowardsPurchase(game, "fisherman_2", 60); // partial
        depositCash(game, "market", 35); // uncollected
        advanceSeconds(game, 1);

        const restored = roundTrip(createSave(game.store.getState()));
        const state = restored.store.getState();
        expect(state.economy).toEqual(game.store.getState().economy);
        expect(state.economy.cash).toEqual({ market: 35 });
        expect(state.inventories.player.items.fish).toBe(7);
        expect(state.inventories.storage.items.fish).toBeGreaterThanOrEqual(42);
        expect(state.marketplace.level).toBe(2);
        expect(state.inventories.market).toEqual(game.store.getState().inventories.market);
        expect(state.inventories.market.limits).toEqual({ fish: 100 });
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

    it("migrates version 5 saves: drops worker levels and refunds fisherman upgrades", () => {
        const save = oldSave(5);
        const v5 = {
            ...save,
            economy: { ...save.economy, money: 10 },
            inventories: { ...save.inventories, "worker:fisherman_1": { fish: 24 } },
            purchases: {
                paid: { fisherman_1: 50, fisherman_1_level_2: 100, fisherman_1_level_3: 120 },
            },
            staff: { hired: ["fisherman_1"], levels: { fisherman_1: 3 } },
            sawmill: { built: false },
        };
        const parsed = parseSave(v5);
        if (!parsed.ok) throw new Error(parsed.reason);
        expect(parsed.save.version).toBe(SAVE_VERSION);
        expect(parsed.save.staff).toEqual({ hired: ["fisherman_1"] });
        const state = restoreState(parsed.save, createNewGameState());
        // Everything put towards an upgrade, finished or not, is back in the wallet.
        expect(state.economy.money).toBe(230);
        expect(state.purchases.paid).toEqual({ fisherman_1: 50 });
        // A fisherman who carried more keeps only what the bag holds now.
        expect(state.inventories["worker:fisherman_1"]).toEqual({
            capacity: 10,
            items: { fish: 10 },
        });
    });

    it("keeps the map level, which the house upgrade always restores", () => {
        const game = createGame();
        game.store.setState({ purchases: { paid: { fisherman_1: 50 } } });
        earnMoney(game, 2000);
        expect(payTowardsPurchase(game, "house_level_2", PURCHASES.house_level_2.cost)).toEqual({
            ok: true,
        });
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

    it("keeps level 2's logs, in the crib and in the market", () => {
        const game = createGame();
        reachLumberYard(game);
        addResource(game, "storage", "log", 450);
        addResource(game, "market", "log", 12);

        const restored = roundTrip(createSave(game.store.getState()));
        const state = restored.store.getState();
        expect(state.inventories.storage.items).toMatchObject({ log: 450 });
        expect(state.inventories.storage.limits).toEqual({ fish: 100, log: 500 });
        expect(state.inventories.market.items.log).toBe(12);
        // The crib is solid again.
        expect(restored.world.terrain.obstacles.length).toBe(game.world.terrain.obstacles.length);
    });

    it("keeps a bag full of fish and full of logs, each good in its own room", () => {
        const game = createGame();
        reachLevel2(game);
        const each = BALANCE.player.carryPerGood;
        addResource(game, "player", "fish", each);
        addResource(game, "player", "log", each);

        const restored = roundTrip(createSave(game.store.getState()));
        const bag = restored.store.getState().inventories.player;
        expect(bag.items).toEqual({ fish: each, log: each });
        expect(bag.limits).toEqual(recordFrom(RESOURCE_IDS, () => each));
    });

    it("brings hired lumberjacks back at their seats in the camp, with the logs they carried", () => {
        const game = createGame();
        reachLumberYard(game);
        const lumberjacks = ["lumberjack_1", "lumberjack_2", "lumberjack_3"] as const;
        earnMoney(
            game,
            lumberjacks.reduce((sum, id) => sum + PURCHASES[id].cost, 0),
        );
        for (const id of lumberjacks) {
            expect(payTowardsPurchase(game, id, PURCHASES[id].cost)).toEqual({ ok: true });
        }
        addResource(game, "worker:lumberjack_2", "log", 4);

        const restored = roundTrip(createSave(game.store.getState()));
        const state = restored.store.getState();
        expect(state.staff.hired).toEqual(expect.arrayContaining([...lumberjacks]));
        expect(state.inventories["worker:lumberjack_2"]?.items.log).toBe(4);
        lumberjacks.forEach((id, seat) => {
            const worker = restored.world.staff.workers.find((w) => w.id === id);
            expect(worker).toMatchObject({ kind: "chopper", ...MAP.lumberCamp.restSpots[seat] });
        });
    });

    it("drops goods a level doesn't keep", () => {
        const save = createSave(createNewGameState());
        const levelOne = parseSave({ ...save, inventories: { storage: { fish: 5, log: 40 } } });
        if (!levelOne.ok) throw new Error(levelOne.reason);
        const items = restoreState(levelOne.save, createNewGameState()).inventories.storage.items;
        expect(items.fish).toBe(5);
        expect(items.log ?? 0).toBe(0);
    });

    it("keeps the logs brought to the lumber yard's plot, and builds it again once paid", () => {
        const game = createGame();
        reachLevel2(game);
        addResource(game, "site:lumber_yard", "log", 12);
        let state = roundTrip(createSave(game.store.getState())).store.getState();
        expect(state.inventories["site:lumber_yard"].items.log).toBe(12);
        expect(state.inventories.storage.limits?.log ?? 0).toBe(0); // no log crib yet

        const built = createGame();
        reachLumberYard(built);
        const restored = roundTrip(createSave(built.store.getState()));
        state = restored.store.getState();
        expect(state.inventories["site:lumber_yard"].items.log).toBe(20);
        expect(state.inventories.storage.limits?.log).toBe(500);
        // The crib is solid again.
        expect(restored.world.terrain.obstacles.length).toBe(built.world.terrain.obstacles.length);
    });

    it("migrates version 7 saves: a lumber yard already in use is built, else its tutorial resumes", () => {
        const level2 = {
            ...oldSave(7),
            purchases: { paid: { fisherman_1: 50, house_level_2: 2000 } },
            staff: { hired: ["fisherman_1"] },
            tutorial: { step: "finished" },
            terrain: { level: 2 },
        };
        const inUse = [
            { ...level2, inventories: { storage: { log: 30 } } },
            {
                ...level2,
                purchases: { paid: { ...level2.purchases.paid, lumberjack_1: 300 } },
                staff: { hired: ["fisherman_1", "lumberjack_1"] },
            },
        ];
        for (const v7 of inUse) {
            const parsed = parseSave(JSON.parse(JSON.stringify(v7)));
            if (!parsed.ok) throw new Error(parsed.reason);
            expect(parsed.save.version).toBe(SAVE_VERSION);
            expect(parsed.save.economy.money).toBe(v7.economy.money);
            const state = restoreState(parsed.save, createNewGameState());
            expect(state.purchases.paid.lumber_yard).toBe(PURCHASES.lumber_yard.cost);
            expect(state.inventories.storage.limits?.log).toBe(500);
            expect(state.tutorial.step).toBe("finished");
        }
        expect(restoreStateOf(inUse[0]).inventories.storage.items.log).toBe(30);

        const unused = parseSave(JSON.parse(JSON.stringify(level2)));
        if (!unused.ok) throw new Error(unused.reason);
        const state = restoreState(unused.save, createNewGameState());
        expect(state.purchases.paid.lumber_yard).toBeUndefined();
        expect(state.inventories.storage.limits?.log ?? 0).toBe(0);
        expect(state.tutorial.step).toBe("chop_logs");
    });

    it("migrates version 6 saves: refunds the sawmill, the logs brought to it and every plank", () => {
        const v6 = {
            version: 6,
            economy: { money: 100, totalEarned: 5000, cash: {} },
            inventories: {
                player: { plank: 2 },
                storage: { fish: 3, log: 50, plank: 20 },
                "booth:booth_1": { fish: 2, plank: 5 },
                "site:sawmill": { log: 30 },
                "sawmill:logs": { log: 4 },
                "sawmill:planks": { plank: 6 },
            },
            purchases: {
                paid: { fisherman_1: 50, house_level_2: 2000, sawmill: 400, lumberjack_1: 300 },
            },
            marketplace: { built: ["booth_1"] },
            staff: { hired: ["fisherman_1", "lumberjack_1"] },
            tutorial: { step: "finished" },
            progression: { levelComplete: false },
            terrain: { level: 2 },
            sawmill: { built: true },
        };
        const parsed = parseSave(v6);
        if (!parsed.ok) throw new Error(parsed.reason);
        expect(parsed.save.version).toBe(SAVE_VERSION);
        expect("sawmill" in parsed.save).toBe(false);
        // $400 for the sawmill, 34 logs it held at $3 and 33 planks at $4.
        expect(parsed.save.economy.money).toBe(100 + 400 + 34 * 3 + 33 * 4);
        // V8 then builds the lumber yard its lumberjack needs (no money taken).
        expect(parsed.save.purchases.paid).toEqual({
            fisherman_1: 50,
            house_level_2: 2000,
            lumberjack_1: 300,
            lumber_yard: 250,
        });
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.inventories.storage.items).toEqual({ fish: 3, log: 50 });
        expect(state.inventories["site:lumber_yard"].items).toEqual({ log: 20 });
        expect(state.inventories.market.items).toEqual({ fish: 2 });
        expect(state.inventories.player.items).toEqual({});
        expect(Object.keys(state.inventories).some((id) => id.includes("sawmill"))).toBe(false);
        expect(state.inventories.storage.limits?.log).toBe(500);
        expect(state.staff.hired).toEqual(["fisherman_1", "lumberjack_1"]);
    });

    it("migrates version 4 saves, from before the sawmill", () => {
        const v4 = {
            ...oldSave(4),
            staff: { hired: [], levels: {} },
        };
        const parsed = parseSave(JSON.parse(JSON.stringify(v4)));
        if (!parsed.ok) throw new Error(parsed.reason);
        expect(parsed.save.version).toBe(SAVE_VERSION);
        expect("sawmill" in parsed.save).toBe(false);
    });

    it("migrates version 3 saves to map level 1", () => {
        const v3 = {
            ...oldSave(3),
            staff: { hired: [], levels: {} },
            terrain: undefined,
        };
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
        expect(state.staff).toEqual({ hired: ["fisherman_1"] });
        expect(state.inventories["worker:fisherman_1"]).toEqual({
            capacity: 10,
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

    it("restores the bag as big as the best backpack bought, whatever the save says", () => {
        const game = createGame();
        game.store.setState({
            purchases: {
                paid: {
                    fisherman_1: PURCHASES.fisherman_1.cost,
                    backpack_1: PURCHASES.backpack_1.cost,
                    backpack_2: PURCHASES.backpack_2.cost - 1,
                },
            },
        });
        addResource(game, "player", "fish", BALANCE.player.carryPerGood);
        const save = JSON.parse(JSON.stringify(createSave(game.store.getState())));
        save.inventories.player.fish = 99;
        const state = roundTrip(save).store.getState();
        expect(state.inventories.player.limits?.fish).toBe(15);
        expect(state.inventories.player.items.fish).toBe(15);
    });

    it("ends the tutorial for a save on one of the steps it used to have after the lumber yard", () => {
        for (const step of ["build_grill", "hunt_meat", "cook_meat", "build_cannery", "complete"]) {
            const save = { ...createSave(createNewGameState()), tutorial: { step } };
            const parsed = parseSave(JSON.parse(JSON.stringify(save)));
            if (!parsed.ok) throw new Error(parsed.reason);
            const state = restoreState(parsed.save, createNewGameState());
            expect(state.tutorial.step).toBe("finished");
        }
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
            staff: { hired: ["salesperson_2", "wizard"] },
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
        expect(state.tutorial.step).toBe("catch_fish");
    });

    it("moves the money on the old per-booth piles to the market's one pile", () => {
        const save = createSave(createNewGameState());
        const parsed = parseSave({
            ...save,
            version: 8,
            economy: { ...save.economy, cash: { booth_1: 30, booth_2: 12, booth_3: 5 } },
            marketplace: { built: ["booth_1", "booth_2", "booth_5"] },
        });
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        const state = restoreState(parsed.save, createNewGameState());
        expect(state.economy.cash).toEqual({ market: 47 });
        // A booth that doesn't exist (any more) is dropped.
        expect(state.marketplace.level).toBe(2);
    });

    it("migrates version 8 saves: the counters built become the market's level, their stock its storage", () => {
        const v8 = {
            ...createSave(createNewGameState()),
            version: 8,
            economy: { money: 100, totalEarned: 3000, cash: { market: 12 } },
            inventories: {
                storage: { fish: 30, log: 80 },
                "booth:booth_1": { fish: 40, log: 2 },
                "booth:booth_2": { fish: 35, log: 5 },
            },
            purchases: {
                paid: {
                    fisherman_1: 50,
                    booth_2: 400,
                    house_level_2: 2000,
                    lumber_yard: 250,
                    booth_3: 300, // partial
                },
            },
            marketplace: { built: ["booth_1", "booth_2"] },
            staff: { hired: ["fisherman_1"] },
            tutorial: { step: "finished" },
            terrain: { level: 2 },
        };
        const parsed = parseSave(JSON.parse(JSON.stringify(v8)));
        if (!parsed.ok) throw new Error(parsed.reason);
        expect(parsed.save.version).toBe(SAVE_VERSION);
        expect(parsed.save.marketplace).toEqual({ level: 2 });
        expect(parsed.save.purchases.paid).toEqual({
            fisherman_1: 50,
            market_2: 400,
            house_level_2: 2000,
            lumber_yard: 250,
            market_3: 300,
        });
        expect(parsed.save.inventories.market).toEqual({ fish: 75, log: 7 });
        expect(Object.keys(parsed.save.inventories).some((id) => id.startsWith("booth"))).toBe(
            false,
        );

        const state = restoreState(parsed.save, createNewGameState());
        expect(state.marketplace.level).toBe(2);
        expect(state.inventories.market.limits).toEqual({ fish: 100, log: 50 });
        expect(state.inventories.market.items).toEqual({ fish: 75, log: 7 });
        expect(state.purchases.paid.market_3).toBe(300);
    });

    it("keeps the market's level, which its purchases always restore", () => {
        const game = createGame();
        reachLevel2(game);
        for (const id of ["market_2", "market_3"] as const) {
            earnMoney(game, PURCHASES[id].cost);
            expect(payTowardsPurchase(game, id, PURCHASES[id].cost)).toEqual({ ok: true });
        }
        const save = createSave(game.store.getState());
        expect(save.marketplace).toEqual({ level: 3 });
        const restored = roundTrip(save).store.getState();
        expect(restored.marketplace.level).toBe(3);
        expect(restored.inventories.market.limits).toEqual({ fish: 150, log: 75 });

        // Paid for but saved lower (or at an unknown level): the purchases win.
        for (const level of [1, 9]) {
            const parsed = parseSave({ ...save, marketplace: { level } });
            if (!parsed.ok) throw new Error(parsed.reason);
            expect(restoreState(parsed.save, createNewGameState()).marketplace.level).toBe(3);
        }
    });
});
