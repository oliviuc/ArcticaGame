import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { createFixedStepLoop } from "@/game/core/loop/fixedStepLoop";
import { createSave, type CurrentSave } from "@/game/features/persistence";
import type { Game, RenderClock } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import { stepGame } from "./createGame";

/** Everything the browser needs to drive one game: the fixed-step loop, render clock, saving. */
export interface GameRuntime {
    readonly game: Game;
    readonly clock: RenderClock;
    /** Called once per rendered frame with real elapsed seconds. */
    frame(delta: number): void;
    /** Saves now if anything changed since the last save (page hide, tab switch). */
    save(): void;
    /** Stops saving for good and deletes the save, before reloading into a new game. */
    discardSave(): void;
}

/** Where saves go. `write` returns false when it failed; it is retried next time. */
export interface SaveTarget {
    write(save: CurrentSave): boolean;
    clear(): void;
}

export function createGameRuntime(game: Game, target: SaveTarget): GameRuntime {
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
        if (target.write(createSave(state))) lastSaved = state;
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
        discardSave() {
            // Stop first, or the next autosave would write the old game back.
            saving = false;
            target.clear();
        },
    };
}
