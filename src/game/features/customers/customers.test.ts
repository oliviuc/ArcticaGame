import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { BOOTH_IDS, MARKET_LEVELS } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { MAP_LEVEL_IDS } from "@/game/content/mapLevels";
import { isAtTarget } from "@/game/core/movement/mover";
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
    reachCannery,
    reachLevel2,
} from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { countActiveCustomers, getLineCapacity } from "@/game/features/customers";
import {
    getBoothPoints,
    getQueueSlotZ,
    MARKET_INVENTORY,
    setBoothStaffed,
    setSellerPresent,
    upgradeMarket,
} from "@/game/features/marketplace";
import { getLinePlaces } from "./waitingLine";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import type { CustomerEntity } from "@/game/state/gameWorld";

/** Makes the customer an ordinary one (no VIP deadline) wanting `goods`. */
function setOrder(customer: CustomerEntity, goods: Partial<Record<ResourceId, number>>): void {
    customer.vip = false;
    customer.leaveBy = Number.POSITIVE_INFINITY;
    for (const resource of RESOURCE_IDS) {
        customer.order[resource] = customer.remaining[resource] = goods[resource] ?? 0;
    }
}

function operatingGame() {
    const game = createGame({ seed: 7 });
    placeAtBooth(game, "booth_1");
    return game;
}

describe("customers", () => {
    it("keep coming and going while nobody is at the market", () => {
        const game = createGame();
        const left = new Set<number>();
        for (let i = 0; i < 60; i++) {
            advanceSeconds(game, 1);
            for (const customer of game.world.customers.slots) {
                if (customer.phase === "leaving") left.add(customer.serial);
            }
        }
        expect(left.size).toBeGreaterThan(3);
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

    it("keep coming at the market's rate once every queue is full, and wait in line", () => {
        const game = operatingGame();
        advanceSeconds(game, 10); // no stock, so nobody gets served: the queue fills
        const { customers } = game.world;
        expect(customers.queues.booth_1).toHaveLength(BALANCE.customers.maxQueue);
        const arrived = customers.nextSerial;
        advanceSeconds(game, 15);
        const interval = MARKET_LEVELS[1].spawnInterval;
        expect(customers.nextSerial - arrived).toBe(Math.round(15 / interval));
        expect(customers.queues.booth_1).toHaveLength(BALANCE.customers.maxQueue);
        expect(customers.waitingLine.length).toBe(customers.nextSerial - 1 - 5);
        for (const slot of customers.waitingLine) {
            expect(customers.slots[slot]?.phase).toBe("waiting");
        }
    });

    it("stop coming only once the waiting line is full too", () => {
        const game = operatingGame();
        advanceSeconds(game, 60); // no stock, so nobody gets served
        const { customers } = game.world;
        const full = BALANCE.customers.maxQueue + getLineCapacity(1, 1);
        expect(customers.queues.booth_1).toHaveLength(BALANCE.customers.maxQueue);
        expect(customers.waitingLine).toHaveLength(getLineCapacity(1, 1));
        expect(countActiveCustomers(game)).toBe(full);
        advanceSeconds(game, 30);
        expect(countActiveCustomers(game)).toBe(full);
        // Everyone stands in their place, the line filling back from the first one on.
        customers.waitingLine.forEach((slot, index) => {
            const customer = customers.slots[slot];
            const place = getLinePlaces(1, 1)[index];
            expect(customer && isAtTarget(customer)).toBe(true);
            expect({ x: customer?.x, z: customer?.z }).toEqual({ x: place?.x, z: place?.z });
        });
    });

    it("walk in from the waiting line as soon as a queue has room, first come first served", () => {
        const game = operatingGame();
        advanceSeconds(game, 60); // a full queue and a full line
        const { customers } = game.world;
        const line = [...customers.waitingLine];
        expect(addResource(game, MARKET_INVENTORY, "fish", MARKET_LEVELS[1].stock.fish).ok).toBe(
            true,
        );
        const served: number[] = [];
        game.events.on("saleCompleted", ({ customerSlot }) => served.push(customerSlot));
        advanceSeconds(game, 12);
        // Served one after another, the counter never left waiting for whoever is next...
        expect(served.length).toBeGreaterThanOrEqual(Math.floor(12 / 0.95));
        // ...the queue first, then the line in its order.
        const fromLine = served.filter((slot) => line.includes(slot));
        expect(fromLine).toEqual(line.slice(0, fromLine.length));
        expect(fromLine.length).toBeGreaterThan(3);
        expect(customers.queues.booth_1).toHaveLength(BALANCE.customers.maxQueue);
    });

    it("are served only when someone operates the booth and it has stock", () => {
        const game = operatingGame();
        advanceSeconds(game, 15); // let a queue form
        addResource(game, MARKET_INVENTORY, "fish", 20);
        placePlayer(game, AWAY); // walk away: no operator
        advanceSeconds(game, 5);
        expect(game.store.getState().economy.totalEarned).toBe(0);

        placeAtBooth(game, "booth_1");
        let owed = 0;
        game.events.on("saleCompleted", ({ quantity, vip, tip }) => {
            owed += quantity * 5 * (vip ? BALANCE.customers.vip.payMultiplier : 1) + tip;
        });
        advanceSeconds(game, 10);
        const state = game.store.getState();
        const sold = 20 - fishIn(game, MARKET_INVENTORY);
        expect(sold).toBeGreaterThan(0);
        // Payments (the price, a VIP's multiple and the streak's tips) wait on the booth's cash
        // pile; the wallet only grows when collected.
        expect(getPileCash(state, "market")).toBe(owed);
        expect(owed).toBeGreaterThanOrEqual(sold * 5);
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
        for (const customer of game.world.customers.slots) {
            // Everyone served by then has walked off the map: their slot is free or reused.
            // (Those still unserved may be queued or waiting behind a promised order.)
            if (customer.serial > 0 && customer.serial < visited) {
                expect(customer.phase).not.toBe("leaving");
            }
        }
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

    it("form one unbroken line from the counters round the corner and down the road", () => {
        const { entrance } = MAP.customerRoad;
        const { queueSpacing } = MAP.market;
        for (const level of MAP_LEVEL_IDS) {
            BOOTH_IDS.forEach((_, i) => {
                const counters = BOOTH_IDS.slice(0, i + 1);
                const places = getLinePlaces(level, counters.length);
                const xs = counters.map((booth) => getBoothPoints(level, booth).front.x);
                const first = places[0];
                if (!first) throw new Error(`no waiting line at level ${level}`);
                // The head is under the counters' queues, a step behind their last places.
                expect(first.x).toBeCloseTo(xs.reduce((a, b) => a + b) / xs.length);
                const tail = getQueueSlotZ(level, "booth_1", BALANCE.customers.maxQueue - 1);
                expect(first.z - tail).toBeGreaterThan(queueSpacing);
                expect(first.z - tail).toBeLessThan(2 * queueSpacing);
                places.forEach((place, index) => {
                    const inside = distanceFromSettlement(level, place.x, place.z) < 0;
                    const onRoad = Math.abs(place.x - MAP.gate.x) < MAP.gate.halfWidth - 0.5;
                    expect(inside || onRoad).toBe(true);
                    // No gap anywhere, the corner included.
                    const ahead = places[index - 1];
                    if (!ahead) return;
                    const step = Math.hypot(place.x - ahead.x, place.z - ahead.z);
                    expect(step).toBeLessThanOrEqual(queueSpacing + 1e-9);
                    expect(step).toBeGreaterThan(queueSpacing / 2);
                });
                // As many as fit, with room behind the last for one more to appear.
                const last = places[places.length - 1];
                expect(last?.x).toBe(entrance.x);
                expect(entrance.z - (last?.z ?? 0)).toBeGreaterThanOrEqual(queueSpacing);
                expect(entrance.z - (last?.z ?? 0)).toBeLessThan(2 * queueSpacing);
            });
        }
    });

    it("keep their places in the waiting line when the map grows, walking in through the gate", () => {
        const game = operatingGame();
        advanceSeconds(game, 60); // a full queue and a full line
        const waiting = [...game.world.customers.waitingLine];
        reachLevel2(game);
        let astray = 0;
        for (let t = 0; t < 25; t += 0.1) {
            advanceSeconds(game, 0.1);
            for (const slot of waiting) {
                const customer = game.world.customers.slots[slot];
                if (!customer || customer.phase !== "waiting") continue;
                const inside = distanceFromSettlement(2, customer.x, customer.z) <= 0;
                const onRoad = Math.abs(customer.x - MAP.gate.x) < MAP.gate.halfWidth;
                if (!inside && !onRoad) astray++;
            }
        }
        expect(astray).toBe(0);
        // The line is longer at level 2: newcomers fill it up behind them.
        const { customers } = game.world;
        expect(customers.waitingLine.slice(0, waiting.length)).toEqual(waiting);
        expect(customers.waitingLine).toHaveLength(getLineCapacity(2, 1));
        customers.waitingLine.forEach((slot, index) => {
            const customer = customers.slots[slot];
            const place = getLinePlaces(2, 1)[index];
            expect({ x: customer?.x, z: customer?.z }).toEqual({ x: place?.x, z: place?.z });
        });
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
        setOrder(front, { fish: 3 });
        addResource(game, MARKET_INVENTORY, "fish", 1);
        advanceSeconds(game, 1.2);
        expect(front.remaining.fish).toBe(2);
        expect(front.phase).toBe("queued");
        expect(getPileCash(game.store.getState(), "market")).toBe(5);
    });

    it("ask only for what the settlement sells: fish, and logs too at level 2", () => {
        const asked = (game: Game) => {
            const seen = new Set<string>();
            for (let i = 0; i < 40; i++) {
                advanceSeconds(game, 1.5);
                for (const customer of game.world.customers.slots) {
                    if (customer.phase === "inactive") continue;
                    for (const resource of RESOURCE_IDS)
                        if (customer.order[resource] > 0) seen.add(resource);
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
        setOrder(front, { log: 2 });
        advanceSeconds(game, 25); // they reach the counter: the player sees them
        expect(front.phase).toBe("queued");
        expect(fishIn(game, MARKET_INVENTORY)).toBe(20); // fish isn't what they want

        placePlayer(game, AWAY); // off to fetch logs
        advanceSeconds(game, 4 * BALANCE.customers.patienceSeconds);
        expect(game.world.customers.queues.booth_1[0]).toBe(front.slot);

        addResource(game, "player", "log", 2);
        placeAtBooth(game, "booth_1");
        let paid = 0;
        game.events.on("saleCompleted", ({ customerSlot, money }) => {
            if (customerSlot === front.slot) paid += money;
        });
        advanceSeconds(game, 2);
        expect(getCount(game.store.getState(), MARKET_INVENTORY, "log")).toBe(0);
        expect(front.phase).toBe("leaving");
        expect(paid).toBe(2 * 3);
    });

    it("want a small mix: up to 3 different goods on sale, 1 to 3 of each", () => {
        const game = createGame({ seed: 5 });
        reachCannery(game);
        const { maxGoods, maxEach } = BALANCE.customers.order;
        const sizes = new Set<number>();
        for (let i = 0; i < 60; i++) {
            advanceSeconds(game, 1.5);
            for (const customer of game.world.customers.slots) {
                if (customer.phase === "inactive") continue;
                const wanted = RESOURCE_IDS.filter((resource) => customer.order[resource] > 0);
                expect(wanted.length).toBeGreaterThanOrEqual(1);
                expect(wanted.length).toBeLessThanOrEqual(maxGoods);
                for (const resource of wanted) {
                    expect(customer.order[resource]).toBeLessThanOrEqual(maxEach);
                    expect(["fish", "log", "steak", "can"]).toContain(resource);
                }
                sizes.add(wanted.length);
            }
            game.world.customers.queues.booth_1.length = 0;
            game.world.customers.queues.booth_2.length = 0;
            game.world.customers.waitingLine.length = 0;
            for (const customer of game.world.customers.slots) customer.phase = "inactive";
        }
        // Mostly singles and pairs, now and then three goods.
        expect([...sizes].sort()).toEqual([1, 2, 3]);
    });

    it("are served one good of their mix per transaction, each paid for", () => {
        const game = createGame({ seed: 7 });
        reachLevel2(game);
        placeAtBooth(game, "booth_1");
        advanceSeconds(game, 0.1);
        const front = game.world.customers.slots[game.world.customers.queues.booth_1[0] ?? -1];
        if (!front) throw new Error("no customer");
        setOrder(front, { fish: 2, log: 1 });
        addResource(game, MARKET_INVENTORY, "fish", 5);
        addResource(game, MARKET_INVENTORY, "log", 5);
        const sold: string[] = [];
        game.events.on("saleCompleted", ({ customerSlot, resource, quantity }) => {
            if (customerSlot === front.slot) sold.push(`${quantity} ${resource}`);
        });
        advanceSeconds(game, 30);
        expect(sold).toEqual(["2 fish", "1 log"]);
        expect(front.phase).toBe("leaving");
    });
});
