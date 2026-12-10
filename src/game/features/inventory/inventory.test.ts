import { describe, expect, it } from "vitest";
import { createGame } from "@/game/root/createGame";
import {
    addResource,
    getCount,
    getFreeSpace,
    removeResource,
    setCapacity,
    stepTransferStream,
    transferResource,
} from ".";

describe("inventory", () => {
    it("adds up to capacity and refuses overflow without changes", () => {
        const game = createGame();
        expect(addResource(game, "player", "fish", 10).ok).toBe(true);
        const result = addResource(game, "player", "fish", 1);
        expect(result).toEqual({ ok: false, reason: "full" });
        expect(getCount(game.store.getState(), "player", "fish")).toBe(10);
    });

    it("changes capacity but never below what it holds", () => {
        const game = createGame();
        addResource(game, "player", "fish", 6);
        expect(setCapacity(game, "player", 5)).toEqual({ ok: false, reason: "below_contents" });
        expect(setCapacity(game, "player", 2.5)).toEqual({ ok: false, reason: "invalid_amount" });
        expect(getFreeSpace(game.store.getState(), "player")).toBe(4);
        expect(setCapacity(game, "player", 30).ok).toBe(true);
        expect(getFreeSpace(game.store.getState(), "player")).toBe(24);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(6);
    });

    it("never goes negative", () => {
        const game = createGame();
        addResource(game, "player", "fish", 2);
        expect(removeResource(game, "player", "fish", 3)).toEqual({
            ok: false,
            reason: "insufficient",
        });
        expect(getCount(game.store.getState(), "player", "fish")).toBe(2);
    });

    it("rejects invalid amounts", () => {
        const game = createGame();
        expect(addResource(game, "player", "fish", 0).ok).toBe(false);
        expect(addResource(game, "player", "fish", 1.5).ok).toBe(false);
        expect(transferResource(game, "player", "storage", "fish", -1).ok).toBe(false);
    });

    it("transfers atomically and conserves the total", () => {
        const game = createGame();
        addResource(game, "player", "fish", 10);
        addResource(game, "booth:booth_1", "fish", 15);
        // Booth has 5 free; moving 6 must fail and change nothing.
        expect(transferResource(game, "player", "booth:booth_1", "fish", 6)).toEqual({
            ok: false,
            reason: "full",
        });
        const state = game.store.getState();
        expect(getCount(state, "player", "fish")).toBe(10);
        expect(getCount(state, "booth:booth_1", "fish")).toBe(15);

        expect(transferResource(game, "player", "booth:booth_1", "fish", 5).ok).toBe(true);
        const after = game.store.getState();
        expect(getCount(after, "player", "fish") + getCount(after, "booth:booth_1", "fish")).toBe(
            25,
        );
    });

    it("emits a transfer event per successful transfer", () => {
        const game = createGame();
        const seen: number[] = [];
        game.events.on("resourceTransferred", (e) => seen.push(e.amount));
        addResource(game, "player", "fish", 1);
        transferResource(game, "player", "storage", "fish", 1);
        transferResource(game, "player", "storage", "fish", 1);
        expect(seen).toEqual([1]);
    });

    it("streams one unit per interval and stops when blocked", () => {
        const game = createGame();
        addResource(game, "player", "fish", 3);
        let timer = 0;
        let moved = 0;
        for (let i = 0; i < 20; i++) {
            const result = stepTransferStream(game, timer, 0.05, 0.1, "player", "storage", "fish");
            timer = result.timer;
            moved += result.moved;
        }
        expect(moved).toBe(3);
        expect(getCount(game.store.getState(), "storage", "fish")).toBe(3);
        expect(getCount(game.store.getState(), "player", "fish")).toBe(0);
    });
});
