import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { BOOTH_TYPE, MARKET_LEVELS } from "@/game/content/buildings";
import { RESOURCE_IDS } from "@/game/content/resources";
import { getPileCash } from "@/game/features/economy";
import { addResource, getFreeSpaceFor } from "@/game/features/inventory";
import {
    MARKET_INVENTORY,
    setBoothStaffed,
    setSellerPresent,
    upgradeMarket,
} from "@/game/features/marketplace";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placeAtBooth, placePlayer, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";
import {
    countActiveCustomers,
    findVip,
    getSalesToRush,
    getSaleStreak,
    getServeSeconds,
    getVipSecondsLeft,
    isRushHour,
    streakTip,
} from "@/game/features/customers";

const { streak: STREAK, vip: VIP, rush: RUSH } = BALANCE.customers;

/** Keeps the shelves full of everything the market sells, so stock never ends a streak. */
function restock(game: Game): void {
    for (const resource of RESOURCE_IDS) {
        const room = getFreeSpaceFor(game.store.getState(), MARKET_INVENTORY, resource);
        if (room > 0) addResource(game, MARKET_INVENTORY, resource, room);
    }
}

/** Runs the game with full shelves, a step at a time. */
function sell(game: Game, seconds: number, each?: () => void): void {
    for (let t = 0; t < seconds; t += 0.05) {
        restock(game);
        advanceSeconds(game, 0.05);
        each?.();
    }
}

function recordSales(game: Game): GameEvents["saleCompleted"][] {
    const sales: GameEvents["saleCompleted"][] = [];
    game.events.on("saleCompleted", (sale) => sales.push(sale));
    return sales;
}

describe("serving in person", () => {
    it("is quicker than a salesperson", () => {
        const game = createGame({ seed: 7 });
        setBoothStaffed(game, "booth_1");
        setSellerPresent(game, "booth_1", true);
        expect(getServeSeconds(game, "booth_1")).toBe(BOOTH_TYPE.transactionSeconds);
        placeAtBooth(game, "booth_1");
        advanceSeconds(game, 0.05);
        expect(getServeSeconds(game, "booth_1")).toBe(BOOTH_TYPE.playerTransactionSeconds);
        expect(BOOTH_TYPE.playerTransactionSeconds).toBeLessThan(BOOTH_TYPE.transactionSeconds);
    });

    it("builds a streak that tips more and more, onto the cash pile", () => {
        const game = createGame({ seed: 7 });
        placeAtBooth(game, "booth_1");
        const sales = recordSales(game);
        sell(game, 40);
        expect(sales.length).toBeGreaterThan(STREAK.salesPerTip * 2);
        // Every sale in a row counts one more...
        expect(sales.map((sale) => sale.streak)).toEqual(sales.map((_, i) => i + 1));
        expect(getSaleStreak(game)).toBe(sales.length);
        // ...and tips by the streak's length, never more than the cap (doubled in rush hour).
        let owed = 0;
        for (const sale of sales) {
            const price = sale.quantity * 5 * (sale.vip ? VIP.payMultiplier : 1);
            expect(sale.money - sale.tip).toBe(price);
            expect([streakTip(sale.streak, false), streakTip(sale.streak, true)]).toContain(
                sale.tip,
            );
            expect(sale.tip).toBeLessThanOrEqual(STREAK.maxTip * RUSH.tipFactor);
            owed += sale.money;
        }
        expect(sales[0]?.tip).toBe(0);
        expect(sales[STREAK.salesPerTip - 1]?.tip).toBe(1);
        expect(getPileCash(game.store.getState(), "market")).toBe(owed);
        expect(game.world.customers.streakTips).toBe(sales.reduce((sum, s) => sum + s.tip, 0));
    });

    it("loses the streak once they walk away, and starts the next from one", () => {
        const game = createGame({ seed: 7 });
        placeAtBooth(game, "booth_1");
        const sales = recordSales(game);
        const ended: GameEvents["saleStreakEnded"][] = [];
        game.events.on("saleStreakEnded", (end) => ended.push(end));
        sell(game, 15);
        const before = sales.length;
        expect(before).toBeGreaterThan(2);

        placePlayer(game, AWAY);
        advanceSeconds(game, STREAK.graceSeconds - 0.5);
        expect(getSaleStreak(game)).toBe(before); // a moment's grace
        advanceSeconds(game, 1);
        expect(getSaleStreak(game)).toBe(0);
        expect(ended).toEqual([
            { streak: before, tips: sales.reduce((sum, sale) => sum + sale.tip, 0) },
        ]);

        placeAtBooth(game, "booth_1");
        sell(game, 6);
        expect(sales[before]?.streak).toBe(1);
        expect(sales[before]?.tip).toBe(0);
    });

    it("counts and tips a cashier's sales too", () => {
        const game = createGame({ seed: 7 });
        setBoothStaffed(game, "booth_1");
        setSellerPresent(game, "booth_1", true);
        const sales = recordSales(game);
        sell(game, 30);
        expect(sales.length).toBeGreaterThan(5);
        expect(Math.max(...sales.map((sale) => sale.streak))).toBeGreaterThan(STREAK.salesPerTip);
        expect(sales.some((sale) => sale.tip > 0)).toBe(true);
        expect(getSaleStreak(game)).toBeGreaterThan(0);
    });
});

describe("rush hour", () => {
    /** A level 2 market run by the player until the streak rings rush hour in. */
    function untilRush() {
        const game = createGame({ seed: 5 });
        placeAtBooth(game, "booth_1");
        let started = 0;
        game.events.on("rushStarted", () => started++);
        const sales = recordSales(game);
        for (let t = 0; t < 120 && started === 0; t += 0.05) sell(game, 0.05);
        return { game, sales, started: () => started };
    }

    it("starts with every so many sales in one streak and ends on time", () => {
        const { game, sales, started } = untilRush();
        expect(started()).toBe(1);
        expect(sales.length).toBe(STREAK.rushEvery);
        expect(isRushHour(game)).toBe(true);
        // The sale that rang it in is already tipped at rush hour's rate.
        expect(sales.at(-1)?.tip).toBe(streakTip(STREAK.rushEvery, true));
        let ended = 0;
        game.events.on("rushEnded", () => ended++);
        placePlayer(game, AWAY); // no more sales, so nothing renews it
        advanceSeconds(game, RUSH.seconds - 0.2);
        expect(isRushHour(game)).toBe(true);
        advanceSeconds(game, 0.4);
        expect(isRushHour(game)).toBe(false);
        expect(ended).toBe(1);
    });

    it("is earned afresh: sales made during one don't count towards the next", () => {
        const { game, sales, started } = untilRush();
        const rangAt = sales.length;
        // Selling right through it rings in no second one...
        while (isRushHour(game)) sell(game, 0.05);
        expect(started()).toBe(1);
        const during = sales.length - rangAt;
        expect(during).toBeGreaterThan(STREAK.rushEvery / 2);
        expect(getSalesToRush(game)).toBe(STREAK.rushEvery);
        // ...and the next takes as many sales again, counted from its end.
        const after = sales.length;
        for (let t = 0; t < 120 && started() === 1; t += 0.05) sell(game, 0.05);
        expect(started()).toBe(2);
        expect(sales.length - after).toBe(STREAK.rushEvery);
        expect(getSaleStreak(game)).toBe(sales.length); // one unbroken streak throughout
    });

    it("brings customers in much faster, and the queues still hold", () => {
        const { game } = untilRush();
        placePlayer(game, AWAY); // nobody serves: the queue and then the line fill
        const { customers } = game.world;
        const before = customers.nextSerial;
        const seconds = 6;
        advanceSeconds(game, seconds);
        const interval = MARKET_LEVELS[1].spawnInterval * RUSH.spawnFactor;
        expect(customers.nextSerial - before).toBe(Math.round(seconds / interval));
        expect(customers.queues.booth_1.length).toBeLessThanOrEqual(BALANCE.customers.maxQueue);
    });

    it("never needs more customers than the pool has, at the busiest market", () => {
        const game = createGame({ seed: 11 });
        reachLevel2(game);
        for (const level of [2, 3, 4] as const) expect(upgradeMarket(game, level).ok).toBe(true);
        // The player at one counter (so streaks and rush hours keep coming), a cashier at the other.
        placeAtBooth(game, "booth_1");
        setBoothStaffed(game, "booth_2");
        setSellerPresent(game, "booth_2", true);
        let rushes = 0;
        game.events.on("rushStarted", () => rushes++);
        let most = 0;
        sell(game, 240, () => {
            most = Math.max(most, countActiveCustomers(game));
        });
        expect(rushes).toBeGreaterThan(3);
        expect(most).toBeLessThan(BALANCE.customers.maxActive);
    });
});

describe("VIP customers", () => {
    it("never come before the first sale", () => {
        const game = createGame({ seed: 7 });
        placeAtBooth(game, "booth_1"); // open, but with nothing to sell
        let vips = 0;
        game.events.on("vipArrived", () => vips++);
        advanceSeconds(game, 120);
        expect(vips).toBe(0);
    });

    it("come one at a time, order big and pay a multiple when served in time", () => {
        const game = createGame({ seed: 7 });
        placeAtBooth(game, "booth_1");
        const sales = recordSales(game);
        const orders: number[] = [];
        let left = 0;
        game.events.on("vipLeft", () => left++);
        game.events.on("vipArrived", ({ customerSlot, seconds }) => {
            const vip = game.world.customers.slots[customerSlot];
            if (vip) orders.push(vip.order.fish);
            expect(findVip(game)).toBe(vip);
            expect(seconds).toBe(VIP.timeLimit);
        });
        sell(game, 400, () => {
            const about = game.world.customers.slots.filter(
                (customer) => customer.vip && customer.phase !== "inactive",
            );
            expect(about.length).toBeLessThanOrEqual(1);
        });
        expect(orders.length).toBeGreaterThan(3);
        // Level 1 sells only fish: a VIP's order is just more of it.
        for (const order of orders) {
            expect(order).toBeGreaterThanOrEqual(VIP.minEach);
            expect(order).toBeLessThanOrEqual(BALANCE.customers.order.maxEach);
        }
        // The player serves at once, so no VIP runs out of time.
        expect(left).toBe(0);
        const vipSales = sales.filter((sale) => sale.vip);
        expect(vipSales.length).toBeGreaterThan(3);
        for (const sale of vipSales) {
            expect(sale.money - sale.tip).toBe(sale.quantity * 5 * VIP.payMultiplier);
        }
        // A treat, not the rule.
        expect(vipSales.length).toBeLessThan(sales.length * 0.25);
    });

    it("walk out once their time is up, unserved, from wherever they are", () => {
        const game = createGame({ seed: 7 });
        placeAtBooth(game, "booth_1");
        let sold = false;
        game.events.on("saleCompleted", () => (sold = true));
        for (let i = 0; i < 1000 && !sold; i++) sell(game, 0.05); // a first sale: VIPs may come
        placePlayer(game, AWAY); // and nobody serves anyone any more
        let left = 0;
        game.events.on("vipLeft", () => left++);
        let vipSales = 0;
        game.events.on("saleCompleted", ({ vip }) => {
            if (vip) vipSales++;
        });
        let vip = findVip(game);
        for (let i = 0; i < 4000 && !vip; i++) {
            advanceSeconds(game, 0.05);
            vip = findVip(game);
        }
        if (!vip) throw new Error("no VIP came");
        const deadline = vip.leaveBy;
        expect(deadline - game.world.time).toBeCloseTo(VIP.timeLimit, 1);
        expect(getVipSecondsLeft(game)).toBeGreaterThan(0);
        advanceSeconds(game, deadline - game.world.time - 0.2);
        expect(left).toBe(0);
        expect(vip.phase).not.toBe("leaving");
        advanceSeconds(game, 0.3);
        expect(left).toBe(1);
        expect(vip.phase).toBe("leaving");
        expect(getVipSecondsLeft(game)).toBeNull();
        expect(vipSales).toBe(0);
    });
});
