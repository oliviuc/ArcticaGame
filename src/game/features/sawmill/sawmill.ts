import { BALANCE } from "@/game/content/balance";
import { SAWMILL, type ConstructionId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { fail, OK, type Result } from "@/game/core/result";
import {
    convertResource,
    createLimitedInventory,
    getCount,
    getFreeSpaceFor,
    stepTransferStream,
} from "@/game/features/inventory";
import { facePlayerTowards, isPlayerWithin, PLAYER_INVENTORY } from "@/game/features/player";
import { addObstacle, boxAround } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameState, Inventory, SawmillState } from "@/game/state/gameState";
import type { SawmillPad, SawmillWorld } from "@/game/state/gameWorld";

/** Logs dropped on the input plate, waiting to be sawn. */
export const SAWMILL_LOGS = "sawmill:logs" as const;
/** Sawn planks on the output plate, waiting to be picked up. */
export const SAWMILL_PLANKS = "sawmill:planks" as const;

const { center, halfWidth, halfDepth, inputPad, outputPad, padRadius } = MAP.sawmill;

export function createSawmillState(): SawmillState {
    return { built: false };
}

export function createSawmillWorld(): SawmillWorld {
    return { activePad: null, dwell: 0, transferTimer: 0, sawProgress: 0 };
}

export function createSawmillLogsInventory(): Inventory {
    return createLimitedInventory({ log: SAWMILL.logCapacity });
}

export function createSawmillPlanksInventory(): Inventory {
    return createLimitedInventory({ plank: SAWMILL.plankCapacity });
}

export function isSawmillBuilt(state: GameState): boolean {
    return state.sawmill.built;
}

/** Whether a construction (a building paid partly in materials) stands. */
export function isConstructionBuilt(state: GameState, building: ConstructionId): boolean {
    switch (building) {
        case "sawmill":
            return isSawmillBuilt(state);
    }
}

function addSawmillObstacle(game: Game): void {
    addObstacle(game, boxAround(center.x, center.z, halfWidth, halfDepth));
}

/** Called once at game creation: a saved sawmill is solid again. */
export function addBuiltSawmillObstacle(game: Game): void {
    if (isSawmillBuilt(game.store.getState())) addSawmillObstacle(game);
}

/** Its construction is complete: the sawmill stands and starts taking logs. */
export function buildSawmill(game: Game): Result<"already_built"> {
    if (isSawmillBuilt(game.store.getState())) return fail("already_built");
    game.store.setState({ sawmill: { built: true } });
    addSawmillObstacle(game);
    return OK;
}

function padUnderPlayer(game: Game): SawmillPad | null {
    if (isPlayerWithin(game, inputPad, padRadius)) return "input";
    if (isPlayerWithin(game, outputPad, padRadius)) return "output";
    return null;
}

/** The input plate takes the player's logs; the output plate hands them the sawn planks. */
function stepPlayerPlates(game: Game, dt: number): void {
    const world = game.world.sawmill;
    const pad = padUnderPlayer(game);
    if (pad !== world.activePad) {
        world.activePad = pad;
        world.dwell = 0;
        world.transferTimer = 0;
    }
    if (!pad) return;
    world.dwell += dt;
    if (world.dwell < BALANCE.padStartDelay) return;
    const input = pad === "input";
    const result = stepTransferStream(
        game,
        world.transferTimer,
        dt,
        BALANCE.transfers.interval,
        input ? PLAYER_INVENTORY : SAWMILL_PLANKS,
        input ? SAWMILL_LOGS : PLAYER_INVENTORY,
        input ? "log" : "plank",
    );
    world.transferTimer = result.timer;
    // Turns towards the mill but keeps the idle pose, as at the storage.
    if (!result.blocked) facePlayerTowards(game, center);
}

/** Saws one waiting log at a time into planks, while the output plate has room for them. */
function stepSawing(game: Game, dt: number): void {
    const world = game.world.sawmill;
    const state = game.store.getState();
    const canSaw =
        getCount(state, SAWMILL_LOGS, "log") > 0 &&
        getFreeSpaceFor(state, SAWMILL_PLANKS, "plank") >= SAWMILL.planksPerLog;
    if (!canSaw) {
        world.sawProgress = 0;
        return;
    }
    world.sawProgress += dt;
    if (world.sawProgress < SAWMILL.sawSeconds) return;
    world.sawProgress -= SAWMILL.sawSeconds;
    const sawn = convertResource(
        game,
        SAWMILL_LOGS,
        "log",
        1,
        SAWMILL_PLANKS,
        "plank",
        SAWMILL.planksPerLog,
    );
    if (sawn.ok) game.events.emit("logSawn", { planks: SAWMILL.planksPerLog });
}

export function sawmillSystem(game: Game, dt: number): void {
    if (!isSawmillBuilt(game.store.getState())) return;
    stepPlayerPlates(game, dt);
    stepSawing(game, dt);
}

/** 0..1 progress of the log being sawn; 0 while the saw is idle. */
export function getSawProgress(game: Game): number {
    return game.world.sawmill.sawProgress / SAWMILL.sawSeconds;
}

/** The saw is running (a log is being cut). */
export function isSawing(game: Game): boolean {
    return game.world.sawmill.sawProgress > 0;
}
