import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { BALANCE } from "@/game/content/balance";
import { MAP, ROUTES } from "@/game/content/map";
import { WORKERS, WORKER_TYPES, type WorkerId } from "@/game/content/workers";
import {
    beginStep,
    createRouteWalker,
    NO_ROUTE,
    setRoute,
    takeStride,
} from "@/game/core/movement/mover";
import { fail, OK, type Result } from "@/game/core/result";
import { boothInventoryId, getCount } from "@/game/features/inventory";
import { getBoothPoints, setBoothStaffed } from "@/game/features/marketplace";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import type { StaffWorld, WorkerEntity } from "@/game/state/gameWorld";
import { stepGatherer } from "./gathererWorker";
import { stepSeller } from "./sellerWorker";
import { isWorkerHired } from "./staffState";

export function createStaffWorld(): StaffWorld {
    return { workers: [] };
}

/** Workplace position: the fishing spot or the booth's operator spot. */
function workplaceOf(worker: WorkerId) {
    const def = WORKERS[worker];
    return def.type === "fisherman"
        ? GATHER_SPOTS[def.spot].position
        : getBoothPoints(def.booth).operator;
}

/**
 * Adds the worker's entity. Arriving workers walk out of the house door to their workplace;
 * restored ones (loading a save) start at the workplace.
 */
function spawnWorker(game: Game, worker: WorkerId, arriving: boolean): void {
    const def = WORKERS[worker];
    const kind = WORKER_TYPES[def.type].kind;
    const workplace = workplaceOf(worker);
    const start = arriving ? MAP.houseDoor : workplace;
    const walker = createRouteWalker(start.x, start.z, 0);
    const entity: WorkerEntity =
        kind === "gatherer"
            ? { ...walker, id: worker, kind, phase: "walkingToSpot", timer: 0 }
            : { ...walker, id: worker, kind, phase: "walkingToBooth", timer: 0 };
    setRoute(entity, arriving ? ROUTES[def.arrivalRoute] : NO_ROUTE, workplace.x, workplace.z);
    game.world.staff.workers.push(entity);
    if (def.type === "salesperson") setBoothStaffed(game, def.booth);
}

export function hireWorker(game: Game, worker: WorkerId): Result<"already_hired"> {
    const state = game.store.getState();
    if (isWorkerHired(state, worker)) return fail("already_hired");
    game.store.setState({ staff: { ...state.staff, hired: [...state.staff.hired, worker] } });
    spawnWorker(game, worker, true);
    return OK;
}

/** Recreates entities for workers in a loaded save. */
export function restoreWorkers(game: Game): void {
    for (const worker of game.store.getState().staff.hired) spawnWorker(game, worker, false);
}

export function staffSystem(game: Game, dt: number): void {
    for (const entity of game.world.staff.workers) {
        beginStep(entity);
        const def = WORKERS[entity.id];
        if (entity.kind === "gatherer" && def.type === "fisherman")
            stepGatherer(game, entity, def, dt);
        else if (entity.kind === "seller" && def.type === "salesperson")
            stepSeller(game, entity, def, dt);
        const foot = takeStride(entity, BALANCE.strideLength);
        if (foot) game.events.emit("personStepped", { foot, x: entity.x, z: entity.z });
    }
}

/** Why a worker is stuck waiting, shown above their head. */
export type WorkerStatus = "storageFull" | "noFish";

/** A worker's status while they are stuck waiting on something, else null. */
export function getWorkerStatus(game: Game, worker: WorkerId): WorkerStatus | null {
    const entity = getWorkerEntity(game, worker);
    if (!entity) return null;
    if (entity.phase === "waitingForSpace") return "storageFull";
    if (entity.phase === "waitingAtStorage") return "noFish";
    const def = WORKERS[worker];
    if (entity.phase === "selling" && def.type === "salesperson") {
        const state = game.store.getState();
        const boothEmpty = getCount(state, boothInventoryId(def.booth), "fish") === 0;
        if (boothEmpty && getCount(state, STORAGE_INVENTORY, "fish") === 0) return "noFish";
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
    for (const entity of game.world.staff.workers) if (entity.id === worker) return entity;
    return undefined;
}
