import { PURCHASES } from "@/game/content/purchases";
import { createSoundPlayer, type SoundDef } from "@/game/core/audio/soundPlayer";
import type { Game } from "@/game/state/game";

const SOUNDS = {
    catch: { src: "/audio/fish-caught.mp3", volume: 0.5, pitchJitter: 0.08 },
    transfer: { src: "/audio/transfer.mp3", volume: 0.25, minIntervalMs: 70, pitchJitter: 0.15 },
    sale: { src: "/audio/sale.mp3", volume: 0.45, minIntervalMs: 120 },
    coin: { src: "/audio/coin.mp3", volume: 0.3, minIntervalMs: 90, pitchJitter: 0.1 },
    build: { src: "/audio/build.mp3", volume: 0.6 },
    hire: { src: "/audio/hire.mp3", volume: 0.5 },
    full: { src: "/audio/full.mp3", volume: 0.4 },
    levelComplete: { src: "/audio/level-complete.mp3", volume: 0.6 },
} as const satisfies Record<string, SoundDef>;

export interface GameSounds {
    setMuted(muted: boolean): void;
    dispose(): void;
}

/** Plays feedback sounds for simulation events until disposed. */
export function connectGameSounds(game: Game): GameSounds {
    const player = createSoundPlayer(SOUNDS);
    const subscriptions = [
        game.events.on("resourceGathered", ({ inventory }) => {
            if (inventory === "player") player.play("catch");
        }),
        game.events.on("resourceTransferred", ({ from, to }) => {
            if (from === "player" || to === "player") player.play("transfer");
        }),
        game.events.on("saleCompleted", () => player.play("sale")),
        game.events.on("purchasePaid", () => player.play("coin")),
        game.events.on("purchaseCompleted", ({ purchase }) =>
            player.play(PURCHASES[purchase].effect.kind === "build" ? "build" : "hire"),
        ),
        game.events.on("inventoryFull", () => player.play("full")),
        game.events.on("levelCompleted", () => player.play("levelComplete")),
    ];
    return {
        setMuted: (muted: boolean) => player.setMuted(muted),
        dispose() {
            for (const off of subscriptions) off();
            player.dispose();
        },
    };
}
