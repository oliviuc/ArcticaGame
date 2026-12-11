import { describe, expect, it } from "vitest";
import { createGame } from "@/game/root/createGame";
import {
    acceptsResource,
    addResource,
    convertResource,
    getCount,
    getFreeSpace,
    getFreeSpaceFor,
    removeResource,
    setCapacity,
    setLimits,
    stepTransferAnyStream,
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

    it("keeps each resource of a limited inventory within its own limit", () => {
        const game = createGame();
        const state = () => game.store.getState();
        // At map level 1 the storage keeps only fish.
        expect(acceptsResource(state(), "storage", "fish")).toBe(true);
        expect(acceptsResource(state(), "storage", "log")).toBe(false);
        expect(addResource(game, "storage", "log", 1)).toEqual({ ok: false, reason: "full" });

        expect(setLimits(game, "storage", { fish: 100, log: 3 }).ok).toBe(true);
        expect(state().inventories.storage.capacity).toBe(103);
        expect(addResource(game, "storage", "log", 3).ok).toBe(true);
        expect(getFreeSpaceFor(state(), "storage", "log")).toBe(0);
        expect(getFreeSpaceFor(state(), "storage", "fish")).toBe(100);
        expect(addResource(game, "storage", "log", 1)).toEqual({ ok: false, reason: "full" });
        expect(getCount(state(), "storage", "log")).toBe(3);
    });

    it("never lowers a limit below what is held", () => {
        const game = createGame();
        setLimits(game, "storage", { fish: 100, log: 10 });
        addResource(game, "storage", "log", 5);
        expect(setLimits(game, "storage", { fish: 100, log: 4 })).toEqual({
            ok: false,
            reason: "below_contents",
        });
        expect(setLimits(game, "storage", { fish: 100 })).toEqual({
            ok: false,
            reason: "below_contents",
        });
        expect(game.store.getState().inventories.storage.limits).toEqual({ fish: 100, log: 10 });
    });

    it("converts atomically: all of the input into all of the output, or nothing", () => {
        const game = createGame();
        const state = () => game.store.getState();
        addResource(game, "sawmill:logs", "log", 2);
        expect(
            convertResource(game, "sawmill:logs", "log", 1, "sawmill:planks", "plank", 2),
        ).toEqual({ ok: true });
        expect(getCount(state(), "sawmill:logs", "log")).toBe(1);
        expect(getCount(state(), "sawmill:planks", "plank")).toBe(2);

        // The planks plate is nearly full: nothing is sawn and the log stays.
        addResource(game, "sawmill:planks", "plank", getFreeSpace(state(), "sawmill:planks") - 1);
        expect(
            convertResource(game, "sawmill:logs", "log", 1, "sawmill:planks", "plank", 2),
        ).toEqual({ ok: false, reason: "full" });
        expect(getCount(state(), "sawmill:logs", "log")).toBe(1);
    });

    it("unloads a mixed bag one unit at a time, skipping what the target doesn't take", () => {
        const game = createGame();
        const state = () => game.store.getState();
        addResource(game, "player", "fish", 2);
        addResource(game, "player", "log", 2);
        let timer = 0;
        let blocked = null;
        for (let i = 0; i < 20; i++) {
            const result = stepTransferAnyStream(game, timer, 0.05, 0.1, "player", "storage");
            timer = result.timer;
            blocked = result.blocked ?? blocked;
        }
        // Level 1's storage keeps no logs: they stay in the bag.
        expect(getCount(state(), "storage", "fish")).toBe(2);
        expect(getCount(state(), "player", "log")).toBe(2);
        expect(blocked).toBe("full");
    });
});
