import { marketLaneEntrance } from "@/game/content/buildings";
import { purchasePosition } from "@/game/content/purchases";
import { pushPlayer } from "@/game/features/player";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { BALANCE } from "@/game/content/balance";
import { MAP, ROUTES } from "@/game/content/map";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { WORKERS, WORKER_TYPES, type WorkerDef, type WorkerId } from "@/game/content/workers";
import {
    beginStep,
    createRouteWalker,
    NO_ROUTE,
    type RouteWalker,
    setRoute,
    takeStride,
} from "@/game/core/movement/mover";
import type { Point } from "@/game/core/math/vec2";
import { fail, OK, type Result } from "@/game/core/result";
import { getFreeSpaceFor } from "@/game/features/inventory";
import { getBoothPoints, setBoothStaffed } from "@/game/features/marketplace";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { getMapLevel } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { StaffWorld, WorkerEntity } from "@/game/state/gameWorld";
import { stepGatherer } from "./gathererWorker";
import { hunterHome, stepHunter } from "./hunterWorker";
import { lumberjackArrivalRoute, stepLumberjack } from "./lumberjackWorker";
import { minerHome, stepMiner } from "./minerWorker";
import { isSellerOutOfStock, sendToBooth, stepSeller } from "./sellerWorker";
import { isWorkerHired } from "./staffState";

export function createStaffWorld(): StaffWorld {
    return { workers: [] };
}

/**
 * Workplace position: the fishing spot, the booth's operator spot, the lumber camp spot, or the
 * slot at the hopper a hunter or miner supplies.
 */
function workplaceOf(game: Game, worker: WorkerId): Point {
    const def = WORKERS[worker];
    switch (def.type) {
        case "fisherman":
            return GATHER_SPOTS[def.spot].position;
        case "salesperson":
            return getBoothPoints(getMapLevel(game.store.getState()), def.booth).operator;
        case "lumberjack":
            return MAP.lumberCamp.restSpots[def.restSpot] ?? MAP.lumberCamp.center;
        case "hunter":
            return hunterHome(def);
        case "miner":
            return minerHome(def);
    }
}

/** A newly added worker entity, in the first phase of its cycle (walking to its workplace). */
function createWorkerEntity(worker: WorkerId, walker: RouteWalker): WorkerEntity {
    const def = WORKERS[worker];
    switch (def.type) {
        case "fisherman":
            return { ...walker, id: worker, kind: "gatherer", phase: "walkingToSpot", timer: 0 };
        case "salesperson":
            return {
                ...walker,
                id: worker,
                kind: "seller",
                phase: "walkingToBooth",
                timer: 0,
                section: "shelter",
            };
        case "lumberjack":
            return {
                ...walker,
                id: worker,
                kind: "chopper",
                phase: "walkingToRest",
                timer: 0,
                tree: -1,
                inForest: false,
            };
        // Hunters and miners first walk to their hopper, then set off from there.
        case "hunter":
            return {
                ...walker,
                id: worker,
                kind: "hunter",
                phase: "walkingToHopper",
                timer: 0,
                bear: -1,
                swing: 0,
            };
        case "miner":
            return {
                ...walker,
                id: worker,
                kind: "miner",
                phase: "walkingToHopper",
                timer: 0,
                rock: -1,
                swing: 0,
            };
    }
}

/** Waypoints from the hire pad to the first workplace. */
function hireRoute(def: WorkerDef, level: MapLevel, workplace: Point): readonly Point[] {
    switch (def.type) {
        case "fisherman":
            return ROUTES[def.arrivalRoute];
        case "salesperson":
            return [marketLaneEntrance(level)];
        case "lumberjack":
            return lumberjackArrivalRoute(def);
        case "hunter":
            return [{ x: workplace.x, z: MAP.grill.dropPad.z }];
        case "miner":
            return [{ x: workplace.x, z: MAP.cannery.dropPad.z }];
    }
}

/** New hires drop onto their pad. Workers recreated from a save start at their workplace. */
function spawnWorker(game: Game, worker: WorkerId, arriving: boolean): void {
    const def = WORKERS[worker];
    const level = getMapLevel(game.store.getState());
    const workplace = workplaceOf(game, worker);
    const start = arriving ? purchasePosition(level, worker) : workplace;
    const entity = createWorkerEntity(worker, createRouteWalker(start.x, start.z, 0));
    setRoute(
        entity,
        arriving ? hireRoute(def, level, workplace) : NO_ROUTE,
        workplace.x,
        workplace.z,
    );
    game.world.staff.workers.push(entity);
    if (def.type === "salesperson") setBoothStaffed(game, def.booth);
    if (arriving) {
        entity.phase = "arriving";
        game.events.emit("workerArriving", { worker, x: start.x, z: start.z });
    }
}

/** Later hires at the same pad wait until the newcomer sets off. */
export function isHirePadOccupied(game: Game, position: Point): boolean {
    return game.world.staff.workers.some(
        (entity) =>
            entity.phase === "arriving" && entity.x === position.x && entity.z === position.z,
    );
}

function stepArrival(game: Game, entity: WorkerEntity, dt: number): void {
    const { landSeconds, arrivalSeconds, push } = BALANCE.hiring;
    const before = entity.timer;
    entity.timer += dt;
    if (before < landSeconds && entity.timer >= landSeconds) {
        game.events.emit("workerLanded", { worker: entity.id, x: entity.x, z: entity.z });
        pushPlayer(game, entity, push.distance, push.seconds);
    }
    if (entity.timer < arrivalSeconds) return;
    entity.timer = 0;
    switch (entity.kind) {
        case "gatherer":
            entity.phase = "walkingToSpot";
            break;
        case "seller":
            entity.phase = "walkingToBooth";
            break;
        case "chopper":
            entity.phase = "walkingToRest";
            break;
        case "hunter":
        case "miner":
            entity.phase = "walkingToHopper";
            break;
    }
}

export function hireWorker(game: Game, worker: WorkerId): Result<"already_hired"> {
    const state = game.store.getState();
    if (isWorkerHired(state, worker)) return fail("already_hired");
    game.store.setState({ staff: { ...state.staff, hired: [...state.staff.hired, worker] } });
    spawnWorker(game, worker, true);
    return OK;
}

/** Whether a worker is at the market (a salesperson behind or restocking a counter), and so moves with it. */
export function isWorkerAtMarket(entity: WorkerEntity): boolean {
    return (
        entity.kind === "seller" && (entity.phase === "selling" || entity.phase === "restocking")
    );
}

/**
 * The map grew from `from` and the market moved: salespeople behind their
 * counters move with it, and those on their way back to it head for where it stands now.
 */
export function moveSellersWithMarket(game: Game, from: MapLevel): void {
    const level = getMapLevel(game.store.getState());
    const to = MAP_LEVELS[level].marketShift;
    const was = MAP_LEVELS[from].marketShift;
    for (const entity of game.world.staff.workers) {
        const def = WORKERS[entity.id];
        if (entity.kind !== "seller" || def.type !== "salesperson") continue;
        if (isWorkerAtMarket(entity)) {
            entity.x += to.x - was.x;
            entity.prevX += to.x - was.x;
            entity.z += to.z - was.z;
            entity.prevZ += to.z - was.z;
        } else if (entity.phase === "arriving") {
            const booth = getBoothPoints(level, def.booth).operator;
            setRoute(entity, [marketLaneEntrance(level)], booth.x, booth.z);
        } else if (entity.phase === "walkingToBooth") {
            sendToBooth(game, entity, def);
        }
    }
}

/** Recreates entities for workers in a loaded save. */
export function restoreWorkers(game: Game): void {
    for (const worker of game.store.getState().staff.hired) spawnWorker(game, worker, false);
}

export function staffSystem(game: Game, dt: number): void {
    for (const entity of game.world.staff.workers) {
        beginStep(entity);
        if (entity.phase === "arriving") {
            stepArrival(game, entity, dt);
            continue;
        }
        const def = WORKERS[entity.id];
        if (entity.kind === "gatherer" && def.type === "fisherman")
            stepGatherer(game, entity, def, dt);
        else if (entity.kind === "seller" && def.type === "salesperson")
            stepSeller(game, entity, def, dt);
        else if (entity.kind === "chopper" && def.type === "lumberjack")
            stepLumberjack(game, entity, def, dt);
        else if (entity.kind === "hunter" && def.type === "hunter")
            stepHunter(game, entity, def, dt);
        else if (entity.kind === "miner" && def.type === "miner") stepMiner(game, entity, def, dt);
        const foot = takeStride(entity, BALANCE.strideLength);
        if (foot) game.events.emit("personStepped", { foot, x: entity.x, z: entity.z });
    }
}

/** Why a worker is stuck waiting, shown above their head. */
export type WorkerStatus = "storageFull" | "noStock";

/** A worker's status while they are stuck waiting on something, else null. */
export function getWorkerStatus(game: Game, worker: WorkerId): WorkerStatus | null {
    const entity = getWorkerEntity(game, worker);
    if (!entity) return null;
    // A fisherman goes to their chair only while the storage has no room for their fish.
    if (entity.phase === "walkingToChair" || entity.phase === "sitting") return "storageFull";
    // A lumberjack rests at the camp only while the log crib is full.
    if (entity.kind === "chopper" && entity.phase === "resting") {
        const yardFull = getFreeSpaceFor(game.store.getState(), STORAGE_INVENTORY, "log") === 0;
        return yardFull ? "storageFull" : null;
    }
    if (entity.phase === "waitingAtStorage") return "noStock";
    // A hunter or miner waits beside a full hopper.
    if (entity.phase === "waitingAtHopper") return "storageFull";
    const def = WORKERS[worker];
    if (entity.phase === "selling" && def.type === "salesperson") {
        if (isSellerOutOfStock(game.store.getState())) return "noStock";
    }
    return null;
}

/** 0..1 progress of a gatherer's current catch, or null while they aren't gathering. */
export function getGathererCatchProgress(game: Game, worker: WorkerId): number | null {
    const entity = getWorkerEntity(game, worker);
    const def = WORKERS[worker];
    if (entity?.phase !== "gathering" || def.type !== "fisherman") return null;
    return entity.timer / WORKER_TYPES[def.type].gatherInterval;
}

/** The hired worker's entity, or undefined while they aren't hired. */
export function getWorkerEntity(game: Game, worker: WorkerId): WorkerEntity | undefined {
    const { workers } = game.world.staff;
    // Indexed: renderers ask this many times a frame.
    for (let i = 0; i < workers.length; i++) {
        const entity = workers[i];
        if (entity?.id === worker) return entity;
    }
    return undefined;
}
