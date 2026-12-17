import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP_LEVELS } from "@/game/content/mapLevels";
import { PURCHASES } from "@/game/content/purchases";
import { earnMoney } from "@/game/features/economy";
import { setMoveIntent } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import { addResource, getCount, getFreeSpaceFor } from "@/game/features/inventory";
import { getBoothPoints } from "@/game/features/marketplace";
import { getWorkerEntity, hireWorker, isWorkerHired } from "@/game/features/staff";
import { hasWoodYard } from "@/game/features/storage";
import { advanceSeconds, AWAY, placePlayer, reachLevel2 } from "@/game/root/simulate";
import {
    getMaterialsBrought,
    getPaid,
    getPurchaseHold,
    getRemainingCost,
    getRemainingMaterials,
    isPurchaseAvailable,
    payTowardsPurchase,
} from "@/game/features/purchases";

function gameAfterFirstSale(money: number) {
    const game = createGame();
    earnMoney(game, money); // counts as income, so "first sale" is reached
    return game;
}

describe("purchases", () => {
    it("hides the first fisherman until the first sale", () => {
        const game = createGame();
        expect(isPurchaseAvailable(game.store.getState(), "fisherman_1")).toBe(false);
        earnMoney(game, 5);
        expect(isPurchaseAvailable(game.store.getState(), "fisherman_1")).toBe(true);
    });

    it("keeps partial payments and completes on the last dollar", () => {
        const game = gameAfterFirstSale(30);
        expect(payTowardsPurchase(game, "fisherman_1", 30).ok).toBe(true);
        let state = game.store.getState();
        expect(getPaid(state, "fisherman_1")).toBe(30);
        expect(state.economy.money).toBe(0);
        expect(state.staff.hired).toEqual([]);

        earnMoney(game, 20);
        expect(payTowardsPurchase(game, "fisherman_1", 20).ok).toBe(true);
        state = game.store.getState();
        expect(state.staff.hired).toEqual(["fisherman_1"]);
        expect(game.world.staff.workers).toHaveLength(1);
        expect(isPurchaseAvailable(state, "fisherman_1")).toBe(false);
    });

    it("never takes more than the remaining cost or the balance", () => {
        const game = gameAfterFirstSale(100);
        expect(payTowardsPurchase(game, "fisherman_1", 51)).toEqual({
            ok: false,
            reason: "overpay",
        });
        const poor = gameAfterFirstSale(10);
        expect(payTowardsPurchase(poor, "fisherman_1", 11)).toEqual({
            ok: false,
            reason: "insufficient_funds",
        });
        expect(getPaid(poor.store.getState(), "fisherman_1")).toBe(0);
        expect(poor.store.getState().economy.money).toBe(10);
    });

    it("drains money once the player has stood still on a pad for the hold time", () => {
        const game = gameAfterFirstSale(1000);
        placePlayer(game, PURCHASES.fisherman_1.position);
        advanceSeconds(game, BALANCE.purchases.holdSeconds - 0.05);
        expect(getPaid(game.store.getState(), "fisherman_1")).toBe(0); // still loading
        expect(getPurchaseHold(game, "fisherman_1")).toBeGreaterThan(0.8);
        advanceSeconds(game, 3);
        const state = game.store.getState();
        expect(state.staff.hired).toContain("fisherman_1");
        expect(state.economy.money).toBe(1000 - PURCHASES.fisherman_1.cost);
    });

    it("stops when money runs out and remembers the amount", () => {
        const game = gameAfterFirstSale(100);
        // salesperson_1 needs fisherman_1 first.
        payTowardsPurchase(game, "fisherman_1", 50);
        placePlayer(game, PURCHASES.salesperson_1.position);
        advanceSeconds(game, 5);
        const state = game.store.getState();
        expect(getPaid(state, "salesperson_1")).toBe(50);
        expect(state.economy.money).toBe(0);
        expect(state.staff.hired).not.toContain("salesperson_1");
    });

    it("raising the market a level opens its second counter and storage immediately", () => {
        const game = gameAfterFirstSale(1000);
        payTowardsPurchase(game, "fisherman_1", 50);
        expect(payTowardsPurchase(game, "market_2", PURCHASES.market_2.cost).ok).toBe(true);
        const state = game.store.getState();
        expect(state.marketplace.level).toBe(2);
        expect(state.inventories.market.limits).toEqual({ fish: 100 });
    });

    it("offers the market's third and fourth levels only once the map has grown, one after another", () => {
        const game = gameAfterFirstSale(1000);
        payTowardsPurchase(game, "fisherman_1", 50);
        expect(isPurchaseAvailable(game.store.getState(), "market_3")).toBe(false);
        reachLevel2(game);
        expect(isPurchaseAvailable(game.store.getState(), "market_3")).toBe(false);
        earnMoney(game, 2000);
        payTowardsPurchase(game, "market_2", PURCHASES.market_2.cost);
        expect(isPurchaseAvailable(game.store.getState(), "market_3")).toBe(true);
        expect(payTowardsPurchase(game, "market_3", PURCHASES.market_3.cost).ok).toBe(true);
        expect(game.store.getState().marketplace.level).toBe(3);
        expect(isPurchaseAvailable(game.store.getState(), "market_4")).toBe(true);
        earnMoney(game, 2000);
        expect(payTowardsPurchase(game, "market_4", PURCHASES.market_4.cost).ok).toBe(true);
        expect(game.store.getState().marketplace.level).toBe(4);
    });

    it("never pays while the player walks across a pad", () => {
        const game = gameAfterFirstSale(1000);
        const { x, z } = PURCHASES.fisherman_1.position;
        setMoveIntent(game, 1, 0);
        for (let i = 0; i < 60; i++) {
            placePlayer(game, { x, z }); // keep walking, but stay on the pad
            advanceSeconds(game, 0.05);
        }
        expect(getPaid(game.store.getState(), "fisherman_1")).toBe(0);
        expect(getPurchaseHold(game, "fisherman_1")).toBe(0);
    });

    it("doesn't load without money to spend", () => {
        const game = gameAfterFirstSale(0);
        placePlayer(game, PURCHASES.fisherman_1.position);
        advanceSeconds(game, 2);
        expect(getPurchaseHold(game, "fisherman_1")).toBe(0);
    });

    it("offers the next hire on the same plate only once the player steps off", () => {
        const game = gameAfterFirstSale(1000);
        expect(payTowardsPurchase(game, "fisherman_1", 50).ok).toBe(true);
        expect(payTowardsPurchase(game, "market_2", PURCHASES.market_2.cost).ok).toBe(true);
        const plate = PURCHASES.salesperson_1.position;
        placePlayer(game, plate);
        advanceSeconds(game, 6);
        let state = game.store.getState();
        expect(state.staff.hired).toContain("salesperson_1");
        // The second salesperson's plate takes its place but waits for the player to step off.
        expect(isPurchaseAvailable(state, "salesperson_2")).toBe(true);
        expect(getPaid(state, "salesperson_2")).toBe(0);

        placePlayer(game, { x: plate.x + 3, z: plate.z });
        advanceSeconds(game, 0.1);
        placePlayer(game, plate);
        advanceSeconds(game, 4);
        state = game.store.getState();
        expect(state.staff.hired).toContain("salesperson_2");
        expect(state.economy.money).toBe(
            1000 -
                PURCHASES.fisherman_1.cost -
                PURCHASES.market_2.cost -
                PURCHASES.salesperson_1.cost -
                PURCHASES.salesperson_2.cost,
        );
    });

    it("pays at another pad right after a purchase", () => {
        const game = gameAfterFirstSale(1000);
        placePlayer(game, PURCHASES.fisherman_1.position);
        advanceSeconds(game, 6);
        placePlayer(game, PURCHASES.market_2.position); // no step in between
        advanceSeconds(game, 4);
        expect(game.store.getState().marketplace.level).toBe(2);
    });
});

describe("lumber yard construction", () => {
    const PLOT = PURCHASES.lumber_yard;
    const LOGS_NEEDED = PLOT.materials?.amount ?? 0;
    const playerLogs = (game: ReturnType<typeof createGame>) =>
        getCount(game.store.getState(), "player", "log");

    it("is offered once the house is upgraded, and the lumberjacks only once it stands", () => {
        const game = createGame();
        expect(isPurchaseAvailable(game.store.getState(), "lumber_yard")).toBe(false);
        reachLevel2(game);
        const state = game.store.getState();
        expect(isPurchaseAvailable(state, "lumber_yard")).toBe(true);
        expect(isPurchaseAvailable(state, "lumberjack_1")).toBe(false);
        expect(hasWoodYard(state)).toBe(false);
    });

    it("takes the player's logs one by one, even with no money to pay", () => {
        const game = createGame();
        reachLevel2(game);
        game.store.setState((s) => ({ economy: { ...s.economy, money: 0 } }));
        addResource(game, "player", "log", 6);
        addResource(game, "player", "fish", 2);
        placePlayer(game, PLOT.position);
        advanceSeconds(game, BALANCE.purchases.holdSeconds + 0.3);
        expect(getMaterialsBrought(game.store.getState(), "lumber_yard")).toBeGreaterThan(0);
        advanceSeconds(game, 1);
        const state = game.store.getState();
        expect(getMaterialsBrought(state, "lumber_yard")).toBe(6);
        expect(playerLogs(game)).toBe(0);
        expect(getCount(state, "player", "fish")).toBe(2); // only logs go in
        expect(getRemainingMaterials(state, "lumber_yard")).toBe(LOGS_NEEDED - 6);
        expect(hasWoodYard(state)).toBe(false);
    });

    it("is built only once both the money and all the logs are in, opening the log crib", () => {
        const game = createGame();
        reachLevel2(game);
        earnMoney(game, PLOT.cost);
        placePlayer(game, PLOT.position);
        advanceSeconds(game, BALANCE.purchases.holdSeconds + BALANCE.purchases.fillSeconds + 0.5);
        let state = game.store.getState();
        expect(getRemainingCost(state, "lumber_yard")).toBe(0);
        expect(hasWoodYard(state)).toBe(false);
        expect(isPurchaseAvailable(state, "lumber_yard")).toBe(true);

        const completed: unknown[] = [];
        game.events.on("purchaseCompleted", (event) => completed.push(event));
        const bag = BALANCE.player.carryPerGood;
        for (let brought = 0; brought < LOGS_NEEDED; brought += bag) {
            placePlayer(game, AWAY);
            advanceSeconds(game, 0.05);
            addResource(game, "player", "log", bag - playerLogs(game));
            placePlayer(game, PLOT.position);
            advanceSeconds(
                game,
                BALANCE.purchases.holdSeconds + bag * BALANCE.transfers.interval + 0.3,
            );
        }
        state = game.store.getState();
        expect(hasWoodYard(state)).toBe(true);
        expect(state.inventories.storage.limits?.log).toBe(500);
        expect(getMaterialsBrought(state, "lumber_yard")).toBe(LOGS_NEEDED);
        expect(isPurchaseAvailable(state, "lumber_yard")).toBe(false);
        expect(isPurchaseAvailable(state, "lumberjack_1")).toBe(true);
        expect(completed).toEqual([{ purchase: "lumber_yard" }]);
    });
});

describe("the map growing", () => {
    it("moves the market east: its counters, whoever runs them and their customers", () => {
        const game = createGame({ seed: 5 });
        addResource(game, "storage", "fish", 60);
        hireWorker(game, "salesperson_1");
        advanceSeconds(game, 30);
        const seller = getWorkerEntity(game, "salesperson_1");
        const before = getBoothPoints(1, "booth_1");
        const inQueue = () => game.world.customers.slots.filter((c) => c.phase === "queued");
        // Until they are behind the counter with customers waiting.
        for (let i = 0; i < 400; i++) {
            if (seller?.phase === "selling" && inQueue().length > 0) break;
            advanceSeconds(game, 0.25);
        }
        expect(seller?.phase).toBe("selling");
        expect(seller?.x).toBe(before.operator.x);
        const queued = inQueue();
        expect(queued.length).toBeGreaterThan(0);

        reachLevel2(game);
        const shift = MAP_LEVELS[2].marketShift;
        const after = getBoothPoints(2, "booth_1");
        expect(after.operator.x).toBe(before.operator.x + shift.x);
        expect(after.operator.z).toBeCloseTo(before.operator.z + shift.z, 9);
        // The salesperson and the queue stand where the market is now, and trade goes on.
        expect(seller?.x).toBe(after.operator.x);
        for (const customer of queued) expect(customer.targetX).toBe(after.front.x);
        const earned = game.store.getState().economy.totalEarned;
        advanceSeconds(game, 60);
        expect(game.store.getState().economy.totalEarned).toBeGreaterThan(earned);
        for (const customer of game.world.customers.slots) {
            if (customer.phase === "queued") expect(customer.x).toBe(after.front.x);
        }

        // The counter is solid where it stands now, and no longer where it stood.
        const solidAt = (p: { x: number; z: number }) =>
            game.world.terrain.obstacles.some(
                (box) => p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ,
            );
        expect(solidAt(after.counter)).toBe(true);
        expect(solidAt(before.counter)).toBe(false);
    });

    it("moves the market's plates and cash pile with it", () => {
        const game = createGame();
        reachLevel2(game);
        const shift = MAP_LEVELS[2].marketShift;
        const pad = PURCHASES.salesperson_1.position;
        earnMoney(game, PURCHASES.salesperson_1.cost);
        // Nothing where the plate was...
        placePlayer(game, pad);
        advanceSeconds(game, 3);
        expect(getPaid(game.store.getState(), "salesperson_1")).toBe(0);
        // ...it is beside the market's new place.
        placePlayer(game, { x: pad.x + shift.x, z: pad.z + shift.z });
        advanceSeconds(game, 3);
        expect(isWorkerHired(game.store.getState(), "salesperson_1")).toBe(true);
    });

    it("sells backpacks one after another on one plate, each making the bag bigger", () => {
        const game = gameAfterFirstSale(0);
        const state = () => game.store.getState();
        const room = () => getFreeSpaceFor(state(), "player", "log");
        expect(room()).toBe(BALANCE.player.carryPerGood);
        expect(isPurchaseAvailable(state(), "backpack_1")).toBe(false);
        game.store.setState({ purchases: { paid: { fisherman_1: PURCHASES.fisherman_1.cost } } });
        expect(isPurchaseAvailable(state(), "backpack_1")).toBe(true);
        expect(isPurchaseAvailable(state(), "backpack_2")).toBe(false);

        // A full bag stays full of what it held; the room is new.
        addResource(game, "player", "fish", BALANCE.player.carryPerGood);
        earnMoney(game, PURCHASES.backpack_1.cost + PURCHASES.backpack_2.cost);
        placePlayer(game, PURCHASES.backpack_1.position);
        advanceSeconds(game, 4);
        expect(room()).toBe(15);
        expect(getFreeSpaceFor(state(), "player", "fish")).toBe(5);
        // The next one needs a new stay on the plate.
        expect(getPaid(state(), "backpack_2")).toBe(0);
        placePlayer(game, AWAY);
        advanceSeconds(game, 0.2);
        placePlayer(game, PURCHASES.backpack_2.position);
        advanceSeconds(game, 4);
        expect(room()).toBe(20);
        // The biggest waits for the bigger map.
        expect(isPurchaseAvailable(state(), "backpack_3")).toBe(false);
        reachLevel2(game);
        expect(isPurchaseAvailable(state(), "backpack_3")).toBe(true);
    });
});
