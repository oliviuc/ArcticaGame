import { BOOTH_IDS } from "@/game/content/buildings";
import type { MilestoneId } from "@/game/content/purchases";
import { keysOf } from "@/game/core/records";
import { WORKERS } from "@/game/content/workers";
import { isBoothBuilt } from "@/game/features/marketplace";
import { isWorkerHired } from "@/game/features/staff";
import type { Game } from "@/game/state/game";
import type { GameState, ProgressionState } from "@/game/state/gameState";

const WORKER_IDS = keysOf(WORKERS);

export function createProgressionState(): ProgressionState {
    return { levelComplete: false };
}

export function isMilestoneReached(state: GameState, milestone: MilestoneId): boolean {
    switch (milestone) {
        case "first_sale":
            return state.economy.totalEarned > 0;
    }
}

/** Level 1 goal: every booth built and every employee hired. */
export function isFishingBusinessComplete(state: GameState): boolean {
    return getFishingBusinessProgress(state) >= 1;
}

/** 0..1 share of level 1 goals (booths built, employees hired) that are done. */
export function getFishingBusinessProgress(state: GameState): number {
    let done = 0;
    for (const booth of BOOTH_IDS) if (isBoothBuilt(state, booth)) done++;
    for (const worker of WORKER_IDS) if (isWorkerHired(state, worker)) done++;
    return done / (BOOTH_IDS.length + WORKER_IDS.length);
}

/** Marks the level complete once (saved), announcing it for the notification. */
export function progressionSystem(game: Game): void {
    const state = game.store.getState();
    if (state.progression.levelComplete || !isFishingBusinessComplete(state)) return;
    game.store.setState({ progression: { levelComplete: true } });
    game.events.emit("levelCompleted", { level: 1 });
}
