import { describe, expect, it } from "vitest";
import { STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { addResource, getCount, getFreeSpaceFor } from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { createGame, stepGame } from "@/game/root/createGame";
import { advanceSeconds, reachLevel2 } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { getWorkerEntity, getWorkerStatus, hireWorker } from ".";

function levelTwo(): Game {
    const game = createGame();
    reachLevel2(game);
    return game;
}

const logsIn = (game: Game, inventory: "storage" | "worker:lumberjack_1") =>
    getCount(game.store.getState(), inventory, "log");

/** Fills the wood yard's log pile to the brim. */
function fillYard(game: Game): void {
    addResource(
        game,
        STORAGE_INVENTORY,
        "log",
        getFreeSpaceFor(game.store.getState(), STORAGE_INVENTORY, "log"),
    );
}

describe("lumberjack", () => {
    it("chops trees out in the forest and brings the logs to the wood yard", () => {
        const game = levelTwo();
        hireWorker(game, "lumberjack_1");
        advanceSeconds(game, 90);
        expect(logsIn(game, "storage")).toBeGreaterThanOrEqual(6);
    });

    it("rests at the camp while the yard has no room for logs, then goes back to work", () => {
        const game = levelTwo();
        fillYard(game);
        hireWorker(game, "lumberjack_1");
        advanceSeconds(game, 30);
        const worker = getWorkerEntity(game, "lumberjack_1");
        expect(worker?.phase).toBe("resting");
        const spot = MAP.lumberCamp.restSpots[0];
        expect(
            Math.hypot((worker?.x ?? 0) - (spot?.x ?? 0), (worker?.z ?? 0) - (spot?.z ?? 0)),
        ).toBeLessThan(0.3);
        expect(getWorkerStatus(game, "lumberjack_1")).toBe("storageFull");

        // Make room: off to the forest again.
        game.store.setState((s) => ({
            inventories: {
                ...s.inventories,
                storage: {
                    ...s.inventories.storage,
                    items: { ...s.inventories.storage.items, log: 0 },
                },
            },
        }));
        advanceSeconds(game, 0.2);
        expect(getWorkerEntity(game, "lumberjack_1")?.phase).toBe("walkingToTree");
        expect(getWorkerStatus(game, "lumberjack_1")).toBeNull();
        advanceSeconds(game, 90);
        expect(logsIn(game, "storage")).toBeGreaterThan(0);
    });

    it("stops chopping and rests with its logs once the yard fills while it is out", () => {
        const game = levelTwo();
        hireWorker(game, "lumberjack_1");
        // Out until it fells its first tree.
        for (let i = 0; i < 2000 && logsIn(game, "worker:lumberjack_1") === 0; i++) {
            stepGame(game, STEP_SECONDS);
        }
        expect(logsIn(game, "worker:lumberjack_1")).toBeGreaterThan(0);
        fillYard(game);
        advanceSeconds(game, 60);
        expect(getWorkerEntity(game, "lumberjack_1")?.phase).toBe("resting");
        expect(logsIn(game, "worker:lumberjack_1")).toBeGreaterThan(0);
    });

    it("never has two lumberjacks on the same tree", () => {
        const game = levelTwo();
        hireWorker(game, "lumberjack_1");
        hireWorker(game, "lumberjack_2");
        let bothOut = 0;
        for (let i = 0; i < 120 / STEP_SECONDS; i++) {
            stepGame(game, STEP_SECONDS);
            const a = getWorkerEntity(game, "lumberjack_1");
            const b = getWorkerEntity(game, "lumberjack_2");
            if (a?.kind !== "chopper" || b?.kind !== "chopper") throw new Error("not choppers");
            if (a.tree >= 0 && b.tree >= 0) {
                bothOut++;
                expect(a.tree).not.toBe(b.tree);
            }
        }
        expect(bothOut).toBeGreaterThan(0);
    });
});
