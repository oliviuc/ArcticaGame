import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { PURCHASES } from "@/game/content/purchases";
import { earnMoney } from "@/game/features/economy";
import { setMoveIntent } from "@/game/features/player";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer, reachLevel2 } from "@/game/root/simulate";
import { getPaid, getPurchaseHold, isPurchaseAvailable, payTowardsPurchase } from ".";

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

    it("building a booth makes it usable immediately", () => {
        const game = gameAfterFirstSale(1000);
        payTowardsPurchase(game, "fisherman_1", 50);
        expect(payTowardsPurchase(game, "booth_2", PURCHASES.booth_2.cost).ok).toBe(true);
        expect(game.store.getState().marketplace.built).toContain("booth_2");
    });

    it("offers a third and a fourth market counter only once the map has grown, one after another", () => {
        const game = gameAfterFirstSale(1000);
        payTowardsPurchase(game, "fisherman_1", 50);
        expect(isPurchaseAvailable(game.store.getState(), "booth_3")).toBe(false);
        reachLevel2(game);
        expect(isPurchaseAvailable(game.store.getState(), "booth_3")).toBe(false);
        earnMoney(game, 2000);
        payTowardsPurchase(game, "booth_2", PURCHASES.booth_2.cost);
        expect(isPurchaseAvailable(game.store.getState(), "booth_3")).toBe(true);
        expect(payTowardsPurchase(game, "booth_3", PURCHASES.booth_3.cost).ok).toBe(true);
        expect(game.store.getState().marketplace.built).toEqual(["booth_1", "booth_2", "booth_3"]);
        expect(isPurchaseAvailable(game.store.getState(), "booth_4")).toBe(true);
        earnMoney(game, 2000);
        expect(payTowardsPurchase(game, "booth_4", PURCHASES.booth_4.cost).ok).toBe(true);
        expect(game.store.getState().marketplace.built).toHaveLength(4);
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
        expect(payTowardsPurchase(game, "booth_2", 400).ok).toBe(true);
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
                PURCHASES.booth_2.cost -
                PURCHASES.salesperson_1.cost -
                PURCHASES.salesperson_2.cost,
        );
    });

    it("pays at another pad right after a purchase", () => {
        const game = gameAfterFirstSale(1000);
        placePlayer(game, PURCHASES.fisherman_1.position);
        advanceSeconds(game, 6);
        placePlayer(game, PURCHASES.booth_2.position); // no step in between
        advanceSeconds(game, 4);
        expect(game.store.getState().marketplace.built).toContain("booth_2");
    });
});
