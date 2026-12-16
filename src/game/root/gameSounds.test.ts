import { expect, it, vi } from "vitest";
import { createGame } from "./createGame";
import { connectGameSounds } from "./gameSounds";

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/core/audio/soundPlayer", () => ({
    createSoundPlayer: () => ({ play, setMuted: vi.fn(), dispose: vi.fn() }),
}));

it("uses the same rising pop for loose logs, storage deposits and cash", () => {
    const game = createGame();
    const audio = connectGameSounds(game, { muted: false });
    game.events.emit("logPickedUp", { x: 0, z: 0 });
    game.events.emit("resourceTransferred", {
        from: "player",
        to: "storage",
        resource: "log",
        amount: 1,
    });
    game.events.emit("cashCollected", { pile: "market", amount: 1, remaining: 0 });
    audio.dispose();
    expect(play.mock.calls).toEqual([["pop"], ["pop"], ["pop"]]);
});

it.each(["fisherman_1", "salesperson_1", "lumberjack_1", "hunter_1", "miner_1"] as const)(
    "plays the same hire fanfare for %s",
    (worker) => {
        play.mockClear();
        const game = createGame();
        const audio = connectGameSounds(game, { muted: false });
        game.events.emit("workerArriving", { worker, x: 0, z: 0 });
        game.events.emit("purchaseCompleted", { purchase: worker });
        game.events.emit("workerLanded", { worker, x: 0, z: 0 });
        game.events.emit("purchaseCompleted", { purchase: "grill" });
        audio.dispose();
        expect(play.mock.calls.map(([sound]) => sound)).toEqual([
            "hireCall",
            "purchase",
            "hireLand",
            "purchase",
            "unlock",
        ]);
    },
);
