import { describe, expect, it } from "vitest";
import { PRODUCTIONS } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { MAP_LEVELS } from "@/game/content/mapLevels";
import { QUARRY } from "@/game/content/wilds";
import { addResource, getCount, getLimit, removeResource } from "@/game/features/inventory";
import { getRocks } from "@/game/features/mining";
import { createGame } from "@/game/root/createGame";
import { WORKER_TYPES } from "@/game/content/workers";
import { advanceSeconds, AWAY, placePlayer, reachCannery, reachGrill } from "@/game/root/simulate";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import { getWorkerEntity, getWorkerStatus, hireWorker } from "@/game/features/staff";

const count = (game: Game, inventory: InventoryId, resource: Parameters<typeof getCount>[2]) =>
    getCount(game.store.getState(), inventory, resource);

/** Steps the game for `seconds`, calling `each` after every 0.05 s. */
function watch(game: Game, seconds: number, each: () => void): void {
    for (let t = 0; t < seconds; t += 0.05) {
        advanceSeconds(game, 0.05);
        each();
    }
}

describe("hunter", () => {
    it("goes out to the forest, clubs bears until the bag is full and brings the meat to the grill", () => {
        const game = createGame();
        reachGrill(game);
        placePlayer(game, AWAY);
        hireWorker(game, "hunter_1");
        let inWoods = false;
        let knockouts = 0;
        game.events.on("bearKnockedOut", (e) => {
            if (e.inventory === "worker:hunter_1") knockouts++;
        });
        watch(game, 60, () => {
            const worker = getWorkerEntity(game, "hunter_1");
            if (!worker) return;
            if (worker.x > 31) inWoods = true;
        });
        expect(inWoods).toBe(true);
        expect(knockouts).toBeGreaterThanOrEqual(3);
        // The grill cooks what they bring by itself.
        const brought = count(game, "building:grill", "meat") + count(game, "storage", "steak");
        expect(brought).toBeGreaterThanOrEqual(5);
    });

    it("waits beside a full basket, then unloads once the grill cooks again", () => {
        const game = createGame();
        reachGrill(game);
        placePlayer(game, AWAY);
        // No room for steaks: the grill stands still and its basket stays full.
        const steaks = getLimit(game.store.getState(), "storage", "steak");
        addResource(game, "storage", "steak", steaks);
        addResource(game, "building:grill", "meat", PRODUCTIONS.grill.hopper);
        hireWorker(game, "hunter_1");
        advanceSeconds(game, 60);
        const worker = getWorkerEntity(game, "hunter_1");
        expect(worker?.phase).toBe("waitingAtHopper");
        expect(getWorkerStatus(game, "hunter_1")).toBe("storageFull");
        expect(count(game, "worker:hunter_1", "meat")).toBeGreaterThan(0);
        // Steaks sold: the grill cooks by itself and takes meat off the basket.
        removeResource(game, "storage", "steak", steaks);
        advanceSeconds(game, 20);
        expect(getWorkerStatus(game, "hunter_1")).toBeNull();
    });
});

describe("miner", () => {
    it("mines the quarry's rocks and brings the metal to the cannery", () => {
        const game = createGame();
        reachCannery(game);
        placePlayer(game, AWAY);
        hireWorker(game, "miner_1");
        const hitRocks = new Set<number>();
        game.events.on("rockHit", (e) => {
            if (e.inventory === "worker:miner_1") hitRocks.add(e.rock);
        });
        advanceSeconds(game, 70);
        expect(count(game, "building:cannery", "metal")).toBeGreaterThanOrEqual(6);
        // Only rocks in the quarry.
        const rocks = getRocks(game);
        for (const rock of hitRocks) {
            const at = rocks[rock];
            if (!at) throw new Error("no rock");
            expect(Math.hypot(at.x - QUARRY.center.x, at.z - QUARRY.center.z)).toBeLessThan(
                QUARRY.radius,
            );
        }
        expect(hitRocks.size).toBeGreaterThanOrEqual(2);
    });
});

describe("machines", () => {
    it("the grill cooks its basket's meat by itself, with nobody there", () => {
        const game = createGame();
        reachGrill(game);
        placePlayer(game, AWAY);
        addResource(game, "building:grill", "meat", 10);
        advanceSeconds(game, 10 * PRODUCTIONS.grill.seconds + 1);
        expect(count(game, "storage", "steak")).toBe(10);
        expect(count(game, "building:grill", "meat")).toBe(0);
    });

    it("the cannery cans its crate's fish with its bin's metal by itself", () => {
        const game = createGame();
        reachCannery(game);
        placePlayer(game, AWAY);
        addResource(game, "building:cannery", "metal", 8);
        addResource(game, "building:cannery", "fish", 5);
        advanceSeconds(game, 8 * PRODUCTIONS.cannery.seconds + 1);
        expect(count(game, "storage", "can")).toBe(5);
        expect(count(game, "building:cannery", "metal")).toBe(3);
        expect(count(game, "building:cannery", "fish")).toBe(0);
    });
});

describe("fisherman at the cannery", () => {
    it("takes a full bag to the fish crate while it runs low, else to the basket", () => {
        const game = createGame();
        reachCannery(game);
        placePlayer(game, AWAY);
        hireWorker(game, "fisherman_2");
        // No metal: nothing is canned, so the crate only fills.
        advanceSeconds(game, 60);
        const bag = WORKER_TYPES.fisherman.capacity;
        expect(count(game, "building:cannery", "fish")).toBeGreaterThanOrEqual(bag);
        expect(count(game, "storage", "fish")).toBe(0);
        // Bag after bag until it holds more than they top it up at; then the basket gets them.
        advanceSeconds(game, 240);
        const crate = count(game, "building:cannery", "fish");
        expect(crate).toBeGreaterThan(WORKER_TYPES.fisherman.feedCanneryBelow);
        expect(crate).toBeLessThanOrEqual(PRODUCTIONS.cannery.hopper);
        expect(count(game, "storage", "fish")).toBeGreaterThan(0);
        advanceSeconds(game, 60);
        expect(count(game, "building:cannery", "fish")).toBe(crate);
    });

    it("keeps to the basket before the cannery stands", () => {
        const game = createGame();
        reachGrill(game);
        placePlayer(game, AWAY);
        hireWorker(game, "fisherman_2");
        advanceSeconds(game, 60);
        expect(count(game, "building:cannery", "fish")).toBe(0);
        expect(count(game, "storage", "fish")).toBeGreaterThanOrEqual(
            WORKER_TYPES.fisherman.capacity,
        );
    });
});

describe("salesperson at level 2", () => {
    it("fetches steaks from the grill's table and cans from the cannery's pallet, round the house and the square", () => {
        const game = createGame({ seed: 5 });
        reachCannery(game);
        placePlayer(game, AWAY);
        addResource(game, "storage", "steak", 30);
        addResource(game, "storage", "can", 30);
        // Customers ask for a mix: whatever they want is somewhere in the storage.
        addResource(game, "storage", "fish", 30);
        addResource(game, "storage", "log", 30);
        hireWorker(game, "salesperson_1");
        const house = MAP_LEVELS[2].house;
        const plaza = MAP_LEVELS[2].plaza;
        const loadedAt = new Set<string>();
        let throughHouse = false;
        let acrossSquare = false;
        watch(game, 240, () => {
            const worker = getWorkerEntity(game, "salesperson_1");
            if (!worker) return;
            if (
                Math.abs(worker.x - house.center.x) < house.halfWidth &&
                Math.abs(worker.z - house.center.z) < house.halfDepth
            )
                throughHouse = true;
            if (
                plaza &&
                Math.hypot(worker.x - plaza.center.x, worker.z - plaza.center.z) < plaza.radius
            )
                acrossSquare = true;
            if (worker.phase !== "collecting") return;
            if (Math.hypot(worker.x - MAP.grill.output.x, worker.z - MAP.grill.output.z) < 3)
                loadedAt.add("grill");
            if (Math.hypot(worker.x - MAP.cannery.output.x, worker.z - MAP.cannery.output.z) < 3)
                loadedAt.add("cannery");
        });
        expect([...loadedAt].sort()).toEqual(["cannery", "grill"]);
        expect(throughHouse).toBe(false);
        expect(acrossSquare).toBe(false);
        expect(count(game, "storage", "steak")).toBeLessThan(30);
        expect(count(game, "storage", "can")).toBeLessThan(30);
    });
});
