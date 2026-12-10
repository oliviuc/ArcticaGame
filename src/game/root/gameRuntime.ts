import { BALANCE } from "@/game/content/balance";
import { createFixedStepLoop } from "@/game/core/loop/fixedStepLoop";
import { createSave, type CurrentSave } from "@/game/features/persistence";
import type { Game, RenderClock } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import { stepGame } from "./createGame";
import { STEP_SECONDS } from "./simulate";

/** Everything the browser needs to drive one game: the fixed-step loop, render clock, saving. */
export interface GameRuntime {
    readonly game: Game;
    readonly clock: RenderClock;
    /** Called once per rendered frame with real elapsed seconds. */
    frame(delta: number): void;
    /** Saves now if anything changed since the last save (page hide, tab switch). */
    save(): void;
    /** Stops all further saves, e.g. before wiping the save and reloading. */
    stopSaving(): void;
}

/** `persist` returns false when the save could not be written; it is retried next time. */
export function createGameRuntime(
    game: Game,
    persist: (save: CurrentSave) => boolean,
): GameRuntime {
    const clock = { alpha: 0 };
    const loop = createFixedStepLoop({
        stepSeconds: STEP_SECONDS,
        maxFrameDelta: BALANCE.simulation.maxFrameDelta,
        maxStepsPerFrame: BALANCE.simulation.maxStepsPerFrame,
        step: (dt) => stepGame(game, dt),
    });
    let lastSaved: GameState = game.store.getState();
    let sinceSave = 0;
    let saving = true;

    const save = () => {
        const state = game.store.getState();
        if (!saving || state === lastSaved) return;
        if (persist(createSave(state))) lastSaved = state;
    };

    return {
        game,
        clock,
        frame(delta) {
            const steps = loop.advance(delta);
            clock.alpha = loop.alpha;
            sinceSave += steps * STEP_SECONDS;
            if (sinceSave >= BALANCE.autosaveInterval) {
                sinceSave = 0;
                save();
            }
        },
        save,
        stopSaving() {
            saving = false;
        },
    };
}
