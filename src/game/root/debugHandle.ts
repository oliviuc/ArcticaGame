import type { ResourceId } from "@/game/content/resources";
import { earnMoney } from "@/game/features/economy";
import { addResource } from "@/game/features/inventory";
import { setMoveIntent } from "@/game/features/player";
import { getForestTrees, type Tree } from "@/game/features/terrain";
import type { RootState } from "@react-three/fiber";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { GameRuntime } from "./gameRuntime";
import {
    advanceSeconds,
    placePlayer,
    reachCannery,
    reachGrill,
    reachLevel2,
    reachLumberYard,
} from "./simulate";

/** Progress `reach` jumps to, each on top of the one before, as in play. */
const STAGES = {
    level2: reachLevel2,
    lumberYard: reachLumberYard,
    grill: reachGrill,
    cannery: reachCannery,
} as const;

/** Development-only controls for browser tests and manual checks (`window.__arcticGame`). */
interface DebugHandle {
    readonly game: Game;
    advance(seconds: number): void;
    placePlayer(x: number, z: number): void;
    move(x: number, z: number): void;
    grantMoney(amount: number): void;
    /** Plays a new game up to a stage (the second map level, then each building on it). */
    reach(stage: keyof typeof STAGES): void;
    /** Puts goods in an inventory (the player's bag by default), if it has room for them all. */
    give(resource: ResourceId, amount: number, inventory?: InventoryId): void;
    /** The current map level's trees, by index (to stand the player by one). */
    trees(): readonly Tree[];
    /** Wipes the save and reloads into a new game. */
    reset(): void;
}

/** The renderer, scene and camera, for measuring what is drawn (`window.__arcticScene`). */
type DebugScene = Pick<RootState, "gl" | "scene" | "camera">;

declare global {
    interface Window {
        __arcticGame?: DebugHandle;
        __arcticScene?: DebugScene;
    }
}

/** Exposes the canvas's renderer, scene and camera outside production builds. */
export function exposeDebugScene({ gl, scene, camera }: DebugScene): void {
    if (process.env.NODE_ENV === "production") return;
    window.__arcticScene = { gl, scene, camera };
}

/** Installs the handle outside production builds. Returns its cleanup. */
export function installDebugHandle(runtime: GameRuntime): () => void {
    if (process.env.NODE_ENV === "production") return () => {};
    const { game } = runtime;
    window.__arcticGame = {
        game,
        advance: (seconds) => advanceSeconds(game, seconds),
        placePlayer: (x, z) => placePlayer(game, { x, z }),
        move: (x, z) => setMoveIntent(game, x, z),
        grantMoney: (amount) => earnMoney(game, amount),
        reach: (stage) => {
            STAGES[stage](game);
            game.store.setState({ tutorial: { step: "done" } });
        },
        give: (resource, amount, inventory = "player") => {
            addResource(game, inventory, resource, amount);
        },
        trees: () => getForestTrees(game),
        reset() {
            runtime.discardSave();
            window.location.reload();
        },
    };
    return () => {
        delete window.__arcticGame;
    };
}
