import type { WorkerId } from "@/game/content/workers";
import type { GameState, StaffState } from "@/game/state/gameState";

/** The staff slice and its queries. Kept apart so every staff module can use them. */

export function createStaffState(): StaffState {
    return { hired: [] };
}

export function isWorkerHired(state: GameState, worker: WorkerId): boolean {
    return state.staff.hired.includes(worker);
}
