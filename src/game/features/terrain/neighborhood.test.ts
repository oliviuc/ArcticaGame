import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { COTTAGES } from "@/game/content/neighborhood";
import { PURCHASE_IDS, purchasePosition } from "@/game/content/purchases";
import { createMover } from "@/game/core/movement/mover";
import { createGame } from "@/game/root/createGame";
import { hireWorker } from "@/game/features/staff";
import { advanceSeconds, reachCannery } from "@/game/root/simulate";
import { constrainToTerrain } from "./terrain";

describe("village streets", () => {
    it("leaves every active purchase and both workshop entrances accessible", () => {
        const game = createGame();
        reachCannery(game);
        const check = (point: { x: number; z: number }, name: string) => {
            const m = createMover(point.x, point.z);
            constrainToTerrain(game, m, BALANCE.player.radius);
            expect(m.x, name).toBeCloseTo(point.x);
            expect(m.z, name).toBeCloseTo(point.z);
        };
        for (const id of PURCHASE_IDS) {
            if (id !== "house_level_2") check(purchasePosition(2, id), id);
        }
        for (const id of ["grill", "cannery"] as const) {
            check(MAP[id].dropPad, id);
            check(MAP[id].takePad, id);
        }
        for (const home of COTTAGES) check({ x: home.x, z: home.lane }, "door " + home.x);
    });
    it("keeps staff on clear routes around cottage walls", () => {
        const game = createGame();
        reachCannery(game);
        for (const id of [
            "hunter_1",
            "hunter_2",
            "hunter_3",
            "lumberjack_1",
            "miner_1",
            "salesperson_1",
            "fisherman_2",
        ] as const) {
            expect(hireWorker(game, id).ok).toBe(true);
        }
        const intersected = new Set<string>();
        for (let i = 0; i < 1200; i++) {
            advanceSeconds(game, 0.05);
            for (const worker of game.world.staff.workers) {
                for (const c of COTTAGES) {
                    if (
                        Math.abs(worker.x - c.x) < c.width / 2 + 0.3 &&
                        Math.abs(worker.z - c.z) < c.depth / 2 + 0.3
                    ) {
                        intersected.add(worker.id + " near " + c.x);
                    }
                }
            }
        }
        expect([...intersected]).toEqual([]);
    });

    it("keeps the cottage walls solid", () => {
        const game = createGame();
        reachCannery(game);
        for (const home of COTTAGES) {
            const m = createMover(home.x, home.z);
            constrainToTerrain(game, m, BALANCE.player.radius);
            expect(Math.abs(m.z - home.z)).toBeGreaterThanOrEqual(home.depth / 2);
        }
    });
});
