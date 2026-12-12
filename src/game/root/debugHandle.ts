import { earnMoney } from "@/game/features/economy";
import { setMoveIntent } from "@/game/features/player";
import { getForestTrees, type Tree } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { GameRuntime } from "./gameRuntime";
import { advanceSeconds, placePlayer } from "./simulate";

/** Development-only controls for browser tests and manual checks (`window.__arcticGame`). */
interface DebugHandle {
    readonly game: Game;
    advance(seconds: number): void;
    placePlayer(x: number, z: number): void;
    move(x: number, z: number): void;
    grantMoney(amount: number): void;
    /** The current map level's trees, by index (to stand the player by one). */
    trees(): readonly Tree[];
    /** Wipes the save and reloads into a new game. */
    reset(): void;
}

declare global {
    interface Window {
        __arcticGame?: DebugHandle;
    }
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
