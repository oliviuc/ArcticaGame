import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { BALANCE } from "@/game/content/balance";
import { MAP, ROUTES } from "@/game/content/map";
import { WORKERS, WORKER_TYPES, type WorkerId } from "@/game/content/workers";
import { beginStep, createRouteWalker, setRoute, takeStride } from "@/game/core/movement/mover";
import { fail, OK, type Result } from "@/game/core/result";
import { getBoothPoints, setBoothStaffed } from "@/game/features/marketplace";
import type { Game } from "@/game/state/game";
import type { GameState, StaffState } from "@/game/state/gameState";
import type { StaffWorld, WorkerEntity } from "@/game/state/gameWorld";
import { stepGatherer, workerInventoryId } from "./gathererWorker";
import { stepSeller } from "./sellerWorker";

export { workerInventoryId };

export function createStaffState(): StaffState {
    return { hired: [], levels: {} };
}

export function createStaffWorld(): StaffWorld {
    return { workers: [] };
}

export function isWorkerHired(state: GameState, worker: WorkerId): boolean {
    return state.staff.hired.includes(worker);
}

/** Workplace position: the fishing spot or the booth's operator spot. */
function workplaceOf(worker: WorkerId) {
    const def = WORKERS[worker];
    return def.type === "fisherman"
        ? GATHER_SPOTS[def.spot].position
        : getBoothPoints(def.booth).operator;
}

/**
 * Adds the worker's entity. Arriving workers walk out of the base door to their workplace;
 * restored ones (loading a save) start at the workplace.
 */
function spawnWorker(game: Game, worker: WorkerId, arriving: boolean): void {
    const def = WORKERS[worker];
    const kind = WORKER_TYPES[def.type].kind;
    const workplace = workplaceOf(worker);
    const start = arriving ? MAP.base.door : workplace;
    const walker = createRouteWalker(start.x, start.z, 0);
    const entity: WorkerEntity =
        kind === "gatherer"
            ? { ...walker, id: worker, kind, phase: "walkingToSpot", timer: 0 }
            : { ...walker, id: worker, kind, phase: "walkingToBooth", timer: 0 };
    setRoute(entity, arriving ? ROUTES[def.arrivalRoute] : [], workplace.x, workplace.z);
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

export function getWorkerEntity(game: Game, worker: WorkerId): WorkerEntity | undefined {
    return game.world.staff.workers.find((entity) => entity.id === worker);
}
