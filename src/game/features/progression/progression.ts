import { BOOTH_IDS, BOOTHS } from "@/game/content/buildings";
import type { MilestoneId } from "@/game/content/purchases";
import { WORKER_IDS, WORKERS } from "@/game/content/workers";
import { getTotalEarned } from "@/game/features/economy";
import { isBoothBuilt } from "@/game/features/marketplace";
import { isWorkerHired } from "@/game/features/staff";
import type { Game } from "@/game/state/game";
import type { GameState, ProgressionState } from "@/game/state/gameState";

/** The level being played. The game has one so far. */
export const CURRENT_LEVEL = 1;

export function createProgressionState(): ProgressionState {
    return { levelComplete: false };
}

export function isMilestoneReached(state: GameState, milestone: MilestoneId): boolean {
    switch (milestone) {
        case "first_sale":
            return getTotalEarned(state) > 0;
        case "level_1_complete":
            return state.progression.levelComplete;
    }
}

/** Level 1 goal: every booth and every employee of level 1 built and hired. */
function isFishingBusinessComplete(state: GameState): boolean {
    return getFishingBusinessProgress(state) >= 1;
}

/** 0..1 share of level 1 goals (booths built, employees hired) that are done. */
export function getFishingBusinessProgress(state: GameState): number {
    const booths = BOOTH_IDS.filter((booth) => BOOTHS[booth].level === 1);
    const workers = WORKER_IDS.filter((worker) => WORKERS[worker].level === 1);
    let done = 0;
    for (const booth of booths) if (isBoothBuilt(state, booth)) done++;
    for (const worker of workers) if (isWorkerHired(state, worker)) done++;
    return done / (booths.length + workers.length);
}

/** Marks the level complete once (saved), announcing it for the notification. */
export function progressionSystem(game: Game): void {
    const state = game.store.getState();
    if (state.progression.levelComplete || !isFishingBusinessComplete(state)) return;
    game.store.setState({ progression: { levelComplete: true } });
    game.events.emit("levelCompleted", { level: CURRENT_LEVEL });
}
