import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { CASH_PILES } from "@/game/content/cashPiles";
import { isPurchaseAvailable } from "@/game/features/purchases";
import { createGame } from "@/game/root/createGame";
import { advanceSeconds, AWAY, placePlayer } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { collectCash, depositCash, getFullestPile, getPileCash, getUncollectedCash } from ".";

const PILE = "booth_1";
const AT_PILE = CASH_PILES[PILE].position;

/** Wallet plus every pile: what has been earned and not spent. */
function moneyInGame(game: Game): number {
    const state = game.store.getState();
    return state.economy.money + getUncollectedCash(state);
}

describe("cash piles", () => {
    it("hold earnings outside the wallet but count them as income", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        expect(depositCash(game, PILE, 15).ok).toBe(true);
        expect(depositCash(game, PILE, 10).ok).toBe(true);
        const state = game.store.getState();
        expect(getPileCash(state, PILE)).toBe(25);
        expect(state.economy.money).toBe(0);
        expect(state.economy.totalEarned).toBe(25);
        // The first sale unlocks hiring even before the money is collected.
        expect(isPurchaseAvailable(state, "fisherman_1")).toBe(true);
    });

    it("reject amounts that aren't positive whole dollars", () => {
        const game = createGame();
        expect(depositCash(game, PILE, 0)).toEqual({ ok: false, reason: "invalid_amount" });
        expect(depositCash(game, PILE, 2.5)).toEqual({ ok: false, reason: "invalid_amount" });
        depositCash(game, PILE, 5);
        expect(collectCash(game, PILE, 6)).toEqual({ ok: false, reason: "insufficient_cash" });
        expect(collectCash(game, PILE, -1)).toEqual({ ok: false, reason: "invalid_amount" });
        expect(moneyInGame(game)).toBe(5);
    });

    it("know which pile holds the most (the first on a tie), or none when all are empty", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        expect(getFullestPile(game.store.getState())).toBeNull();
        depositCash(game, "booth_2", 20);
        depositCash(game, "booth_3", 20);
        expect(getFullestPile(game.store.getState())).toBe("booth_2");
        depositCash(game, "booth_1", 25);
        expect(getFullestPile(game.store.getState())).toBe("booth_1");
    });

    it("never expire and keep growing while nobody collects them", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        depositCash(game, PILE, 40);
        advanceSeconds(game, 600);
        depositCash(game, PILE, 5);
        expect(getPileCash(game.store.getState(), PILE)).toBe(45);
    });

    it("move into the wallet when the player walks in, emptying gradually", () => {
        const game = createGame();
        placePlayer(game, AWAY);
        depositCash(game, PILE, 100);
        const collected: number[] = [];
        game.events.on("cashCollected", ({ amount }) => collected.push(amount));

        placePlayer(game, AT_PILE);
        advanceSeconds(game, 0.1);
        const partway = game.store.getState();
        expect(getPileCash(partway, PILE)).toBeGreaterThan(0);
        expect(partway.economy.money).toBeGreaterThan(0);
        expect(partway.economy.money + getPileCash(partway, PILE)).toBe(100);

        advanceSeconds(game, BALANCE.cash.collectSeconds.max);
        const state = game.store.getState();
        expect(getPileCash(state, PILE)).toBe(0);
        expect(state.economy.money).toBe(100);
        expect(state.economy.totalEarned).toBe(100); // collecting is not new income
        expect(collected.length).toBeGreaterThan(5);
        expect(collected.reduce((sum, n) => sum + n, 0)).toBe(100);
    });

    it("collect only within the radius", () => {
        const game = createGame();
        depositCash(game, PILE, 30);
        const radius = BALANCE.cash.collectRadius;
        placePlayer(game, { x: AT_PILE.x + radius + 0.2, z: AT_PILE.z });
        advanceSeconds(game, 2);
        expect(getPileCash(game.store.getState(), PILE)).toBe(30);
        placePlayer(game, { x: AT_PILE.x + radius - 0.2, z: AT_PILE.z });
        advanceSeconds(game, 2);
        expect(getPileCash(game.store.getState(), PILE)).toBe(0);
    });

    it("finish a started collection even if the player runs straight through", () => {
        const game = createGame();
        depositCash(game, PILE, 300);
        placePlayer(game, AT_PILE);
        advanceSeconds(game, 0.05); // one step inside the radius
        placePlayer(game, AWAY);
        depositCash(game, PILE, 20); // arrives mid-collection: waits for the next visit
        advanceSeconds(game, BALANCE.cash.collectSeconds.max + 0.1);
        const state = game.store.getState();
        expect(state.economy.money).toBe(300);
        expect(getPileCash(state, PILE)).toBe(20);
    });

    it("take longer to empty when they are bigger, within the limits", () => {
        const secondsToEmpty = (amount: number) => {
            const game = createGame();
            depositCash(game, PILE, amount);
            placePlayer(game, AT_PILE);
            let steps = 0;
            while (getPileCash(game.store.getState(), PILE) > 0) {
                advanceSeconds(game, 0.05);
                steps++;
            }
            return steps * 0.05;
        };
        const small = secondsToEmpty(10);
        const big = secondsToEmpty(500);
        const huge = secondsToEmpty(100_000);
        expect(small).toBeLessThan(big);
        expect(big).toBeLessThanOrEqual(BALANCE.cash.collectSeconds.max + 0.05);
        expect(huge).toBeLessThanOrEqual(BALANCE.cash.collectSeconds.max + 0.05);
    });

    it("never create or lose money while customers pay and the player collects", () => {
        const game = createGame({ seed: 3 });
        let deposited = 0;
        game.events.on("cashDeposited", ({ amount }) => (deposited += amount));
        // Alternate between standing on the pile and away from it while deposits arrive.
        for (let i = 0; i < 40; i++) {
            depositCash(game, PILE, 5 + (i % 3) * 5);
            placePlayer(game, i % 2 === 0 ? AT_PILE : AWAY);
            advanceSeconds(game, 0.35);
            expect(moneyInGame(game)).toBe(deposited);
        }
        expect(game.store.getState().economy.totalEarned).toBe(deposited);
    });
});
