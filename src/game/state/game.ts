import type { StoreApi } from "zustand/vanilla";
import type { EventBus } from "@/game/core/events/eventBus";
import type { Rng } from "@/game/core/random/rng";
import type { GameEvents } from "./gameEvents";
import type { GameState } from "./gameState";
import type { GameWorld } from "./gameWorld";

/**
 * One running game. Created by the game root; passed to every feature command and system.
 * Pure data and plain functions: no React, Three.js or DOM, so it runs in tests.
 */
export interface Game {
    readonly store: StoreApi<GameState>;
    readonly world: GameWorld;
    readonly events: EventBus<GameEvents>;
    readonly rng: Rng;
}

/** A simulation system: runs once per fixed step, in the order the game root registers. */
export type GameSystem = (game: Game, dt: number) => void;

/** Read by renderers to interpolate between simulation steps. */
export interface RenderClock {
    /** 0..1 position between the last fixed step and the next. */
    readonly alpha: number;
}

/** What every feature renderer receives from the game root. */
export interface SceneProps {
    readonly game: Game;
    readonly clock: RenderClock;
}
