import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { getPileCash } from "@/game/features/economy";
import { addResource, getCount } from "@/game/features/inventory";
import { distanceFromSettlement } from "@/game/features/terrain";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    AWAY,
    fishIn,
    placeAtBooth,
    placePlayer,
    reachLevel2,
} from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { countActiveCustomers } from "@/game/features/customers";
import {
    MARKET_INVENTORY,
    setBoothStaffed,
    setSellerPresent,
    upgradeMarket,
} from "@/game/features/marketplace";

function operatingGame() {
    const game = createGame({ seed: 7 });
    placeAtBooth(game, "booth_1");
    return game;
}

describe("customers", () => {
    it("keep coming and going while nobody is at the market", () => {
        const game = createGame();
        let peak = 0;
        let left = 0;
        let wasActive = 0;
        for (let i = 0; i < 60; i++) {
            advanceSeconds(game, 1);
            const active = countActiveCustomers(game);
            peak = Math.max(peak, active);
            if (active < wasActive) left += wasActive - active;
            wasActive = active;
        }
        expect(peak).toBeGreaterThan(0);
        expect(left).toBeGreaterThan(3);
        expect(game.store.getState().economy.totalEarned).toBe(0); // nobody served them
        expect(game.world.customers.queues.booth_1.length).toBeLessThanOrEqual(
            BALANCE.customers.maxQueue,
        );
    });

    it("walk to the booth the player operates and queue there", () => {
        const game = operatingGame();
        advanceSeconds(game, 0.1);
        expect(countActiveCustomers(game)).toBe(1);
        expect(game.world.customers.queues.booth_1).toHaveLength(1);
        advanceSeconds(game, 15);
        const front = game.world.customers.slots[game.world.customers.queues.booth_1[0] ?? -1];
        expect(front?.phase).toBe("queued");
    });

    it("cap queues at the maximum and stop spawning when every queue is full", () => {
        const game = operatingGame();
        advanceSeconds(game, 60); // no stock, so nobody gets served
        expect(game.world.customers.queues.booth_1).toHaveLength(BALANCE.customers.maxQueue);
        expect(countActiveCustomers(game)).toBe(BALANCE.customers.maxQueue);
    });

    it("are served only when someone operates the booth and it has stock", () => {
        const game = operatingGame();
        advanceSeconds(game, 15); // let a queue form
        addResource(game, MARKET_INVENTORY, "fish", 20);
        placePlayer(game, AWAY); // walk away: no operator
        advanceSeconds(game, 5);
        expect(game.store.getState().economy.totalEarned).toBe(0);

        placeAtBooth(game, "booth_1");
        advanceSeconds(game, 10);
        const state = game.store.getState();
        const sold = 20 - fishIn(game, MARKET_INVENTORY);
        expect(sold).toBeGreaterThan(0);
        // Payments wait on the booth's cash pile; the wallet only grows when collected.
        expect(getPileCash(state, "market")).toBe(sold * 5);
        expect(state.economy.money).toBe(0);
    });

    it("leave after buying their full order and despawn off the map", () => {
        const game = operatingGame();
        addResource(game, MARKET_INVENTORY, "fish", 20);
        let sales = 0;
        const sold = new Set<string>();
        game.events.on("saleCompleted", ({ resource }) => {
            sales++;
            sold.add(resource);
        });
        advanceSeconds(game, 18); // the first customer walks in up the road from the gate
        expect(sales).toBeGreaterThan(0);
        // Each sale says what was bought, so it can be seen flying to the customer.
        expect([...sold]).toEqual(["fish"]);
        placePlayer(game, AWAY);
        const earned = game.store.getState().economy.totalEarned;
        const visited = game.world.customers.nextSerial;
        advanceSeconds(game, 60); // booth closed: nobody buys, and the line gives up and leaves
        expect(game.store.getState().economy.totalEarned).toBe(earned);
        expect(game.world.customers.nextSerial).toBeGreaterThan(visited + 5); // new ones kept coming
        expect(countActiveCustomers(game)).toBeLessThanOrEqual(BALANCE.customers.maxQueue + 2);
    });

    it("come in and go out only through the gate in the south fence", () => {
        const game = operatingGame();
        addResource(game, MARKET_INVENTORY, "fish", 20);
        const { gate } = MAP;
        let outsideOffRoad = 0;
        let leftThroughGate = 0;
        for (let t = 0; t < 40; t += 0.1) {
            advanceSeconds(game, 0.1);
            for (const customer of game.world.customers.slots) {
                if (customer.phase === "inactive") continue;
                const onRoad = Math.abs(customer.x - gate.x) < gate.halfWidth;
                const inside = distanceFromSettlement(1, customer.x, customer.z) <= 0;
                if (!inside && !onRoad) outsideOffRoad++;
                if (customer.phase === "leaving" && !inside) leftThroughGate++;
            }
        }
        expect(outsideOffRoad).toBe(0);
        expect(leftThroughGate).toBeGreaterThan(0);
    });

    it("are served at both counters from the market's one storage", () => {
        const game = operatingGame();
        expect(upgradeMarket(game, 2).ok).toBe(true);
        // A cashier behind the second counter, the player behind the first.
        setBoothStaffed(game, "booth_2");
        setSellerPresent(game, "booth_2", true);
        addResource(game, MARKET_INVENTORY, "fish", 60);
        const sold = { booth_1: 0, booth_2: 0 };
        const from = new Set<string>();
        game.events.on("saleCompleted", (sale) => {
            sold[sale.booth] += sale.quantity;
            from.add(sale.from);
        });
        advanceSeconds(game, 40);
        expect(sold.booth_1).toBeGreaterThan(0);
        expect(sold.booth_2).toBeGreaterThan(0);
        expect([...from]).toEqual([MARKET_INVENTORY]);
        expect(fishIn(game, MARKET_INVENTORY)).toBe(60 - sold.booth_1 - sold.booth_2);
    });

    it("come more often the bigger the market", () => {
        const arrivals = (upgrade: boolean) => {
            const game = createGame({ seed: 3 });
            placeAtBooth(game, "booth_1");
            if (upgrade) upgradeMarket(game, 2);
            advanceSeconds(game, 0.1);
            const first = game.world.customers.nextSerial;
            advanceSeconds(game, 6);
            return game.world.customers.nextSerial - first;
        };
        expect(arrivals(true)).toBeGreaterThan(arrivals(false));
    });

    it("buy what is left when stock runs short, then wait for the rest", () => {
        const game = operatingGame();
        advanceSeconds(game, 15);
        const front = game.world.customers.slots[game.world.customers.queues.booth_1[0] ?? -1];
        expect(front).toBeDefined();
        if (!front) return;
        front.order = front.remaining = 3;
        addResource(game, MARKET_INVENTORY, "fish", 1);
        advanceSeconds(game, 1.2);
        expect(front.remaining).toBe(2);
        expect(front.phase).toBe("queued");
        expect(getPileCash(game.store.getState(), "market")).toBe(5);
    });

    it("ask only for what the settlement sells: fish, and logs too at level 2", () => {
        const asked = (game: Game) => {
            const seen = new Set<string>();
            for (let i = 0; i < 40; i++) {
                advanceSeconds(game, 1.5);
                for (const customer of game.world.customers.slots) {
                    if (customer.phase !== "inactive") seen.add(customer.resource);
                }
                // Serve nobody, but keep the line moving.
                game.world.customers.queues.booth_1.length = 0;
                for (const customer of game.world.customers.slots) customer.phase = "inactive";
            }
            return [...seen].sort();
        };
        expect(asked(createGame({ seed: 11 }))).toEqual(["fish"]);
        const levelTwo = createGame({ seed: 11 });
        reachLevel2(levelTwo);
        expect(asked(levelTwo)).toEqual(["fish", "log"]);
    });

    it("wait for what they asked for once someone has seen them, however long it takes", () => {
        const game = createGame({ seed: 7 });
        reachLevel2(game);
        placeAtBooth(game, "booth_1");
        addResource(game, MARKET_INVENTORY, "fish", 20);
        advanceSeconds(game, 0.1);
        const front = game.world.customers.slots[game.world.customers.queues.booth_1[0] ?? -1];
        if (!front) throw new Error("no customer");
        front.resource = "log";
        front.order = front.remaining = 2;
        advanceSeconds(game, 25); // they reach the counter: the player sees them
        expect(front.phase).toBe("queued");
        expect(fishIn(game, MARKET_INVENTORY)).toBe(20); // fish isn't what they want

        placePlayer(game, AWAY); // off to fetch logs
        advanceSeconds(game, 4 * BALANCE.customers.patienceSeconds);
        expect(game.world.customers.queues.booth_1[0]).toBe(front.slot);

        addResource(game, "player", "log", 2);
        placeAtBooth(game, "booth_1");
        advanceSeconds(game, 2);
        expect(getCount(game.store.getState(), MARKET_INVENTORY, "log")).toBe(0);
        expect(front.phase).toBe("leaving");
        expect(game.store.getState().economy.cash.market).toBe(2 * 3);
    });
});
