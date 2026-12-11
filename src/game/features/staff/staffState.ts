import type { WorkerId } from "@/game/content/workers";
import type { GameState, StaffState } from "@/game/state/gameState";

/** The staff slice and its queries. Kept apart so every staff module can use them. */

export function createStaffState(): StaffState {
    return { hired: [], levels: {} };
}

export function isWorkerHired(state: GameState, worker: WorkerId): boolean {
    return state.staff.hired.includes(worker);
}

/** A worker's level: 1 until upgraded. */
export function getWorkerLevel(state: GameState, worker: WorkerId): number {
    return state.staff.levels[worker] ?? 1;
}
