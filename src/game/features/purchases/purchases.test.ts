import { describe, expect, it } from "vitest";
import { PURCHASES } from "@/game/content/purchases";
import { earnMoney } from "@/game/features/economy";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer } from "@/game/root/simulate";
import { getPaid, isPurchaseAvailable, payTowardsPurchase } from ".";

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

    it("drains money while the player stands on a pad", () => {
        const game = gameAfterFirstSale(1000);
        placePlayer(game, PURCHASES.fisherman_1.position);
        advanceSeconds(game, 0.2);
        expect(getPaid(game.store.getState(), "fisherman_1")).toBe(0); // start delay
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
        expect(payTowardsPurchase(game, "booth_2", 150).ok).toBe(true);
        expect(game.store.getState().marketplace.built).toContain("booth_2");
    });
});
