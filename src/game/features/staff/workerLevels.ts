import { maxWorkerLevel, workerCapacity, type WorkerId } from "@/game/content/workers";
import { fail, OK, type Result } from "@/game/core/result";
import { setCapacity } from "@/game/features/inventory";
import type { Game } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import { workerInventoryId } from "./gathererWorker";

export type UpgradeFailure = "not_hired" | "invalid_level";

/** A worker's level: 1 until upgraded. */
export function getWorkerLevel(state: GameState, worker: WorkerId): number {
    return state.staff.levels[worker] ?? 1;
}

/**
 * Raises a hired worker to `level` (higher than now, at most the type's last level). Their bag
 * grows to the new level's capacity at once; catching more starts with the next catch.
 */
export function upgradeWorker(game: Game, worker: WorkerId, level: number): Result<UpgradeFailure> {
    const state = game.store.getState();
    if (!state.staff.hired.includes(worker)) return fail("not_hired");
    if (!Number.isInteger(level) || level <= getWorkerLevel(state, worker)) {
        return fail("invalid_level");
    }
    if (level > maxWorkerLevel(worker)) return fail("invalid_level");
    // Capacity only grows here, so this can't fail on what the worker already carries.
    const resized = setCapacity(
        game,
        workerInventoryId({ id: worker }),
        workerCapacity(worker, level),
    );
    if (!resized.ok) return fail("invalid_level");
    game.store.setState((s) => ({
        staff: { ...s.staff, levels: { ...s.staff.levels, [worker]: level } },
    }));
    return OK;
}
