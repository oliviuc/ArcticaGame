import { describe, expect, it } from "vitest";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { getTreeChops, isTreeChopActive } from "@/game/features/gathering";
import { findNearestStandingTree } from "@/game/features/terrain";
import { addResource, getCount, getFreeSpaceFor } from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { createGame, stepGame } from "@/game/root/createGame";
import { advanceSeconds, placePlayer, reachLumberYard } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import { getWorkerEntity, getWorkerStatus, hireWorker } from "@/game/features/staff";

function levelTwo(): Game {
    const game = createGame();
    reachLumberYard(game);
    return game;
}

const LUMBERJACKS = ["lumberjack_1", "lumberjack_2", "lumberjack_3"] as const;

const logsIn = (game: Game, inventory: "storage" | "worker:lumberjack_1") =>
    getCount(game.store.getState(), inventory, "log");

/** Fills the log crib to the brim. */
function fillYard(game: Game): void {
    addResource(
        game,
        STORAGE_INVENTORY,
        "log",
        getFreeSpaceFor(game.store.getState(), STORAGE_INVENTORY, "log"),
    );
}

describe("lumberjack", () => {
    it("chops one tree of a cluster at a time, then heads back in through the gate", () => {
        const game = levelTwo();
        hireWorker(game, "lumberjack_1");
        const worker = getWorkerEntity(game, "lumberjack_1");
        if (worker?.kind !== "chopper") throw new Error("not a chopper");
        expect(worker.inForest).toBe(false);
        // A gap in a cluster of four pines east of the north gate.
        worker.x = 1.25;
        worker.z = -29.05;
        worker.phase = "chopping";
        worker.tree = findNearestStandingTree(game, worker.x, worker.z);
        advanceSeconds(game, STEP_SECONDS);
        expect(worker.inForest).toBe(true);
        const cuts = getTreeChops(game).filter((c) => isTreeChopActive(game, c));
        expect(cuts).toHaveLength(1);
        expect(cuts[0]?.inventory).toBe("worker:lumberjack_1");
        expect(cuts[0]?.tree).toBe(worker.tree);
        advanceSeconds(game, BALANCE.forest.chopSeconds - STEP_SECONDS);
        expect(logsIn(game, "worker:lumberjack_1")).toBe(BALANCE.forest.logsPerTree);
        for (let i = 0; i < 800 && worker.inForest; i++) stepGame(game, STEP_SECONDS);
        expect(worker.inForest).toBe(false);
        expect(worker.phase).toBe("walkingToStorage");
    });

    it("never counts the same trunk twice when a lumberjack and the player chop it together", () => {
        const game = levelTwo();
        hireWorker(game, "lumberjack_1");
        const worker = getWorkerEntity(game, "lumberjack_1");
        if (worker?.kind !== "chopper") throw new Error("not a chopper");
        worker.x = 1.25;
        worker.z = -29.05;
        worker.phase = "chopping";
        worker.tree = findNearestStandingTree(game, worker.x, worker.z);
        placePlayer(game, worker);
        const felled: number[] = [];
        game.events.on("treeFelled", (e) => felled.push(e.tree));
        const tree = worker.tree;
        advanceSeconds(game, BALANCE.forest.chopSeconds - STEP_SECONDS);
        expect(felled).toHaveLength(0);
        advanceSeconds(game, STEP_SECONDS);
        // The player's swing takes every tree in reach; the shared one falls once, to them.
        expect(felled.filter((t) => t === tree)).toEqual([tree]);
        expect(new Set(felled).size).toBe(felled.length);
        expect(logsIn(game, "worker:lumberjack_1")).toBe(0);
        expect(game.world.gathering.droppedLogs).toHaveLength(
            felled.length * BALANCE.forest.logsPerTree,
        );
    });

    it("chops trees out in the forest and brings the logs to the log crib", () => {
        const game = levelTwo();
        hireWorker(game, "lumberjack_1");
        advanceSeconds(game, 90);
        expect(logsIn(game, "storage")).toBeGreaterThanOrEqual(6);
    });

    it("rests at the camp while the crib has no room for logs, then goes back to work", () => {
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

    it("stops chopping and rests with its logs once the crib fills while it is out", () => {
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

    it("fills its bag with 10 logs, 2 from each tree, then unloads them all into the crib", () => {
        const game = levelTwo();
        hireWorker(game, "lumberjack_1");
        const bag: number[] = [];
        for (let i = 0; i < 300 / STEP_SECONDS && logsIn(game, "storage") < 10; i++) {
            stepGame(game, STEP_SECONDS);
            const carried = logsIn(game, "worker:lumberjack_1");
            if (carried !== bag[bag.length - 1]) bag.push(carried);
        }
        // Two logs a tree, until the bag is full; then every log goes into the crib.
        expect(bag.slice(0, 6)).toEqual([0, 2, 4, 6, 8, 10]);
        expect(logsIn(game, "storage")).toBe(10);
        expect(logsIn(game, "worker:lumberjack_1")).toBe(0);
    });

    it("seats each of three lumberjacks on their own log by the fire while the crib is full", () => {
        const game = levelTwo();
        fillYard(game);
        for (const id of LUMBERJACKS) hireWorker(game, id);
        advanceSeconds(game, 40);
        LUMBERJACKS.forEach((id, seat) => {
            const worker = getWorkerEntity(game, id);
            const spot = MAP.lumberCamp.restSpots[seat];
            expect(worker?.phase).toBe("resting");
            expect(
                Math.hypot((worker?.x ?? 0) - (spot?.x ?? 0), (worker?.z ?? 0) - (spot?.z ?? 0)),
            ).toBeLessThan(0.3);
        });
    });

    it("never has two of the three lumberjacks on the same tree", () => {
        const game = levelTwo();
        for (const id of LUMBERJACKS) hireWorker(game, id);
        let allOut = 0;
        for (let i = 0; i < 120 / STEP_SECONDS; i++) {
            stepGame(game, STEP_SECONDS);
            const trees = LUMBERJACKS.map((id) => {
                const worker = getWorkerEntity(game, id);
                if (worker?.kind !== "chopper") throw new Error("not a chopper");
                return worker.tree;
            });
            const targeted = trees.filter((tree) => tree >= 0);
            expect(new Set(targeted).size).toBe(targeted.length);
            if (targeted.length === LUMBERJACKS.length) allOut++;
        }
        expect(allOut).toBeGreaterThan(0);
    });
});
