import { describe, expect, it } from "vitest";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { purchasePosition } from "@/game/content/purchases";
import { MAP_LEVELS } from "@/game/content/mapLevels";
import { WORKER_TYPES, WORKERS } from "@/game/content/workers";
import { addResource, getCount } from "@/game/features/inventory";
import { getBoothPoints, upgradeMarket } from "@/game/features/marketplace";
import { createGame } from "@/game/root/createGame";
import {
    advanceSeconds,
    fishIn,
    placePlayer,
    reachLevel2,
    reachLumberYard,
} from "@/game/root/simulate";
import {
    getGathererCatchProgress,
    getWorkerEntity,
    getWorkerStatus,
    hireWorker,
    isHirePadOccupied,
} from "@/game/features/staff";

describe("worker arrivals", () => {
    it.each([
        ["salesperson_1", 1],
        ["salesperson_2", 2],
        ["lumberjack_1", 2],
        ["hunter_1", 2],
        ["miner_1", 2],
    ] as const)("%s lands once at their hire pad and then goes to work", (worker, level) => {
        const game = createGame();
        if (level === 2) reachLevel2(game);
        const pad = purchasePosition(level, worker);
        const events: string[] = [];
        game.events.on("workerArriving", (event) => {
            expect(event).toEqual({ worker, ...pad });
            events.push("arriving");
        });
        game.events.on("workerLanded", (event) => {
            expect(event).toEqual({ worker, ...pad });
            events.push("landed");
        });
        hireWorker(game, worker);
        expect(events).toEqual(["arriving"]);
        expect(getWorkerEntity(game, worker)).toMatchObject({ ...pad, phase: "arriving" });
        expect(isHirePadOccupied(game, pad)).toBe(true);
        advanceSeconds(game, BALANCE.hiring.landSeconds + 0.1);
        expect(events).toEqual(["arriving", "landed"]);
        expect(getWorkerEntity(game, worker)).toMatchObject({ ...pad, phase: "arriving" });
        advanceSeconds(game, BALANCE.hiring.arrivalSeconds);
        expect(events).toEqual(["arriving", "landed"]);
        expect(isHirePadOccupied(game, pad)).toBe(false);
        expect(getWorkerEntity(game, worker)?.phase).not.toBe("arriving");
    });
});

describe("fisherman", () => {
    it("walks out, fishes until full, and delivers to storage", () => {
        const game = createGame();
        hireWorker(game, "fisherman_1");
        advanceSeconds(game, 40);
        expect(fishIn(game, "storage")).toBeGreaterThanOrEqual(10);
        advanceSeconds(game, 60);
        expect(fishIn(game, "storage")).toBeGreaterThanOrEqual(30);
    });

    it("drops in at the hire stop, lands, then sets off for their dock", () => {
        const game = createGame();
        const events: string[] = [];
        game.events.on("workerArriving", () => events.push("arriving"));
        game.events.on("workerLanded", () => events.push("landed"));
        const { landSeconds, arrivalSeconds } = BALANCE.hiring;

        hireWorker(game, "fisherman_1");
        expect(events).toEqual(["arriving"]);
        const worker = getWorkerEntity(game, "fisherman_1");
        expect(worker).toMatchObject({ ...MAP.fisherStop.pad, phase: "arriving" });

        advanceSeconds(game, landSeconds - 0.1);
        expect(events).toEqual(["arriving"]);
        advanceSeconds(game, 0.2);
        expect(events).toEqual(["arriving", "landed"]);

        advanceSeconds(game, arrivalSeconds - landSeconds - 0.2);
        expect(worker).toMatchObject({ ...MAP.fisherStop.pad, phase: "arriving" });
        advanceSeconds(game, 0.3);
        expect(worker?.phase).toBe("walkingToSpot");
        advanceSeconds(game, 6);
        expect(worker).toMatchObject({ ...GATHER_SPOTS.dock_3.position, phase: "gathering" });
        expect(events).toEqual(["arriving", "landed"]);
    });

    it("shoves a player standing on the hire stop clear as they land", () => {
        const game = createGame();
        const { pad } = MAP.fisherStop;
        const away = () => Math.hypot(game.world.player.x - pad.x, game.world.player.z - pad.z);
        placePlayer(game, pad);
        hireWorker(game, "fisherman_1");
        advanceSeconds(game, BALANCE.hiring.landSeconds - 0.1);
        expect(away()).toBeCloseTo(0);
        advanceSeconds(game, 0.1 + BALANCE.hiring.push.seconds + 0.1);
        expect(away()).toBeCloseTo(BALANCE.hiring.push.distance);
    });

    it("leaves a player alone who has stepped away from the hire stop", () => {
        const game = createGame();
        const spot = { x: MAP.fisherStop.pad.x - 3, z: MAP.fisherStop.pad.z };
        placePlayer(game, spot);
        hireWorker(game, "fisherman_1");
        advanceSeconds(game, BALANCE.hiring.arrivalSeconds);
        expect(game.world.player).toMatchObject(spot);
    });

    it("walks each later fisherman from the stop to their own dock", () => {
        const game = createGame();
        for (const worker of ["fisherman_1", "fisherman_2", "fisherman_3"] as const) {
            hireWorker(game, worker);
        }
        advanceSeconds(game, BALANCE.hiring.arrivalSeconds + 5);
        for (const worker of ["fisherman_1", "fisherman_2", "fisherman_3"] as const) {
            const { position } = GATHER_SPOTS[WORKERS[worker].spot];
            expect(getWorkerEntity(game, worker)).toMatchObject(position);
        }
    });

    it("sits on their chair with their fish while storage is full, then resumes", () => {
        const game = createGame();
        addResource(game, "storage", "fish", 100);
        hireWorker(game, "fisherman_1");
        advanceSeconds(game, 50);
        const worker = getWorkerEntity(game, "fisherman_1");
        expect(worker?.phase).toBe("sitting");
        const { chair } = GATHER_SPOTS[WORKERS.fisherman_1.spot];
        expect(worker).toMatchObject({ x: chair.x, z: chair.z });
        expect(getWorkerStatus(game, "fisherman_1")).toBe("storageFull");
        expect(getGathererCatchProgress(game, "fisherman_1")).toBeNull();
        expect(fishIn(game, "worker:fisherman_1")).toBe(10);
        expect(fishIn(game, "storage")).toBe(100);

        // Make room: the fisherman unloads and goes back to fishing.
        game.store.setState((s) => ({
            inventories: {
                ...s.inventories,
                storage: { ...s.inventories.storage, items: { fish: 85 } },
            },
        }));
        advanceSeconds(game, 5);
        expect(fishIn(game, "worker:fisherman_1")).toBe(0);
        expect(fishIn(game, "storage")).toBe(95);
        advanceSeconds(game, 6);
        expect(getWorkerEntity(game, "fisherman_1")?.phase).toBe("gathering");
        expect(getWorkerStatus(game, "fisherman_1")).toBeNull();
        const progress = getGathererCatchProgress(game, "fisherman_1");
        expect(progress).toBeGreaterThanOrEqual(0);
        expect(progress).toBeLessThan(1);
    });
});

describe("fisherman's chair", () => {
    const setStoredFish = (game: ReturnType<typeof createGame>, fish: number) =>
        game.store.setState((s) => ({
            inventories: {
                ...s.inventories,
                storage: { ...s.inventories.storage, items: { fish } },
            },
        }));

    it("sits down when storage fills mid-unload, and gets up once it has room for the rest", () => {
        const game = createGame();
        addResource(game, "storage", "fish", 95);
        hireWorker(game, "fisherman_1");
        // Fishes a full bag, unloads 5 of it and walks off to the chair with the other 5.
        advanceSeconds(game, 40);
        expect(getWorkerEntity(game, "fisherman_1")?.phase).toBe("sitting");
        expect(fishIn(game, "worker:fisherman_1")).toBe(5);
        expect(fishIn(game, "storage")).toBe(100);

        // Room for only some of it: stays seated.
        setStoredFish(game, 97);
        advanceSeconds(game, 3);
        expect(getWorkerEntity(game, "fisherman_1")?.phase).toBe("sitting");

        // Room for all of it: back to unload, then fishing again.
        setStoredFish(game, 95);
        advanceSeconds(game, 5);
        expect(fishIn(game, "worker:fisherman_1")).toBe(0);
        expect(fishIn(game, "storage")).toBe(100);
        expect(getWorkerEntity(game, "fisherman_1")?.phase).not.toBe("sitting");
    });
});

describe("worker status", () => {
    it("is empty for workers who aren't hired", () => {
        const game = createGame();
        expect(getWorkerStatus(game, "salesperson_1")).toBeNull();
        expect(getGathererCatchProgress(game, "fisherman_1")).toBeNull();
    });

    it("shows a salesperson with no fish anywhere to sell", () => {
        const game = createGame();
        hireWorker(game, "salesperson_1");
        advanceSeconds(game, 20);
        expect(getWorkerStatus(game, "salesperson_1")).toBe("noStock");
        addResource(game, "storage", "fish", 10);
        advanceSeconds(game, 0.1);
        expect(getWorkerStatus(game, "salesperson_1")).toBeNull();
    });
});

describe("fisherman catch", () => {
    it("catches one fish at a time and carries up to 10", () => {
        const game = createGame();
        hireWorker(game, "fisherman_1");
        // Storage full: the fisherman fills their bag, then waits holding it.
        addResource(game, "storage", "fish", 100);
        const inventory = "worker:fisherman_1";
        let biggestCatch = 0;
        let last = 0;
        for (let i = 0; i < 2400; i++) {
            advanceSeconds(game, 0.05);
            const now = fishIn(game, inventory);
            biggestCatch = Math.max(biggestCatch, now - last);
            last = now;
        }
        expect(biggestCatch).toBe(1);
        expect(fishIn(game, inventory)).toBe(10);
        expect(game.store.getState().inventories[inventory].capacity).toBe(10);
        expect(getWorkerEntity(game, "fisherman_1")?.phase).toBe("sitting");
    });
});

describe("salesperson", () => {
    it("restocks the market from storage and sells without the player", () => {
        const game = createGame({ seed: 3 });
        addResource(game, "storage", "fish", 60);
        hireWorker(game, "salesperson_1");
        let sold = 0;
        game.events.on("saleCompleted", ({ quantity }) => {
            sold += quantity;
        });
        advanceSeconds(game, 120);
        const state = game.store.getState();
        expect(state.economy.totalEarned).toBeGreaterThan(50);
        // Fish are conserved: what left storage is in the market, in hands, or sold.
        expect(
            fishIn(game, "storage") +
                fishIn(game, "market") +
                fishIn(game, "worker:salesperson_1") +
                sold,
        ).toBe(60);
    });

    it("waits instead of shuttling when storage and market are empty", () => {
        const game = createGame();
        hireWorker(game, "salesperson_1");
        advanceSeconds(game, 20);
        const worker = getWorkerEntity(game, "salesperson_1");
        const { operator } = getBoothPoints(1, "booth_1");
        expect(worker?.phase).toBe("selling");
        expect(worker?.x).toBeCloseTo(operator.x);
        expect(worker?.z).toBeCloseTo(operator.z);
        advanceSeconds(game, 20);
        expect(getWorkerEntity(game, "salesperson_1")?.phase).toBe("selling");
    });

    it("finishes the current customer before leaving to restock", () => {
        const game = createGame({ seed: 5 });
        hireWorker(game, "salesperson_1");
        addResource(game, "market", "fish", 4);
        advanceSeconds(game, 15);
        addResource(game, "storage", "fish", 30);
        let leftMidSale = false;
        for (let i = 0; i < 400; i++) {
            const serving = game.world.customers.serveTimers.booth_1 > 0;
            advanceSeconds(game, 0.05);
            const worker = getWorkerEntity(game, "salesperson_1");
            if (
                serving &&
                worker?.phase === "walkingToStorage" &&
                game.world.customers.serveTimers.booth_1 > 0
            ) {
                leftMidSale = true;
            }
        }
        expect(leftMidSale).toBe(false);
        expect(game.store.getState().economy.totalEarned).toBeGreaterThan(0);
    });

    it("takes turns topping the market's storage up while a colleague keeps selling", () => {
        const game = createGame({ seed: 4 });
        upgradeMarket(game, 2);
        addResource(game, "market", "fish", 60);
        addResource(game, "storage", "fish", 80);
        hireWorker(game, "salesperson_1");
        hireWorker(game, "salesperson_2");
        const { restockThreshold } = WORKER_TYPES.salesperson;
        const away = new Set(["walkingToStorage", "collecting", "waitingAtStorage"]);
        let bothAway = false;
        let firstRunAt: number | null = null;
        let lowest = Number.POSITIVE_INFINITY;
        for (let i = 0; i < 1200; i++) {
            advanceSeconds(game, 0.05);
            const phases = (["salesperson_1", "salesperson_2"] as const).map(
                (id) => getWorkerEntity(game, id)?.phase ?? "",
            );
            if (phases.every((phase) => away.has(phase))) bothAway = true;
            const stock = fishIn(game, "market");
            if (firstRunAt === null && phases.includes("walkingToStorage")) firstRunAt = stock;
            lowest = Math.min(lowest, stock);
        }
        // The first run starts while the market still has plenty (a top-up, not a restock), so
        // its storage never runs dry while the central storage has fish.
        expect(firstRunAt).toBeGreaterThan(restockThreshold);
        expect(lowest).toBeGreaterThan(restockThreshold);
        expect(bothAway).toBe(false);
        expect(fishIn(game, "storage")).toBeLessThan(80);
    });

    it("restocks every good on sale at level 2, what the counter is shortest of first", () => {
        const game = createGame({ seed: 3 });
        reachLumberYard(game);
        for (const resource of ["fish", "log"] as const) {
            addResource(game, "storage", resource, 30);
        }
        hireWorker(game, "salesperson_1");
        // Logs are loaded at the log crib, fish at the basket.
        const loadedAt = new Set<string>();
        const plaza = MAP_LEVELS[2].plaza;
        let nearestToSquare = Number.POSITIVE_INFINITY;
        for (let i = 0; i < 1600; i++) {
            advanceSeconds(game, 0.05);
            const worker = getWorkerEntity(game, "salesperson_1");
            if (worker && plaza) {
                const gap = Math.hypot(worker.x - plaza.center.x, worker.z - plaza.center.z);
                nearestToSquare = Math.min(nearestToSquare, gap - plaza.radius);
            }
            if (worker?.phase !== "collecting") continue;
            const nearYard =
                Math.hypot(worker.x - MAP.woodYard.center.x, worker.z - MAP.woodYard.center.z) < 5;
            const nearShelter =
                Math.hypot(worker.x - MAP.storage.center.x, worker.z - MAP.storage.center.z) < 4;
            if (nearYard) loadedAt.add("yard");
            if (nearShelter) loadedAt.add("shelter");
        }
        expect([...loadedAt].sort()).toEqual(["shelter", "yard"]);
        // On the way they go round the village square, never across it.
        expect(nearestToSquare).toBeGreaterThan(0);
        // Some of each good left the storage for the counter.
        const state = game.store.getState();
        for (const resource of ["fish", "log"] as const) {
            expect(getCount(state, "storage", resource)).toBeLessThan(27);
        }
    });
});
